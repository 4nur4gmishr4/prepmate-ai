from contextlib import asynccontextmanager
import asyncio
from threading import Lock
import json
import os
from pathlib import Path
from fastapi import Depends, FastAPI, Request, HTTPException
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from sqlalchemy import text
from app.auth.routes import get_current_user, router as auth_router
from app.resume.routes import router as resume_router
from app.api.routes import router as interview_router
from app.analytics.routes import router as analytics_router
from app.core.config import settings
from app.core.security import request_limiter
from app.db.database import init_db, engine
from app.services.ai_service import AIProviderError, check_providers


@asynccontextmanager
async def lifespan(app):
    init_db()
    credentials_env = os.getenv("FIREBASE_SERVICE_ACCOUNT")
    credential_path = Path("firebase-service-account.json")
    if credentials_env or credential_path.exists():
        import firebase_admin
        from firebase_admin import credentials
        try:
            firebase_admin.get_app()
        except ValueError:
            try:
                certificate = credentials.Certificate(json.loads(credentials_env) if credentials_env else str(credential_path))
                firebase_admin.initialize_app(certificate, {"httpTimeout": 15})
            except Exception:
                raise RuntimeError("Firebase configuration is invalid.") from None
    yield


app = FastAPI(title="Roundcraft API", description="Interview practice API", version=settings.VERSION,
              lifespan=lifespan, docs_url=None if settings.PRODUCTION else "/docs",
              redoc_url=None if settings.PRODUCTION else "/redoc")


class BodyLimitMiddleware:
    """Limit actual streamed bytes before request parsing, including chunked requests."""
    def __init__(self, app):
        self.app = app
        self.inflight = 0
        self.lock = Lock()

    async def __call__(self, scope, receive, send):
        if scope["type"] != "http":
            await self.app(scope, receive, send)
            return
        try:
            host = scope.get("client") or ("unknown", 0)
            request_limiter.check("http:" + host[0], 120, 60)
        except HTTPException as exc:
            await JSONResponse({"detail": exc.detail}, status_code=exc.status_code, headers=exc.headers)(scope, receive, send)
            return
        method = scope.get("method")
        if method not in {"POST", "PUT", "PATCH", "DELETE"}:
            await self.app(scope, receive, send)
            return
        headers = dict(scope.get("headers", []))
        cap = settings.MAX_REQUEST_SIZE if scope.get("path") == "/api/resume/upload" else 96 * 1024
        try:
            length = int(headers.get(b"content-length", b"0"))
        except ValueError:
            length = -1
        if length < 0 or length > cap:
            await JSONResponse({"detail": "Request body too large or invalid."}, status_code=413)(scope, receive, send)
            return
        with self.lock:
            overloaded = self.inflight >= 8
            if not overloaded:
                self.inflight += 1
        if overloaded:
            await JSONResponse({"detail": "Server is busy. Retry shortly."}, status_code=503)(scope, receive, send)
            return
        try:
            chunks = bytearray()
            more = True
            try:
                async with asyncio.timeout(20):
                    while more:
                        message = await receive()
                        if message["type"] == "http.disconnect":
                            return
                        chunk = message.get("body", b"")
                        if len(chunks) + len(chunk) > cap:
                            await JSONResponse({"detail": "Request body too large."}, status_code=413)(scope, receive, send)
                            return
                        chunks.extend(chunk)
                        more = message.get("more_body", False)
            except TimeoutError:
                await JSONResponse({"detail": "Request body timed out."}, status_code=408)(scope, receive, send)
                return
            delivered = False
            async def replay():
                nonlocal delivered
                if not delivered:
                    delivered = True
                    return {"type": "http.request", "body": bytes(chunks), "more_body": False}
                return await receive()
            await self.app(scope, replay, send)
        finally:
            with self.lock:
                self.inflight -= 1


app.add_middleware(BodyLimitMiddleware)
app.add_middleware(CORSMiddleware, allow_origins=settings.ALLOWED_ORIGINS,
                   allow_credentials=False, allow_methods=["GET", "POST", "PUT", "DELETE", "OPTIONS"],
                   allow_headers=["Authorization", "Content-Type", "Accept"])


@app.middleware("http")
async def response_headers(request, call_next):
    response = await call_next(request)
    response.headers["Cache-Control"] = "no-store"
    response.headers["X-Content-Type-Options"] = "nosniff"
    response.headers["Referrer-Policy"] = "no-referrer"
    return response


@app.exception_handler(AIProviderError)
async def ai_failure(request: Request, exc: AIProviderError):
    return JSONResponse({"detail": "AI assistance is temporarily unavailable. Try again later."}, status_code=503)


@app.exception_handler(RequestValidationError)
async def validation_failure(request: Request, exc: RequestValidationError):
    # Pydantic errors include raw input values; return only safe field locations.
    errors = [{"field": ".".join(str(p) for p in item["loc"]), "type": item["type"]}
              for item in exc.errors()]
    return JSONResponse({"detail": "Invalid request fields.", "errors": errors}, status_code=422)


@app.get("/")
def root():
    return {"message": "Roundcraft API is running", "version": settings.VERSION}


@app.get("/api/health")
def health_check():
    try:
        with engine.connect() as connection:
            connection.execute(text("SELECT 1"))
    except Exception:
        return JSONResponse({"status": "unavailable"}, status_code=503)
    return {"status": "healthy"}


@app.get("/api/ai/status")
async def ai_provider_status(user=Depends(get_current_user)):
    results = await check_providers()
    return {"stack_order": list(results), "configured_count": sum(v["status"] == "configured" for v in results.values()),
            "working_count": None,
            "providers": results, "statusMeaning": "Configuration only; availability has not been probed."}


app.include_router(auth_router, prefix="/api/auth", tags=["Authentication"])
app.include_router(resume_router, prefix="/api/resume", tags=["Resume"])
app.include_router(interview_router, prefix="/api/interview", tags=["Interview"])
app.include_router(analytics_router, prefix="/api/analytics", tags=["Analytics"])

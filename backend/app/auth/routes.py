import hashlib
import hmac
import re
import secrets
from datetime import datetime, timedelta, timezone
from typing import Annotated

import jwt
from fastapi import APIRouter, Depends, HTTPException, Request, Response
from fastapi.concurrency import run_in_threadpool
from fastapi.security import OAuth2PasswordBearer
from pydantic import BaseModel, Field, StringConstraints, field_validator
from sqlalchemy import func
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.security import auth_limiter, client_key
from app.db.database import get_db
from app.models.models import User, AIUsage
from app.resume.files import remove_legacy_upload

router = APIRouter()
oauth2_scheme = OAuth2PasswordBearer(tokenUrl="/api/auth/login")
Name = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=100)]
Password = Annotated[str, StringConstraints(min_length=1, max_length=256)]


def normalize_email(value: str):
    value = value.strip().casefold()
    if len(value) > 254 or not re.fullmatch(r"[^\s@]+@[^\s@.]+(?:\.[^\s@.]+)+", value):
        raise ValueError("Enter a valid email address")
    return value


class LoginRequest(BaseModel):
    email: str = Field(max_length=254)
    password: Password

    @field_validator("email")
    @classmethod
    def valid_email(cls, value):
        return normalize_email(value)


class RegisterRequest(LoginRequest):
    firstName: Name
    lastName: Name


class UpdateProfileRequest(BaseModel):
    firstName: Name
    lastName: Name


def hash_password(password):
    salt = secrets.token_bytes(16)
    rounds = 600_000
    key = hashlib.pbkdf2_hmac("sha256", password.encode("utf-8"), salt, rounds)
    return f"pbkdf2-sha256${rounds}${salt.hex()}${key.hex()}"


# Same expensive hash path for an unknown account, to reduce timing differences.
_DUMMY_HASH = hash_password(secrets.token_urlsafe(40))


def verify_password(password, stored):
    try:
        if stored.startswith("pbkdf2-sha256$"):
            _, rounds, salt, expected = stored.split("$")
            rounds = int(rounds)
            if not 100_000 <= rounds <= 2_000_000:
                return False
            computed = hashlib.pbkdf2_hmac("sha256", password.encode("utf-8"), bytes.fromhex(salt), rounds)
            return hmac.compare_digest(computed, bytes.fromhex(expected))
        if stored.startswith(("$2a$", "$2b$", "$2y$")):
            import bcrypt
            value = password.encode("utf-8")
            if len(value) > 72:
                return False
            return bcrypt.checkpw(value, stored.encode("ascii"))
    except (ValueError, ImportError, TypeError):
        return False
    return False


def create_access_token(data):
    now = datetime.now(timezone.utc)
    payload = {
        "sub": data["sub"], "iss": settings.JWT_ISSUER, "aud": settings.JWT_AUDIENCE,
        "iat": now, "exp": now + timedelta(minutes=settings.ACCESS_TOKEN_EXPIRE_MINUTES),
    }
    return jwt.encode(payload, settings.SECRET_KEY, algorithm=settings.ALGORITHM)


def user_payload(user):
    created = user.created_at
    if created and created.tzinfo is None:
        created = created.replace(tzinfo=timezone.utc)
    return {
        "id": user.id, "email": user.email, "firstName": user.first_name,
        "lastName": user.last_name, "createdAt": created.isoformat() if created else None,
    }


def auth_failure():
    return HTTPException(401, "Invalid or expired credentials", headers={"WWW-Authenticate": "Bearer"})


def firebase_is_configured():
    try:
        import firebase_admin
        firebase_admin.get_app()
        return True
    except (ImportError, ValueError):
        return False


async def get_current_user(token: str = Depends(oauth2_scheme), db: Session = Depends(get_db)):
    if not token or len(token) > 8192:
        raise auth_failure()
    try:
        header = jwt.get_unverified_header(token)
        alg = header.get("alg")
    except jwt.PyJWTError:
        raise auth_failure()
    if alg == "HS256":
        try:
            claims = jwt.decode(
                token, settings.SECRET_KEY, algorithms=["HS256"], audience=settings.JWT_AUDIENCE,
                issuer=settings.JWT_ISSUER, options={"require": ["sub", "iss", "aud", "iat", "exp"]},
            )
        except jwt.PyJWTError:
            raise auth_failure()
        if not isinstance(claims["sub"], str) or not 1 <= len(claims["sub"]) <= 128:
            raise auth_failure()
        user = db.query(User).filter(User.id == claims["sub"], User.auth_provider == "local").first()
    elif alg == "RS256" and firebase_is_configured():
        try:
            from firebase_admin import auth
            claims = await run_in_threadpool(auth.verify_id_token, token, check_revoked=True)
            uid = claims["uid"]
            email = normalize_email(claims["email"])
            if claims.get("email_verified") is not True or not isinstance(uid, str) or not 1 <= len(uid) <= 128:
                raise ValueError("Firebase identity is unverified")
        except Exception:
            raise auth_failure()
        user = db.query(User).filter(User.firebase_uid == uid, User.auth_provider == "firebase").first()
        if user is None:
            # Do not link accounts based solely on a shared email or untrusted uid.
            if db.query(User).filter(func.lower(User.email) == email).first():
                raise HTTPException(409, "An account already exists for this email. Sign in using the original method.")
            user = User(email=email, hashed_password="!", auth_provider="firebase", firebase_uid=uid,
                        first_name=email.split("@", 1)[0][:100], last_name="User")
            db.add(user)
            try:
                db.commit()
            except IntegrityError:
                db.rollback()
                user = db.query(User).filter(User.firebase_uid == uid, User.auth_provider == "firebase").first()
                if user is None:
                    raise HTTPException(409, "Account already exists for this email.")
    else:
        raise auth_failure()
    if user is None:
        raise auth_failure()
    return user


@router.post("/register", status_code=201)
async def register(req: RegisterRequest, request: Request, db: Session = Depends(get_db)):
    auth_limiter.check("register:" + client_key(request), 5, 3600)
    if len(req.password) < 8 or not re.search(r"[A-Za-z]", req.password) or not re.search(r"\d", req.password):
        raise HTTPException(400, "Password must be at least 8 characters with letters and numbers.")
    if db.query(User).filter(func.lower(User.email) == req.email).first():
        raise HTTPException(409, "Email already registered")
    hashed = await run_in_threadpool(hash_password, req.password)
    user = User(email=req.email, hashed_password=hashed, first_name=req.firstName, last_name=req.lastName)
    db.add(user)
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(409, "Email already registered")
    return {"access_token": create_access_token({"sub": user.id}), "token_type": "bearer", "user": user_payload(user)}


@router.post("/login")
async def login(req: LoginRequest, request: Request, db: Session = Depends(get_db)):
    auth_limiter.check("login-ip:" + client_key(request), 15, 60)
    auth_limiter.check("login-email:" + req.email, 8, 600)
    user = db.query(User).filter(func.lower(User.email) == req.email, User.auth_provider == "local").first()
    valid = await run_in_threadpool(verify_password, req.password, user.hashed_password if user else _DUMMY_HASH)
    if user is None or not valid:
        raise HTTPException(401, "Invalid credentials")
    if user.hashed_password.startswith(("$2a$", "$2b$", "$2y$")):
        user.hashed_password = await run_in_threadpool(hash_password, req.password)
        db.commit()
    return {"access_token": create_access_token({"sub": user.id}), "token_type": "bearer", "user": user_payload(user)}


@router.put("/update-profile")
def update_profile(req: UpdateProfileRequest, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    user.first_name = req.firstName
    user.last_name = req.lastName
    db.commit()
    return user_payload(user)


@router.get("/me")
def get_me(user: User = Depends(get_current_user)):
    return user_payload(user)


@router.delete("/me", status_code=204)
def delete_account(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    # External Firebase account remains under the user's control. Delete this app's
    # history, resumes and quota records; cleanup legacy raw upload files first.
    for resume in user.resumes:
        remove_legacy_upload(resume.file_path)
    db.query(AIUsage).filter(AIUsage.user_id == user.id).delete()
    db.delete(user)
    db.commit()
    return Response(status_code=204)

# PrepMate AI

Adaptive AI-powered interview preparation platform combining a React/TypeScript frontend and a FastAPI/SQLAlchemy backend. Simulates technical and HR interviews with resume parsing, follow-up questioning, voice hooks, and performance analytics.

## Features

- **Multi-Provider AI Fallback** — Automatic failover chain: Gemini 2.5 Flash, Groq Llama-3.3-70B, OpenRouter Gemini, and Cerebras Llama-3.1
- **Dynamic Follow-up Questioning** — Adapts difficulty and follow-ups based on prior answers
- **Resume Parsing & Audit** — Extracts text and skills from PDF/DOCX uploads (`pypdf`, `python-docx`)
- **Voice Integration** — Text-to-speech and speech-to-text hooks (`useVoice`, `useSpeechToText`)
- **Company-Specific Prep & Analytics** — Role/company setup, feedback reports, and progress dashboards
- **Hybrid Auth** — Firebase Auth + JWT session handling

## Project Structure

```text
frontend/
  src/
    api/          # Typed Axios client
    components/   # Shared UI components (Pebble design system, Lottie identity)
    hooks/        # Voice and speech-to-text hooks
    layouts/      # App, Auth, and Interview layouts
    pages/        # Dashboard, MockInterview, ResumeUpload, Analytics, CompanyPrep, Feedback
    store/        # Zustand state stores
    styles/       # Tailwind CSS and typography tokens
backend/
  app/
    api/          # Interview session routes
    auth/         # JWT and Firebase authentication routes
    analytics/    # Performance analytics routes
    core/         # App configuration
    db/           # SQLAlchemy database setup
    models/       # ORM models
    resume/       # Resume upload and parsing routes
    services/     # Multi-provider AI fallback service
```

## Setup

### Backend

```bash
cd backend
cp .env.example .env
python3 -m venv .venv && source .venv/bin/activate
pip install -r requirements.txt
uvicorn app.main:app --reload
```

Provide your own `firebase-service-account.json` locally if using Firebase Admin features (gitignored).

### Frontend

```bash
cd frontend
cp .env.example .env
npm install
npm run dev
```

## Tech Stack

- **Frontend:** React, TypeScript, Vite, Tailwind CSS, Zustand, Framer Motion, GSAP, Recharts, Lottie
- **Backend:** Python, FastAPI, SQLAlchemy, PostgreSQL/SQLite, `httpx`, `pypdf`, `python-docx`
- **AI Providers:** Gemini 2.5 Flash, Groq Llama-3.3-70B, OpenRouter, Cerebras
- **Deployment:** Vercel (`frontend/vercel.json`, `vercel.json`) and Render (`backend/render.yaml`)

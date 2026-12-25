from statistics import mean
from fastapi import APIRouter, Depends, Query
from sqlalchemy import func
from sqlalchemy.orm import Session
from app.db.database import get_db
from app.models.models import User, InterviewSession, Question, Answer
from app.auth.routes import get_current_user

router = APIRouter()


def completed(db, user_id):
    return db.query(InterviewSession).filter(
        InterviewSession.user_id == user_id, InterviewSession.status == "completed", InterviewSession.score.is_not(None))


@router.get("/readiness")
def get_readiness(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    base = completed(db, user.id)
    sessions = base.order_by(InterviewSession.created_at.desc(), InterviewSession.id.desc()).limit(10).all()
    count, avg_score, avg_duration = base.with_entities(
        func.count(InterviewSession.id), func.avg(InterviewSession.score), func.avg(InterviewSession.duration)).one()
    recent, older = sessions[:5], sessions[5:]
    trend = round(mean(s.score for s in recent) - mean(s.score for s in older)) if older else 0
    duration = round(avg_duration or 0)
    return {"readinessScore": round(avg_score or 0), "trend": trend, "trendAvailable": bool(older),
            "criticalGaps": sum(s.score < 60 for s in sessions), "avgResolutionTime": f"{duration // 60}m {duration % 60}s",
            "avgDurationSeconds": duration, "completedCount": count}


@router.get("/weaknesses")
def get_weaknesses(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    groups = (db.query(Question.category, func.avg(Answer.score), func.count(Answer.id))
              .join(Answer, Answer.question_id == Question.id)
              .join(InterviewSession, Question.session_id == InterviewSession.id)
              .filter(InterviewSession.user_id == user.id, InterviewSession.status == "completed",
                      Answer.score.is_not(None), Answer.confidence != "skipped")
              .group_by(Question.category).all())
    topics = [{"name": cat, "description": f"Average answer score: {round(avg)}% across {count} answers.",
               "severity": 3 if avg < 60 else (2 if avg < 70 else 1)}
              for cat, avg, count in groups if avg < 75]
    topics.sort(key=lambda item: (-item["severity"], item["name"]))
    return {"topics": topics[:3], "hasData": bool(groups)}


@router.get("/history")
def get_history(skip: int = Query(0, ge=0), limit: int = Query(20, ge=1, le=100),
                user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    sessions = completed(db, user.id).order_by(
        InterviewSession.created_at.desc(), InterviewSession.id.desc()).offset(skip).limit(limit).all()
    return [{"id": s.id, "role": s.role, "company": s.company, "persona": s.persona,
             "score": s.score, "duration": s.duration, "createdAt": s.created_at.isoformat(),
             "status": s.status} for s in sessions]

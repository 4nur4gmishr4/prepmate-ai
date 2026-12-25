from sqlalchemy import Column, String, Integer, Float, DateTime, Text, ForeignKey, Boolean, JSON
from sqlalchemy.orm import relationship
from datetime import datetime, timezone
import uuid

from app.db.database import Base


def generate_uuid():
    return str(uuid.uuid4())


class User(Base):
    __tablename__ = "users"

    id = Column(String, primary_key=True, default=generate_uuid)
    email = Column(String, unique=True, index=True, nullable=False)
    hashed_password = Column(String, nullable=False)
    auth_provider = Column(String, nullable=False, default="local")
    firebase_uid = Column(String, nullable=True, unique=True)
    first_name = Column(String, nullable=False)
    last_name = Column(String, nullable=False)
    avatar_url = Column(String, nullable=True)
    created_at = Column(DateTime, default=lambda: datetime.now(timezone.utc))

    resumes = relationship("Resume", back_populates="user", cascade="all, delete-orphan")
    sessions = relationship("InterviewSession", back_populates="user", cascade="all, delete-orphan")


class Resume(Base):
    __tablename__ = "resumes"

    id = Column(String, primary_key=True, default=generate_uuid)
    user_id = Column(String, ForeignKey("users.id"), index=True, nullable=False)
    file_name = Column(String, nullable=False)
    file_path = Column(String, nullable=False)
    file_size = Column(Integer, nullable=False)
    skills = Column(JSON, default=list)
    experience = Column(JSON, default=list)
    parsed_text = Column(Text, nullable=True)
    analysis = Column(JSON, nullable=True)
    uploaded_at = Column(DateTime, default=lambda: datetime.now(timezone.utc))

    user = relationship("User", back_populates="resumes")


class InterviewSession(Base):
    __tablename__ = "interview_sessions"

    id = Column(String, primary_key=True, default=generate_uuid)
    user_id = Column(String, ForeignKey("users.id"), index=True, nullable=False)
    role = Column(String, nullable=False)
    company = Column(String, nullable=False)
    persona = Column(String, nullable=False)
    rigor_level = Column(Integer, nullable=False)
    duration = Column(Integer, default=0)
    status = Column(String, default="setup")
    score = Column(Float, nullable=True)
    created_at = Column(DateTime, default=lambda: datetime.now(timezone.utc))

    user = relationship("User", back_populates="sessions")
    questions = relationship("Question", back_populates="session", cascade="all, delete-orphan")
    feedback = relationship("FeedbackReport", back_populates="session", uselist=False, cascade="all, delete-orphan")


class Question(Base):
    __tablename__ = "questions"

    id = Column(String, primary_key=True, default=generate_uuid)
    session_id = Column(String, ForeignKey("interview_sessions.id"), index=True, nullable=False)
    category = Column(String, nullable=False)
    text = Column(Text, nullable=False)
    sub_prompt = Column(Text, nullable=True)
    time_limit = Column(Integer, default=300)
    order_num = Column(Integer, nullable=False)

    session = relationship("InterviewSession", back_populates="questions")
    answer = relationship("Answer", back_populates="question", uselist=False, cascade="all, delete-orphan")


class Answer(Base):
    __tablename__ = "answers"

    id = Column(String, primary_key=True, default=generate_uuid)
    question_id = Column(String, ForeignKey("questions.id"), nullable=False, unique=True)
    text = Column(Text, nullable=False)
    confidence = Column(String, nullable=False)
    duration = Column(Integer, nullable=False)
    score = Column(Float, nullable=True)
    feedback_text = Column(Text, nullable=True)
    strengths = Column(JSON, default=list)
    improvements = Column(JSON, default=list)
    created_at = Column(DateTime, default=lambda: datetime.now(timezone.utc))

    question = relationship("Question", back_populates="answer")


class FeedbackReport(Base):
    __tablename__ = "feedback_reports"

    id = Column(String, primary_key=True, default=generate_uuid)
    session_id = Column(String, ForeignKey("interview_sessions.id"), index=True, nullable=False, unique=True)
    overall_score = Column(Float, nullable=False)
    overall_assessment = Column(Text, nullable=False)
    strengths = Column(JSON, default=list)
    improvements = Column(JSON, default=list)
    recommended_actions = Column(JSON, default=list)
    vocal_confidence_data = Column(JSON, default=list)
    report_version = Column(Integer, nullable=False, default=1)
    created_at = Column(DateTime, default=lambda: datetime.now(timezone.utc))

    session = relationship("InterviewSession", back_populates="feedback")

class AIUsage(Base):
    __tablename__ = "ai_usage"
    user_id = Column(String, ForeignKey("users.id", ondelete="CASCADE"), primary_key=True)
    day = Column(String, primary_key=True)
    count = Column(Integer, nullable=False, default=0)


class OperationClaim(Base):
    __tablename__ = "operation_claims"
    id = Column(String, primary_key=True)
    user_id = Column(String, ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    token = Column(String, nullable=False)
    expires_at = Column(Integer, nullable=False, index=True)


class GlobalAIUsage(Base):
    __tablename__ = "global_ai_usage"
    day = Column(String, primary_key=True)
    count = Column(Integer, nullable=False, default=0)

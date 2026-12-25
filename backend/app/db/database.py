from sqlalchemy import create_engine, event, inspect, text
from sqlalchemy.orm import declarative_base, sessionmaker
from sqlalchemy.pool import StaticPool
from app.core.config import settings

db_url = settings.DATABASE_URL
if db_url.startswith("postgres://"):
    db_url = db_url.replace("postgres://", "postgresql://", 1)

engine = create_engine(
    db_url,
    connect_args={"check_same_thread": False} if db_url.startswith("sqlite") else {},
    pool_pre_ping=True,
    pool_recycle=3600,
    **({"poolclass": StaticPool} if db_url in {"sqlite://", "sqlite:///:memory:"} else {}),
)
if db_url.startswith("sqlite"):
    @event.listens_for(engine, "connect")
    def enable_sqlite_fk(conn, record):
        conn.execute("PRAGMA foreign_keys=ON")
        conn.execute("PRAGMA busy_timeout=5000")

SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)
Base = declarative_base()


def get_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()


def init_db(target_engine=None):
    """Non-destructive versioned migration, also safe for a clean database."""
    from app.models import models  # register models

    target_engine = target_engine or engine
    Base.metadata.create_all(bind=target_engine)
    updates = {
        "users": {
            "auth_provider": "VARCHAR NOT NULL DEFAULT 'local'",
            "firebase_uid": "VARCHAR",
        },
        "resumes": {"parsed_text": "TEXT", "analysis": "JSON"},
        "answers": {"strengths": "JSON", "improvements": "JSON"},
        "feedback_reports": {"vocal_confidence_data": "JSON"},
    }
    with target_engine.begin() as connection:
        connection.execute(text("CREATE TABLE IF NOT EXISTS schema_version (version INTEGER PRIMARY KEY)"))
        if connection.execute(text("SELECT version FROM schema_version WHERE version=2")).first():
            return
        for table, fields in updates.items():
            existing = {column["name"] for column in inspect(connection).get_columns(table)}
            for name, sql_type in fields.items():
                if name not in existing:
                    connection.execute(text(f"ALTER TABLE {table} ADD COLUMN {name} {sql_type}"))
        # Identify conflicts rather than destructively guessing which record to keep.
        for table, field in (
            ("answers", "question_id"), ("feedback_reports", "session_id"),
            ("users", "firebase_uid"),
        ):
            if connection.execute(text(
                f"SELECT {field} FROM {table} WHERE {field} IS NOT NULL "
                f"GROUP BY {field} HAVING COUNT(*) > 1"
            )).first():
                raise RuntimeError(f"Migration needs manual duplicate resolution: {table}.{field}")
            connection.execute(text(f"CREATE UNIQUE INDEX IF NOT EXISTS uq_{table}_{field} ON {table} ({field})"))
        if connection.execute(text("SELECT lower(email) FROM users GROUP BY lower(email) HAVING COUNT(*) > 1")).first():
            raise RuntimeError("Migration needs manual duplicate resolution: users.email")
        connection.execute(text("CREATE UNIQUE INDEX IF NOT EXISTS uq_users_normalized_email ON users (lower(email))"))
        # Do not automatically merge legacy Firebase and local accounts.
        if not connection.execute(text("SELECT version FROM schema_version WHERE version=1")).first():
            connection.execute(text("INSERT INTO schema_version (version) VALUES (1)"))
        if "report_version" not in {column["name"] for column in inspect(connection).get_columns("feedback_reports")}:
            connection.execute(text("ALTER TABLE feedback_reports ADD COLUMN report_version INTEGER NOT NULL DEFAULT 0"))
        connection.execute(text("INSERT INTO schema_version (version) VALUES (2)"))

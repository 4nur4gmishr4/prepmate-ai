"""Run Roundcraft's non-destructive database migration explicitly."""
from app.db.database import init_db

if __name__ == "__main__":
    init_db()
    print("Roundcraft schema ready.")

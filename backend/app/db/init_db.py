from app.db.base import Base
from sqlalchemy import text

from app.db.session import engine
from app import models  # noqa: F401  (registers every table on Base.metadata)


def create_tables() -> None:
    """Create the missing tables. Existing tables are left untouched."""
    Base.metadata.create_all(bind=engine)
    # Idempotent migration for databases created before course groups existed.
    if engine.dialect.name == "postgresql":
        with engine.begin() as connection:
            connection.execute(text(
                "ALTER TABLE courses ADD COLUMN IF NOT EXISTS group_name VARCHAR(120)"
            ))


if __name__ == "__main__":
    create_tables()
    print("Tables créées.")

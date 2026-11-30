from app.db.base import Base
from app.db.session import engine
from app import models  # noqa: F401  (registers every table on Base.metadata)


def create_tables() -> None:
    """Create the missing tables. Existing tables are left untouched."""
    Base.metadata.create_all(bind=engine)


if __name__ == "__main__":
    create_tables()
    print("Tables créées.")

import os
import re

from sqlalchemy.engine import make_url

# By default the tests run on an in-memory SQLite database: no PostgreSQL needed.
# Set TEST_DATABASE_URL to run them on an empty PostgreSQL database instead (its tables are dropped).
# This must be set before the app is imported.
test_database_url = os.environ.get("TEST_DATABASE_URL")
if test_database_url:
    database_name = make_url(test_database_url).database or ""
    if not re.search(r"(^|[-_])test($|[-_])", database_name.lower()):
        raise RuntimeError(
            "TEST_DATABASE_URL doit pointer vers une base dédiée dont le nom contient 'test'; "
            "les fixtures suppriment et recréent les tables entre les tests."
        )
os.environ["DATABASE_URL"] = test_database_url or "sqlite://"
os.environ["JWT_SECRET_KEY"] = "test-secret-key-only-for-pytest-0123456789"
os.environ["APP_TESTING"] = "true"

import pytest
from fastapi.testclient import TestClient

from app.core.security import create_access_token, hash_password
from app.db.base import Base
from app.db.session import SessionLocal, engine
from app.main import app
from app.models import Role, User


@pytest.fixture(autouse=True)
def reset_database():
    """Give each test an empty database."""
    Base.metadata.create_all(bind=engine)
    yield
    Base.metadata.drop_all(bind=engine)


@pytest.fixture
def db():
    session = SessionLocal()
    try:
        yield session
    finally:
        session.close()


@pytest.fixture
def client():
    with TestClient(app) as test_client:
        yield test_client


@pytest.fixture
def create_user(db):
    """Factory: `create_user("prof@demo.fr", Role.enseignant)` saves a user and returns it."""

    def _create_user(email: str, role: Role, password: str = "secret123", name: str | None = None) -> User:
        user = User(name=name or email.split("@")[0], email=email, hashed_password=hash_password(password), role=role)
        db.add(user)
        db.commit()
        db.refresh(user)
        return user

    return _create_user


def auth_headers(user: User) -> dict[str, str]:
    """Headers of a request sent by `user`."""
    return {"Authorization": f"Bearer {create_access_token(user.id)}"}

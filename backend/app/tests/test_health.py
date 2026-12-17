import asyncio
from contextlib import contextmanager

import pytest

import app.main as main_module
from app.core.config import APP_VERSION
from app.db.session import get_db
from app.main import app


def test_health_returns_ok(client):
    response = client.get("/health")

    assert response.status_code == 200
    assert response.json() == {"status": "ok", "version": APP_VERSION}


def test_health_returns_service_unavailable_when_database_fails(client, monkeypatch):
    class UnavailableDatabase:
        def execute(self, _statement):
            raise RuntimeError("database unavailable")

    def failing_database():
        yield UnavailableDatabase()

    monkeypatch.setitem(app.dependency_overrides, get_db, failing_database)

    response = client.get("/health")

    assert response.status_code == 503
    assert response.json() == {"detail": "Base de données indisponible"}


def test_cors_allows_frontend_origin(client):
    response = client.options(
        "/health",
        headers={"Origin": "http://localhost:5173", "Access-Control-Request-Method": "GET"},
    )

    assert response.headers["access-control-allow-origin"] == "http://localhost:5173"


def test_pytest_enables_application_test_mode():
    assert main_module.settings.app_testing is True


def test_testing_lifespan_skips_postgresql_seed(monkeypatch):
    monkeypatch.setattr(main_module.settings, "app_testing", True)
    monkeypatch.setattr(main_module.settings, "database_url", "postgresql+psycopg://test")
    monkeypatch.setattr(main_module, "create_tables", lambda: None)
    monkeypatch.setattr(main_module, "SessionLocal", lambda: pytest.fail("SessionLocal ne doit pas être appelée"))

    async def run_lifespan():
        async with main_module.lifespan(app):
            pass

    asyncio.run(run_lifespan())


def test_production_lifespan_keeps_postgresql_seed(monkeypatch):
    from app import seed as seed_module

    calls = []

    @contextmanager
    def fake_session():
        yield object()

    monkeypatch.setattr(main_module.settings, "app_testing", False)
    monkeypatch.setattr(main_module.settings, "database_url", "postgresql+psycopg://production")
    monkeypatch.setattr(main_module.settings, "seed_password", "test-password")
    monkeypatch.setattr(main_module, "create_tables", lambda: None)
    monkeypatch.setattr(main_module, "SessionLocal", fake_session)
    monkeypatch.setattr(seed_module, "seed", lambda db, password: calls.append((db, password)))

    async def run_lifespan():
        async with main_module.lifespan(app):
            pass

    asyncio.run(run_lifespan())
    assert len(calls) == 1
    assert calls[0][1] == "test-password"

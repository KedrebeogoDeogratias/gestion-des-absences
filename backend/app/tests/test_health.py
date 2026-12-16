from app.db.session import get_db
from app.main import app


def test_health_returns_ok(client):
    response = client.get("/health")

    assert response.status_code == 200
    assert response.json() == {"status": "ok"}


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

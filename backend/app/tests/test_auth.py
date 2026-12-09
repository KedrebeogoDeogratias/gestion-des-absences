from datetime import datetime, timedelta, timezone

import jwt
from fastapi import Depends, FastAPI
from fastapi.testclient import TestClient

from app.core.config import settings
from app.core.deps import require_roles
from app.core.security import hash_password, verify_password
from app.models import Role, User
from app.tests.conftest import auth_headers


def test_password_is_hashed_with_bcrypt():
    hashed = hash_password("secret123")

    assert hashed != "secret123"
    assert hashed.startswith("$2b$")
    assert verify_password("secret123", hashed)
    assert not verify_password("mauvais", hashed)


def test_login_with_good_credentials(client, create_user):
    create_user("prof@demo.fr", Role.enseignant, password="secret123", name="Sophie Bernard")

    response = client.post("/login", json={"email": "prof@demo.fr", "password": "secret123"})

    assert response.status_code == 200
    body = response.json()
    assert body["token_type"] == "bearer"
    assert body["access_token"]
    assert body["user"] == {"id": 1, "name": "Sophie Bernard", "email": "prof@demo.fr", "role": "enseignant"}


def test_login_ignores_email_case(client, create_user):
    create_user("prof@demo.fr", Role.enseignant)

    response = client.post("/login", json={"email": "Prof@Demo.fr", "password": "secret123"})

    assert response.status_code == 200


def test_login_with_wrong_password(client, create_user):
    create_user("prof@demo.fr", Role.enseignant, password="secret123")

    response = client.post("/login", json={"email": "prof@demo.fr", "password": "mauvais"})

    assert response.status_code == 401
    assert response.json() == {"detail": "Email ou mot de passe incorrect"}


def test_login_with_unknown_email(client):
    response = client.post("/login", json={"email": "personne@demo.fr", "password": "secret123"})

    assert response.status_code == 401


def test_login_with_missing_field(client):
    response = client.post("/login", json={"email": "prof@demo.fr"})

    assert response.status_code == 422


def test_token_from_login_opens_me(client, create_user):
    create_user("etu@demo.fr", Role.etudiant)
    token = client.post("/login", json={"email": "etu@demo.fr", "password": "secret123"}).json()["access_token"]

    response = client.get("/me", headers={"Authorization": f"Bearer {token}"})

    assert response.status_code == 200
    assert response.json()["email"] == "etu@demo.fr"
    assert "password" not in response.text
    assert "hashed_password" not in response.json()


def test_me_without_token(client):
    response = client.get("/me")

    assert response.status_code == 401


def test_me_with_invalid_token(client):
    response = client.get("/me", headers={"Authorization": "Bearer pas-un-vrai-token"})

    assert response.status_code == 401


def test_me_with_expired_token(client, create_user):
    user = create_user("etu@demo.fr", Role.etudiant)
    expired = jwt.encode(
        {"sub": str(user.id), "exp": datetime.now(timezone.utc) - timedelta(minutes=1)},
        settings.jwt_secret_key,
        algorithm=settings.jwt_algorithm,
    )

    response = client.get("/me", headers={"Authorization": f"Bearer {expired}"})

    assert response.status_code == 401


def test_me_with_token_signed_by_another_key(client, create_user):
    user = create_user("etu@demo.fr", Role.etudiant)
    forged = jwt.encode({"sub": str(user.id)}, "une-autre-cle-secrete-de-plus-de-32-octets", algorithm="HS256")

    response = client.get("/me", headers={"Authorization": f"Bearer {forged}"})

    assert response.status_code == 401


def test_me_after_account_deleted(client, db, create_user):
    user = create_user("etu@demo.fr", Role.etudiant)
    headers = auth_headers(user)
    db.delete(user)
    db.commit()

    response = client.get("/me", headers=headers)

    assert response.status_code == 401


def make_role_test_client() -> TestClient:
    """A tiny app with one admin-only route, to test require_roles on its own."""
    role_app = FastAPI()

    @role_app.get("/admin-only")
    def admin_only(user: User = Depends(require_roles(Role.admin))):
        return {"id": user.id}

    return TestClient(role_app)


def test_require_roles_lets_allowed_role_through(create_user):
    admin = create_user("admin@demo.fr", Role.admin)

    response = make_role_test_client().get("/admin-only", headers=auth_headers(admin))

    assert response.status_code == 200


def test_require_roles_rejects_other_roles(create_user):
    student = create_user("etu@demo.fr", Role.etudiant)
    teacher = create_user("prof@demo.fr", Role.enseignant)
    role_client = make_role_test_client()

    assert role_client.get("/admin-only", headers=auth_headers(student)).status_code == 403
    assert role_client.get("/admin-only", headers=auth_headers(teacher)).status_code == 403
    assert role_client.get("/admin-only").status_code == 401

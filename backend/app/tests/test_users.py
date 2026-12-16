import datetime

import pytest

from app.models import Attendance, AttendanceStatus, Course, CourseSession, Enrollment, Role, User
from app.tests.conftest import auth_headers


@pytest.fixture
def admin(create_user):
    return create_user("admin@demo.fr", Role.admin, name="Admin Démo")


@pytest.fixture
def admin_headers(admin):
    return auth_headers(admin)


NEW_USER = {"name": "Zoé Laurent", "email": "zoe.laurent@ecole.fr", "password": "provisoire123", "role": "etudiant"}


# --- Access control ---------------------------------------------------------


@pytest.mark.parametrize(
    ("method", "url"),
    [("get", "/users"), ("post", "/users"), ("put", "/users/1"), ("delete", "/users/1")],
)
def test_users_routes_need_a_token(client, method, url):
    response = client.request(method, url, json=NEW_USER if method in ("post", "put") else None)

    assert response.status_code == 401


@pytest.mark.parametrize("role", [Role.enseignant, Role.etudiant])
def test_users_routes_are_admin_only(client, create_user, role):
    headers = auth_headers(create_user("pas.admin@demo.fr", role))

    assert client.get("/users", headers=headers).status_code == 403
    assert client.post("/users", json=NEW_USER, headers=headers).status_code == 403
    assert client.put("/users/1", json={"name": "X"}, headers=headers).status_code == 403
    assert client.delete("/users/1", headers=headers).status_code == 403


# --- GET /users --------------------------------------------------------------


def test_list_users_with_filters(client, create_user, admin_headers):
    create_user("prof@demo.fr", Role.enseignant, name="Sophie Bernard")
    create_user("ines.benali@ecole.fr", Role.etudiant, name="Inès Benali")
    create_user("hugo@ecole.fr", Role.etudiant, name="Hugo Martin")

    everyone = client.get("/users", headers=admin_headers).json()
    students = client.get("/users", params={"role": "etudiant"}, headers=admin_headers).json()
    search = client.get("/users", params={"q": "BENALI"}, headers=admin_headers).json()
    search_email = client.get("/users", params={"q": "prof@"}, headers=admin_headers).json()

    assert len(everyone) == 4
    assert [user["name"] for user in students] == ["Hugo Martin", "Inès Benali"]
    assert [user["email"] for user in search] == ["ines.benali@ecole.fr"]
    assert [user["role"] for user in search_email] == ["enseignant"]
    assert all(set(user) == {"id", "name", "email", "role"} for user in everyone)


def test_list_users_with_unknown_role(client, admin_headers):
    response = client.get("/users", params={"role": "directeur"}, headers=admin_headers)

    assert response.status_code == 422


# --- POST /users -------------------------------------------------------------


def test_create_user(client, db, admin_headers):
    response = client.post("/users", json=NEW_USER, headers=admin_headers)

    assert response.status_code == 201
    body = response.json()
    assert body == {"id": body["id"], "name": "Zoé Laurent", "email": "zoe.laurent@ecole.fr", "role": "etudiant"}
    saved = db.get(User, body["id"])
    assert saved.hashed_password.startswith("$2b$")
    assert "provisoire123" not in saved.hashed_password


def test_created_user_can_log_in(client, admin_headers):
    client.post("/users", json=NEW_USER, headers=admin_headers)

    response = client.post("/login", json={"email": NEW_USER["email"], "password": NEW_USER["password"]})

    assert response.status_code == 200


def test_create_user_with_existing_email(client, create_user, admin_headers):
    create_user("zoe.laurent@ecole.fr", Role.etudiant)

    response = client.post("/users", json={**NEW_USER, "email": "Zoe.Laurent@Ecole.fr"}, headers=admin_headers)

    assert response.status_code == 409
    assert response.json() == {"detail": "Cet email est déjà utilisé"}


@pytest.mark.parametrize(
    "changes",
    [
        {"role": "directeur"},
        {"email": "pas-un-email"},
        {"password": "court"},
        {"password": "x" * 73},
        {"name": "   "},
    ],
)
def test_create_user_with_invalid_body(client, admin_headers, changes):
    response = client.post("/users", json={**NEW_USER, **changes}, headers=admin_headers)

    assert response.status_code == 422


def test_create_user_with_missing_field(client, admin_headers):
    body = {key: value for key, value in NEW_USER.items() if key != "password"}

    response = client.post("/users", json=body, headers=admin_headers)

    assert response.status_code == 422


def test_legacy_demo_role_cannot_be_created_or_assigned(client, create_user, admin_headers):
    response = client.post(
        "/users",
        json={**NEW_USER, "role": "demo"},
        headers=admin_headers,
    )
    user = create_user("legacy@ecole.fr", Role.etudiant)
    update = client.put(f"/users/{user.id}", json={"role": "demo"}, headers=admin_headers)

    assert response.status_code == 422
    assert update.status_code == 422


# --- PUT /users/{user_id} ----------------------------------------------------


def test_update_user_changes_only_sent_fields(client, create_user, admin_headers):
    user = create_user("ines@ecole.fr", Role.etudiant, name="Inès Benali")

    response = client.put(f"/users/{user.id}", json={"name": "Inès B."}, headers=admin_headers)

    assert response.status_code == 200
    assert response.json() == {"id": user.id, "name": "Inès B.", "email": "ines@ecole.fr", "role": "etudiant"}


def test_update_user_password(client, create_user, admin_headers):
    user = create_user("ines@ecole.fr", Role.etudiant, password="ancien123")

    client.put(f"/users/{user.id}", json={"password": "nouveau123"}, headers=admin_headers)

    assert client.post("/login", json={"email": "ines@ecole.fr", "password": "ancien123"}).status_code == 401
    assert client.post("/login", json={"email": "ines@ecole.fr", "password": "nouveau123"}).status_code == 200


def test_update_user_with_email_of_another_user(client, create_user, admin_headers):
    create_user("pris@ecole.fr", Role.etudiant)
    user = create_user("ines@ecole.fr", Role.etudiant)

    response = client.put(f"/users/{user.id}", json={"email": "pris@ecole.fr"}, headers=admin_headers)

    assert response.status_code == 409


def test_update_user_keeping_own_email(client, create_user, admin_headers):
    user = create_user("ines@ecole.fr", Role.etudiant)

    response = client.put(f"/users/{user.id}", json={"email": "ines@ecole.fr"}, headers=admin_headers)

    assert response.status_code == 200


def test_update_role_of_teacher_with_courses(client, db, create_user, admin_headers):
    teacher = create_user("prof@demo.fr", Role.enseignant)
    db.add(Course(name="DevOps", teacher_id=teacher.id))
    db.commit()

    response = client.put(f"/users/{teacher.id}", json={"role": "etudiant"}, headers=admin_headers)

    assert response.status_code == 409


def test_update_unknown_user(client, admin_headers):
    response = client.put("/users/999", json={"name": "X"}, headers=admin_headers)

    assert response.status_code == 404


# --- DELETE /users/{user_id} -------------------------------------------------


def test_delete_student_also_removes_enrollments_and_attendances(client, db, create_user, admin_headers):
    teacher = create_user("prof@demo.fr", Role.enseignant)
    student = create_user("ines@ecole.fr", Role.etudiant)
    course = Course(name="DevOps", teacher_id=teacher.id)
    session = CourseSession(course=course, date=datetime.date(2026, 11, 23), start_time=datetime.time(9))
    db.add_all([course, session, Enrollment(course=course, student_id=student.id)])
    db.commit()
    db.add(Attendance(session_id=session.id, student_id=student.id, status=AttendanceStatus.absent))
    db.commit()
    student_id = student.id

    response = client.delete(f"/users/{student_id}", headers=admin_headers)

    assert response.status_code == 204
    assert response.content == b""
    db.expire_all()
    assert db.get(User, student_id) is None
    assert db.query(Enrollment).count() == 0
    assert db.query(Attendance).count() == 0


def test_delete_teacher_with_courses(client, db, create_user, admin_headers):
    teacher = create_user("prof@demo.fr", Role.enseignant)
    db.add(Course(name="DevOps", teacher_id=teacher.id))
    db.commit()

    response = client.delete(f"/users/{teacher.id}", headers=admin_headers)

    assert response.status_code == 409
    db.expire_all()
    assert db.get(User, teacher.id) is not None


def test_delete_unknown_user(client, admin_headers):
    response = client.delete("/users/999", headers=admin_headers)

    assert response.status_code == 404

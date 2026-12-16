import datetime

import pytest

from app import seed as seed_module
from app.core.security import hash_password
from app.models import Attendance, Course, CourseSession, Enrollment, Role, User
from app.seed import seed

TODAY = datetime.date(2026, 12, 1)
PASSWORD = "demo-password"


def count_rows(db):
    return {
        "users": db.query(User).count(),
        "courses": db.query(Course).count(),
        "enrollments": db.query(Enrollment).count(),
        "sessions": db.query(CourseSession).count(),
        "attendances": db.query(Attendance).count(),
    }


def test_seed_creates_demo_data(db):
    created = seed(db, PASSWORD, today=TODAY)

    assert created == {"users": 9, "courses": 3, "enrollments": 14, "sessions": 18, "attendances": 56}
    assert count_rows(db) == created
    roles = [user.role for user in db.query(User)]
    assert roles.count(Role.admin) == 1
    assert roles.count(Role.enseignant) == 2
    assert roles.count(Role.etudiant) == 6
    assert roles.count(Role.demo) == 0


def test_seed_has_past_sessions_with_attendance_and_upcoming_ones(db):
    seed(db, PASSWORD, today=TODAY)

    for session in db.query(CourseSession):
        if session.date < TODAY:
            assert session.attendances, "a past session should have its attendance"
        else:
            assert not session.attendances, "an upcoming session should still need its attendance"
    assert db.query(CourseSession).filter(CourseSession.date >= TODAY).count() == 6


def test_seed_twice_adds_nothing(db):
    seed(db, PASSWORD, today=TODAY)
    before = count_rows(db)

    created = seed(db, PASSWORD, today=TODAY + datetime.timedelta(days=10))

    assert created == {"users": 0, "courses": 0, "enrollments": 0, "sessions": 0, "attendances": 0}
    assert count_rows(db) == before


def test_seed_keeps_existing_account(db, client):
    db.add(User(name="Mon admin", email="admin@demo.fr", hashed_password=hash_password("ancien123"), role=Role.admin))
    db.commit()

    created = seed(db, PASSWORD, today=TODAY)

    assert created["users"] == 8
    assert client.post("/login", json={"email": "admin@demo.fr", "password": "ancien123"}).status_code == 200
    assert client.post("/login", json={"email": "admin@demo.fr", "password": PASSWORD}).status_code == 401


def test_demo_accounts_can_use_the_api(db, client):
    seed(db, PASSWORD, today=TODAY)

    def login(email):
        response = client.post("/login", json={"email": email, "password": PASSWORD})
        assert response.status_code == 200
        return {"Authorization": f"Bearer {response.json()['access_token']}"}

    admin, teacher, student = login("admin@demo.fr"), login("prof@demo.fr"), login("etudiant@demo.fr")

    assert len(client.get("/courses", headers=admin).json()) == 3
    assert sorted(course["name"] for course in client.get("/courses", headers=teacher).json()) == sorted(
        ["DevOps", "Bases de données"]
    )
    report = client.get("/me/absences", headers=student).json()
    assert report["summary"] == {"sessions": 12, "absences": 3, "retards": 3, "presence_rate": 75}
    assert len(report["by_course"]) == 3


def test_legacy_demo_account_cannot_log_in(db, client):
    seed(db, PASSWORD, today=TODAY)

    login = client.post("/login", json={"email": "demo@demo.fr", "password": PASSWORD})
    assert login.status_code == 401


@pytest.mark.parametrize("password", [None, "", "court"])
def test_main_refuses_missing_or_short_password(monkeypatch, password):
    monkeypatch.setattr(seed_module.settings, "seed_password", password)

    with pytest.raises(SystemExit):
        seed_module.main()

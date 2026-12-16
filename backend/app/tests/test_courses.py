import datetime

import pytest

from app.models import Attendance, AttendanceStatus, Course, CourseSession, Enrollment, Role
from app.tests.conftest import auth_headers


@pytest.fixture
def people(create_user):
    """An admin, two teachers and two students."""
    return {
        "admin": create_user("admin@demo.fr", Role.admin, name="Admin Démo"),
        "sophie": create_user("prof@demo.fr", Role.enseignant, name="Sophie Bernard"),
        "claire": create_user("claire@demo.fr", Role.enseignant, name="Claire Rousseau"),
        "ines": create_user("ines@ecole.fr", Role.etudiant, name="Inès Benali"),
        "hugo": create_user("hugo@ecole.fr", Role.etudiant, name="Hugo Martin"),
    }


@pytest.fixture
def courses(db, people):
    """DevOps (Sophie, 2 students, 2 sessions) and Développement web (Claire, 1 student, no session)."""
    devops = Course(name="DevOps", teacher_id=people["sophie"].id)
    web = Course(name="Développement web", teacher_id=people["claire"].id)
    db.add_all([devops, web])
    db.commit()
    db.add_all(
        [
            Enrollment(course_id=devops.id, student_id=people["ines"].id),
            Enrollment(course_id=devops.id, student_id=people["hugo"].id),
            Enrollment(course_id=web.id, student_id=people["hugo"].id),
            CourseSession(course_id=devops.id, date=datetime.date(2026, 11, 23), start_time=datetime.time(9)),
            CourseSession(course_id=devops.id, date=datetime.date(2026, 11, 26), start_time=datetime.time(9)),
        ]
    )
    db.commit()
    return {"devops": devops, "web": web}


def names(response):
    """Course names, sorted here because the database collation decides the order of accented names."""
    return sorted(course["name"] for course in response.json())


# --- GET /courses ------------------------------------------------------------


def test_list_courses_needs_a_token(client):
    assert client.get("/courses").status_code == 401


def test_legacy_demo_role_cannot_list_courses(client, create_user):
    user = create_user("legacy-demo@demo.fr", Role.demo)

    assert client.get("/courses", headers=auth_headers(user)).status_code == 403


def test_admin_sees_every_course_with_counts(client, people, courses):
    response = client.get("/courses", headers=auth_headers(people["admin"]))

    assert response.status_code == 200
    assert sorted(response.json(), key=lambda course: course["id"]) == [
        {
            "id": courses["devops"].id,
            "name": "DevOps",
            "teacher": {"id": people["sophie"].id, "name": "Sophie Bernard"},
            "student_count": 2,
            "session_count": 2,
        },
        {
            "id": courses["web"].id,
            "name": "Développement web",
            "teacher": {"id": people["claire"].id, "name": "Claire Rousseau"},
            "student_count": 1,
            "session_count": 0,
        },
    ]


def test_teacher_sees_only_own_courses(client, people, courses):
    response = client.get("/courses", headers=auth_headers(people["sophie"]))

    assert names(response) == ["DevOps"]


def test_student_sees_only_enrolled_courses(client, people, courses):
    assert names(client.get("/courses", headers=auth_headers(people["ines"]))) == ["DevOps"]
    assert names(client.get("/courses", headers=auth_headers(people["hugo"]))) == sorted(["DevOps", "Développement web"])


def test_search_courses_by_course_or_teacher_name(client, people, courses):
    headers = auth_headers(people["admin"])

    assert names(client.get("/courses", params={"q": "devo"}, headers=headers)) == ["DevOps"]
    assert names(client.get("/courses", params={"q": "ROUSSEAU"}, headers=headers)) == ["Développement web"]
    assert names(client.get("/courses", params={"q": "chimie"}, headers=headers)) == []


# --- GET /courses/{course_id} ------------------------------------------------


def test_get_course_for_linked_users(client, people, courses):
    url = f"/courses/{courses['devops'].id}"

    for person in ("admin", "sophie", "ines"):
        response = client.get(url, headers=auth_headers(people[person]))
        assert response.status_code == 200
        assert response.json()["student_count"] == 2


def test_get_course_for_unlinked_users(client, people, courses):
    url = f"/courses/{courses['web'].id}"

    assert client.get(url, headers=auth_headers(people["sophie"])).status_code == 403
    assert client.get(url, headers=auth_headers(people["ines"])).status_code == 403


def test_get_unknown_course(client, people):
    response = client.get("/courses/999", headers=auth_headers(people["admin"]))

    assert response.status_code == 404


# --- POST /courses -----------------------------------------------------------


def test_create_course(client, people):
    response = client.post(
        "/courses",
        json={"name": "Algorithmique", "teacher_id": people["sophie"].id},
        headers=auth_headers(people["admin"]),
    )

    assert response.status_code == 201
    body = response.json()
    assert body == {
        "id": body["id"],
        "name": "Algorithmique",
        "teacher": {"id": people["sophie"].id, "name": "Sophie Bernard"},
        "student_count": 0,
        "session_count": 0,
    }


def test_course_group_can_be_created_updated_and_cleared(client, db, people):
    headers = auth_headers(people["admin"])
    created = client.post(
        "/courses",
        json={"name": "DevOps", "group_name": "M1-A", "teacher_id": people["sophie"].id},
        headers=headers,
    )

    assert created.status_code == 201
    course_id = created.json()["id"]
    assert created.json()["group_name"] == "M1-A"
    assert client.put(f"/courses/{course_id}", json={"group_name": "M1-B"}, headers=headers).json()["group_name"] == "M1-B"
    db.expire_all()
    assert db.get(Course, course_id).group_name == "M1-B"
    cleared = client.put(f"/courses/{course_id}", json={"group_name": None}, headers=headers)
    assert cleared.status_code == 200
    assert "group_name" not in cleared.json()


@pytest.mark.parametrize("role", ["sophie", "ines"])
def test_only_admin_creates_courses(client, people, role):
    response = client.post(
        "/courses",
        json={"name": "Algorithmique", "teacher_id": people["sophie"].id},
        headers=auth_headers(people[role]),
    )

    assert response.status_code == 403


def test_create_course_with_unknown_teacher(client, people):
    response = client.post(
        "/courses", json={"name": "Algorithmique", "teacher_id": 999}, headers=auth_headers(people["admin"])
    )

    assert response.status_code == 404


def test_create_course_with_a_student_as_teacher(client, people):
    response = client.post(
        "/courses",
        json={"name": "Algorithmique", "teacher_id": people["ines"].id},
        headers=auth_headers(people["admin"]),
    )

    assert response.status_code == 422


@pytest.mark.parametrize("body", [{"name": "Algorithmique"}, {"name": "  ", "teacher_id": 2}, {"teacher_id": 2}])
def test_create_course_with_invalid_body(client, people, body):
    response = client.post("/courses", json=body, headers=auth_headers(people["admin"]))

    assert response.status_code == 422


# --- PUT /courses/{course_id} ------------------------------------------------


def test_update_course_name_and_teacher(client, people, courses):
    headers = auth_headers(people["admin"])
    url = f"/courses/{courses['devops'].id}"

    renamed = client.put(url, json={"name": "DevOps avancé"}, headers=headers)
    moved = client.put(url, json={"teacher_id": people["claire"].id}, headers=headers)

    assert renamed.status_code == 200
    assert renamed.json()["name"] == "DevOps avancé"
    assert renamed.json()["teacher"]["name"] == "Sophie Bernard"
    assert moved.json()["teacher"] == {"id": people["claire"].id, "name": "Claire Rousseau"}
    assert moved.json()["student_count"] == 2


def test_update_course_errors(client, people, courses):
    headers = auth_headers(people["admin"])
    url = f"/courses/{courses['devops'].id}"

    assert client.put("/courses/999", json={"name": "X"}, headers=headers).status_code == 404
    assert client.put(url, json={"teacher_id": 999}, headers=headers).status_code == 404
    assert client.put(url, json={"teacher_id": people["ines"].id}, headers=headers).status_code == 422
    assert client.put(url, json={"name": "X"}, headers=auth_headers(people["sophie"])).status_code == 403


# --- DELETE /courses/{course_id} ---------------------------------------------


def test_delete_course_removes_sessions_enrollments_and_attendances(client, db, people, courses):
    devops_id = courses["devops"].id
    session = db.query(CourseSession).filter_by(course_id=devops_id).first()
    db.add(Attendance(session_id=session.id, student_id=people["ines"].id, status=AttendanceStatus.absent))
    db.commit()

    response = client.delete(f"/courses/{devops_id}", headers=auth_headers(people["admin"]))

    assert response.status_code == 204
    assert response.content == b""
    db.expire_all()
    assert db.get(Course, devops_id) is None
    assert db.query(CourseSession).count() == 0
    assert db.query(Attendance).count() == 0
    assert db.query(Enrollment).count() == 1  # Hugo stays enrolled in Développement web


def test_delete_course_errors(client, people, courses):
    assert client.delete("/courses/999", headers=auth_headers(people["admin"])).status_code == 404
    url = f"/courses/{courses['devops'].id}"
    assert client.delete(url, headers=auth_headers(people["sophie"])).status_code == 403

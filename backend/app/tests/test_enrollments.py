import datetime

import pytest

from app.models import Attendance, AttendanceStatus, Course, CourseSession, Enrollment, Role
from app.tests.conftest import auth_headers


@pytest.fixture
def people(create_user):
    return {
        "admin": create_user("admin@demo.fr", Role.admin, name="Admin Démo"),
        "sophie": create_user("prof@demo.fr", Role.enseignant, name="Sophie Bernard"),
        "claire": create_user("claire@demo.fr", Role.enseignant, name="Claire Rousseau"),
        "ines": create_user("ines@ecole.fr", Role.etudiant, name="Inès Benali"),
        "hugo": create_user("hugo@ecole.fr", Role.etudiant, name="Hugo Martin"),
    }


@pytest.fixture
def devops(db, people):
    """DevOps, taught by Sophie, with Inès enrolled."""
    course = Course(name="DevOps", teacher_id=people["sophie"].id)
    db.add(course)
    db.commit()
    db.add(Enrollment(course_id=course.id, student_id=people["ines"].id))
    db.commit()
    return course


def students_url(course):
    return f"/courses/{course.id}/students"


# --- GET /courses/{course_id}/students ---------------------------------------


def test_admin_and_course_teacher_list_students(client, people, devops):
    for person in ("admin", "sophie"):
        response = client.get(students_url(devops), headers=auth_headers(people[person]))

        assert response.status_code == 200
        assert response.json() == [
            {"id": people["ines"].id, "name": "Inès Benali", "email": "ines@ecole.fr", "role": "etudiant"}
        ]


def test_other_teacher_and_students_cannot_list_students(client, people, devops):
    assert client.get(students_url(devops), headers=auth_headers(people["claire"])).status_code == 403
    assert client.get(students_url(devops), headers=auth_headers(people["ines"])).status_code == 403
    assert client.get(students_url(devops)).status_code == 401


def test_list_students_of_unknown_course(client, people):
    response = client.get("/courses/999/students", headers=auth_headers(people["admin"]))

    assert response.status_code == 404


# --- POST /courses/{course_id}/students --------------------------------------


def test_enroll_student(client, people, devops):
    headers = auth_headers(people["admin"])

    response = client.post(students_url(devops), json={"student_id": people["hugo"].id}, headers=headers)

    assert response.status_code == 201
    assert response.json() == {"course_id": devops.id, "student_id": people["hugo"].id}
    listed = client.get(students_url(devops), headers=headers).json()
    assert sorted(student["name"] for student in listed) == ["Hugo Martin", "Inès Benali"]
    course = client.get(f"/courses/{devops.id}", headers=headers).json()
    assert course["student_count"] == 2


def test_enroll_student_twice(client, people, devops):
    response = client.post(
        students_url(devops), json={"student_id": people["ines"].id}, headers=auth_headers(people["admin"])
    )

    assert response.status_code == 409


@pytest.mark.parametrize("person", ["sophie", "admin"])
def test_enroll_a_non_student(client, people, devops, person):
    response = client.post(
        students_url(devops), json={"student_id": people[person].id}, headers=auth_headers(people["admin"])
    )

    assert response.status_code == 422


def test_enroll_errors(client, people, devops):
    headers = auth_headers(people["admin"])

    assert client.post(students_url(devops), json={"student_id": 999}, headers=headers).status_code == 404
    assert client.post("/courses/999/students", json={"student_id": people["hugo"].id}, headers=headers).status_code == 404
    assert client.post(students_url(devops), json={}, headers=headers).status_code == 422


@pytest.mark.parametrize("person", ["sophie", "hugo"])
def test_only_admin_enrolls(client, people, devops, person):
    response = client.post(
        students_url(devops), json={"student_id": people["hugo"].id}, headers=auth_headers(people[person])
    )

    assert response.status_code == 403


# --- DELETE /courses/{course_id}/students/{student_id} -----------------------


def test_unenroll_student_keeps_past_attendances(client, db, people, devops):
    session = CourseSession(course_id=devops.id, date=datetime.date(2026, 11, 23), start_time=datetime.time(9))
    db.add(session)
    db.commit()
    db.add(Attendance(session_id=session.id, student_id=people["ines"].id, status=AttendanceStatus.absent))
    db.commit()

    response = client.delete(f"{students_url(devops)}/{people['ines'].id}", headers=auth_headers(people["admin"]))

    assert response.status_code == 204
    assert response.content == b""
    db.expire_all()
    assert db.query(Enrollment).count() == 0
    assert db.query(Attendance).count() == 1


def test_unenroll_errors(client, people, devops):
    headers = auth_headers(people["admin"])

    assert client.delete(f"{students_url(devops)}/{people['hugo'].id}", headers=headers).status_code == 404
    assert client.delete(f"/courses/999/students/{people['ines'].id}", headers=headers).status_code == 404
    url = f"{students_url(devops)}/{people['ines'].id}"
    assert client.delete(url, headers=auth_headers(people["sophie"])).status_code == 403


def test_reenroll_after_unenroll(client, people, devops):
    headers = auth_headers(people["admin"])
    client.delete(f"{students_url(devops)}/{people['ines'].id}", headers=headers)

    response = client.post(students_url(devops), json={"student_id": people["ines"].id}, headers=headers)

    assert response.status_code == 201

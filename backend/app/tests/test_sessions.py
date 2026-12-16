import datetime

import pytest

from app.models import Attendance, AttendanceStatus, Course, CourseSession, Enrollment, Role
from app.core.time import today_in_application_timezone
from app.tests.conftest import auth_headers

TODAY = today_in_application_timezone()
YESTERDAY = TODAY - datetime.timedelta(days=1)
TOMORROW = TODAY + datetime.timedelta(days=1)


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
def data(db, people):
    """DevOps (Sophie, 2 students): a past session with an attendance and a session tomorrow.
    Développement web (Claire, no student): a session today."""
    devops = Course(name="DevOps", teacher_id=people["sophie"].id)
    web = Course(name="Développement web", teacher_id=people["claire"].id)
    db.add_all([devops, web])
    db.commit()
    past = CourseSession(
        course_id=devops.id, date=YESTERDAY, start_time=datetime.time(9), end_time=datetime.time(12)
    )
    upcoming = CourseSession(course_id=devops.id, date=TOMORROW, start_time=datetime.time(14))
    web_today = CourseSession(course_id=web.id, date=TODAY, start_time=datetime.time(10))
    db.add_all(
        [
            past,
            upcoming,
            web_today,
            Enrollment(course_id=devops.id, student_id=people["ines"].id),
            Enrollment(course_id=devops.id, student_id=people["hugo"].id),
        ]
    )
    db.commit()
    db.add_all(
        [
            Attendance(session_id=past.id, student_id=people["ines"].id, status=AttendanceStatus.present),
            Attendance(session_id=past.id, student_id=people["hugo"].id, status=AttendanceStatus.retard),
        ]
    )
    db.commit()
    return {"devops": devops, "web": web, "past": past, "upcoming": upcoming, "web_today": web_today}


def ids(response):
    return [session["id"] for session in response.json()]


# --- GET /sessions -----------------------------------------------------------


def test_session_object_matches_the_doc(client, people, data):
    response = client.get(f"/sessions/{data['past'].id}", headers=auth_headers(people["admin"]))

    assert response.status_code == 200
    assert response.json() == {
        "id": data["past"].id,
        "course": {"id": data["devops"].id, "name": "DevOps"},
        "date": YESTERDAY.isoformat(),
        "start_time": "09:00",
        "end_time": "12:00",
        "student_count": 2,
        "attendance_done": True,
        "counts": {"present": 1, "absent": 0, "retard": 1},
    }


def test_session_without_attendance(client, people, data):
    body = client.get(f"/sessions/{data['upcoming'].id}", headers=auth_headers(people["admin"])).json()

    assert body["end_time"] is None
    assert body["attendance_done"] is False
    assert body["counts"] == {"present": 0, "absent": 0, "retard": 0}


def test_admin_sees_every_session_sorted_by_date(client, people, data):
    response = client.get("/sessions", headers=auth_headers(people["admin"]))

    assert response.status_code == 200
    assert ids(response) == [data["past"].id, data["web_today"].id, data["upcoming"].id]


def test_teacher_sees_only_sessions_of_own_courses(client, people, data):
    assert ids(client.get("/sessions", headers=auth_headers(people["sophie"]))) == [
        data["past"].id,
        data["upcoming"].id,
    ]
    assert ids(client.get("/sessions", headers=auth_headers(people["claire"]))) == [data["web_today"].id]


def test_filter_sessions_by_course(client, people, data):
    headers = auth_headers(people["admin"])

    response = client.get("/sessions", params={"course_id": data["web"].id}, headers=headers)

    assert ids(response) == [data["web_today"].id]


def test_teacher_filtering_on_another_course_gets_nothing(client, people, data):
    response = client.get("/sessions", params={"course_id": data["web"].id}, headers=auth_headers(people["sophie"]))

    assert response.status_code == 200
    assert response.json() == []


def test_filter_sessions_by_period(client, people, data):
    headers = auth_headers(people["admin"])

    upcoming = client.get("/sessions", params={"period": "upcoming"}, headers=headers)
    past = client.get("/sessions", params={"period": "past"}, headers=headers)

    assert ids(upcoming) == [data["web_today"].id, data["upcoming"].id]
    assert ids(past) == [data["past"].id]
    assert client.get("/sessions", params={"period": "demain"}, headers=headers).status_code == 422


def test_students_cannot_read_sessions(client, people, data):
    headers = auth_headers(people["ines"])

    assert client.get("/sessions", headers=headers).status_code == 403
    assert client.get(f"/sessions/{data['past'].id}", headers=headers).status_code == 403
    assert client.get("/sessions").status_code == 401


def test_get_session_errors(client, people, data):
    assert client.get("/sessions/999", headers=auth_headers(people["admin"])).status_code == 404
    url = f"/sessions/{data['web_today'].id}"
    assert client.get(url, headers=auth_headers(people["sophie"])).status_code == 403


# --- POST /sessions ----------------------------------------------------------


def test_teacher_creates_session_for_own_course(client, people, data):
    session_date = TODAY + datetime.timedelta(days=1)
    response = client.post(
        "/sessions",
        json={
            "course_id": data["devops"].id,
            "date": session_date.isoformat(),
            "start_time": "09:00",
            "end_time": "12:00",
        },
        headers=auth_headers(people["sophie"]),
    )

    assert response.status_code == 201
    body = response.json()
    assert body == {
        "id": body["id"],
        "course": {"id": data["devops"].id, "name": "DevOps"},
        "date": session_date.isoformat(),
        "start_time": "09:00",
        "end_time": "12:00",
        "student_count": 2,
        "attendance_done": False,
        "counts": {"present": 0, "absent": 0, "retard": 0},
    }


def test_admin_creates_session_without_end_time(client, people, data):
    response = client.post(
        "/sessions",
        json={
            "course_id": data["web"].id,
            "date": (TODAY + datetime.timedelta(days=1)).isoformat(),
            "start_time": "14:30",
        },
        headers=auth_headers(people["admin"]),
    )

    assert response.status_code == 201
    assert response.json()["end_time"] is None


def test_create_session_updates_course_session_count(client, people, data):
    headers = auth_headers(people["admin"])
    client.post(
        "/sessions",
        json={
            "course_id": data["web"].id,
            "date": (TODAY + datetime.timedelta(days=1)).isoformat(),
            "start_time": "14:30",
        },
        headers=headers,
    )

    course = client.get(f"/courses/{data['web'].id}", headers=headers).json()

    assert course["session_count"] == 2


def test_create_session_permissions(client, people, data):
    body = {"course_id": data["web"].id, "date": "2026-11-26", "start_time": "09:00"}

    assert client.post("/sessions", json=body, headers=auth_headers(people["sophie"])).status_code == 403
    assert client.post("/sessions", json=body, headers=auth_headers(people["ines"])).status_code == 403


def test_create_session_for_unknown_course(client, people):
    response = client.post(
        "/sessions",
        json={"course_id": 999, "date": "2026-11-26", "start_time": "09:00"},
        headers=auth_headers(people["admin"]),
    )

    assert response.status_code == 404


def test_teacher_cannot_create_a_session_in_the_past(client, people, data):
    response = client.post(
        "/sessions",
        json={
            "course_id": data["devops"].id,
            "date": YESTERDAY.isoformat(),
            "start_time": "09:00",
        },
        headers=auth_headers(people["sophie"]),
    )

    assert response.status_code == 422
    assert response.json()["detail"] == "Impossible de créer cette séance : la date sélectionnée est déjà passée."


def test_create_session_rejects_a_past_date(client, people, data):
    response = client.post(
        "/sessions",
        json={
            "course_id": data["devops"].id,
            "date": (TODAY - datetime.timedelta(days=1)).isoformat(),
            "start_time": "09:00",
        },
        headers=auth_headers(people["sophie"]),
    )

    assert response.status_code == 422
    assert response.json()["detail"] == (
        "Impossible de créer cette séance : la date sélectionnée est déjà passée."
    )


@pytest.mark.parametrize(
    "changes",
    [
        {"end_time": "08:00"},
        {"end_time": "09:00"},
        {"date": "26/11/2026"},
        {"start_time": "25:00"},
        {"start_time": None},
    ],
)
def test_create_session_with_invalid_body(client, people, data, changes):
    body = {"course_id": data["devops"].id, "date": "2026-11-26", "start_time": "09:00", **changes}

    response = client.post("/sessions", json=body, headers=auth_headers(people["admin"]))

    assert response.status_code == 422


# --- DELETE /sessions/{session_id} -------------------------------------------


def test_delete_session_removes_its_attendances(client, db, people, data):
    past_id = data["past"].id

    response = client.delete(f"/sessions/{past_id}", headers=auth_headers(people["sophie"]))

    assert response.status_code == 204
    assert response.content == b""
    db.expire_all()
    assert db.get(CourseSession, past_id) is None
    assert db.query(Attendance).count() == 0


def test_delete_session_errors(client, people, data):
    assert client.delete("/sessions/999", headers=auth_headers(people["admin"])).status_code == 404
    url = f"/sessions/{data['web_today'].id}"
    assert client.delete(url, headers=auth_headers(people["sophie"])).status_code == 403
    assert client.delete(url, headers=auth_headers(people["ines"])).status_code == 403

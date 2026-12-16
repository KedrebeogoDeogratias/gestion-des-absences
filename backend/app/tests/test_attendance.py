import datetime

import pytest

from app.models import Attendance, AttendanceStatus, Course, CourseSession, Enrollment, Role
from app.core.time import today_in_application_timezone
from app.tests.conftest import auth_headers

TODAY = today_in_application_timezone()


@pytest.fixture
def people(create_user):
    return {
        "admin": create_user("admin@demo.fr", Role.admin, name="Admin Démo"),
        "sophie": create_user("prof@demo.fr", Role.enseignant, name="Sophie Bernard"),
        "claire": create_user("claire@demo.fr", Role.enseignant, name="Claire Rousseau"),
        "ines": create_user("ines@ecole.fr", Role.etudiant, name="Inès Benali"),
        "hugo": create_user("hugo@ecole.fr", Role.etudiant, name="Hugo Martin"),
        "zoe": create_user("zoe@ecole.fr", Role.etudiant, name="Zoé Laurent"),
        "lea": create_user("lea@ecole.fr", Role.etudiant, name="Léa Petit"),
    }


@pytest.fixture
def session(db, people):
    """A DevOps session (taught by Sophie) with Inès, Hugo and Zoé enrolled. Léa is not enrolled."""
    course = Course(name="DevOps", teacher_id=people["sophie"].id)
    db.add(course)
    db.commit()
    course_session = CourseSession(
        course_id=course.id, date=TODAY, start_time=datetime.time(9), end_time=datetime.time(12)
    )
    db.add(course_session)
    db.add_all(Enrollment(course_id=course.id, student_id=people[name].id) for name in ("ines", "hugo", "zoe"))
    db.commit()
    return course_session


def url(session):
    return f"/sessions/{session.id}/attendance"


def full_call(people):
    return {
        "records": [
            {"student_id": people["ines"].id, "status": "present"},
            {"student_id": people["hugo"].id, "status": "retard"},
            {"student_id": people["zoe"].id, "status": "absent"},
        ]
    }


# --- GET /sessions/{session_id}/attendance -----------------------------------


def test_read_attendance_before_any_call(client, people, session):
    response = client.get(url(session), headers=auth_headers(people["sophie"]))

    assert response.status_code == 200
    body = response.json()
    assert body["session"]["id"] == session.id
    assert body["session"]["attendance_done"] is False
    assert body["records"] == [
        {"student": {"id": people["hugo"].id, "name": "Hugo Martin"}, "status": None},
        {"student": {"id": people["ines"].id, "name": "Inès Benali"}, "status": None},
        {"student": {"id": people["zoe"].id, "name": "Zoé Laurent"}, "status": None},
    ]


def test_read_attendance_permissions(client, people, session):
    assert client.get(url(session), headers=auth_headers(people["admin"])).status_code == 200
    assert client.get(url(session), headers=auth_headers(people["claire"])).status_code == 403
    assert client.get(url(session), headers=auth_headers(people["ines"])).status_code == 403
    assert client.get(url(session)).status_code == 401
    assert client.get("/sessions/999/attendance", headers=auth_headers(people["admin"])).status_code == 404


# --- PUT /sessions/{session_id}/attendance -----------------------------------


def test_save_attendance(client, people, session):
    """Required by the project plan: a teacher saves the attendance of a session."""
    headers = auth_headers(people["sophie"])

    response = client.put(url(session), json=full_call(people), headers=headers)

    assert response.status_code == 200
    assert response.json() == {
        "session_id": session.id,
        "saved": 3,
        "counts": {"present": 1, "absent": 1, "retard": 1},
    }
    body = client.get(url(session), headers=headers).json()
    assert body["session"]["attendance_done"] is True
    assert {record["student"]["name"]: record["status"] for record in body["records"]} == {
        "Inès Benali": "present",
        "Hugo Martin": "retard",
        "Zoé Laurent": "absent",
    }


def test_student_cannot_take_attendance(client, db, people, session):
    """Required by the project plan: a student who calls PUT /sessions/{id}/attendance gets 403."""
    response = client.put(url(session), json=full_call(people), headers=auth_headers(people["ines"]))

    assert response.status_code == 403
    assert db.query(Attendance).count() == 0


def test_other_teacher_cannot_take_attendance(client, people, session):
    response = client.put(url(session), json=full_call(people), headers=auth_headers(people["claire"]))

    assert response.status_code == 403


def test_admin_can_take_attendance(client, people, session):
    response = client.put(url(session), json=full_call(people), headers=auth_headers(people["admin"]))

    assert response.status_code == 200


def test_modify_attendance_replaces_previous_one(client, db, people, session):
    headers = auth_headers(people["sophie"])
    client.put(url(session), json=full_call(people), headers=headers)

    response = client.put(
        url(session),
        json={"records": [{"student_id": people["zoe"].id, "status": "present"}]},
        headers=headers,
    )

    assert response.json()["counts"] == {"present": 1, "absent": 0, "retard": 0}
    statuses = {record["student"]["name"]: record["status"] for record in client.get(url(session), headers=headers).json()["records"]}
    assert statuses == {"Inès Benali": None, "Hugo Martin": None, "Zoé Laurent": "present"}
    assert db.query(Attendance).count() == 1


def test_partial_attendance_leaves_others_unmarked(client, people, session):
    headers = auth_headers(people["sophie"])

    response = client.put(
        url(session), json={"records": [{"student_id": people["ines"].id, "status": "absent"}]}, headers=headers
    )

    assert response.json()["saved"] == 1
    records = client.get(url(session), headers=headers).json()["records"]
    assert [record["status"] for record in records] == [None, "absent", None]


def test_save_attendance_with_student_not_enrolled(client, db, people, session):
    body = full_call(people)
    body["records"].append({"student_id": people["lea"].id, "status": "present"})

    response = client.put(url(session), json=body, headers=auth_headers(people["sophie"]))

    assert response.status_code == 422
    assert db.query(Attendance).count() == 0


@pytest.mark.parametrize(
    "records",
    [
        [{"student_id": 0, "status": "malade"}],
        [{"student_id": 0, "status": None}],
        [{"student_id": 0}],
        [{"student_id": 0, "status": "present"}, {"student_id": 0, "status": "absent"}],
    ],
)
def test_save_attendance_with_invalid_body(client, people, session, records):
    for record in records:
        record["student_id"] = people["ines"].id

    response = client.put(url(session), json={"records": records}, headers=auth_headers(people["sophie"]))

    assert response.status_code == 422


def test_save_attendance_on_unknown_session(client, people):
    response = client.put("/sessions/999/attendance", json={"records": []}, headers=auth_headers(people["admin"]))

    assert response.status_code == 404


@pytest.mark.parametrize(
    "session_date, message",
    [
        (
            TODAY - datetime.timedelta(days=1),
            "Impossible de faire l'appel : la date sélectionnée est déjà passée.",
        ),
        (
            TODAY + datetime.timedelta(days=1),
            "Impossible de faire l'appel avant la date prévue pour cette séance.",
        ),
    ],
)
def test_attendance_is_restricted_to_the_session_date(
    client, db, people, session, session_date, message
):
    session.date = session_date
    db.commit()
    headers = auth_headers(people["sophie"])

    read_response = client.get(url(session), headers=headers)
    save_response = client.put(url(session), json=full_call(people), headers=headers)
    delete_response = client.delete(url(session), headers=headers)

    assert save_response.status_code == 403
    assert save_response.json()["detail"] == message
    assert db.query(Attendance).count() == 0
    if session_date < TODAY:
        assert read_response.status_code == 403
        assert delete_response.status_code == 403
    else:
        assert read_response.status_code == 403
        assert read_response.json()["detail"] == message
        assert delete_response.status_code == 403


def test_past_attendance_history_remains_readable(client, db, people, session):
    session.date = TODAY - datetime.timedelta(days=1)
    db.add(Attendance(session_id=session.id, student_id=people["ines"].id, status=AttendanceStatus.present))
    db.commit()

    response = client.get(url(session), headers=auth_headers(people["sophie"]))

    assert response.status_code == 200
    assert response.json()["session"]["attendance_done"] is True
    assert client.put(url(session), json=full_call(people), headers=auth_headers(people["sophie"])).status_code == 403


def test_unenrolled_student_history_is_kept(client, db, people, session):
    headers = auth_headers(people["sophie"])
    client.put(url(session), json=full_call(people), headers=headers)
    client.delete(f"/courses/{session.course_id}/students/{people['zoe'].id}", headers=auth_headers(people["admin"]))

    response = client.put(
        url(session),
        json={"records": [{"student_id": people["ines"].id, "status": "absent"}]},
        headers=headers,
    )

    assert response.json()["counts"] == {"present": 0, "absent": 2, "retard": 0}
    statuses = {record["student"]["name"]: record["status"] for record in client.get(url(session), headers=headers).json()["records"]}
    assert statuses == {"Inès Benali": "absent", "Hugo Martin": None, "Zoé Laurent": "absent"}

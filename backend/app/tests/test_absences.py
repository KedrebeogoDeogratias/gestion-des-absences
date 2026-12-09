import datetime

import pytest

from app.models import Attendance, AttendanceStatus, Course, CourseSession, Enrollment, Role
from app.routers.absences import make_stats
from app.tests.conftest import auth_headers

P, A, R = AttendanceStatus.present, AttendanceStatus.absent, AttendanceStatus.retard
EMPTY_SUMMARY = {"sessions": 0, "absences": 0, "retards": 0, "presence_rate": 100}


@pytest.fixture
def people(create_user):
    return {
        "admin": create_user("admin@demo.fr", Role.admin, name="Admin Démo"),
        "sophie": create_user("prof@demo.fr", Role.enseignant, name="Sophie Bernard"),
        "claire": create_user("claire@demo.fr", Role.enseignant, name="Claire Rousseau"),
        "marc": create_user("marc@demo.fr", Role.enseignant, name="Marc Dubois"),
        "ines": create_user("ines@ecole.fr", Role.etudiant, name="Inès Benali"),
        "hugo": create_user("hugo@ecole.fr", Role.etudiant, name="Hugo Martin"),
    }


@pytest.fixture
def data(db, people):
    """Inès: DevOps (Sophie) present / retard / absent + 1 unmarked session,
    Développement web (Claire) absent / present, Algorithmique (Sophie) left after 1 absence.
    Hugo: enrolled in DevOps, never marked."""
    devops = Course(name="DevOps", teacher_id=people["sophie"].id)
    web = Course(name="Développement web", teacher_id=people["claire"].id)
    algo = Course(name="Algorithmique", teacher_id=people["sophie"].id)
    db.add_all([devops, web, algo])
    db.commit()
    db.add_all(
        [
            Enrollment(course_id=devops.id, student_id=people["ines"].id),
            Enrollment(course_id=web.id, student_id=people["ines"].id),
            Enrollment(course_id=devops.id, student_id=people["hugo"].id),
        ]
    )

    def add_session(course, day, statuses):
        session = CourseSession(course_id=course.id, date=datetime.date(2026, 11, day), start_time=datetime.time(9))
        db.add(session)
        db.commit()
        for status in statuses:
            db.add(Attendance(session_id=session.id, student_id=people["ines"].id, status=status))
        db.commit()
        return session

    sessions = {
        "devops_present": add_session(devops, 2, [P]),
        "devops_retard": add_session(devops, 9, [R]),
        "devops_absent": add_session(devops, 16, [A]),
        "devops_unmarked": add_session(devops, 23, []),
        "web_absent": add_session(web, 18, [A]),
        "web_present": add_session(web, 20, [P]),
        "algo_absent": add_session(algo, 4, [A]),
    }
    return {"devops": devops, "web": web, "algo": algo, **sessions}


def by_course_names(body):
    return sorted(entry["course"]["name"] for entry in body["by_course"])


def test_presence_rate_rounds_half_up_and_counts_late_as_present():
    assert make_stats({P: 6, A: 1, R: 1})["presence_rate"] == 88  # 87.5 in docs/api.md
    assert make_stats({P: 19, A: 4, R: 3})["presence_rate"] == 85
    assert make_stats({R: 2})["presence_rate"] == 100
    assert make_stats({}) == EMPTY_SUMMARY


# --- GET /me/absences --------------------------------------------------------


def test_my_absences(client, people, data):
    response = client.get("/me/absences", headers=auth_headers(people["ines"]))

    assert response.status_code == 200
    body = response.json()
    assert body["summary"] == {"sessions": 6, "absences": 3, "retards": 1, "presence_rate": 50}
    by_course = {entry["course"]["name"]: entry for entry in body["by_course"]}
    assert by_course["DevOps"] == {
        "course": {"id": data["devops"].id, "name": "DevOps"},
        "teacher": {"id": people["sophie"].id, "name": "Sophie Bernard"},
        "sessions": 3,
        "absences": 1,
        "retards": 1,
        "presence_rate": 67,
    }
    assert by_course["Développement web"]["presence_rate"] == 50
    # Inès left Algorithmique, but her absence there is kept in her report.
    assert by_course["Algorithmique"]["absences"] == 1


def test_my_absences_records(client, people, data):
    records = client.get("/me/absences", headers=auth_headers(people["ines"])).json()["records"]

    assert [record["session"]["id"] for record in records] == [
        data["web_absent"].id,
        data["devops_absent"].id,
        data["devops_retard"].id,
        data["algo_absent"].id,
    ]
    absence = next(record for record in records if record["session"]["id"] == data["devops_absent"].id)
    assert absence == {
        "attendance_id": absence["attendance_id"],
        "course": {"id": data["devops"].id, "name": "DevOps"},
        "session": {"id": data["devops_absent"].id, "date": "2026-11-16", "start_time": "09:00"},
        "status": "absent",
        "justification": None,
    }


def test_my_absences_course_filter_only_filters_records(client, people, data):
    body = client.get(
        "/me/absences", params={"course_id": data["devops"].id}, headers=auth_headers(people["ines"])
    ).json()

    assert [record["course"]["name"] for record in body["records"]] == ["DevOps", "DevOps"]
    assert body["summary"]["sessions"] == 6
    assert len(body["by_course"]) == 3


def test_my_absences_without_any_mark(client, people, data):
    body = client.get("/me/absences", headers=auth_headers(people["hugo"])).json()

    assert body["summary"] == EMPTY_SUMMARY
    assert [entry["course"]["name"] for entry in body["by_course"]] == ["DevOps"]
    assert body["by_course"][0]["presence_rate"] == 100
    assert body["records"] == []


def test_my_absences_is_for_students_only(client, people):
    assert client.get("/me/absences", headers=auth_headers(people["admin"])).status_code == 403
    assert client.get("/me/absences", headers=auth_headers(people["sophie"])).status_code == 403
    assert client.get("/me/absences").status_code == 401


# --- GET /students/{student_id}/absences -------------------------------------


def test_admin_reads_full_student_report(client, people, data):
    admin_view = client.get(f"/students/{people['ines'].id}/absences", headers=auth_headers(people["admin"]))
    own_view = client.get("/me/absences", headers=auth_headers(people["ines"]))

    assert admin_view.status_code == 200
    assert admin_view.json() == own_view.json()


def test_teacher_only_sees_own_courses_in_student_report(client, people, data):
    url = f"/students/{people['ines'].id}/absences"

    sophie_view = client.get(url, headers=auth_headers(people["sophie"])).json()
    claire_view = client.get(url, headers=auth_headers(people["claire"])).json()

    assert by_course_names(sophie_view) == ["Algorithmique", "DevOps"]
    assert sophie_view["summary"] == {"sessions": 4, "absences": 2, "retards": 1, "presence_rate": 50}
    assert {record["course"]["name"] for record in sophie_view["records"]} == {"Algorithmique", "DevOps"}
    assert by_course_names(claire_view) == ["Développement web"]
    assert claire_view["summary"] == {"sessions": 2, "absences": 1, "retards": 0, "presence_rate": 50}


def test_teacher_without_shared_course_gets_empty_report(client, people, data):
    response = client.get(f"/students/{people['ines'].id}/absences", headers=auth_headers(people["marc"]))

    assert response.status_code == 200
    assert response.json() == {"summary": EMPTY_SUMMARY, "by_course": [], "records": []}


def test_student_report_course_filter(client, people, data):
    body = client.get(
        f"/students/{people['ines'].id}/absences",
        params={"course_id": data["web"].id},
        headers=auth_headers(people["admin"]),
    ).json()

    assert [record["course"]["name"] for record in body["records"]] == ["Développement web"]


def test_student_report_errors(client, people, data):
    admin = auth_headers(people["admin"])

    assert client.get("/students/999/absences", headers=admin).status_code == 404
    assert client.get(f"/students/{people['sophie'].id}/absences", headers=admin).status_code == 404
    url = f"/students/{people['ines'].id}/absences"
    assert client.get(url, headers=auth_headers(people["hugo"])).status_code == 403


# --- GET /courses/{course_id}/absences ---------------------------------------


def test_course_absences(client, people, data):
    response = client.get(f"/courses/{data['devops'].id}/absences", headers=auth_headers(people["sophie"]))

    assert response.status_code == 200
    assert response.json() == [
        {
            "student": {"id": people["hugo"].id, "name": "Hugo Martin"},
            "sessions": 0,
            "absences": 0,
            "retards": 0,
            "presence_rate": 100,
        },
        {
            "student": {"id": people["ines"].id, "name": "Inès Benali"},
            "sessions": 3,
            "absences": 1,
            "retards": 1,
            "presence_rate": 67,
        },
    ]


def test_course_absences_keeps_students_who_left(client, people, data):
    body = client.get(f"/courses/{data['algo'].id}/absences", headers=auth_headers(people["admin"])).json()

    assert body == [
        {
            "student": {"id": people["ines"].id, "name": "Inès Benali"},
            "sessions": 1,
            "absences": 1,
            "retards": 0,
            "presence_rate": 0,
        }
    ]


def test_course_absences_errors(client, people, data):
    url = f"/courses/{data['devops'].id}/absences"

    assert client.get(url, headers=auth_headers(people["claire"])).status_code == 403
    assert client.get(url, headers=auth_headers(people["ines"])).status_code == 403
    assert client.get("/courses/999/absences", headers=auth_headers(people["admin"])).status_code == 404

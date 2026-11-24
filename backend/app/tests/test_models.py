import datetime

import pytest
from sqlalchemy.exc import IntegrityError

from app.models import Attendance, AttendanceStatus, Course, CourseSession, Enrollment, Role, User


def make_user(db, email, role):
    user = User(name=email.split("@")[0], email=email, hashed_password="x", role=role)
    db.add(user)
    db.commit()
    return user


def test_deleting_course_removes_sessions_enrollments_and_attendances(db):
    teacher = make_user(db, "prof@demo.fr", Role.enseignant)
    student = make_user(db, "etu@demo.fr", Role.etudiant)
    course = Course(name="DevOps", teacher=teacher)
    session = CourseSession(course=course, date=datetime.date(2026, 11, 23), start_time=datetime.time(9))
    db.add_all([course, session, Enrollment(course=course, student=student)])
    db.commit()
    db.add(Attendance(session=session, student=student, status=AttendanceStatus.retard))
    db.commit()

    db.delete(course)
    db.commit()

    assert db.query(CourseSession).count() == 0
    assert db.query(Enrollment).count() == 0
    assert db.query(Attendance).count() == 0


def test_email_is_unique(db):
    make_user(db, "dup@demo.fr", Role.etudiant)
    with pytest.raises(IntegrityError):
        make_user(db, "dup@demo.fr", Role.admin)

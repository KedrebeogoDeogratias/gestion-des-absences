"""Fill the database with demo data.

Usage, from the backend folder:  python -m app.seed

Only what is missing is created, so the script can be run again safely:
- an account whose email already exists is kept as it is (its password is not changed);
- a course gets its demo sessions and attendances only if it has no session yet.
The demo accounts use the password read from SEED_PASSWORD in .env.
"""

import datetime
import sys

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.security import hash_password
from app.core.time import today_in_application_timezone
from app.models import Attendance, AttendanceStatus, Course, CourseSession, Enrollment, Role, User

ACCOUNTS = [
    ("Admin Démo", "admin@demo.fr", Role.admin),
    ("Sophie Bernard", "prof@demo.fr", Role.enseignant),
    ("Claire Rousseau", "claire.rousseau@demo.fr", Role.enseignant),
    ("Inès Benali", "etudiant@demo.fr", Role.etudiant),
    ("Hugo Martin", "hugo.martin@demo.fr", Role.etudiant),
    ("Zoé Laurent", "zoe.laurent@demo.fr", Role.etudiant),
    ("Lucas Moreau", "lucas.moreau@demo.fr", Role.etudiant),
    ("Léa Petit", "lea.petit@demo.fr", Role.etudiant),
    ("Adam Girard", "adam.girard@demo.fr", Role.etudiant),
]

# name, teacher email, students, start and end time, weekday offset of its sessions
COURSES = [
    (
        "DevOps",
        "prof@demo.fr",
        ["etudiant@demo.fr", "hugo.martin@demo.fr", "zoe.laurent@demo.fr",
         "lucas.moreau@demo.fr", "lea.petit@demo.fr", "adam.girard@demo.fr"],
        (datetime.time(9), datetime.time(12)),
        0,
    ),
    (
        "Bases de données",
        "prof@demo.fr",
        ["etudiant@demo.fr", "hugo.martin@demo.fr", "zoe.laurent@demo.fr", "lucas.moreau@demo.fr"],
        (datetime.time(14), datetime.time(17)),
        1,
    ),
    (
        "Développement web",
        "claire.rousseau@demo.fr",
        ["etudiant@demo.fr", "hugo.martin@demo.fr", "lea.petit@demo.fr", "adam.girard@demo.fr"],
        (datetime.time(10), datetime.time(12)),
        2,
    ),
]

PAST_SESSIONS = 4  # weekly sessions before today, with their attendance
UPCOMING_SESSIONS = 2  # weekly sessions after today, attendance still to do


def demo_status(student_index: int, session_index: int) -> AttendanceStatus:
    """A fixed pattern, so every run gives the same mix of presences, absences and late arrivals."""
    if (student_index + session_index) % 5 == 0:
        return AttendanceStatus.absent
    if (2 * student_index + session_index) % 4 == 3:
        return AttendanceStatus.retard
    return AttendanceStatus.present


def seed(db: Session, password: str, today: datetime.date | None = None) -> dict[str, int]:
    """Create the missing demo data and return how many rows of each kind were added."""
    today = today or today_in_application_timezone()
    created = {"users": 0, "courses": 0, "enrollments": 0, "sessions": 0, "attendances": 0}

    hashed_password = None
    users: dict[str, User] = {}
    for name, email, role in ACCOUNTS:
        user = db.scalar(select(User).where(func.lower(User.email) == email))
        if user is None:
            hashed_password = hashed_password or hash_password(password)
            user = User(name=name, email=email, hashed_password=hashed_password, role=role)
            db.add(user)
            created["users"] += 1
        users[email] = user
    db.flush()

    for name, teacher_email, student_emails, (start, end), offset in COURSES:
        teacher = users[teacher_email]
        course = db.scalar(select(Course).where(Course.name == name, Course.teacher_id == teacher.id))
        if course is None:
            course = Course(name=name, teacher_id=teacher.id)
            db.add(course)
            db.flush()
            created["courses"] += 1

        students = [users[email] for email in student_emails]
        for student in students:
            if db.get(Enrollment, (course.id, student.id)) is None:
                db.add(Enrollment(course_id=course.id, student_id=student.id))
                created["enrollments"] += 1

        has_sessions = db.scalar(select(func.count()).where(CourseSession.course_id == course.id))
        if has_sessions:
            continue
        for week in range(-PAST_SESSIONS, UPCOMING_SESSIONS):
            day = today + datetime.timedelta(days=7 * week + offset + (1 if week >= 0 else 0))
            session = CourseSession(course_id=course.id, date=day, start_time=start, end_time=end)
            db.add(session)
            created["sessions"] += 1
            if week >= 0:
                continue
            db.flush()
            for student_index, student in enumerate(students):
                db.add(
                    Attendance(
                        session_id=session.id,
                        student_id=student.id,
                        status=demo_status(student_index, week + PAST_SESSIONS),
                    )
                )
                created["attendances"] += 1

    db.commit()
    return created


def main() -> None:
    password = settings.seed_password
    if not password or len(password) < 6:
        sys.exit("SEED_PASSWORD manquant ou trop court dans .env (6 caractères minimum).")

    from app.db.init_db import create_tables
    from app.db.session import SessionLocal

    create_tables()
    with SessionLocal() as db:
        created = seed(db, password)

    labels = {
        "users": "comptes",
        "courses": "cours",
        "enrollments": "inscriptions",
        "sessions": "séances",
        "attendances": "appels",
    }
    print("Ajoutés :", ", ".join(f"{created[kind]} {label}" for kind, label in labels.items()))
    print("Comptes : admin@demo.fr, prof@demo.fr, etudiant@demo.fr (mot de passe : SEED_PASSWORD).")


if __name__ == "__main__":
    main()

import math

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session, joinedload

from app.core.access import ensure_course_staff, get_course_or_404
from app.core.deps import require_roles
from app.db.session import get_db
from app.models import Attendance, AttendanceStatus, Course, CourseSession, Enrollment, Role, User
from app.schemas.absence import (
    AbsenceRecord,
    AbsenceStats,
    CourseAbsences,
    SessionRef,
    StudentAbsences,
    StudentAbsenceStats,
)
from app.schemas.course import PersonRef
from app.schemas.session import CourseRef

router = APIRouter(tags=["absences"])


def make_stats(counts: dict[AttendanceStatus, int]) -> dict[str, int]:
    """presence_rate = (sessions - absences) / sessions x 100, rounded half up; 100 when nothing is marked yet."""
    sessions = sum(counts.values())
    absences = counts.get(AttendanceStatus.absent, 0)
    rate = math.floor((sessions - absences) * 100 / sessions + 0.5) if sessions else 100
    return {
        "sessions": sessions,
        "absences": absences,
        "retards": counts.get(AttendanceStatus.retard, 0),
        "presence_rate": rate,
    }


def build_student_absences(
    db: Session,
    student: User,
    teacher: User | None = None,
    records_course_id: int | None = None,
) -> StudentAbsences:
    """Report of one student. With `teacher`, only that teacher's courses are taken into account."""
    enrolled = select(Enrollment.course_id).where(Enrollment.student_id == student.id)
    with_history = (
        select(CourseSession.course_id)
        .join(Attendance, Attendance.session_id == CourseSession.id)
        .where(Attendance.student_id == student.id)
    )
    # Current courses, plus courses the student left but still has attendances in.
    courses_query = (
        select(Course)
        .options(joinedload(Course.teacher))
        .where(or_(Course.id.in_(enrolled), Course.id.in_(with_history)))
        .order_by(Course.name, Course.id)
    )
    if teacher is not None:
        courses_query = courses_query.where(Course.teacher_id == teacher.id)
    courses = db.scalars(courses_query).all()
    course_ids = [course.id for course in courses]

    counts_by_course: dict[int, dict[AttendanceStatus, int]] = {course_id: {} for course_id in course_ids}
    rows = db.execute(
        select(CourseSession.course_id, Attendance.status, func.count())
        .join(Attendance, Attendance.session_id == CourseSession.id)
        .where(Attendance.student_id == student.id, CourseSession.course_id.in_(course_ids))
        .group_by(CourseSession.course_id, Attendance.status)
    ).all()
    total: dict[AttendanceStatus, int] = {}
    for course_id, attendance_status, number in rows:
        counts_by_course[course_id][attendance_status] = number
        total[attendance_status] = total.get(attendance_status, 0) + number

    records_query = (
        select(Attendance)
        .join(Attendance.session)
        .options(joinedload(Attendance.session).joinedload(CourseSession.course))
        .where(
            Attendance.student_id == student.id,
            Attendance.status.in_([AttendanceStatus.absent, AttendanceStatus.retard]),
            CourseSession.course_id.in_(course_ids),
        )
        .order_by(CourseSession.date.desc(), CourseSession.start_time.desc(), Attendance.id.desc())
    )
    if records_course_id is not None:
        records_query = records_query.where(CourseSession.course_id == records_course_id)

    return StudentAbsences(
        summary=AbsenceStats(**make_stats(total)),
        by_course=[
            CourseAbsences(
                course=CourseRef(id=course.id, name=course.name),
                teacher=PersonRef.model_validate(course.teacher),
                **make_stats(counts_by_course[course.id]),
            )
            for course in courses
        ],
        records=[
            AbsenceRecord(
                attendance_id=attendance.id,
                course=CourseRef(id=attendance.session.course.id, name=attendance.session.course.name),
                session=SessionRef(
                    id=attendance.session.id,
                    date=attendance.session.date,
                    start_time=attendance.session.start_time,
                ),
                status=attendance.status,
            )
            for attendance in db.scalars(records_query).unique()
        ],
    )


@router.get("/me/absences", response_model=StudentAbsences)
def read_my_absences(
    course_id: int | None = Query(default=None, description="Ne garde que les absences et retards de ce cours"),
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles(Role.etudiant)),
) -> StudentAbsences:
    return build_student_absences(db, current_user, records_course_id=course_id)


@router.get("/students/{student_id}/absences", response_model=StudentAbsences)
def read_student_absences(
    student_id: int,
    course_id: int | None = Query(default=None, description="Ne garde que les absences et retards de ce cours"),
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles(Role.admin, Role.enseignant)),
) -> StudentAbsences:
    student = db.get(User, student_id)
    if student is None or student.role != Role.etudiant:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Étudiant introuvable")
    teacher = current_user if current_user.role == Role.enseignant else None
    return build_student_absences(db, student, teacher=teacher, records_course_id=course_id)


@router.get("/courses/{course_id}/absences", response_model=list[StudentAbsenceStats])
def read_course_absences(
    course_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles(Role.admin, Role.enseignant)),
) -> list[StudentAbsenceStats]:
    course = get_course_or_404(db, course_id)
    ensure_course_staff(current_user, course)

    enrolled = select(Enrollment.student_id).where(Enrollment.course_id == course.id)
    with_history = (
        select(Attendance.student_id)
        .join(Attendance.session)
        .where(CourseSession.course_id == course.id)
    )
    # Enrolled students, plus students who left the course but still have attendances in it.
    students = db.scalars(
        select(User).where(or_(User.id.in_(enrolled), User.id.in_(with_history))).order_by(User.name, User.id)
    ).all()

    counts: dict[int, dict[AttendanceStatus, int]] = {student.id: {} for student in students}
    rows = db.execute(
        select(Attendance.student_id, Attendance.status, func.count())
        .join(Attendance.session)
        .where(CourseSession.course_id == course.id)
        .group_by(Attendance.student_id, Attendance.status)
    ).all()
    for student_id, attendance_status, number in rows:
        counts[student_id][attendance_status] = number

    return [
        StudentAbsenceStats(student=PersonRef.model_validate(student), **make_stats(counts[student.id]))
        for student in students
    ]

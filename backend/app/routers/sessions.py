from typing import Literal

from fastapi import APIRouter, Depends, HTTPException, Query, Response, status
from sqlalchemy import func, select
from sqlalchemy.orm import Session, joinedload

from app.core.access import ensure_course_staff, get_course_or_404
from app.core.deps import require_roles
from app.core.time import today_in_application_timezone
from app.db.session import get_db
from app.models import Attendance, Course, CourseSession, Enrollment, Role, User
from app.schemas.session import AttendanceCounts, CourseRef, SessionCreate, SessionRead

router = APIRouter(prefix="/sessions", tags=["séances"])

# Students never reach these routes (403).
staff_only = require_roles(Role.admin, Role.enseignant)


def to_session_reads(db: Session, sessions: list[CourseSession]) -> list[SessionRead]:
    """Build the `Session` objects of docs/api.md, with 2 grouped queries for the whole list."""
    course_ids = {session.course_id for session in sessions}
    session_ids = [session.id for session in sessions]

    student_counts = dict(
        db.execute(
            select(Enrollment.course_id, func.count())
            .where(Enrollment.course_id.in_(course_ids))
            .group_by(Enrollment.course_id)
        ).all()
    )
    counts = {session_id: AttendanceCounts() for session_id in session_ids}
    rows = db.execute(
        select(Attendance.session_id, Attendance.status, func.count())
        .where(Attendance.session_id.in_(session_ids))
        .group_by(Attendance.session_id, Attendance.status)
    ).all()
    for session_id, attendance_status, number in rows:
        setattr(counts[session_id], attendance_status.value, number)

    return [
        SessionRead(
            id=session.id,
            course=CourseRef(id=session.course.id, name=session.course.name),
            date=session.date,
            start_time=session.start_time,
            end_time=session.end_time,
            student_count=student_counts.get(session.course_id, 0),
            # An attendance has been saved as soon as one row exists for the session.
            attendance_done=any(number > 0 for number in counts[session.id].model_dump().values()),
            counts=counts[session.id],
        )
        for session in sessions
    ]


def get_session_or_404(db: Session, session_id: int) -> CourseSession:
    session = db.get(CourseSession, session_id, options=[joinedload(CourseSession.course)])
    if session is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Séance introuvable")
    return session


def get_managed_session(db: Session, session_id: int, user: User) -> CourseSession:
    """Return the session if it exists (404) and the user is the admin or the course teacher (403)."""
    session = get_session_or_404(db, session_id)
    ensure_course_staff(user, session.course)
    return session


@router.get("", response_model=list[SessionRead])
def list_sessions(
    course_id: int | None = Query(default=None, description="Filtre sur un cours"),
    period: Literal["upcoming", "past"] | None = Query(
        default=None, description="upcoming : à partir d'aujourd'hui, past : avant aujourd'hui"
    ),
    db: Session = Depends(get_db),
    current_user: User = Depends(staff_only),
) -> list[SessionRead]:
    query = (
        select(CourseSession)
        .join(CourseSession.course)
        .options(joinedload(CourseSession.course))
        .order_by(CourseSession.date, CourseSession.start_time, CourseSession.id)
    )
    if current_user.role == Role.enseignant:
        query = query.where(Course.teacher_id == current_user.id)
    if course_id is not None:
        query = query.where(CourseSession.course_id == course_id)
    today = today_in_application_timezone()
    if period == "upcoming":
        query = query.where(CourseSession.date >= today)
    elif period == "past":
        query = query.where(CourseSession.date < today)
    return to_session_reads(db, list(db.scalars(query)))


@router.get("/{session_id}", response_model=SessionRead)
def get_session(
    session_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(staff_only),
) -> SessionRead:
    session = get_managed_session(db, session_id, current_user)
    return to_session_reads(db, [session])[0]


@router.post("", response_model=SessionRead, status_code=status.HTTP_201_CREATED)
def create_session(
    body: SessionCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(staff_only),
) -> SessionRead:
    course = get_course_or_404(db, body.course_id)
    ensure_course_staff(current_user, course)
    if body.date < today_in_application_timezone():
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
            detail="Impossible de créer cette séance : la date sélectionnée est déjà passée.",
        )
    session = CourseSession(
        course_id=course.id,
        date=body.date,
        start_time=body.start_time,
        end_time=body.end_time,
    )
    db.add(session)
    db.commit()
    return to_session_reads(db, [get_session_or_404(db, session.id)])[0]


@router.delete("/{session_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_session(
    session_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(staff_only),
) -> Response:
    session = get_managed_session(db, session_id, current_user)
    # The database also removes the attendances of the session (ON DELETE CASCADE).
    db.delete(session)
    db.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)

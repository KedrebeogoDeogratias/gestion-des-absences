
from datetime import date

from fastapi import APIRouter, Depends, HTTPException, Response, status
from sqlalchemy import delete, or_, select
from sqlalchemy.orm import Session

from app.db.session import get_db
from app.models import Attendance, Enrollment, User
from app.routers.sessions import get_managed_session, staff_only, to_session_reads
from app.schemas.attendance import (
    AttendanceRecordRead,
    AttendanceSave,
    AttendanceSaveResult,
    SessionAttendanceRead,
)
from app.schemas.course import PersonRef

router = APIRouter(prefix="/sessions/{session_id}/attendance", tags=["appel"])


# Vérifier que la date de la séance est atteinte
def check_session_date(session):
    if session.date > date.today():
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Impossible de faire l'appel avant la date de la séance.",
        )


@router.get("", response_model=SessionAttendanceRead)
def read_attendance(
    session_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(staff_only),
) -> SessionAttendanceRead:
    session = get_managed_session(db, session_id, current_user)

    # Interdire l'accès aux appels des séances futures
    check_session_date(session)

    enrolled = select(Enrollment.student_id).where(
        Enrollment.course_id == session.course_id
    )

    marked = select(Attendance.student_id).where(
        Attendance.session_id == session.id
    )

    # Étudiants inscrits et anciens étudiants ayant déjà un statut enregistré
    students = db.scalars(
        select(User)
        .where(or_(User.id.in_(enrolled), User.id.in_(marked)))
        .order_by(User.name, User.id)
    ).all()

    statuses = dict(
        db.execute(
            select(Attendance.student_id, Attendance.status).where(
                Attendance.session_id == session.id
            )
        ).all()
    )

    return SessionAttendanceRead(
        session=to_session_reads(db, [session])[0],
        records=[
            AttendanceRecordRead(
                student=PersonRef.model_validate(student),
                status=statuses.get(student.id),
            )
            for student in students
        ],
    )


@router.put("", response_model=AttendanceSaveResult)
def save_attendance(
    session_id: int,
    body: AttendanceSave,
    db: Session = Depends(get_db),
    current_user: User = Depends(staff_only),
) -> AttendanceSaveResult:
    session = get_managed_session(db, session_id, current_user)

    # Interdire l'enregistrement avant la date de la séance
    check_session_date(session)

    enrolled_ids = set(
        db.scalars(
            select(Enrollment.student_id).where(
                Enrollment.course_id == session.course_id
            )
        )
    )

    not_enrolled = sorted(
        {record.student_id for record in body.records} - enrolled_ids
    )

    if not_enrolled:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
            detail=(
                f"Étudiants non inscrits à ce cours : "
                f"{', '.join(map(str, not_enrolled))}"
            ),
        )

    # Remplacer les statuts des étudiants actuellement inscrits
    db.execute(
        delete(Attendance).where(
            Attendance.session_id == session.id,
            Attendance.student_id.in_(enrolled_ids),
        )
    )

    db.add_all(
        Attendance(
            session_id=session.id,
            student_id=record.student_id,
            status=record.status,
        )
        for record in body.records
    )

    db.commit()

    return AttendanceSaveResult(
        session_id=session.id,
        saved=len(body.records),
        counts=to_session_reads(db, [session])[0].counts,
    )


@router.delete("", status_code=status.HTTP_204_NO_CONTENT)
def delete_attendance(
    session_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(staff_only),
) -> Response:
    session = get_managed_session(db, session_id, current_user)

    # Interdire la suppression d'un appel avant la date de la séance
    check_session_date(session)

    db.execute(
        delete(Attendance).where(
            Attendance.session_id == session.id
        )
    )

    db.commit()

    return Response(status_code=status.HTTP_204_NO_CONTENT)

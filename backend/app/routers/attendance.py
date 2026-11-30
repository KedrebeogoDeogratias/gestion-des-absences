from fastapi import APIRouter, Depends, HTTPException, status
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


@router.get("", response_model=SessionAttendanceRead)
def read_attendance(
    session_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(staff_only),
) -> SessionAttendanceRead:
    session = get_managed_session(db, session_id, current_user)
    enrolled = select(Enrollment.student_id).where(Enrollment.course_id == session.course_id)
    marked = select(Attendance.student_id).where(Attendance.session_id == session.id)
    # Enrolled students, plus students unenrolled since then who still have a status for this session.
    students = db.scalars(
        select(User).where(or_(User.id.in_(enrolled), User.id.in_(marked))).order_by(User.name, User.id)
    ).all()
    statuses = dict(
        db.execute(select(Attendance.student_id, Attendance.status).where(Attendance.session_id == session.id)).all()
    )
    return SessionAttendanceRead(
        session=to_session_reads(db, [session])[0],
        records=[
            AttendanceRecordRead(student=PersonRef.model_validate(student), status=statuses.get(student.id))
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
    enrolled_ids = set(db.scalars(select(Enrollment.student_id).where(Enrollment.course_id == session.course_id)))
    not_enrolled = sorted({record.student_id for record in body.records} - enrolled_ids)
    if not_enrolled:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
            detail=f"Étudiants non inscrits à ce cours : {', '.join(map(str, not_enrolled))}",
        )

    # The whole attendance is replaced: rows of enrolled students are deleted, then the new ones are written.
    # Rows of students unenrolled since then are kept, so their history stays correct.
    db.execute(
        delete(Attendance).where(Attendance.session_id == session.id, Attendance.student_id.in_(enrolled_ids))
    )
    db.add_all(
        Attendance(session_id=session.id, student_id=record.student_id, status=record.status)
        for record in body.records
    )
    db.commit()

    return AttendanceSaveResult(
        session_id=session.id,
        saved=len(body.records),
        counts=to_session_reads(db, [session])[0].counts,
    )

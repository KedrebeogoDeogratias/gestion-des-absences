from pydantic import BaseModel, field_validator

from app.models import AttendanceStatus
from app.schemas.course import PersonRef
from app.schemas.session import AttendanceCounts, SessionRead


class AttendanceRecordRead(BaseModel):
    student: PersonRef
    # None for a student who has not been marked yet.
    status: AttendanceStatus | None


class SessionAttendanceRead(BaseModel):
    session: SessionRead
    records: list[AttendanceRecordRead]


class AttendanceRecordWrite(BaseModel):
    student_id: int
    status: AttendanceStatus


class AttendanceSave(BaseModel):
    records: list[AttendanceRecordWrite]

    @field_validator("records")
    @classmethod
    def check_no_duplicate_student(cls, records: list[AttendanceRecordWrite]) -> list[AttendanceRecordWrite]:
        student_ids = [record.student_id for record in records]
        if len(student_ids) != len(set(student_ids)):
            raise ValueError("Un étudiant apparaît plusieurs fois dans l'appel")
        return records


class AttendanceSaveResult(BaseModel):
    session_id: int
    saved: int
    counts: AttendanceCounts

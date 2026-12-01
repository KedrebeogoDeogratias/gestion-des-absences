import datetime

from pydantic import BaseModel

from app.models import AttendanceStatus
from app.schemas.course import PersonRef
from app.schemas.session import CourseRef, HourMinute


class AbsenceStats(BaseModel):
    """Counts over the sessions where the student was marked. Late arrivals count as present."""

    sessions: int
    absences: int
    retards: int
    presence_rate: int


class CourseAbsences(AbsenceStats):
    course: CourseRef
    teacher: PersonRef


class SessionRef(BaseModel):
    id: int
    date: datetime.date
    start_time: HourMinute


class AbsenceRecord(BaseModel):
    attendance_id: int
    course: CourseRef
    session: SessionRef
    status: AttendanceStatus
    # Filled by the bonus "justification" feature; always null for now.
    justification: None = None


class StudentAbsences(BaseModel):
    summary: AbsenceStats
    by_course: list[CourseAbsences]
    records: list[AbsenceRecord]


class StudentAbsenceStats(AbsenceStats):
    student: PersonRef

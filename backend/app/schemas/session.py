import datetime
from typing import Annotated

from pydantic import AfterValidator, BaseModel, PlainSerializer, model_validator


def _drop_seconds(value: datetime.time) -> datetime.time:
    return value.replace(second=0, microsecond=0)


# docs/api.md uses "HH:MM" for hours: seconds are dropped on input and never sent back.
HourMinute = Annotated[
    datetime.time,
    AfterValidator(_drop_seconds),
    PlainSerializer(lambda value: value.strftime("%H:%M"), return_type=str),
]


class CourseRef(BaseModel):
    id: int
    name: str


class AttendanceCounts(BaseModel):
    present: int = 0
    absent: int = 0
    retard: int = 0


class SessionRead(BaseModel):
    """The `Session` object of docs/api.md."""

    id: int
    course: CourseRef
    date: datetime.date
    start_time: HourMinute
    end_time: HourMinute | None
    student_count: int
    attendance_done: bool
    counts: AttendanceCounts


class SessionCreate(BaseModel):
    course_id: int
    date: datetime.date
    start_time: HourMinute
    end_time: HourMinute | None = None

    @model_validator(mode="after")
    def check_end_after_start(self) -> "SessionCreate":
        if self.end_time is not None and self.end_time <= self.start_time:
            raise ValueError("end_time doit être après start_time")
        return self

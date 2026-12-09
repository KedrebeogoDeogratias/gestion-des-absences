import datetime
from typing import TYPE_CHECKING

from sqlalchemy import Date, ForeignKey, Time
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db.base import Base

if TYPE_CHECKING:
    from app.models.attendance import Attendance
    from app.models.course import Course


class CourseSession(Base):
    """A class session. Named CourseSession to avoid confusion with the SQLAlchemy Session."""

    __tablename__ = "sessions"

    id: Mapped[int] = mapped_column(primary_key=True)
    course_id: Mapped[int] = mapped_column(ForeignKey("courses.id", ondelete="CASCADE"), index=True)
    date: Mapped[datetime.date] = mapped_column(Date, index=True)
    start_time: Mapped[datetime.time] = mapped_column(Time)
    # Optional in POST /sessions.
    end_time: Mapped[datetime.time | None] = mapped_column(Time, nullable=True)

    course: Mapped["Course"] = relationship(back_populates="sessions")
    attendances: Mapped[list["Attendance"]] = relationship(
        back_populates="session", cascade="all, delete-orphan", passive_deletes=True
    )

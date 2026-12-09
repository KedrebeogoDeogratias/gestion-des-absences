"""Shared checks used by several routers."""

from fastapi import HTTPException, status
from sqlalchemy.orm import Session

from app.models import Course, Role, User


def get_course_or_404(db: Session, course_id: int) -> Course:
    course = db.get(Course, course_id)
    if course is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Cours introuvable")
    return course


def ensure_course_staff(user: User, course: Course) -> None:
    """Let through the admin and the teacher of the course, refuse everyone else with 403."""
    if user.role == Role.admin:
        return
    if user.role == Role.enseignant and course.teacher_id == user.id:
        return
    raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Réservé à l'admin et à l'enseignant du cours")

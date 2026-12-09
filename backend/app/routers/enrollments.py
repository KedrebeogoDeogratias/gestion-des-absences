from fastapi import APIRouter, Depends, HTTPException, Response, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.access import ensure_course_staff, get_course_or_404
from app.core.deps import get_current_user, require_roles
from app.db.session import get_db
from app.models import Enrollment, Role, User
from app.schemas.enrollment import EnrollmentCreate, EnrollmentRead
from app.schemas.user import UserRead

router = APIRouter(prefix="/courses/{course_id}/students", tags=["inscriptions"])


@router.get("", response_model=list[UserRead])
def list_enrolled_students(
    course_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> list[User]:
    course = get_course_or_404(db, course_id)
    ensure_course_staff(current_user, course)
    query = (
        select(User)
        .join(Enrollment, Enrollment.student_id == User.id)
        .where(Enrollment.course_id == course.id)
        .order_by(User.name, User.id)
    )
    return list(db.scalars(query))


@router.post(
    "",
    response_model=EnrollmentRead,
    status_code=status.HTTP_201_CREATED,
    dependencies=[Depends(require_roles(Role.admin))],
)
def enroll_student(course_id: int, body: EnrollmentCreate, db: Session = Depends(get_db)) -> EnrollmentRead:
    course = get_course_or_404(db, course_id)
    student = db.get(User, body.student_id)
    if student is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Étudiant introuvable")
    if student.role != Role.etudiant:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
            detail="Cet utilisateur n'est pas étudiant",
        )
    if db.get(Enrollment, (course.id, student.id)) is not None:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="Cet étudiant est déjà inscrit à ce cours")
    db.add(Enrollment(course_id=course.id, student_id=student.id))
    db.commit()
    return EnrollmentRead(course_id=course.id, student_id=student.id)


@router.delete(
    "/{student_id}",
    status_code=status.HTTP_204_NO_CONTENT,
    dependencies=[Depends(require_roles(Role.admin))],
)
def unenroll_student(course_id: int, student_id: int, db: Session = Depends(get_db)) -> Response:
    course = get_course_or_404(db, course_id)
    enrollment = db.get(Enrollment, (course.id, student_id))
    if enrollment is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Cet étudiant n'est pas inscrit à ce cours")
    # The student's past attendances are kept on purpose, so the history stays correct.
    db.delete(enrollment)
    db.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)

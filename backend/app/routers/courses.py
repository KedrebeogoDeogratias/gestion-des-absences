from fastapi import APIRouter, Depends, HTTPException, Query, Response, status
from sqlalchemy import Select, func, or_, select
from sqlalchemy.orm import Session, contains_eager

from app.core.access import get_course_or_404
from app.core.deps import get_current_user, require_roles
from app.db.session import get_db
from app.models import Course, CourseSession, Enrollment, Role, User
from app.schemas.course import CourseCreate, CourseRead, CourseUpdate, PersonRef

router = APIRouter(prefix="/courses", tags=["cours"])


def courses_query() -> Select:
    """Select each course with its teacher, its number of students and its number of sessions."""
    student_count = (
        select(func.count())
        .where(Enrollment.course_id == Course.id)
        .correlate(Course)
        .scalar_subquery()
    )
    session_count = (
        select(func.count())
        .where(CourseSession.course_id == Course.id)
        .correlate(Course)
        .scalar_subquery()
    )
    return (
        select(Course, student_count.label("student_count"), session_count.label("session_count"))
        .join(Course.teacher)
        .options(contains_eager(Course.teacher))
    )


def visible_to(query: Select, user: User) -> Select:
    """Keep only the courses the user is linked to (admins see everything)."""
    if user.role == Role.admin:
        return query
    if user.role == Role.enseignant:
        return query.where(Course.teacher_id == user.id)
    if user.role == Role.etudiant:
        enrolled = select(Enrollment.course_id).where(Enrollment.student_id == user.id)
        return query.where(Course.id.in_(enrolled))
    raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Rôle non autorisé")


def to_course_read(course: Course, student_count: int, session_count: int) -> CourseRead:
    return CourseRead(
        id=course.id,
        name=course.name,
        group_name=course.group_name,
        teacher=PersonRef.model_validate(course.teacher),
        student_count=student_count,
        session_count=session_count,
    )


def read_course(db: Session, course_id: int) -> CourseRead:
    row = db.execute(courses_query().where(Course.id == course_id)).one_or_none()
    if row is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Cours introuvable")
    return to_course_read(*row)


def check_teacher(db: Session, teacher_id: int) -> None:
    teacher = db.get(User, teacher_id)
    if teacher is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Enseignant introuvable")
    if teacher.role != Role.enseignant:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
            detail="Cet utilisateur n'est pas enseignant",
        )


@router.get("", response_model=list[CourseRead], response_model_exclude_none=True)
def list_courses(
    q: str | None = Query(default=None, description="Recherche dans le nom du cours ou de l'enseignant"),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> list[CourseRead]:
    query = visible_to(courses_query(), current_user).order_by(Course.name, Course.id)
    if q and q.strip():
        pattern = f"%{q.strip().lower()}%"
        query = query.where(or_(func.lower(Course.name).like(pattern), func.lower(User.name).like(pattern)))
    return [to_course_read(*row) for row in db.execute(query)]


@router.get("/{course_id}", response_model=CourseRead, response_model_exclude_none=True)
def get_course(
    course_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> CourseRead:
    course = read_course(db, course_id)
    linked = db.execute(visible_to(courses_query(), current_user).where(Course.id == course_id)).first()
    if linked is None:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Vous n'êtes pas lié à ce cours")
    return course


@router.post(
    "",
    response_model=CourseRead,
    response_model_exclude_none=True,
    status_code=status.HTTP_201_CREATED,
    dependencies=[Depends(require_roles(Role.admin))],
)
def create_course(body: CourseCreate, db: Session = Depends(get_db)) -> CourseRead:
    check_teacher(db, body.teacher_id)
    course = Course(name=body.name, group_name=body.group_name, teacher_id=body.teacher_id)
    db.add(course)
    db.commit()
    return read_course(db, course.id)


@router.put("/{course_id}", response_model=CourseRead, response_model_exclude_none=True, dependencies=[Depends(require_roles(Role.admin))])
def update_course(course_id: int, body: CourseUpdate, db: Session = Depends(get_db)) -> CourseRead:
    course = get_course_or_404(db, course_id)
    if body.teacher_id is not None:
        check_teacher(db, body.teacher_id)
        course.teacher_id = body.teacher_id
    if body.name is not None:
        course.name = body.name
    if "group_name" in body.model_fields_set:
        course.group_name = body.group_name
    db.commit()
    db.expire_all()
    return read_course(db, course.id)


@router.delete(
    "/{course_id}",
    status_code=status.HTTP_204_NO_CONTENT,
    dependencies=[Depends(require_roles(Role.admin))],
)
def delete_course(course_id: int, db: Session = Depends(get_db)) -> Response:
    course = get_course_or_404(db, course_id)
    # The database also removes the sessions, enrollments and attendances (ON DELETE CASCADE).
    db.delete(course)
    db.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)

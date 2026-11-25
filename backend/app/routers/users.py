from fastapi import APIRouter, Depends, HTTPException, Query, Response, status
from sqlalchemy import exists, func, or_, select
from sqlalchemy.orm import Session

from app.core.deps import require_roles
from app.core.security import hash_password
from app.db.session import get_db
from app.models import Course, Role, User
from app.schemas.user import UserCreate, UserRead, UserUpdate

# Every /users route is reserved to admins.
router = APIRouter(prefix="/users", tags=["comptes"], dependencies=[Depends(require_roles(Role.admin))])


def get_user_or_404(db: Session, user_id: int) -> User:
    user = db.get(User, user_id)
    if user is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Utilisateur introuvable")
    return user


def ensure_email_is_free(db: Session, email: str, ignored_user_id: int | None = None) -> None:
    query = select(User.id).where(func.lower(User.email) == email.lower())
    if ignored_user_id is not None:
        query = query.where(User.id != ignored_user_id)
    if db.scalar(query) is not None:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="Cet email est déjà utilisé")


def teaches_courses(db: Session, user: User) -> bool:
    return db.scalar(select(exists().where(Course.teacher_id == user.id)))


@router.get("", response_model=list[UserRead])
def list_users(
    role: Role | None = Query(default=None, description="Filtre sur le rôle"),
    q: str | None = Query(default=None, description="Recherche dans le nom ou l'email"),
    db: Session = Depends(get_db),
) -> list[User]:
    query = select(User).order_by(User.name, User.id)
    if role is not None:
        query = query.where(User.role == role)
    if q and q.strip():
        pattern = f"%{q.strip().lower()}%"
        query = query.where(or_(func.lower(User.name).like(pattern), func.lower(User.email).like(pattern)))
    return list(db.scalars(query))


@router.post("", response_model=UserRead, status_code=status.HTTP_201_CREATED)
def create_user(body: UserCreate, db: Session = Depends(get_db)) -> User:
    ensure_email_is_free(db, body.email)
    user = User(
        name=body.name,
        email=body.email.lower(),
        hashed_password=hash_password(body.password),
        role=body.role,
    )
    db.add(user)
    db.commit()
    db.refresh(user)
    return user


@router.put("/{user_id}", response_model=UserRead)
def update_user(user_id: int, body: UserUpdate, db: Session = Depends(get_db)) -> User:
    user = get_user_or_404(db, user_id)
    if body.email is not None:
        ensure_email_is_free(db, body.email, ignored_user_id=user.id)
        user.email = body.email.lower()
    if body.role is not None and body.role != user.role:
        if user.role == Role.enseignant and teaches_courses(db, user):
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="Cet enseignant a encore des cours : réassignez-les avant de changer son rôle",
            )
        user.role = body.role
    if body.name is not None:
        user.name = body.name
    if body.password is not None:
        user.hashed_password = hash_password(body.password)
    db.commit()
    db.refresh(user)
    return user


@router.delete("/{user_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_user(user_id: int, db: Session = Depends(get_db)) -> Response:
    user = get_user_or_404(db, user_id)
    if teaches_courses(db, user):
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Cet enseignant a encore des cours : réassignez-les ou supprimez-les d'abord",
        )
    # The database also removes the user's enrollments and attendances (ON DELETE CASCADE).
    db.delete(user)
    db.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)

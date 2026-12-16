from typing import Annotated

from pydantic import AfterValidator, BaseModel, ConfigDict, Field, field_validator

from app.models import Role

EMAIL_PATTERN = r"^[^@\s]+@[^@\s]+\.[^@\s]+$"


def _check_password_length(password: str) -> str:
    # bcrypt only reads the first 72 bytes: longer passwords are refused instead of being cut silently.
    if len(password.encode("utf-8")) > 72:
        raise ValueError("Le mot de passe ne doit pas dépasser 72 octets")
    return password


Name = Annotated[str, Field(min_length=1, max_length=120)]
Email = Annotated[str, Field(max_length=255, pattern=EMAIL_PATTERN)]
Password = Annotated[str, Field(min_length=6), AfterValidator(_check_password_length)]


class UserRead(BaseModel):
    """The `User` object of docs/api.md. It never contains the password."""

    model_config = ConfigDict(from_attributes=True)

    id: int
    name: str
    email: str
    role: Role


class UserCreate(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True)

    name: Name
    email: Email
    password: Password
    role: Role

    @field_validator("role")
    @classmethod
    def reject_legacy_demo_role(cls, role: Role) -> Role:
        if role == Role.demo:
            raise ValueError("Le rôle demo n'est plus disponible")
        return role


class UserUpdate(BaseModel):
    """Every field is optional: only the fields sent are changed."""

    model_config = ConfigDict(str_strip_whitespace=True)

    name: Name | None = None
    email: Email | None = None
    password: Password | None = None
    role: Role | None = None

    @field_validator("role")
    @classmethod
    def reject_legacy_demo_role(cls, role: Role | None) -> Role | None:
        if role == Role.demo:
            raise ValueError("Le rôle demo n'est plus disponible")
        return role

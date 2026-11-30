from pydantic import BaseModel, ConfigDict

from app.models import Role


class UserRead(BaseModel):
    """The `User` object of docs/api.md. It never contains the password."""

    model_config = ConfigDict(from_attributes=True)

    id: int
    name: str
    email: str
    role: Role

from typing import Annotated

from pydantic import BaseModel, ConfigDict, Field

CourseName = Annotated[str, Field(min_length=1, max_length=120)]


class PersonRef(BaseModel):
    """Short form of a user, e.g. the `teacher` of a course: `{"id": 2, "name": "Sophie Bernard"}`."""

    model_config = ConfigDict(from_attributes=True)

    id: int
    name: str


class CourseRead(BaseModel):
    """The `Course` object of docs/api.md."""

    id: int
    name: str
    group_name: str | None = None
    teacher: PersonRef
    student_count: int
    session_count: int


class CourseCreate(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True)

    name: CourseName
    group_name: Annotated[str, Field(max_length=120)] | None = None
    teacher_id: int


class CourseUpdate(BaseModel):
    """Every field is optional: only the fields sent are changed."""

    model_config = ConfigDict(str_strip_whitespace=True)

    name: CourseName | None = None
    group_name: Annotated[str, Field(max_length=120)] | None = None
    teacher_id: int | None = None

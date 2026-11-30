from pydantic import BaseModel


class EnrollmentCreate(BaseModel):
    student_id: int


class EnrollmentRead(BaseModel):
    course_id: int
    student_id: int

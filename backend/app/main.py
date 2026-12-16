from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.core.config import settings
from app.db.init_db import create_tables
from app.db.session import SessionLocal
from app.routers import absences, attendance, auth, courses, enrollments, health, sessions, users


@asynccontextmanager
async def lifespan(_app: FastAPI):
    create_tables()

    if not settings.app_testing and not settings.database_url.startswith("sqlite") and settings.seed_password:
        if len(settings.seed_password) < 6:
            raise RuntimeError("SEED_PASSWORD doit contenir au moins 6 caractères.")

        from app.seed import seed

        with SessionLocal() as db:
            seed(db, settings.seed_password)

    yield


app = FastAPI(title="Suivi des absences", version="0.1.0", lifespan=lifespan)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origin_list,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(health.router)
app.include_router(auth.router)
app.include_router(users.router)
app.include_router(courses.router)
app.include_router(enrollments.router)
app.include_router(sessions.router)
app.include_router(attendance.router)
app.include_router(absences.router)

from pydantic_settings import BaseSettings, SettingsConfigDict

# Version de l'application, exposée par la route /health.
APP_VERSION = "1.1.0"


class Settings(BaseSettings):
    """Application settings, read from environment variables or a .env file."""

    model_config = SettingsConfigDict(env_file=".env", env_file_encoding="utf-8", extra="ignore")

    database_url: str = "postgresql+psycopg://absences:absences@localhost:5432/absences"
    cors_origins: str = "http://localhost:5173"

    # No default on purpose: the app refuses to start without a secret in .env.
    jwt_secret_key: str
    jwt_algorithm: str = "HS256"
    access_token_expire_minutes: int = 480
    app_testing: bool = False

    # Password of the demo accounts created by `python -m app.seed`. Only the seed script needs it.
    seed_password: str | None = None

    @property
    def cors_origin_list(self) -> list[str]:
        return [origin.strip() for origin in self.cors_origins.split(",") if origin.strip()]


settings = Settings()

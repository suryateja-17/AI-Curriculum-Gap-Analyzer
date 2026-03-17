from pathlib import Path
from pydantic_settings import BaseSettings, SettingsConfigDict

class Settings(BaseSettings):
    # Remove the actual keys. Pydantic will pull them from your .env file.
    GROQ_API_KEY: str = ""
    ADZUNA_APP_ID: str = ""
    ADZUNA_APP_KEY: str = ""
    JOOBLE_API_KEY: str = ""

    model_config = SettingsConfigDict(
        env_file=str(Path(__file__).resolve().with_name(".env")),
        extra="ignore",
    )

settings = Settings()
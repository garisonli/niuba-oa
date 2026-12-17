from pydantic_settings import BaseSettings
import os


class Settings(BaseSettings):
    APP_NAME: str = "CRM System"
    DATABASE_URL: str = os.getenv("DATABASE_URL", "sqlite:///app/data/crm.db")
    SECRET_KEY: str = os.getenv("SECRET_KEY", "change-this-to-a-random-secret-key")
    ALGORITHM: str = "HS256"
    ACCESS_TOKEN_EXPIRE_MINUTES: int = int(os.getenv("ACCESS_TOKEN_EXPIRE_MINUTES", "480"))
    UPLOAD_DIR: str = os.getenv("UPLOAD_DIR", "/app/uploads")

    # 初始管理员账号
    ADMIN_USERNAME: str = "admin"
    ADMIN_PASSWORD: str = "admin123"
    ADMIN_2_USERNAME: str = "admin2"
    ADMIN_2_PASSWORD: str = "admin123"

    model_config = {"env_file": ".env", "env_file_encoding": "utf-8"}


settings = Settings()

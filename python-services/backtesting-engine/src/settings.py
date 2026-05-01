"""Pydantic settings for backtesting-engine."""
from pydantic import Field
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    host: str = "0.0.0.0"
    port: int = 4002
    node_env: str = "development"
    log_level: str = "INFO"
    build_sha: str = "local"

    postgres_host: str = "localhost"
    postgres_port: int = 5432
    postgres_db: str = "arthlogic_strategy"
    postgres_user: str = "arthlogic_app"
    postgres_password: str = Field(default="arthlogic_dev_password")

    # S3/MinIO for storing backtest reports
    s3_endpoint_url: str = "http://localhost:9000"
    s3_access_key: str = "minioadmin"
    s3_secret_key: str = "minioadmin"
    s3_bucket_reports: str = "arthlogic-reports"

    # Max concurrent backtest workers
    max_workers: int = 4


_settings: Settings | None = None


def get_settings() -> Settings:
    global _settings
    if _settings is None:
        _settings = Settings()
    return _settings

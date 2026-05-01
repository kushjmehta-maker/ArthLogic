"""Pydantic settings — validated on boot. Process exits on invalid config."""
from pydantic import Field
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    # Server
    host: str = "0.0.0.0"
    port: int = 4001
    node_env: str = "development"
    log_level: str = "INFO"
    build_sha: str = "local"

    # Postgres
    postgres_host: str = "localhost"
    postgres_port: int = 5432
    postgres_db: str = "arthlogic_strategy"
    postgres_user: str = "arthlogic_app"
    postgres_password: str = Field(default="arthlogic_dev_password")

    # Kafka
    kafka_brokers: str = "localhost:9092"
    kafka_client_id: str = "strategy-engine"
    kafka_group_id: str = "strategy-engine-group"

    # Redis
    redis_url: str = "redis://localhost:6379"

    # Order service endpoint (for HTTP fallback)
    order_service_url: str = "http://localhost:3005"


_settings: Settings | None = None


def get_settings() -> Settings:
    global _settings
    if _settings is None:
        _settings = Settings()
    return _settings

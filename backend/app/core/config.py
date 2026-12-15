from functools import lru_cache

from pydantic import HttpUrl, SecretStr, model_validator
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    app_name: str = "Motorix API"
    environment: str = "development"
    api_v1_prefix: str = "/api/v1"

    mongodb_uri: str = "mongodb://localhost:27017/?replicaSet=rs0"
    mongodb_database: str = "motorix"

    jwt_secret_key: str = "development-only-change-this-secret-key-32chars"
    jwt_algorithm: str = "HS256"
    access_token_expire_minutes: int = 30

    cors_origins: str = "http://localhost:5173"

    bootstrap_admin_email: str | None = None
    bootstrap_admin_password: str | None = None
    supabase_url: HttpUrl | None = None
    supabase_secret_key: SecretStr | None = None
    supabase_product_bucket: str = "product-images"
    supabase_asset_bucket: str = "website-assets"

    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        case_sensitive=False,
        extra="ignore",
        hide_input_in_errors=True,
    )

    @model_validator(mode="after")
    def validate_security_settings(self):
        if len(self.jwt_secret_key) < 32:
            raise ValueError("JWT_SECRET_KEY must contain at least 32 characters.")
        if self.environment.lower() == "production" and self.jwt_secret_key.startswith(
            "development-only-"
        ):
            raise ValueError("Set a unique JWT_SECRET_KEY before production deployment.")
        return self

    @property
    def cors_origin_list(self) -> list[str]:
        return [origin.strip() for origin in self.cors_origins.split(",") if origin.strip()]


@lru_cache
def get_settings() -> Settings:
    return Settings()


settings = get_settings()

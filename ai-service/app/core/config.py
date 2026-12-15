import os
import re
from io import StringIO
from pathlib import Path

from dotenv import dotenv_values
from pydantic import BaseModel, ConfigDict, Field, HttpUrl, SecretStr

SERVICE_DIR = Path(__file__).resolve().parents[2]
NAMES = ("GEMINI_API_KEY", "GEMINI_MODEL", "GEMINI_TIMEOUT_SECONDS", "COMMERCE_API_URL")


class Settings(BaseModel):
    model_config = ConfigDict(hide_input_in_errors=True, frozen=True)

    api_key: SecretStr | None = None
    model: str = Field(default="gemini-3.1-flash-lite", pattern=r"^(models/)?[a-zA-Z0-9._-]+$")
    timeout_seconds: float = Field(default=25, gt=0, le=120)
    commerce_api_url: HttpUrl = HttpUrl("http://127.0.0.1:8000/api/v1")


def load_settings(service_dir: Path = SERVICE_DIR) -> Settings:
    """Read only the AI service's settings, excluding commerce credentials."""
    values: dict[str, str] = {}
    for path in (service_dir.parent / "backend" / ".env", service_dir / ".env"):
        if path.is_file():
            with path.open(encoding="utf-8-sig") as lines:
                selected = "".join(
                    line
                    for line in lines
                    if re.sub(r"^export\s+", "", line.strip()).partition("=")[0].strip() in NAMES
                )
            for name, value in dotenv_values(stream=StringIO(selected), interpolate=False).items():
                if value and value.strip():
                    values[name] = value.strip()
    for name in NAMES:
        value = os.getenv(name, "").strip()
        if value:
            values[name] = value
    return Settings.model_validate(
        {k.removeprefix("GEMINI_").lower(): v for k, v in values.items()}
    )

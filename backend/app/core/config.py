import os
import re
from typing import Literal, Self
from urllib.parse import urlsplit

from pydantic import BaseModel, ConfigDict, Field, model_validator

VERSION = "0.1.0"
REQUEST_BYTES = 16_384
RESPONSE_BYTES = 1_048_576


class Settings(BaseModel):
    model_config = ConfigDict(frozen=True, extra="forbid")
    environment: Literal["development", "production"] = "development"
    profile: Literal["local", "hosted"] = "local"
    origin: str = ""
    public_experiments: bool = False
    concurrency: int = Field(default=2, ge=1, le=4)
    session_seconds: int = Field(default=7200, ge=600, le=86400)
    sessions: int = Field(default=512, ge=1, le=2048)
    new_sessions: int = Field(default=30, ge=1, le=120)
    analysis_minute: int = Field(default=10, ge=1, le=60)
    experiments_hour: int = Field(default=3, ge=1, le=10)
    polls_minute: int = Field(default=360, ge=1, le=600)
    cancels_minute: int = Field(default=12, ge=1, le=60)
    global_analysis_minute: int = Field(default=60, ge=1, le=240)
    global_experiments_hour: int = Field(default=30, ge=1, le=60)
    history_path: str = "/history/querylens.sqlite3"

    @model_validator(mode="after")
    def check_profile(self) -> Self:
        if self.hosted:
            url = urlsplit(self.origin)
            if (
                self.environment != "production"
                or not re.fullmatch(
                    r"https://[a-z0-9][a-z0-9.-]*(?::[1-9][0-9]{0,4})?", self.origin
                )
                or not url.hostname
                or any(
                    not label or label.startswith("-") or label.endswith("-")
                    for label in url.hostname.split(".")
                )
                or url.port == 443
                or self.concurrency > 2
            ):
                raise ValueError(
                    "Hosted requires production, a canonical HTTPS origin and at most two readers."
                )
        elif self.origin or self.public_experiments:
            raise ValueError("Hosted settings require the hosted profile.")
        return self

    @classmethod
    def load(cls) -> "Settings":
        values = {
            name: os.environ[key]
            for name in cls.model_fields
            if name != "history_path"
            and (
                key := "QUERYLENS_" + ("ENV" if name == "environment" else name.upper())
            )
            in os.environ
        }
        # Pydantic also accepts "on", "yes" and "1" for boolean fields.
        # Require an explicit gate value in deployment configuration.
        if values.get("public_experiments", "false") not in ("true", "false"):
            raise ValueError("QUERYLENS_PUBLIC_EXPERIMENTS must be true or false.")
        return cls.model_validate(values)

    @property
    def hosted(self) -> bool:
        return self.profile == "hosted"

    @property
    def experiments(self) -> bool:
        return not self.hosted or self.public_experiments

    @property
    def origins(self) -> list[str]:
        if self.hosted:
            return [self.origin]
        ports = [4173, 8000]
        if self.environment == "development":
            ports.append(5173)
        return [
            f"http://{host}:{port}"
            for host in ("localhost", "127.0.0.1")
            for port in ports
        ]

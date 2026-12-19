import os
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field

VERSION = "0.1.0"
REQUEST_BYTES = 16_384
RESPONSE_BYTES = 1_048_576


class Settings(BaseModel):
    model_config = ConfigDict(frozen=True)
    environment: Literal["development", "production"] = "development"
    concurrency: int = Field(default=2, ge=1, le=4)

    @classmethod
    def load(cls) -> "Settings":
        return cls.model_validate(
            {
                "environment": os.getenv("QUERYLENS_ENV", "development"),
                "concurrency": os.getenv("QUERYLENS_CONCURRENCY", "2"),
            }
        )

    @property
    def origins(self) -> list[str]:
        ports = [4173, 8000]
        if self.environment == "development":
            ports.append(5173)
        return [
            f"http://{host}:{port}"
            for host in ("localhost", "127.0.0.1")
            for port in ports
        ]

import os
from pathlib import Path

from dotenv import dotenv_values

_ENV_FILE = Path(__file__).resolve().parents[2] / ".env"
_LOCAL = dotenv_values(_ENV_FILE, interpolate=False)


def setting(name: str) -> str:
    return (os.getenv(name, _LOCAL.get(name)) or "").strip()


def positive_setting(name: str, default: int) -> int:
    value = setting(name)
    if not value:
        return default
    if value.isascii() and value.isdecimal() and int(value) > 0:
        return int(value)
    raise ValueError(f"{name} must be a positive integer.")

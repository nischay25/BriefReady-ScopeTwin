import hmac
import json
import secrets

from .schemas import Decision, Requirement
from .languages import OutputLanguage
from .settings import setting

_secret = setting("BRIEFREADY_HANDOFF_SECRET")
if _secret and len(_secret.encode("utf-8")) < 32:
    raise ValueError("BRIEFREADY_HANDOFF_SECRET must be at least 32 bytes.")
_KEY = _secret.encode("utf-8") if _secret else secrets.token_bytes(32)


def sign_analysis(source: str, requirements: list[Requirement], decisions: list[Decision],
                  output_language: OutputLanguage = "en") -> str:
    payload = {
        "source": source,
        "requirements": [item.model_dump(mode="json") for item in requirements],
        "decisions": [item.model_dump(mode="json") for item in decisions],
    }
    if output_language != "en":
        payload["output_language"] = output_language
    encoded = json.dumps(payload, sort_keys=True, separators=(",", ":")).encode("ascii")
    return hmac.digest(_KEY, b"briefready-analysis-v1\x00" + encoded, "sha256").hex()

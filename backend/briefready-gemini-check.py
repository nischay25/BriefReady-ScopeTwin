import os

from google import genai
from google.genai import types

key = os.getenv("GEMINI_API_KEY", "").strip()
model = os.getenv("GEMINI_MODEL", "").strip()
if not key or not model:
    raise SystemExit("Missing Gemini API key or model in this PowerShell window.")

try:
    with genai.Client(
        api_key=key,
        vertexai=False,
        http_options=types.HttpOptions(
            timeout=10_000, retry_options=types.HttpRetryOptions(attempts=1)
        ),
    ) as client:
        client.models.generate_content(
            model=model,
            contents="Return an object with ok set to true.",
            config=types.GenerateContentConfig(
                response_mime_type="application/json",
                response_json_schema={
                    "type": "object", "properties": {"ok": {"type": "boolean"}},
                    "required": ["ok"],
                },
            ),
        )
    print("Gemini structured request succeeded.")
except Exception as error:
    print("Gemini error:", type(error).__name__, getattr(error, "code", ""), getattr(error, "status", ""))
    if error.__cause__:
        print("Underlying error type:", type(error.__cause__).__name__)

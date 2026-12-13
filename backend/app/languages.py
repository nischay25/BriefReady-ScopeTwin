from typing import Literal

OutputLanguage = Literal["en", "hi", "te", "ta"]
LanguagePreference = Literal["en", "hi", "te", "ta", "auto"]
NAMES = {"en": "English", "hi": "Hindi", "te": "Telugu", "ta": "Tamil"}


def resolve_language(preference: LanguagePreference, source: str) -> OutputLanguage:
    if preference != "auto":
        return preference
    counts = {
        "hi": sum("\u0900" <= char <= "\u097f" and char.isalpha() for char in source),
        "te": sum("\u0c00" <= char <= "\u0c7f" and char.isalpha() for char in source),
        "ta": sum("\u0b80" <= char <= "\u0bff" and char.isalpha() for char in source),
    }
    return max(counts, key=counts.__getitem__) if any(counts.values()) else "en"


def prose_instruction(language: OutputLanguage) -> str:
    if language == "en":
        return "\nWrite generated prose in English, even if the source uses another language. Copy evidence verbatim."
    return (
        f"\nWrite every human-readable field (titles, descriptions, questions, reasons, and "
        f"workflow steps) only in {NAMES[language]}. Do not leave English prose in a "
        f"{NAMES[language]} response. Keep schema keys, enums, IDs, and technical component "
        "names canonical and in English. Copy every evidence quotation verbatim in the "
        "source's original language and Unicode form."
    )


QUESTIONS = {
    "hi": ("कृपया इसे स्पष्ट करें: {item}?", "किस निर्देश को प्राथमिकता दें: {item}?", "इन निर्देशों में से कौन-सा कब लागू होता है: {item}?", "आगे बढ़ने के लिए कृपया {item} स्पष्ट करें।"),
    "te": ("దీన్ని దయచేసి స్పష్టం చేయగలరా: {item}?", "ఏ సూచనకు ప్రాధాన్యం ఇవ్వాలి: {item}?", "ఈ సూచనలు ఎప్పుడు వర్తిస్తాయో స్పష్టం చేయగలరా: {item}?", "ముందుకు సాగడానికి దయచేసి {item} స్పష్టం చేయండి."),
    "ta": ("இதைத் தெளிவுபடுத்த முடியுமா: {item}?", "எந்த அறிவுறுத்தலுக்கு முன்னுரிமை அளிக்க வேண்டும்: {item}?", "இந்த அறிவுறுத்தல்கள் எப்போது பொருந்தும் என்பதைத் தெளிவுபடுத்த முடியுமா: {item}?", "தொடர்வதற்கு {item} பற்றித் தெளிவுபடுத்தவும்."),
}

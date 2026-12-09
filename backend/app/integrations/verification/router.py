"""Region router: selects the verification adapter by user country (Scope §3.1)."""

from app.config import get_settings
from app.integrations.verification.dojah import DojahVerificationProvider
from app.integrations.verification.port import VerificationProvider


def get_verification_provider(country_code: str) -> VerificationProvider | None:
    settings = get_settings()
    code = (country_code or "").upper()
    if code == "NG" and settings.dojah_api_key:
        return DojahVerificationProvider()
    # International adapter belongs to the international track (Scope §3.1);
    # this Full-Stack submission implements the Nigeria path only.
    return None

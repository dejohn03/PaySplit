"""KYC endpoints (docs/API-Documentation.md §3)."""

from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.api.errors import ApiError
from app.database import get_db
from app.integrations.verification.router import get_verification_provider
from app.models import User
from app.security.dependencies import get_current_user
from app.services import kyc_service

router = APIRouter(prefix="/kyc", tags=["kyc"])


@router.post("/sessions", status_code=201)
def start_kyc_session(
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    provider = get_verification_provider(user.country_code or "NG")
    if provider is None:
        raise ApiError(502, "PROVIDER_ERROR", "Identity verification is not available for your region yet.")
    verification, redirect_url = kyc_service.start_verification(db, user, provider)
    return {
        "id": str(verification.id),
        "provider": verification.provider,
        "provider_reference": verification.provider_reference,
        "status": verification.status,
        "redirect_url": redirect_url,
    }


@router.get("/status")
def kyc_status(
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    provider = get_verification_provider(user.country_code or "NG")
    latest = kyc_service.refresh_status(db, user, provider)
    if latest is None:
        return {"status": "not_started", "provider": None, "provider_reference": None}
    return {
        "status": latest.status,
        "provider": latest.provider,
        "provider_reference": latest.provider_reference,
        "submitted_at": latest.submitted_at.isoformat() if latest.submitted_at else None,
        "verified_at": latest.verified_at.isoformat() if latest.verified_at else None,
    }

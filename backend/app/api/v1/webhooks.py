"""Provider webhooks: signature-verified, deduplicated, digest-only storage.

Raw payloads are never stored — only their SHA-256 digest plus an
allowlisted redacted copy (Phase 8.1; docs/Security.md §3).
"""

import hashlib
import hmac
import json

from fastapi import APIRouter, Depends, Request
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.api.errors import ApiError
from app.config import get_settings
from app.database import get_db
from app.integrations.payments.port import PaymentTransferResult
from app.models import PaymentAttempt, WebhookEvent
from app.services import execution_service, kyc_service

router = APIRouter(prefix="/webhooks", tags=["webhooks"])


def _secret_for(provider: str) -> str:
    settings = get_settings()
    if provider == "paystack":
        return settings.paystack_secret_key or settings.webhook_secret
    if provider == "dojah":
        return settings.dojah_webhook_secret
    return settings.webhook_secret


def _verify_signature(provider: str, raw: bytes, signature: str | None) -> bool:
    secret = _secret_for(provider)
    if not secret or not signature:
        return False
    candidates = [
        hmac.new(secret.encode(), raw, hashlib.sha512).hexdigest(),
        hmac.new(secret.encode(), raw, hashlib.sha256).hexdigest(),
    ]
    return any(hmac.compare_digest(signature.lower(), c) for c in candidates)


def _signature_of(request: Request, provider: str | None = None) -> str | None:
    headers = ("x-dojah-signature", "x-paystack-signature", "x-webhook-signature", "x-signature") if provider == "dojah" else ("x-paystack-signature", "x-webhook-signature", "x-signature")
    for header in headers:
        value = request.headers.get(header)
        if value:
            return value
    return None


def _store_event(
    db: Session,
    *,
    provider: str,
    event_id: str,
    event_type: str | None,
    raw: bytes,
    redacted: dict,
) -> WebhookEvent | None:
    """Returns None when this (provider, event_id) was already processed."""
    existing = db.scalar(
        select(WebhookEvent).where(
            WebhookEvent.provider == provider,
            WebhookEvent.provider_event_id == event_id,
        )
    )
    if existing is not None:
        return None
    event = WebhookEvent(
        provider=provider,
        provider_event_id=event_id,
        event_type=event_type,
        payload_reference=hashlib.sha256(raw).hexdigest(),
        redacted_payload=redacted,
        signature_verified=True,
        processing_status="received",
    )
    db.add(event)
    db.flush()
    return event


def _normalize_payment_status(raw: str | None) -> str:
    value = (raw or "").lower()
    if value in ("success", "succeeded", "completed", "approved", "paid"):
        return "success"
    if value in ("failed", "failure", "declined", "error", "reversed"):
        return "failed"
    return "pending"


@router.post("/payments/{provider}")
async def payment_webhook(provider: str, request: Request, db: Session = Depends(get_db)):
    if not _secret_for(provider):
        raise ApiError(503, "PROVIDER_ERROR", "Webhook endpoint is not configured.")
    raw = await request.body()
    if not _verify_signature(provider, raw, _signature_of(request, provider)):
        raise ApiError(403, "FORBIDDEN", "Invalid webhook signature.")
    try:
        payload = json.loads(raw or b"{}")
    except json.JSONDecodeError:
        raise ApiError(400, "VALIDATION_ERROR", "Invalid JSON payload.")
    data = payload.get("data") if isinstance(payload.get("data"), dict) else {}
    event_id = str(
        payload.get("event_id") or payload.get("id") or data.get("id") or data.get("reference") or ""
    )
    reference = str(
        data.get("reference") or payload.get("provider_reference") or payload.get("reference") or ""
    )
    if not event_id or not reference:
        raise ApiError(400, "VALIDATION_ERROR", "Webhook payload is missing identifiers.")
    status = _normalize_payment_status(str(data.get("status") or payload.get("status") or ""))
    event = _store_event(
        db, provider=provider, event_id=event_id,
        event_type=str(payload.get("event") or payload.get("event_type") or ""),
        raw=raw,
        redacted={"provider_reference": reference, "status": status},
    )
    if event is None:
        return {"received": True, "duplicate": True}
    attempt = db.scalar(
        select(PaymentAttempt)
        .where(PaymentAttempt.provider_reference == reference)
        .order_by(PaymentAttempt.attempt_number.desc())
        .limit(1)
    )
    if attempt is not None:
        execution_service.apply_payment_result(
            db, attempt, PaymentTransferResult(status=status, provider_reference=reference)
        )
        event.processing_status = "processed"
    else:
        event.processing_status = "ignored_unknown_reference"
    db.commit()
    return {"received": True, "duplicate": False}


def _dojah_widget_outcome(payload: dict) -> tuple[str, str, str]:
    """Return (internal status, reference, lifecycle) using fail-closed rules."""
    reference = str(payload.get("reference_id") or "")
    lifecycle = str(payload.get("verification_status") or payload.get("status") or "").strip()
    lifecycle_key = lifecycle.lower()
    data = payload.get("data") if isinstance(payload.get("data"), dict) else {}
    government = data.get("government_data") if isinstance(data.get("government_data"), dict) else None
    selfie = data.get("selfie") if isinstance(data.get("selfie"), dict) else None
    top_status = payload.get("status")

    if lifecycle_key == "abandoned":
        return "requires_action", reference, lifecycle
    if lifecycle_key == "failed":
        return "rejected", reference, lifecycle
    if lifecycle_key == "ongoing":
        return "pending", reference, lifecycle
    if lifecycle_key == "pending":
        return "in_review", reference, lifecycle
    if lifecycle_key == "completed":
        # A completed flow is not necessarily a pass. Require the overall
        # result, identity verification (BVN or NIN), and liveness step to pass.
        if (top_status is True and government is not None and government.get("status") is True
                and selfie is not None and selfie.get("status") is True):
            return "approved", reference, lifecycle
        if (top_status is False or (government is not None and government.get("status") is False)
                or (selfie is not None and selfie.get("status") is False)):
            return "rejected", reference, lifecycle
        return "in_review", reference, lifecycle
    return "pending", reference, lifecycle


@router.post("/kyc/{provider}")
async def kyc_webhook(provider: str, request: Request, db: Session = Depends(get_db)):
    if not _secret_for(provider):
        raise ApiError(503, "PROVIDER_ERROR", "Webhook endpoint is not configured.")
    raw = await request.body()
    if not _verify_signature(provider, raw, _signature_of(request, provider)):
        raise ApiError(403, "FORBIDDEN", "Invalid webhook signature.")
    try:
        payload = json.loads(raw or b"{}")
    except json.JSONDecodeError:
        raise ApiError(400, "VALIDATION_ERROR", "Invalid JSON payload.")
    if not isinstance(payload, dict):
        raise ApiError(400, "VALIDATION_ERROR", "Invalid webhook payload.")

    if provider == "dojah":
        raw_status, reference, lifecycle = _dojah_widget_outcome(payload)
        if not reference:
            raise ApiError(400, "VALIDATION_ERROR", "Dojah webhook is missing reference_id.")
        # Widget events do not always include a unique event ID. Digest-based
        # fallback is deterministic for Dojah's retry of the same raw event.
        event_id = str(payload.get("event_id") or payload.get("id") or hashlib.sha256(raw).hexdigest())
        event_type = "kyc_widget"
    else:
        data = payload.get("data") if isinstance(payload.get("data"), dict) else {}
        event_id = str(payload.get("event_id") or payload.get("id") or data.get("id") or "")
        reference = str(data.get("reference") or payload.get("provider_reference") or payload.get("reference") or "")
        raw_status = str(data.get("status") or payload.get("status") or "")
        lifecycle = raw_status
        if not event_id or not reference:
            raise ApiError(400, "VALIDATION_ERROR", "Webhook payload is missing identifiers.")
        event_type = str(payload.get("event") or payload.get("event_type") or "")

    safe_status = raw_status if provider == "dojah" else kyc_service.normalize_status(raw_status)
    event = _store_event(
        db,
        provider=provider,
        event_id=event_id,
        event_type=event_type,
        raw=raw,
        redacted={"provider_reference": reference, "status": safe_status},
    )
    if event is None:
        return {"received": True, "duplicate": True}
    handled = kyc_service.handle_webhook(
        db, provider_name=provider, provider_reference=reference, raw_status=raw_status
    )
    event.processing_status = "processed" if handled else "ignored_unknown_reference"
    db.commit()
    return {"received": True, "duplicate": False}

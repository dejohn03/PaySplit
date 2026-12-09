"""KYC flow tests with a fake verification provider (real adapter pending Gate 0.1)."""

import hashlib
import hmac
import json

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine, select
from sqlalchemy.orm import Session, sessionmaker
from sqlalchemy.pool import StaticPool

import app.models  # noqa: F401
from app.config import get_settings
from app.database import Base, get_db
from app.integrations.verification.port import VerificationResult
from app.main import app
from app.models import KycVerification, Notification, User
from app.security.tokens import create_access_token
from app.services import kyc_service


class FakeVerificationProvider:
    name = "fake"
    country_code = "NG"
    status = "pending"

    def start_verification(self, user):
        return VerificationResult(status=self.status, provider_reference="fake-ref-1",
                                  redirect_url="https://provider.example/verify")

    def get_status(self, provider_reference):
        return VerificationResult(status=self.status, provider_reference=provider_reference)


@pytest.fixture()
def env():
    engine = create_engine(
        "sqlite://", connect_args={"check_same_thread": False}, poolclass=StaticPool
    )
    Base.metadata.create_all(engine)
    factory = sessionmaker(bind=engine, autoflush=False, expire_on_commit=False)

    def override_get_db():
        with Session(engine) as session:
            yield session

    app.dependency_overrides[get_db] = override_get_db
    yield TestClient(app), factory
    app.dependency_overrides.clear()


def _user_headers(factory):
    with Session(factory.kw["bind"]) as db:
        user = User(full_name="Ada", email="ada@example.com", password_hash="unused")
        db.add(user)
        db.commit()
        db.refresh(user)
        uid = user.id
    return uid, {"Authorization": f"Bearer {create_access_token(uid)}"}


def test_kyc_service_start_refresh_and_notify(env):
    _, factory = env
    user_id, _ = _user_headers(factory)
    provider = FakeVerificationProvider()

    with Session(factory.kw["bind"]) as db:
        user = db.get(User, user_id)
        row, redirect = kyc_service.start_verification(db, user, provider)
        assert row.status == "pending" and redirect is not None

        provider.status = "approved"
        refreshed = kyc_service.refresh_status(db, user, provider)
        assert refreshed.status == "approved"
        assert refreshed.verified_at is not None

        notes = db.scalars(
            select(Notification).where(Notification.type == "kyc_approved")
        ).all()
        assert len(notes) == 1


def test_kyc_endpoints_without_provider(env):
    client, factory = env
    _, headers = _user_headers(factory)
    status = client.get("/api/v1/kyc/status", headers=headers)
    assert status.status_code == 200 and status.json()["status"] == "not_started"
    started = client.post("/api/v1/kyc/sessions", headers=headers)
    assert started.status_code == 502


def test_kyc_webhook_updates_status_and_dedupes(env, monkeypatch):
    monkeypatch.setattr(get_settings(), "dojah_secret_key", "kyc-secret")
    client, factory = env
    user_id, _ = _user_headers(factory)
    with Session(factory.kw["bind"]) as db:
        db.add(KycVerification(user_id=user_id, provider="dojah",
                               provider_reference="abc-123", status="pending"))
        db.commit()

    payload = {"id": "evt-1", "data": {"reference": "abc-123", "status": "approved"}}
    raw = json.dumps(payload).encode()
    signature = hmac.new(b"kyc-secret", raw, hashlib.sha256).hexdigest()
    headers = {"x-webhook-signature": signature}

    ok = client.post("/api/v1/webhooks/kyc/dojah", content=raw, headers=headers)
    assert ok.status_code == 200 and ok.json()["duplicate"] is False

    again = client.post("/api/v1/webhooks/kyc/dojah", content=raw, headers=headers)
    assert again.json()["duplicate"] is True

    with Session(factory.kw["bind"]) as db:
        row = db.scalar(select(KycVerification))
        assert row.status == "approved" and row.verified_at is not None

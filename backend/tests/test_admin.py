"""Admin console authorization, data minimization, and audit coverage."""

from datetime import datetime, timezone

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine, select
from sqlalchemy.orm import Session, sessionmaker
from sqlalchemy.pool import StaticPool

import app.api.v1.admin as admin_routes
import app.models  # noqa: F401
from app.database import Base, get_db
from app.integrations.payments.hepaid import HePaidPaymentProvider
from app.integrations.payments.port import PaymentTransferResult
from app.main import app
from app.models import AuditLog, Beneficiary, HePaidVirtualAccount, IncomeEvent, IncomeSource, KycVerification, SplitRule, Transaction, User, Wallet
from app.security.encryption import encrypt_details
from app.services import execution_service


@pytest.fixture()
def admin_env(monkeypatch):
    engine = create_engine(
        "sqlite://", connect_args={"check_same_thread": False}, poolclass=StaticPool
    )
    Base.metadata.create_all(engine)
    factory = sessionmaker(bind=engine, autoflush=False, expire_on_commit=False)

    def override_get_db():
        with Session(engine) as session:
            yield session

    with Session(engine) as db:
        admin_user = User(
            full_name="Admin Operator",
            email="admin@example.com",
            password_hash="not-used-in-this-test",
            email_verified_at=datetime.now(timezone.utc),
        )
        ordinary_user = User(
            full_name="Sam User",
            email="sam@example.com",
            password_hash="not-used-in-this-test",
            email_verified_at=datetime.now(timezone.utc),
        )
        unverified_user = User(
            full_name="Unverified User",
            email="pending@example.com",
            password_hash="not-used-in-this-test",
        )
        db.add_all([admin_user, ordinary_user, unverified_user])
        db.flush()
        admin_user_id = admin_user.id
        db.add(KycVerification(
            user_id=ordinary_user.id,
            provider="dojah",
            status="approved",
            provider_reference="provider-secret-ref",
        ))
        db.add(Transaction(
            user_id=ordinary_user.id,
            type="split_allocation",
            amount_minor=45000,
            currency="NGN",
            status="success",
            description="test allocation",
        ))
        wallet = Wallet(user_id=ordinary_user.id, name="Emergency Wallet", currency="NGN")
        beneficiary = Beneficiary(
            user_id=ordinary_user.id,
            display_name="Amina Recipient",
            beneficiary_type="personal",
            provider="Test Bank",
            protected_destination_reference=encrypt_details({"account_number": "1234567890", "bank_code": "999", "bank_name": "Test Bank", "account_name": "Amina Recipient"}),
        )
        db.add_all([wallet, beneficiary])
        db.flush()
        db.add(SplitRule(
            user_id=ordinary_user.id,
            name="Emergency savings",
            destination_type="wallet",
            destination_id=wallet.id,
            allocation_type="percentage",
            percentage_basis_points=500,
            priority=1,
            is_active=True,
        ))
        income_source = IncomeSource(
            user_id=ordinary_user.id,
            provider="hepaid",
            display_name="HePaid salary account",
        )
        db.add(income_source)
        db.flush()
        db.add(HePaidVirtualAccount(
            user_id=ordinary_user.id,
            income_source_id=income_source.id,
            provider_reference="internal-provider-ref",
            provider_account_id="internal-account-id",
            account_name="Sam User",
            accounts=[{
                "bank_code": "999",
                "bank_name": "Test Bank",
                "account_number": "0123456789",
                "account_name": "Sam User",
            }],
            currency="NGN",
            status="active",
            identity_type="BVN",
            consent_at=datetime.now(timezone.utc),
        ))
        db.add(IncomeEvent(
            user_id=ordinary_user.id,
            pay_cycle_key="2025-01",
            amount_minor=25000000,
            currency="NGN",
            status="recorded",
            is_simulated=True,
        ))
        db.commit()
        ids = {
            "admin": admin_user.id,
            "ordinary": ordinary_user.id,
            "unverified": unverified_user.id,
        }

    def current_user_override():
        with Session(engine) as db:
            return db.get(User, admin_user_id)

    app.dependency_overrides[get_db] = override_get_db
    app.dependency_overrides[admin_routes.get_current_user] = current_user_override
    monkeypatch.setattr(admin_routes, "get_settings", lambda: type("Settings", (), {"admin_email_list": set()})())
    client = TestClient(app)
    yield client, factory, ids
    app.dependency_overrides.clear()


def _allow_emails(monkeypatch, *emails):
    monkeypatch.setattr(
        admin_routes,
        "get_settings",
        lambda: type("Settings", (), {"admin_email_list": {email.lower() for email in emails}})(),
    )


def test_admin_allowlist_fails_closed_for_empty_and_unmatched(admin_env, monkeypatch):
    client, _, _ = admin_env
    response = client.get("/api/v1/admin/me")
    assert response.status_code == 403

    _allow_emails(monkeypatch, "someone-else@example.com")
    response = client.get("/api/v1/admin/me")
    assert response.status_code == 403
    assert response.json()["error"]["code"] == "FORBIDDEN"


def test_admin_requires_verified_email_even_when_allowlisted(admin_env, monkeypatch):
    client, _, ids = admin_env
    _allow_emails(monkeypatch, "admin@example.com", "pending@example.com")

    def unverified_user_override():
        with Session(admin_env[1].kw["bind"]) as db:
            return db.get(User, ids["unverified"])

    app.dependency_overrides[admin_routes.get_current_user] = unverified_user_override
    response = client.get("/api/v1/admin/me")
    assert response.status_code == 403


def test_admin_overview_is_minimized_and_reads_are_audited(admin_env, monkeypatch):
    client, factory, _ = admin_env
    _allow_emails(monkeypatch, "ADMIN@example.com")

    me = client.get("/api/v1/admin/me")
    assert me.status_code == 200
    assert me.json()["email"] == "admin@example.com"
    assert me.json()["role"] == "admin"

    overview = client.get("/api/v1/admin/overview")
    assert overview.status_code == 200
    body = overview.json()
    assert body["metrics"]["total_users"] == 3
    assert body["metrics"]["successful_allocations"] == 1
    assert body["metrics"]["successful_allocation_minor"] == 45000
    assert body["recent_users"]
    assert "provider_reference" not in str(body)
    assert "password_hash" not in str(body)
    assert "description" not in str(body)
    assert "payout" not in str(body).lower()

    listed = client.get("/api/v1/admin/users?search=sam&limit=10")
    assert listed.status_code == 200
    user_row = listed.json()["items"][0]
    assert user_row["kyc_status"] == "approved"
    assert user_row["latest_income"]["amount_minor"] == 25000000
    assert user_row["latest_income"]["is_simulated"] is True
    assert "provider_reference" not in user_row
    assert "password_hash" not in user_row

    with Session(factory.kw["bind"]) as db:
        actions = set(db.scalars(select(AuditLog.action)).all())
    assert {"admin.console_accessed", "admin.overview_viewed", "admin.users_viewed"} <= actions


def test_admin_activity_pages_are_audited_and_mask_destination_values(admin_env, monkeypatch):
    client, factory, _ = admin_env
    _allow_emails(monkeypatch, "admin@example.com")

    transactions = client.get("/api/v1/admin/transactions?search=Sam&limit=10")
    assert transactions.status_code == 200
    transaction = transactions.json()["items"][0]
    assert transaction["user_email"] == "sam@example.com"
    assert transaction["description"] == "test allocation"

    destinations = client.get("/api/v1/admin/destinations?kind=beneficiary")
    assert destinations.status_code == 200
    destination = destinations.json()["items"][0]
    assert destination["masked_destination"].endswith("7890")
    assert "1234567890" not in str(destinations.json())
    assert "provider_reference" not in str(destinations.json())
    assert "identity" not in str(destinations.json()).lower()

    rules = client.get("/api/v1/admin/split-rules?status=active")
    assert rules.status_code == 200
    assert rules.json()["items"][0]["name"] == "Emergency savings"

    with Session(factory.kw["bind"]) as db:
        actions = set(db.scalars(select(AuditLog.action)).all())
    assert {"admin.transactions_viewed", "admin.destinations_viewed", "admin.split_rules_viewed"} <= actions


def test_user_search_is_paginated_and_non_admin_is_denied(admin_env, monkeypatch):
    client, _, ids = admin_env
    _allow_emails(monkeypatch, "admin@example.com")
    result = client.get("/api/v1/admin/users?search=Sam&limit=1&offset=0")
    assert result.status_code == 200
    assert result.json()["total"] == 1
    assert len(result.json()["items"]) == 1
    verified = client.get("/api/v1/admin/users?verification=verified")
    unverified = client.get("/api/v1/admin/users?verification=unverified")
    assert verified.status_code == unverified.status_code == 200
    assert verified.json()["total"] == 1
    assert unverified.json()["total"] == 2

    def ordinary_user_override():
        with Session(admin_env[1].kw["bind"]) as db:
            return db.get(User, ids["ordinary"])

    app.dependency_overrides[admin_routes.get_current_user] = ordinary_user_override
    denied = client.get("/api/v1/admin/users")
    assert denied.status_code == 403


def test_admin_user_details_cover_tabs_without_exposing_payout_or_kyc_values(admin_env, monkeypatch):
    client, factory, ids = admin_env
    _allow_emails(monkeypatch, "admin@example.com")
    user_id = str(ids["ordinary"])

    profile_response = client.get(f"/api/v1/admin/users/{user_id}")
    assert profile_response.status_code == 200
    profile = profile_response.json()
    assert profile["email"] == "sam@example.com"
    assert profile["kyc_status"] == "approved"
    assert profile["counts"]["wallets"] == 1
    assert profile["counts"]["beneficiaries"] == 1
    assert profile["financial_summary"]["latest_income_minor"] == 25000000
    account = profile["account_details"]["accounts"][0]
    assert account["masked_account_number"].endswith("6789")
    assert account["bank_name"] == "Test Bank"
    assert "0123456789" not in str(profile)
    assert "provider_reference" not in str(profile)
    assert "provider_account_id" not in str(profile)
    assert "identity_type" not in str(profile)
    assert "password_hash" not in str(profile)

    transactions = client.get(f"/api/v1/admin/users/{user_id}/transactions")
    assert transactions.status_code == 200
    assert transactions.json()["items"][0]["amount_minor"] == 45000

    splits = client.get(f"/api/v1/admin/users/{user_id}/splits")
    assert splits.status_code == 200
    assert splits.json()["items"][0]["name"] == "Emergency savings"

    wallets = client.get(f"/api/v1/admin/users/{user_id}/wallets")
    assert wallets.status_code == 200
    assert wallets.json()["items"][0]["name"] == "Emergency Wallet"

    beneficiaries = client.get(f"/api/v1/admin/users/{user_id}/beneficiaries")
    assert beneficiaries.status_code == 200
    beneficiary = beneficiaries.json()["items"][0]
    assert beneficiary["masked_destination"].endswith("7890")
    assert "1234567890" not in str(beneficiaries.json())
    assert "protected_destination_reference" not in str(beneficiaries.json())

    with Session(factory.kw["bind"]) as db:
        actions = set(db.scalars(select(AuditLog.action)).all())
    assert "admin.user_profile_viewed" in actions
    assert "admin.user_financial_activity_viewed" in actions


def test_salary_execution_requires_sandbox_opt_in(admin_env, monkeypatch):
    client, factory, ids = admin_env
    _allow_emails(monkeypatch, "admin@example.com")
    with Session(factory.kw["bind"]) as db:
        event_id = db.scalar(select(IncomeEvent.id).where(IncomeEvent.user_id == ids["ordinary"]))
    response = client.get(
        f"/api/v1/admin/users/{ids['ordinary']}/salary-preview",
        params={"income_event_id": str(event_id)},
    )
    assert response.status_code == 503
    assert response.json()["error"]["code"] == "SANDBOX_PAYOUTS_DISABLED"

    monkeypatch.setattr(
        admin_routes,
        "get_settings",
        lambda: type("Settings", (), {
            "admin_email_list": {"admin@example.com"},
            "admin_sandbox_payouts_enabled": True,
            "environment": "production",
            "hepaid_secret_key": "sandbox-test-key",
            "hepaid_base_url": "https://hepaid-be-dev.example.test/v1",
        })(),
    )
    production_blocked = client.get(
        f"/api/v1/admin/users/{ids['ordinary']}/salary-preview",
        params={"income_event_id": str(event_id)},
    )
    assert production_blocked.status_code == 503


def test_salary_action_previews_confirms_and_is_idempotent_in_test_provider(admin_env, monkeypatch):
    client, factory, ids = admin_env
    with Session(factory.kw["bind"]) as db:
        user = db.get(User, ids["ordinary"])
        beneficiary = db.scalar(select(Beneficiary).where(Beneficiary.user_id == user.id))
        event = db.scalar(select(IncomeEvent).where(IncomeEvent.user_id == user.id))
        event_id = event.id
        db.add(SplitRule(
            user_id=user.id,
            name="Family allocation",
            destination_type="beneficiary",
            destination_id=beneficiary.id,
            allocation_type="percentage",
            percentage_basis_points=1000,
            priority=2,
            is_active=True,
        ))
        db.commit()

    _allow_emails(monkeypatch, "admin@example.com")
    monkeypatch.setattr(
        admin_routes,
        "get_settings",
        lambda: type("Settings", (), {
            "admin_email_list": {"admin@example.com"},
            "admin_sandbox_payouts_enabled": True,
            "hepaid_secret_key": "sandbox-test-key",
            "hepaid_base_url": "https://hepaid-be-dev.example.test/v1",
            "verified_disbursement_limit_minor": 500000000,
        })(),
    )

    class FakeSandboxProvider(HePaidPaymentProvider):
        name = "hepaid"

        def __init__(self):
            super().__init__(secret_key="fake-sandbox-key")
            self.transfers = []

        def create_transfer(self, *, idempotency_key, amount_minor, currency, destination):
            self.transfers.append({"amount_minor": amount_minor, "currency": currency})
            return PaymentTransferResult(status="success", provider_reference="test-reference")

    provider = FakeSandboxProvider()
    monkeypatch.setattr(admin_routes, "get_payment_provider", lambda: provider)
    monkeypatch.setattr(execution_service, "_notify_outcome", lambda *args, **kwargs: None)

    preview_response = client.get(
        f"/api/v1/admin/users/{ids['ordinary']}/salary-preview",
        params={"income_event_id": str(event_id)},
    )
    assert preview_response.status_code == 200
    preview = preview_response.json()
    assert preview["sandbox"] is True
    assert preview["beneficiary_transfer_minor"] > 0
    assert "1234567890" not in str(preview)

    request_body = {
        "income_event_id": str(event_id),
        "expected_total_allocated_minor": preview["total_allocated_minor"],
        "expected_remaining_minor": preview["remaining_minor"],
        "confirmation": "PAY SALARY",
    }
    headers = {"Idempotency-Key": "admin-sandbox-payment-0001"}
    paid = client.post(
        f"/api/v1/admin/users/{ids['ordinary']}/pay-salary",
        json=request_body,
        headers=headers,
    )
    assert paid.status_code == 200
    assert paid.json()["status"] == "success"
    assert provider.transfers and len(provider.transfers) == 1

    replay = client.post(
        f"/api/v1/admin/users/{ids['ordinary']}/pay-salary",
        json=request_body,
        headers=headers,
    )
    assert replay.status_code == 200
    assert replay.json()["replayed"] is True
    assert len(provider.transfers) == 1

    duplicate_cycle = client.post(
        f"/api/v1/admin/users/{ids['ordinary']}/pay-salary",
        json=request_body,
        headers={"Idempotency-Key": "admin-sandbox-payment-0002"},
    )
    assert duplicate_cycle.status_code == 409
    assert duplicate_cycle.json()["error"]["code"] == "DUPLICATE_EXECUTION"

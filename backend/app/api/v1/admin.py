"""Admin console APIs with verified-email authorization and audited operations.

Account and financial reads are minimized; payout destinations are never returned
in full. Salary execution is a separate explicit opt-in and test-host-only flow.
"""

from datetime import datetime, timezone
import uuid
from typing import Literal
from urllib.parse import urlparse

from fastapi import APIRouter, Depends, Header, Query
from pydantic import BaseModel, Field
from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session

from app.api.errors import ApiError
from app.config import get_settings
from app.database import get_db
from app.integrations.payments.factory import get_payment_provider
from app.integrations.payments.hepaid import HePaidPaymentProvider
from app.models import (
    Account,
    Beneficiary,
    HePaidVirtualAccount,
    IncomeEvent,
    KycVerification,
    SplitExecution,
    SplitRule,
    Transaction,
    User,
    Wallet,
)
from app.security.dependencies import get_current_user
from app.security.encryption import masked_destination
from app.services import execution_service, ledger_service, split_rule_service
from app.services.audit import audit

router = APIRouter(prefix="/admin", tags=["admin"])


class SalaryExecutionRequest(BaseModel):
    income_event_id: uuid.UUID
    expected_total_allocated_minor: int = Field(ge=0)
    expected_remaining_minor: int = Field(ge=0)
    confirmation: Literal["PAY SALARY"]


def _sandbox_payouts_enabled() -> bool:
    settings = get_settings()
    base_url = str(getattr(settings, "hepaid_base_url", ""))
    hostname = (urlparse(base_url).hostname or "").lower()
    is_test_host = "hepaid" in hostname and any(
        marker in hostname for marker in ("dev", "sandbox", "test")
    )
    nonproduction = str(getattr(settings, "environment", "development")).lower() in {
        "development", "test", "staging"
    }
    return bool(
        nonproduction
        and getattr(settings, "admin_sandbox_payouts_enabled", False)
        and getattr(settings, "hepaid_secret_key", "")
        and urlparse(base_url).scheme == "https"
        and is_test_host
    )


def _get_sandbox_provider() -> HePaidPaymentProvider:
    if not _sandbox_payouts_enabled():
        raise ApiError(
            503,
            "SANDBOX_PAYOUTS_DISABLED",
            "Admin salary execution is disabled or the configured HePaid endpoint is not a recognized test host.",
        )
    provider = get_payment_provider()
    if not isinstance(provider, HePaidPaymentProvider):
        raise ApiError(503, "PROVIDER_ERROR", "The HePaid test provider is not configured.")
    return provider


def require_admin_user(user: User = Depends(get_current_user)) -> User:
    """Authorize by verified account plus private deployment allowlist; fail closed."""
    allowed = get_settings().admin_email_list
    if not allowed or user.email.strip().lower() not in allowed or user.email_verified_at is None:
        raise ApiError(403, "FORBIDDEN", "Administrator access is not enabled for this account.")
    return user


def _latest_kyc_statuses(db: Session, user_ids: list) -> dict[str, str]:
    if not user_ids:
        return {}
    rows = db.scalars(
        select(KycVerification)
        .where(KycVerification.user_id.in_(user_ids))
        .order_by(KycVerification.updated_at.desc(), KycVerification.created_at.desc(), KycVerification.id.desc())
    ).all()
    statuses: dict[str, str] = {}
    for row in rows:
        statuses.setdefault(str(row.user_id), row.status)
    return statuses


def _user_row(user: User, kyc_status: str | None) -> dict:
    return {
        "id": str(user.id),
        "full_name": user.full_name,
        "email": user.email,
        "joined_at": user.created_at.isoformat() if user.created_at else None,
        "account_status": user.status,
        "kyc_status": kyc_status or "not_started",
    }


def _audit_read(
    db: Session,
    admin: User,
    action: str,
    *,
    metadata: dict | None = None,
    entity_id: uuid.UUID | None = None,
) -> None:
    audit(
        db,
        action,
        user_id=admin.id,
        entity_type="admin_console",
        entity_id=entity_id,
        metadata=metadata or {},
    )
    db.commit()


@router.get("/me")
def admin_me(admin: User = Depends(require_admin_user), db: Session = Depends(get_db)):
    _audit_read(db, admin, "admin.console_accessed")
    return {
        "id": str(admin.id),
        "full_name": admin.full_name,
        "email": admin.email,
        "role": "admin",
        "sandbox_payouts_enabled": _sandbox_payouts_enabled(),
    }


@router.get("/overview")
def overview(admin: User = Depends(require_admin_user), db: Session = Depends(get_db)):
    total_users = db.scalar(select(func.count(User.id))) or 0
    active_users = db.scalar(select(func.count(User.id)).where(User.status == "active")) or 0
    latest_kyc = (
        select(
            KycVerification.user_id.label("user_id"),
            KycVerification.status.label("status"),
            func.row_number()
            .over(
                partition_by=KycVerification.user_id,
                order_by=(
                    KycVerification.updated_at.desc(),
                    KycVerification.created_at.desc(),
                    KycVerification.id.desc(),
                ),
            )
            .label("row_number"),
        )
    ).subquery()
    approved_kyc_users = db.scalar(
        select(func.count()).select_from(latest_kyc).where(
            latest_kyc.c.row_number == 1, latest_kyc.c.status == "approved"
        )
    ) or 0
    in_review_users = db.scalar(
        select(func.count()).select_from(latest_kyc).where(
            latest_kyc.c.row_number == 1,
            latest_kyc.c.status.in_(["pending", "in_review"]),
        )
    ) or 0

    successful_allocations = db.scalar(
        select(func.count(Transaction.id)).where(
            Transaction.type == "split_allocation",
            Transaction.status == "success",
            Transaction.currency == "NGN",
        )
    ) or 0
    successful_allocation_minor = db.scalar(
        select(func.coalesce(func.sum(Transaction.amount_minor), 0)).where(
            Transaction.type == "split_allocation",
            Transaction.status == "success",
            Transaction.currency == "NGN",
        )
    ) or 0

    recent_users = db.scalars(select(User).order_by(User.created_at.desc()).limit(6)).all()
    user_ids = [row.id for row in recent_users]
    kyc_statuses = _latest_kyc_statuses(db, user_ids)
    activity_rows = db.execute(
        select(Transaction, User.full_name)
        .join(User, User.id == Transaction.user_id)
        .order_by(Transaction.created_at.desc())
        .limit(8)
    ).all()

    _audit_read(db, admin, "admin.overview_viewed")
    return {
        "metrics": {
            "total_users": total_users,
            "active_users": active_users,
            "kyc_approved_users": approved_kyc_users,
            "kyc_in_review_users": in_review_users,
            "successful_allocations": successful_allocations,
            "successful_allocation_minor": int(successful_allocation_minor),
            "currency": "NGN",
        },
        "recent_users": [_user_row(user, kyc_statuses.get(str(user.id))) for user in recent_users],
        "recent_activity": [
            {
                "id": str(transaction.id),
                "user_name": user_name,
                "type": transaction.type,
                "amount_minor": transaction.amount_minor,
                "currency": transaction.currency,
                "status": transaction.status,
                "created_at": transaction.created_at.isoformat() if transaction.created_at else None,
            }
            for transaction, user_name in activity_rows
        ],
        "generated_at": datetime.now(timezone.utc).isoformat(),
    }


@router.get("/transactions")
def admin_transactions(
    search: str | None = Query(default=None, max_length=100),
    status: str | None = Query(default=None, pattern="^(pending|success|failed|retrying)$"),
    limit: int = Query(default=20, ge=1, le=100),
    offset: int = Query(default=0, ge=0),
    admin: User = Depends(require_admin_user),
    db: Session = Depends(get_db),
):
    query = select(Transaction, User).join(User, User.id == Transaction.user_id)
    count_query = select(func.count(Transaction.id)).join(User, User.id == Transaction.user_id)
    if status:
        query = query.where(Transaction.status == status)
        count_query = count_query.where(Transaction.status == status)
    if search and search.strip():
        term = f"%{search.strip()}%"
        predicate = or_(
            Transaction.description.ilike(term),
            Transaction.type.ilike(term),
            User.full_name.ilike(term),
            User.email.ilike(term),
        )
        query = query.where(predicate)
        count_query = count_query.where(predicate)
    total = db.scalar(count_query) or 0
    rows = db.execute(
        query.order_by(Transaction.created_at.desc(), Transaction.id.desc())
        .offset(offset)
        .limit(limit)
    ).all()
    _audit_read(db, admin, "admin.transactions_viewed", metadata={"result_count": len(rows), "offset": offset})
    return {
        "items": [
            {
                "id": str(transaction.id),
                "user_id": str(user.id),
                "user_name": user.full_name,
                "user_email": user.email,
                "type": transaction.type,
                "description": transaction.description or "",
                "amount_minor": transaction.amount_minor,
                "currency": transaction.currency,
                "status": transaction.status,
                "created_at": transaction.created_at.isoformat() if transaction.created_at else None,
            }
            for transaction, user in rows
        ],
        "total": total,
        "limit": limit,
        "offset": offset,
    }


@router.get("/destinations")
def admin_destinations(
    search: str | None = Query(default=None, max_length=100),
    kind: str = Query(default="all", pattern="^(all|wallet|beneficiary)$"),
    status: str | None = Query(default=None, pattern="^(active|inactive)$"),
    limit: int = Query(default=20, ge=1, le=100),
    offset: int = Query(default=0, ge=0),
    admin: User = Depends(require_admin_user),
    db: Session = Depends(get_db),
):
    wallet_query = select(Wallet, User).join(User, User.id == Wallet.user_id)
    wallet_count = select(func.count(Wallet.id)).join(User, User.id == Wallet.user_id)
    beneficiary_query = select(Beneficiary, User).join(User, User.id == Beneficiary.user_id)
    beneficiary_count = select(func.count(Beneficiary.id)).join(User, User.id == Beneficiary.user_id)
    if status:
        wallet_query = wallet_query.where(Wallet.status == status)
        wallet_count = wallet_count.where(Wallet.status == status)
        beneficiary_query = beneficiary_query.where(Beneficiary.status == status)
        beneficiary_count = beneficiary_count.where(Beneficiary.status == status)
    if search and search.strip():
        term = f"%{search.strip()}%"
        wallet_filter = or_(Wallet.name.ilike(term), User.full_name.ilike(term), User.email.ilike(term))
        beneficiary_filter = or_(Beneficiary.display_name.ilike(term), Beneficiary.provider.ilike(term), User.full_name.ilike(term), User.email.ilike(term))
        wallet_query = wallet_query.where(wallet_filter)
        wallet_count = wallet_count.where(wallet_filter)
        beneficiary_query = beneficiary_query.where(beneficiary_filter)
        beneficiary_count = beneficiary_count.where(beneficiary_filter)
    wallet_total = 0 if kind == "beneficiary" else (db.scalar(wallet_count) or 0)
    beneficiary_total = 0 if kind == "wallet" else (db.scalar(beneficiary_count) or 0)
    candidates = []
    candidate_limit = offset + limit
    if kind in {"all", "wallet"}:
        candidates.extend(("wallet", record, owner) for record, owner in db.execute(
            wallet_query.order_by(Wallet.created_at.desc(), Wallet.id.desc()).limit(candidate_limit)
        ).all())
    if kind in {"all", "beneficiary"}:
        candidates.extend(("beneficiary", record, owner) for record, owner in db.execute(
            beneficiary_query.order_by(Beneficiary.created_at.desc(), Beneficiary.id.desc()).limit(candidate_limit)
        ).all())
    candidates.sort(key=lambda item: (item[1].created_at, str(item[1].id)), reverse=True)
    selected = candidates[offset:offset + limit]
    items = []
    for record_kind, record, owner in selected:
        item = {
            "id": str(record.id),
            "kind": record_kind,
            "owner_id": str(owner.id),
            "owner_name": owner.full_name,
            "owner_email": owner.email,
            "name": record.name if record_kind == "wallet" else record.display_name,
            "status": record.status,
            "created_at": record.created_at.isoformat() if record.created_at else None,
        }
        if record_kind == "wallet":
            item.update({"currency": record.currency, "provider": None, "masked_destination": None})
        else:
            item.update({
                "currency": None,
                "provider": record.provider,
                "masked_destination": masked_destination(record.protected_destination_reference),
            })
        items.append(item)
    _audit_read(db, admin, "admin.destinations_viewed", metadata={"kind": kind, "result_count": len(items), "offset": offset})
    return {"items": items, "total": wallet_total + beneficiary_total, "limit": limit, "offset": offset}


@router.get("/split-rules")
def admin_split_rules(
    search: str | None = Query(default=None, max_length=100),
    status: str = Query(default="all", pattern="^(all|active|inactive)$"),
    limit: int = Query(default=20, ge=1, le=100),
    offset: int = Query(default=0, ge=0),
    admin: User = Depends(require_admin_user),
    db: Session = Depends(get_db),
):
    query = select(SplitRule, User).join(User, User.id == SplitRule.user_id)
    count_query = select(func.count(SplitRule.id)).join(User, User.id == SplitRule.user_id)
    if status == "active":
        query = query.where(SplitRule.is_active.is_(True))
        count_query = count_query.where(SplitRule.is_active.is_(True))
    elif status == "inactive":
        query = query.where(SplitRule.is_active.is_(False))
        count_query = count_query.where(SplitRule.is_active.is_(False))
    if search and search.strip():
        term = f"%{search.strip()}%"
        predicate = or_(SplitRule.name.ilike(term), User.full_name.ilike(term), User.email.ilike(term))
        query = query.where(predicate)
        count_query = count_query.where(predicate)
    total = db.scalar(count_query) or 0
    rows = db.execute(
        query.order_by(SplitRule.created_at.desc(), SplitRule.id.desc()).offset(offset).limit(limit)
    ).all()
    wallet_ids = {rule.destination_id for rule, _ in rows if rule.destination_type == "wallet"}
    beneficiary_ids = {rule.destination_id for rule, _ in rows if rule.destination_type == "beneficiary"}
    wallet_names = {row.id: row.name for row in db.scalars(select(Wallet).where(Wallet.id.in_(wallet_ids))).all()} if wallet_ids else {}
    beneficiary_names = {row.id: row.display_name for row in db.scalars(select(Beneficiary).where(Beneficiary.id.in_(beneficiary_ids))).all()} if beneficiary_ids else {}
    _audit_read(db, admin, "admin.split_rules_viewed", metadata={"result_count": len(rows), "offset": offset})
    return {
        "items": [
            {
                "id": str(rule.id),
                "user_id": str(owner.id),
                "user_name": owner.full_name,
                "user_email": owner.email,
                "name": rule.name,
                "destination_type": rule.destination_type,
                "destination_name": wallet_names.get(rule.destination_id) or beneficiary_names.get(rule.destination_id) or "Unavailable destination",
                "allocation_type": rule.allocation_type,
                "fixed_amount_minor": rule.fixed_amount_minor,
                "percentage_basis_points": rule.percentage_basis_points,
                "priority": rule.priority,
                "is_active": rule.is_active,
                "created_at": rule.created_at.isoformat() if rule.created_at else None,
            }
            for rule, owner in rows
        ],
        "total": total,
        "limit": limit,
        "offset": offset,
    }


def _latest_kyc_subquery():
    return (
        select(
            KycVerification.user_id.label("user_id"),
            KycVerification.status.label("status"),
            func.row_number()
            .over(
                partition_by=KycVerification.user_id,
                order_by=(
                    KycVerification.updated_at.desc(),
                    KycVerification.created_at.desc(),
                    KycVerification.id.desc(),
                ),
            )
            .label("row_number"),
        )
    ).subquery()


@router.get("/users")
def list_users(
    search: str | None = Query(default=None, max_length=100),
    verification: str | None = Query(default=None, pattern="^(verified|unverified)$"),
    limit: int = Query(default=10, ge=1, le=100),
    offset: int = Query(default=0, ge=0),
    admin: User = Depends(require_admin_user),
    db: Session = Depends(get_db),
):
    latest_kyc = _latest_kyc_subquery()
    join_condition = (latest_kyc.c.user_id == User.id) & (latest_kyc.c.row_number == 1)
    query = select(User).outerjoin(latest_kyc, join_condition)
    count_query = select(func.count(User.id)).outerjoin(latest_kyc, join_condition)
    if search and search.strip():
        term = f"%{search.strip()}%"
        predicate = or_(User.full_name.ilike(term), User.email.ilike(term))
        query = query.where(predicate)
        count_query = count_query.where(predicate)
    if verification == "verified":
        query = query.where(latest_kyc.c.status == "approved")
        count_query = count_query.where(latest_kyc.c.status == "approved")
    elif verification == "unverified":
        predicate = or_(latest_kyc.c.status.is_(None), latest_kyc.c.status != "approved")
        query = query.where(predicate)
        count_query = count_query.where(predicate)
    total = db.scalar(count_query) or 0
    rows = db.scalars(
        query.with_only_columns(User)
        .order_by(User.created_at.desc(), User.id.desc())
        .offset(offset)
        .limit(limit)
    ).all()
    statuses = _latest_kyc_statuses(db, [row.id for row in rows])
    row_ids = [row.id for row in rows]
    latest_income_rows = db.scalars(
        select(IncomeEvent)
        .where(IncomeEvent.user_id.in_(row_ids))
        .order_by(IncomeEvent.received_at.desc(), IncomeEvent.id.desc())
    ).all() if row_ids else []
    latest_income = {}
    for event in latest_income_rows:
        latest_income.setdefault(event.user_id, event)
    allocated_rows = db.execute(
        select(Transaction.user_id, func.coalesce(func.sum(Transaction.amount_minor), 0))
        .where(
            Transaction.user_id.in_(row_ids),
            Transaction.type == "split_allocation",
            Transaction.status == "success",
            Transaction.currency == "NGN",
        )
        .group_by(Transaction.user_id)
    ).all() if row_ids else []
    allocated_by_user = {user_id: int(amount or 0) for user_id, amount in allocated_rows}
    items = []
    for user in rows:
        item = _user_row(user, statuses.get(str(user.id)))
        income = latest_income.get(user.id)
        already_executed = bool(
            income
            and db.scalar(
                select(SplitExecution.id).where(
                    SplitExecution.user_id == user.id,
                    SplitExecution.pay_cycle_key == income.pay_cycle_key,
                )
            )
        )
        item["latest_income"] = {
            "id": str(income.id),
            "amount_minor": income.amount_minor,
            "currency": income.currency,
            "pay_cycle_key": income.pay_cycle_key,
            "received_at": income.received_at.isoformat() if income.received_at else None,
            "is_simulated": income.is_simulated,
            "already_executed": already_executed,
        } if income else None
        item["total_allocated_minor"] = allocated_by_user.get(user.id, 0)
        items.append(item)
    _audit_read(
        db,
        admin,
        "admin.users_viewed",
        metadata={"result_count": len(rows), "offset": offset, "verification": verification or "all"},
    )
    return {
        "items": items,
        "total": total,
        "limit": limit,
        "sandbox_payouts_enabled": _sandbox_payouts_enabled(),
        "offset": offset,
    }


def _get_target_user(db: Session, raw_id: str) -> User:
    try:
        user_id = uuid.UUID(raw_id)
    except ValueError as exc:
        raise ApiError(404, "NOT_FOUND", "User record not found.") from exc
    user = db.get(User, user_id)
    if user is None:
        raise ApiError(404, "NOT_FOUND", "User record not found.")
    return user


def _mask_account_number(value: object) -> str:
    digits = "".join(character for character in str(value or "") if character.isdigit())
    return f"••••{digits[-4:]}" if len(digits) >= 4 else "••••"


def _salary_account_summary(db: Session, user: User) -> dict:
    record = db.scalar(
        select(HePaidVirtualAccount)
        .where(HePaidVirtualAccount.user_id == user.id)
        .order_by(HePaidVirtualAccount.updated_at.desc(), HePaidVirtualAccount.id.desc())
        .limit(1)
    )
    if record is None:
        return {"provider": None, "status": "not_started", "account_name": None, "accounts": []}
    accounts = []
    for item in record.accounts or []:
        if not isinstance(item, dict):
            continue
        accounts.append({
            "bank_name": str(item.get("bank_name") or "—"),
            "account_name": str(item.get("account_name") or record.account_name or user.full_name),
            "masked_account_number": _mask_account_number(item.get("account_number")),
        })
    return {
        "provider": "HePaid",
        "status": record.status,
        "account_name": record.account_name or user.full_name,
        "accounts": accounts,
    }


@router.get("/users/{user_id}")
def get_user_detail(
    user_id: str,
    admin: User = Depends(require_admin_user),
    db: Session = Depends(get_db),
):
    target = _get_target_user(db, user_id)
    kyc_status = _latest_kyc_statuses(db, [target.id]).get(str(target.id), "not_started")
    latest_kyc = db.scalar(
        select(KycVerification)
        .where(KycVerification.user_id == target.id)
        .order_by(
            KycVerification.updated_at.desc(),
            KycVerification.created_at.desc(),
            KycVerification.id.desc(),
        )
        .limit(1)
    )
    counts = {
        "wallets": db.scalar(
            select(func.count(Wallet.id)).where(Wallet.user_id == target.id, Wallet.status == "active")
        ) or 0,
        "beneficiaries": db.scalar(
            select(func.count(Beneficiary.id)).where(Beneficiary.user_id == target.id)
        ) or 0,
        "active_split_rules": db.scalar(
            select(func.count(SplitRule.id)).where(
                SplitRule.user_id == target.id, SplitRule.is_active.is_(True)
            )
        ) or 0,
        "transactions": db.scalar(
            select(func.count(Transaction.id)).where(Transaction.user_id == target.id)
        ) or 0,
    }
    latest_income = db.scalar(
        select(IncomeEvent)
        .where(IncomeEvent.user_id == target.id)
        .order_by(IncomeEvent.received_at.desc(), IncomeEvent.id.desc())
        .limit(1)
    )
    total_allocated_minor = db.scalar(
        select(func.coalesce(func.sum(Transaction.amount_minor), 0)).where(
            Transaction.user_id == target.id,
            Transaction.type == "split_allocation",
            Transaction.status == "success",
        )
    ) or 0
    _audit_read(
        db,
        admin,
        "admin.user_profile_viewed",
        entity_id=target.id,
        metadata={"section": "profile"},
    )
    return {
        "id": str(target.id),
        "full_name": target.full_name,
        "email": target.email,
        "country_code": target.country_code,
        "joined_at": target.created_at.isoformat() if target.created_at else None,
        "account_status": target.status,
        "email_verified_at": target.email_verified_at.isoformat()
        if target.email_verified_at
        else None,
        "kyc_status": kyc_status,
        "pay_day": target.pay_day,
        "counts": counts,
        "account_details": _salary_account_summary(db, target),
        "financial_summary": {
            "latest_income_minor": latest_income.amount_minor if latest_income else None,
            "latest_income_currency": latest_income.currency if latest_income else None,
            "latest_income_received_at": latest_income.received_at.isoformat()
            if latest_income and latest_income.received_at
            else None,
            "latest_income_is_simulated": latest_income.is_simulated if latest_income else None,
            "total_allocated_minor": int(total_allocated_minor),
        },
        "verification": {
            "status": kyc_status,
            "provider": latest_kyc.provider if latest_kyc else None,
            "submitted_at": latest_kyc.submitted_at.isoformat()
            if latest_kyc and latest_kyc.submitted_at
            else None,
            "verified_at": latest_kyc.verified_at.isoformat()
            if latest_kyc and latest_kyc.verified_at
            else None,
        },
    }


def _salary_execution_preview(db: Session, target: User, income_event_id: uuid.UUID) -> dict:
    event = db.scalar(
        select(IncomeEvent).where(
            IncomeEvent.id == income_event_id,
            IncomeEvent.user_id == target.id,
        )
    )
    if event is None:
        raise ApiError(404, "NOT_FOUND", "Income event not found for this user.")
    latest_event_id = db.scalar(
        select(IncomeEvent.id)
        .where(IncomeEvent.user_id == target.id)
        .order_by(IncomeEvent.received_at.desc(), IncomeEvent.id.desc())
        .limit(1)
    )
    if latest_event_id != event.id:
        raise ApiError(409, "STALE_INCOME_EVENT", "Only the latest recorded income event can be executed.")
    if event.status != "recorded":
        raise ApiError(409, "INCOME_NOT_READY", "This income event is not ready for execution.")
    if event.currency != "NGN":
        raise ApiError(422, "UNSUPPORTED_CURRENCY", "The configured HePaid sandbox flow supports NGN only.")
    prior = db.scalar(
        select(SplitExecution.id).where(
            SplitExecution.user_id == target.id,
            SplitExecution.pay_cycle_key == event.pay_cycle_key,
        )
    )
    if prior:
        raise ApiError(409, "DUPLICATE_EXECUTION", "This pay cycle has already been executed.")

    plan = split_rule_service.preview_split(
        db, target, income_amount_minor=event.amount_minor, currency=event.currency
    )
    if not plan["allocations"] or plan["total_allocated_minor"] <= 0:
        raise ApiError(409, "NO_ACTIVE_SPLIT_RULES", "No active split allocations are available for this income event.")

    rules = db.scalars(
        select(SplitRule).where(
            SplitRule.user_id == target.id,
            SplitRule.is_active.is_(True),
        )
    ).all()
    rules_by_id = {str(rule.id): rule for rule in rules}
    wallet_ids = {rule.destination_id for rule in rules if rule.destination_type == "wallet"}
    beneficiary_ids = {rule.destination_id for rule in rules if rule.destination_type == "beneficiary"}
    wallet_rows = db.scalars(
        select(Wallet).where(Wallet.user_id == target.id, Wallet.id.in_(wallet_ids))
    ).all() if wallet_ids else []
    wallet_labels = {row.id: row.name for row in wallet_rows if row.status == "active"}
    beneficiary_rows = db.scalars(
        select(Beneficiary).where(
            Beneficiary.user_id == target.id,
            Beneficiary.id.in_(beneficiary_ids),
        )
    ).all() if beneficiary_ids else []
    beneficiaries_by_id = {row.id: row for row in beneficiary_rows}
    safe_allocations = []
    beneficiary_total = 0
    for allocation in plan["allocations"]:
        rule = rules_by_id.get(allocation["rule_id"])
        if rule is None:
            raise ApiError(409, "PLAN_CHANGED", "A split destination changed; review the plan again.")
        if rule.destination_type == "wallet":
            destination_label = wallet_labels.get(rule.destination_id)
            if not destination_label:
                raise ApiError(422, "INVALID_DESTINATION", "A split wallet is unavailable.")
        else:
            beneficiary = beneficiaries_by_id.get(rule.destination_id)
            if beneficiary is None or beneficiary.status != "active" or not beneficiary.protected_destination_reference:
                raise ApiError(422, "INVALID_DESTINATION", "A payout beneficiary is unavailable or incomplete.")
            beneficiary_total += allocation["amount_minor"]
            destination_label = beneficiary.display_name
        safe_allocations.append({
            "label": allocation["label"],
            "amount_minor": allocation["amount_minor"],
            "destination_type": rule.destination_type,
            "destination_label": destination_label,
        })

    if beneficiary_total:
        latest_kyc_status = db.scalar(
            select(KycVerification.status)
            .where(KycVerification.user_id == target.id)
            .order_by(KycVerification.created_at.desc())
            .limit(1)
        )
        if latest_kyc_status != "approved":
            raise ApiError(403, "KYC_REQUIRED", "Complete identity verification before sandbox payout.")
        if beneficiary_total > get_settings().verified_disbursement_limit_minor:
            raise ApiError(422, "TIER_LIMIT_EXCEEDED", "Planned beneficiary transfers exceed the verified account limit.")

    return {
        "income_event_id": str(event.id),
        "pay_cycle_key": event.pay_cycle_key,
        "currency": event.currency,
        "income_amount_minor": event.amount_minor,
        "is_simulated": event.is_simulated,
        "allocations": safe_allocations,
        "total_allocated_minor": plan["total_allocated_minor"],
        "remaining_minor": plan["remaining_minor"],
        "beneficiary_transfer_minor": beneficiary_total,
        "sandbox": True,
    }


@router.get("/users/{user_id}/salary-preview")
def salary_execution_preview(
    user_id: str,
    income_event_id: uuid.UUID = Query(...),
    admin: User = Depends(require_admin_user),
    db: Session = Depends(get_db),
):
    _get_sandbox_provider()
    target = _get_target_user(db, user_id)
    if target.status != "active":
        raise ApiError(409, "USER_NOT_ACTIVE", "Only active user accounts can be executed.")
    preview = _salary_execution_preview(db, target, income_event_id)
    _audit_read(
        db,
        admin,
        "admin.salary_execution_previewed",
        entity_id=target.id,
        metadata={"pay_cycle_key": preview["pay_cycle_key"], "income_event_id": str(income_event_id)},
    )
    return preview


@router.post("/users/{user_id}/pay-salary")
def pay_salary(
    user_id: str,
    payload: SalaryExecutionRequest,
    idempotency_key: str = Header(alias="Idempotency-Key", min_length=16, max_length=128),
    admin: User = Depends(require_admin_user),
    db: Session = Depends(get_db),
):
    provider = _get_sandbox_provider()
    target = _get_target_user(db, user_id)
    if target.status != "active":
        raise ApiError(409, "USER_NOT_ACTIVE", "Only active user accounts can be executed.")
    event = db.scalar(
        select(IncomeEvent).where(
            IncomeEvent.id == payload.income_event_id,
            IncomeEvent.user_id == target.id,
        )
    )
    if event is None:
        raise ApiError(404, "NOT_FOUND", "Income event not found for this user.")
    prior_key = db.scalar(
        select(SplitExecution).where(
            SplitExecution.user_id == target.id,
            SplitExecution.idempotency_key == idempotency_key,
        )
    )
    if prior_key:
        if prior_key.income_event_id != event.id:
            raise ApiError(409, "IDEMPOTENCY_KEY_REUSED", "This idempotency key belongs to a different event.")
        return {
            "execution_id": str(prior_key.id),
            "status": prior_key.status,
            "pay_cycle_key": prior_key.pay_cycle_key,
            "currency": prior_key.currency,
            "total_income_minor": prior_key.total_income_minor,
            "total_allocated_minor": prior_key.total_allocated_minor,
            "remaining_minor": prior_key.remaining_minor,
            "replayed": True,
        }

    preview = _salary_execution_preview(db, target, payload.income_event_id)
    if (
        payload.expected_total_allocated_minor != preview["total_allocated_minor"]
        or payload.expected_remaining_minor != preview["remaining_minor"]
    ):
        raise ApiError(409, "PLAN_CHANGED", "The split plan changed since preview; review and confirm the updated plan.")
    audit(
        db,
        "admin.salary_execution_requested",
        user_id=admin.id,
        entity_type="user",
        entity_id=target.id,
        metadata={
            "pay_cycle_key": event.pay_cycle_key,
            "income_event_id": str(event.id),
            "total_allocated_minor": preview["total_allocated_minor"],
            "sandbox": True,
        },
    )
    db.commit()
    execution, replayed = execution_service.execute_split(
        db,
        target,
        income_event_id=event.id,
        idempotency_key=idempotency_key,
        expected_total_allocated_minor=payload.expected_total_allocated_minor,
        expected_remaining_minor=payload.expected_remaining_minor,
        provider=provider,
    )
    _audit_read(
        db,
        admin,
        "admin.salary_execution_completed",
        entity_id=target.id,
        metadata={
            "execution_id": str(execution.id),
            "status": execution.status,
            "sandbox": True,
        },
    )
    return {
        "execution_id": str(execution.id),
        "status": execution.status,
        "pay_cycle_key": execution.pay_cycle_key,
        "currency": execution.currency,
        "total_income_minor": execution.total_income_minor,
        "total_allocated_minor": execution.total_allocated_minor,
        "remaining_minor": execution.remaining_minor,
        "replayed": replayed,
    }


@router.get("/users/{user_id}/transactions")
def get_user_transactions(
    user_id: str,
    search: str | None = Query(default=None, max_length=100),
    limit: int = Query(default=10, ge=1, le=100),
    offset: int = Query(default=0, ge=0),
    admin: User = Depends(require_admin_user),
    db: Session = Depends(get_db),
):
    target = _get_target_user(db, user_id)
    query = select(Transaction).where(Transaction.user_id == target.id)
    if search and search.strip():
        term = f"%{search.strip()}%"
        query = query.where(or_(Transaction.description.ilike(term), Transaction.type.ilike(term)))
    total = db.scalar(select(func.count()).select_from(query.subquery())) or 0
    rows = db.scalars(
        query.order_by(Transaction.created_at.desc(), Transaction.id.desc())
        .offset(offset)
        .limit(limit)
    ).all()
    _audit_read(
        db,
        admin,
        "admin.user_financial_activity_viewed",
        entity_id=target.id,
        metadata={"section": "transactions", "result_count": len(rows), "offset": offset},
    )
    return {
        "items": [
            {
                "id": str(row.id),
                "type": row.type,
                "description": row.description or "",
                "amount_minor": row.amount_minor,
                "currency": row.currency,
                "status": row.status,
                "created_at": row.created_at.isoformat() if row.created_at else None,
            }
            for row in rows
        ],
        "total": total,
        "limit": limit,
        "offset": offset,
    }


@router.get("/users/{user_id}/splits")
def get_user_splits(
    user_id: str,
    admin: User = Depends(require_admin_user),
    db: Session = Depends(get_db),
):
    target = _get_target_user(db, user_id)
    rows = db.scalars(
        select(SplitRule)
        .where(SplitRule.user_id == target.id)
        .order_by(SplitRule.priority, SplitRule.created_at, SplitRule.id)
        .limit(100)
    ).all()
    wallet_ids = {row.destination_id for row in rows if row.destination_type == "wallet"}
    beneficiary_ids = {row.destination_id for row in rows if row.destination_type == "beneficiary"}
    wallets = {
        row.id: row.name
        for row in db.scalars(
            select(Wallet).where(Wallet.user_id == target.id, Wallet.id.in_(wallet_ids))
        ).all()
    } if wallet_ids else {}
    beneficiaries = {
        row.id: row.display_name
        for row in db.scalars(
            select(Beneficiary).where(
                Beneficiary.user_id == target.id, Beneficiary.id.in_(beneficiary_ids)
            )
        ).all()
    } if beneficiary_ids else {}
    _audit_read(
        db,
        admin,
        "admin.user_financial_activity_viewed",
        entity_id=target.id,
        metadata={"section": "splits", "result_count": len(rows)},
    )
    return {
        "items": [
            {
                "id": str(row.id),
                "name": row.name,
                "destination_type": row.destination_type,
                "destination_label": wallets.get(row.destination_id)
                or beneficiaries.get(row.destination_id)
                or "Unavailable destination",
                "allocation_type": row.allocation_type,
                "fixed_amount_minor": row.fixed_amount_minor,
                "percentage_basis_points": row.percentage_basis_points,
                "is_active": row.is_active,
                "created_at": row.created_at.isoformat() if row.created_at else None,
            }
            for row in rows
        ],
        "total": len(rows),
    }


@router.get("/users/{user_id}/wallets")
def get_user_wallets(
    user_id: str,
    admin: User = Depends(require_admin_user),
    db: Session = Depends(get_db),
):
    target = _get_target_user(db, user_id)
    rows = db.scalars(
        select(Wallet).where(Wallet.user_id == target.id).order_by(Wallet.created_at.desc()).limit(100)
    ).all()
    items = []
    for wallet in rows:
        account = db.scalar(
            select(Account).where(
                Account.owner_user_id == target.id,
                Account.account_code == f"wallet:{wallet.id}",
                Account.currency == wallet.currency,
            )
        )
        balance = ledger_service.get_posted_balance(db, account.id, wallet.currency) if account else 0
        items.append({
            "id": str(wallet.id),
            "name": wallet.name,
            "currency": wallet.currency,
            "status": wallet.status,
            "balance_minor": balance,
            "created_at": wallet.created_at.isoformat() if wallet.created_at else None,
        })
    _audit_read(
        db,
        admin,
        "admin.user_financial_activity_viewed",
        entity_id=target.id,
        metadata={"section": "wallets", "result_count": len(items)},
    )
    return {"items": items, "total": len(items)}


@router.get("/users/{user_id}/beneficiaries")
def get_user_beneficiaries(
    user_id: str,
    admin: User = Depends(require_admin_user),
    db: Session = Depends(get_db),
):
    target = _get_target_user(db, user_id)
    rows = db.scalars(
        select(Beneficiary)
        .where(Beneficiary.user_id == target.id)
        .order_by(Beneficiary.created_at.desc())
        .limit(100)
    ).all()
    _audit_read(
        db,
        admin,
        "admin.user_financial_activity_viewed",
        entity_id=target.id,
        metadata={"section": "beneficiaries", "result_count": len(rows)},
    )
    return {
        "items": [
            {
                "id": str(row.id),
                "display_name": row.display_name,
                "beneficiary_type": row.beneficiary_type,
                "provider": row.provider,
                "masked_destination": masked_destination(row.protected_destination_reference),
                "status": row.status,
                "created_at": row.created_at.isoformat() if row.created_at else None,
            }
            for row in rows
        ],
        "total": len(rows),
    }

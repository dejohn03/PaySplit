"""Wallet endpoints (docs/API-Documentation.md §4)."""

import uuid

from fastapi import APIRouter, Depends, Query
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.api.errors import ApiError
from app.database import get_db
from app.models import ExecutionAllocation, SplitExecution, SplitRule, User, Wallet
from app.schemas.core import WalletCreate, WalletList, WalletPublic, WalletUpdate
from app.security.dependencies import get_current_user
from app.services import destinations_service, ledger_service
from app.services.pagination import paginate

router = APIRouter(prefix="/wallets", tags=["wallets"])


@router.get("", response_model=WalletList)
def list_wallets(
    limit: int = Query(20, ge=1, le=100),
    offset: int = Query(0, ge=0),
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    stmt = select(Wallet).where(Wallet.user_id == user.id).order_by(Wallet.created_at)
    rows, total = paginate(db, stmt, limit, offset)
    return {"items": rows, "total": total, "limit": limit, "offset": offset}


@router.post("", response_model=WalletPublic, status_code=201)
def create_wallet(
    payload: WalletCreate,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return destinations_service.create_wallet(db, user, name=payload.name, currency=payload.currency)


@router.get("/{wallet_id}", response_model=WalletPublic)
def get_wallet(
    wallet_id: str,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    import uuid

    try:
        parsed = uuid.UUID(wallet_id)
    except ValueError:
        from app.api.errors import ApiError

        raise ApiError(404, "NOT_FOUND", "Wallet not found.")
    return destinations_service.get_wallet(db, user, parsed)


@router.get("/{wallet_id}/summary")
def wallet_summary(
    wallet_id: str,
    limit: int = Query(50, ge=1, le=100),
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Return live wallet ledger balance and its split-allocation history."""
    try:
        parsed = uuid.UUID(wallet_id)
    except ValueError:
        raise ApiError(404, "NOT_FOUND", "Wallet not found.")
    wallet = destinations_service.get_wallet(db, user, parsed)
    account = ledger_service.ensure_wallet_account(db, wallet)
    db.commit()
    balance = ledger_service.get_posted_balance(db, account.id, wallet.currency)
    allocated = db.scalar(
        select(
            func.coalesce(
                func.sum(
                    func.coalesce(
                        ExecutionAllocation.actual_amount_minor,
                        ExecutionAllocation.planned_amount_minor,
                    )
                ),
                0,
            )
        )
        .join(SplitExecution, SplitExecution.id == ExecutionAllocation.execution_id)
        .where(
            SplitExecution.user_id == user.id,
            ExecutionAllocation.destination_type == "wallet",
            ExecutionAllocation.destination_id == wallet.id,
            ExecutionAllocation.status == "success",
        )
    )
    rows = db.execute(
        select(ExecutionAllocation, SplitExecution, SplitRule.name)
        .join(SplitExecution, SplitExecution.id == ExecutionAllocation.execution_id)
        .outerjoin(SplitRule, SplitRule.id == ExecutionAllocation.split_rule_id)
        .where(
            SplitExecution.user_id == user.id,
            ExecutionAllocation.destination_type == "wallet",
            ExecutionAllocation.destination_id == wallet.id,
        )
        .order_by(ExecutionAllocation.created_at.desc(), ExecutionAllocation.id.desc())
        .limit(limit)
    ).all()
    return {
        "wallet": wallet,
        "available_balance_minor": balance,
        "total_allocated_minor": int(allocated or 0),
        "allocations": [
            {
                "id": str(allocation.id),
                "reference": f"SPL-{str(execution.id)[:8].upper()}",
                "rule_name": rule_name or "Split allocation",
                "amount_minor": allocation.actual_amount_minor
                if allocation.actual_amount_minor is not None
                else allocation.planned_amount_minor,
                "currency": execution.currency,
                "status": allocation.status,
                "pay_cycle_key": execution.pay_cycle_key,
                "created_at": allocation.created_at,
            }
            for allocation, execution, rule_name in rows
        ],
    }


@router.patch("/{wallet_id}", response_model=WalletPublic)
def update_wallet(
    wallet_id: str,
    payload: WalletUpdate,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    import uuid

    from app.api.errors import ApiError

    try:
        parsed = uuid.UUID(wallet_id)
    except ValueError:
        raise ApiError(404, "NOT_FOUND", "Wallet not found.")
    return destinations_service.update_wallet(
        db, user, parsed, payload.model_dump(exclude_unset=True)
    )

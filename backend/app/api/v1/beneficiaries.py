"""Beneficiary endpoints (docs/API-Documentation.md §4)."""

import uuid

from fastapi import APIRouter, Depends, Query
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.api.errors import ApiError
from app.database import get_db
from app.models import Beneficiary, ExecutionAllocation, SplitExecution, SplitRule, User
from app.schemas.core import BeneficiaryCreate, BeneficiaryList, BeneficiaryPublic, BeneficiaryUpdate
from app.security.dependencies import get_current_user
from app.security.encryption import decrypt_details, masked_destination
from app.services import destinations_service
from app.services.pagination import paginate

router = APIRouter(prefix="/beneficiaries", tags=["beneficiaries"])


def _public(beneficiary: Beneficiary) -> BeneficiaryPublic:
    bank_name = None
    bank_code = None
    category = None
    narration = None
    if beneficiary.protected_destination_reference:
        try:
            payout_details = decrypt_details(beneficiary.protected_destination_reference)
            bank_name = payout_details.get("bank_name")
            bank_code = payout_details.get("bank_code")
            category = payout_details.get("category")
            narration = payout_details.get("narration")
        except ValueError:
            pass
    return BeneficiaryPublic(
        id=beneficiary.id,
        user_id=beneficiary.user_id,
        display_name=beneficiary.display_name,
        beneficiary_type=beneficiary.beneficiary_type,
        provider=beneficiary.provider,
        bank_name=bank_name,
        bank_code=bank_code,
        category=category,
        narration=narration,
        masked_destination=masked_destination(beneficiary.protected_destination_reference),
        status=beneficiary.status,
        created_at=beneficiary.created_at,
        updated_at=beneficiary.updated_at,
    )


def _parse_id(raw: str) -> uuid.UUID:
    try:
        return uuid.UUID(raw)
    except ValueError:
        raise ApiError(404, "NOT_FOUND", "Beneficiary not found.")


@router.get("", response_model=BeneficiaryList)
def list_beneficiaries(
    limit: int = Query(20, ge=1, le=100),
    offset: int = Query(0, ge=0),
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    stmt = (
        select(Beneficiary)
        .where(Beneficiary.user_id == user.id)
        .order_by(Beneficiary.created_at)
    )
    rows, total = paginate(db, stmt, limit, offset)
    return {"items": [_public(b) for b in rows], "total": total, "limit": limit, "offset": offset}


@router.post("", response_model=BeneficiaryPublic, status_code=201)
def create_beneficiary(
    payload: BeneficiaryCreate,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    beneficiary = destinations_service.create_beneficiary(
        db, user,
        display_name=payload.display_name,
        beneficiary_type=payload.beneficiary_type,
        provider=payload.provider,
        payout_details=payload.payout_details,
    )
    return _public(beneficiary)


@router.get("/{beneficiary_id}/summary")
def beneficiary_summary(
    beneficiary_id: str,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Return a user's beneficiary details and split-allocation history."""
    beneficiary = destinations_service.get_beneficiary(db, user, _parse_id(beneficiary_id))
    total_allocated = db.scalar(
        select(func.coalesce(func.sum(func.coalesce(
            ExecutionAllocation.actual_amount_minor,
            ExecutionAllocation.planned_amount_minor,
        )), 0))
        .join(SplitExecution, SplitExecution.id == ExecutionAllocation.execution_id)
        .where(
            SplitExecution.user_id == user.id,
            ExecutionAllocation.destination_type == "beneficiary",
            ExecutionAllocation.destination_id == beneficiary.id,
            ExecutionAllocation.status == "success",
        )
    )
    rows = db.execute(
        select(ExecutionAllocation, SplitExecution, SplitRule.name)
        .join(SplitExecution, SplitExecution.id == ExecutionAllocation.execution_id)
        .outerjoin(SplitRule, SplitRule.id == ExecutionAllocation.split_rule_id)
        .where(
            SplitExecution.user_id == user.id,
            ExecutionAllocation.destination_type == "beneficiary",
            ExecutionAllocation.destination_id == beneficiary.id,
        )
        .order_by(ExecutionAllocation.created_at.desc(), ExecutionAllocation.id.desc())
        .limit(100)
    ).all()
    return {
        "beneficiary": _public(beneficiary),
        "total_allocated_minor": int(total_allocated or 0),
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


@router.get("/{beneficiary_id}", response_model=BeneficiaryPublic)
def get_beneficiary(
    beneficiary_id: str,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return _public(destinations_service.get_beneficiary(db, user, _parse_id(beneficiary_id)))


@router.patch("/{beneficiary_id}", response_model=BeneficiaryPublic)
def update_beneficiary(
    beneficiary_id: str,
    payload: BeneficiaryUpdate,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    beneficiary = destinations_service.update_beneficiary(
        db, user, _parse_id(beneficiary_id), payload.model_dump(exclude_unset=True)
    )
    return _public(beneficiary)


@router.delete("/{beneficiary_id}", response_model=BeneficiaryPublic)
def delete_beneficiary(
    beneficiary_id: str,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Deactivation is soft and reversible via PATCH status=active."""
    beneficiary = destinations_service.deactivate_beneficiary(
        db, user, _parse_id(beneficiary_id)
    )
    return _public(beneficiary)

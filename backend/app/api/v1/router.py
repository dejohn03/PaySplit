"""Aggregates the /api/v1 routers."""

from fastapi import APIRouter

from app.api.v1 import auth, beneficiaries, income, split_rules, users, wallets

router = APIRouter()
router.include_router(auth.router)
router.include_router(users.router)
router.include_router(wallets.router)
router.include_router(beneficiaries.router)
router.include_router(income.router)
router.include_router(split_rules.router)

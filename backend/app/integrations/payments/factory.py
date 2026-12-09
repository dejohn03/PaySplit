"""Provider wiring.

Returns None until a real sandbox adapter is configured (Gate 0.2: Paystack
test-mode account not yet created). Wallet-only executions work without a
provider; beneficiary disbursements require one and fail fast with
PROVIDER_ERROR instead of being faked.
"""

from app.config import get_settings
from app.integrations.payments.port import PaymentProvider


def get_payment_provider() -> PaymentProvider | None:
    settings = get_settings()
    if settings.paystack_secret_key:
        # TODO(phase-7.3): return PaystackPaymentProvider(settings) once the
        # sandbox account/capabilities are verified (docs/Tool-Choices.md gate).
        return None
    return None

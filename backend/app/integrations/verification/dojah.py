"""Dojah (Nigeria) adapter — endpoint mapping pending Gate 0.1 verification.

The sandbox account does not exist yet (user-deferred), so live endpoint
paths/payloads are intentionally NOT guessed here: constructing the adapter
without verified mappings raises a clear PROVIDER_ERROR at call time instead
of silently calling the wrong API. Fill in from the Dojah sandbox docs once
Gate 0.1 (docs/Tool-Choices.md checklist) is executed.
"""

from app.integrations.verification.port import VerificationResult


class ProviderNotWiredError(RuntimeError):
    pass


class DojahVerificationProvider:
    name = "dojah"
    country_code = "NG"

    def start_verification(self, user) -> VerificationResult:
        raise ProviderNotWiredError(
            "Dojah sandbox endpoint mapping pending Gate 0.1 verification"
        )

    def get_status(self, provider_reference: str) -> VerificationResult:
        raise ProviderNotWiredError(
            "Dojah sandbox endpoint mapping pending Gate 0.1 verification"
        )

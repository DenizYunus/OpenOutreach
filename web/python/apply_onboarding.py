#!/usr/bin/env python
from __future__ import annotations

import json
import os
import sys
from pathlib import Path


ROOT = Path(__file__).resolve().parents[2]


def _bootstrap() -> None:
    if str(ROOT) not in sys.path:
        sys.path.insert(0, str(ROOT))
    os.environ.setdefault("DJANGO_SETTINGS_MODULE", "openoutreach.settings")
    import django

    django.setup()


def _text(payload: dict, key: str) -> str:
    return str(payload.get(key) or "").strip()


def _positive_int(payload: dict, key: str, fallback: int) -> int:
    try:
        value = int(payload.get(key) or fallback)
    except (TypeError, ValueError):
        return fallback
    return value if value > 0 else fallback


def main() -> None:
    payload = json.loads(sys.stdin.read() or "{}")
    _bootstrap()

    from django.core.management import call_command
    from openoutreach.core.conf import DEFAULT_CONNECT_DAILY_LIMIT, DEFAULT_FOLLOW_UP_DAILY_LIMIT
    from openoutreach.core.management.setup_crm import setup_crm
    from openoutreach.core.onboarding import OnboardConfig, apply, missing_keys
    from openoutreach.linkedin.models import LinkedInProfile

    call_command("migrate", "--no-input", verbosity=0)
    setup_crm()

    config = OnboardConfig(
        linkedin_email=_text(payload, "linkedinEmail"),
        linkedin_password=str(payload.get("linkedinPassword") or ""),
        campaign_name=_text(payload, "campaignName"),
        product_description=_text(payload, "productDescription"),
        campaign_objective=_text(payload, "campaignObjective"),
        booking_link=_text(payload, "bookingLink"),
        seed_urls=_text(payload, "seedUrls"),
        llm_api_key=str(payload.get("llmApiKey") or ""),
        ai_model=_text(payload, "aiModel"),
        llm_api_base=_text(payload, "llmApiBase"),
        newsletter=bool(payload.get("newsletter", False)),
        contribute_to_hub=bool(payload.get("contributeToHub", False)),
        connect_daily_limit=_positive_int(payload, "connectDailyLimit", DEFAULT_CONNECT_DAILY_LIMIT),
        follow_up_daily_limit=_positive_int(payload, "followUpDailyLimit", DEFAULT_FOLLOW_UP_DAILY_LIMIT),
        legal_acceptance=bool(payload.get("legalAcceptance", False)),
    )
    apply(config)

    updates = {}
    if "newsletter" in payload:
        updates["subscribe_newsletter"] = bool(payload.get("newsletter"))
    if "contributeToHub" in payload:
        updates["contribute_to_hub"] = bool(payload.get("contributeToHub"))
    if payload.get("markNewsletterProcessed"):
        updates["newsletter_processed"] = True
    if updates:
        LinkedInProfile.objects.filter(active=True).update(**updates)

    print(json.dumps({"ok": True, "missingKeys": sorted(missing_keys())}))


if __name__ == "__main__":
    main()

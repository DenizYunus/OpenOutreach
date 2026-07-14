#!/usr/bin/env python
from __future__ import annotations

import dataclasses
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


def _positive_int(value, fallback: int) -> int:
    try:
        parsed = int(value or fallback)
    except (TypeError, ValueError):
        return fallback
    return parsed if parsed > 0 else fallback


def main() -> None:
    payload = json.loads(sys.stdin.read() or "{}")
    _bootstrap()

    from openoutreach.core.conf import DEFAULT_EMAIL_DAILY_LIMIT
    from openoutreach.core.models import SiteConfig
    from openoutreach.emails.nudge import import_mailboxes

    config = SiteConfig.load()
    bettercontact_key = str(payload.get("bettercontactKey") or "").strip()
    if bettercontact_key:
        config.bettercontact_api_key = bettercontact_key
        config.save(update_fields=["bettercontact_api_key"])

    pasted = str(payload.get("mailboxes") or "")
    report = None
    if pasted.strip():
        report = import_mailboxes(
            pasted,
            daily_limit=_positive_int(payload.get("dailyLimit"), DEFAULT_EMAIL_DAILY_LIMIT),
        )

    print(json.dumps({
        "ok": True,
        "bettercontactConfigured": bool(SiteConfig.load().bettercontact_api_key),
        "report": dataclasses.asdict(report) if report else None,
    }))


if __name__ == "__main__":
    main()

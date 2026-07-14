#!/usr/bin/env python
from __future__ import annotations

import json
import os
import sys
from pathlib import Path


ROOT = Path(__file__).resolve().parents[2]
DB_PATH = ROOT / "data" / "db.sqlite3"


def _bootstrap() -> None:
    if str(ROOT) not in sys.path:
        sys.path.insert(0, str(ROOT))
    os.environ.setdefault("DJANGO_SETTINGS_MODULE", "openoutreach.settings")
    import django

    django.setup()


def _count_by(queryset, field: str) -> dict:
    from django.db.models import Count

    return {
        str(row[field] or "unknown"): row["count"]
        for row in queryset.values(field).annotate(count=Count("id")).order_by(field)
    }


def collect_status() -> dict:
    if not DB_PATH.exists():
        return {
            "dbReady": False,
            "databasePath": str(DB_PATH),
            "missingKeys": ["database"],
        }

    _bootstrap()

    from django.db import connection
    from openoutreach.core.onboarding import missing_keys
    from openoutreach.core.models import Campaign, SiteConfig, Task
    from openoutreach.crm.models import Deal, Lead
    from openoutreach.emails.models import Mailbox
    from openoutreach.linkedin.models import ActionLog, LinkedInProfile

    tables = set(connection.introspection.table_names())
    required_tables = {
        "core_siteconfig",
        "core_campaign",
        "core_task",
        "crm_lead",
        "crm_deal",
        "emails_mailbox",
        "linkedin_linkedinprofile",
    }
    if not required_tables.issubset(tables):
        return {
            "dbReady": False,
            "databasePath": str(DB_PATH),
            "missingTables": sorted(required_tables - tables),
            "missingKeys": ["migrations"],
        }

    config = SiteConfig.load()
    active_profile = LinkedInProfile.objects.filter(active=True).select_related("user").first()
    mailboxes = list(Mailbox.objects.all())
    task_queryset = Task.objects.all()
    deal_queryset = Deal.objects.all()

    return {
        "dbReady": True,
        "databasePath": str(DB_PATH),
        "missingKeys": sorted(missing_keys()),
        "config": {
            "aiModel": config.ai_model,
            "llmConfigured": bool(config.ai_model and config.llm_api_key),
            "llmApiBaseConfigured": bool(config.llm_api_base),
            "bettercontactConfigured": bool(config.bettercontact_api_key),
            "contactsHubToken": bool(config.contacts_api_token),
            "contactsApiUrl": config.contacts_api_url or "https://hub.openoutreach.app",
        },
        "profile": None if active_profile is None else {
            "username": active_profile.user.username,
            "linkedinUsername": active_profile.linkedin_username,
            "active": active_profile.active,
            "legalAccepted": active_profile.legal_accepted,
            "newsletter": active_profile.subscribe_newsletter,
            "newsletterProcessed": active_profile.newsletter_processed,
            "contributeToHub": active_profile.contribute_to_hub,
            "connectDailyLimit": active_profile.connect_daily_limit,
            "followUpDailyLimit": active_profile.follow_up_daily_limit,
            "hasCookies": bool(active_profile.cookie_data),
        },
        "counts": {
            "campaigns": Campaign.objects.count(),
            "profiles": LinkedInProfile.objects.count(),
            "activeProfiles": LinkedInProfile.objects.filter(active=True).count(),
            "leads": Lead.objects.count(),
            "deals": deal_queryset.count(),
            "mailboxes": len(mailboxes),
            "tasks": task_queryset.count(),
            "actionsToday": ActionLog.objects.count(),
        },
        "dealsByState": _count_by(deal_queryset, "state"),
        "tasksByStatus": _count_by(task_queryset, "status"),
        "tasksByType": _count_by(task_queryset, "task_type"),
        "email": {
            "mailboxCount": len(mailboxes),
            "remainingToday": Mailbox.objects.remaining_today(),
            "mailboxes": [
                {
                    "username": box.username,
                    "fromAddress": box.from_address,
                    "dailyLimit": box.daily_limit,
                    "sentToday": box.sent_today(),
                    "headroomToday": box.headroom_today(),
                }
                for box in mailboxes
            ],
        },
    }


def main() -> None:
    try:
        print(json.dumps(collect_status(), default=str))
    except Exception as exc:
        print(json.dumps({"dbReady": False, "error": str(exc)}))
        raise


if __name__ == "__main__":
    main()

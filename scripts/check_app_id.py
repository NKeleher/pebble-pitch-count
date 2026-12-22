"""Stops a publish that wouldn't update our Pebble Appstore app.

`pebble publish` finds the app by its UUID in the signed-in account. With no
match it makes a second app, and can't be told not to. Run it with the Pebble
tool's own Python, signed in as the publish will be.
"""

import json
import os
import sys

from pebble_tool.commands.publish import DEFAULT_APPSTORE_API_BASE, PublishCommand

APP_ID = "ecef4eab430b42a09f56faa1"

with open("package.json", encoding="utf-8") as f:
    uuid = json.load(f)["pebble"]["uuid"]
api = DEFAULT_APPSTORE_API_BASE
token = os.getenv("PEBBLE_FIREBASE_ID_TOKEN", "").strip() or PublishCommand._github_oidc_token(api)
me = PublishCommand._get_me_context(api, token) if token else None
apps = ((me or {}).get("app_lookup") or {}).get("by_app_uuid") or {}
found = PublishCommand._lookup_app_id_case_insensitive(apps, uuid)
if found != APP_ID:
    sys.exit(f"Not publishing: this account has {found or 'no app'} for UUID {uuid}, not {APP_ID}.")
print(f"Publishing to {APP_ID}")

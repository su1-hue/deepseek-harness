"""agentiaDSH — policy engine + per-app access levels + audit log for the DSH SSO gateway.

Pure-stdlib mirror of ``packages/host/agentia-dsh/src/policy.ts``,
``apps.ts`` and ``log.ts``. The SSO gateway
(``~/.config/systems/user/dsh-gateway.py``) is the security boundary for every
share request that crosses it (session shares, Drive shares, ...); this module
is what the gateway imports to validate each request before granting it, and
to append the audit trail. The per-app access levels (v2) are the tool-boundary
gate: ``app_allows(app, cls)`` answers "may this app perform this class of
operation at its current level?".

Files (same home as the DSH host half, so both halves audit the same log):

- ``~/.dsh-agentia/policy.json``   the share policy
- ``~/.dsh-agentia/shares.jsonl``  append-only audit log (shared with the host)
- ``~/.dsh-agentia/pending.json``  the pending consent queue

Usage in the gateway::

    import agentia_policy

    # before granting a share:
    outcome = agentia_policy.check_share_request({
        "requestId": "req-…", "source": "session-share",
        "target": {"type": "session", "id": "sess-…", "title": "Weekly sync"},
        "recipient": {"sub": "su1@vr2.in", "email": "su1@vr2.in"},
        "permission": "view", "requestedAt": "2026-11-30T00:00:00Z",
    })
    if outcome["decision"] == "deny":
        return 403
    if outcome["decision"] == "pending":
        # the request is queued; the UI validates it in the Agentia section
        ...

Keep ``policy.ts`` and this module in lockstep — the shared test table lives
in ``tests/policy.spec.ts`` (TS) and ``test_agentia_policy.py`` (Python).
"""

from __future__ import annotations

import json
import os
import re
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

ENV_HOME = "AGENTIA_HOME"

#: Permission ranks for the max-permission comparison (mirror of policy.ts).
PERMISSION_RANK = {"view": 0, "edit": 1}

#: Tool classes and the minimum level that unlocks each (mirror of apps.ts).
APP_LEVELS = (0, 1, 2, 3)
CLASS_MIN_LEVEL = {"read": 1, "draft": 2, "write": 3}

#: The built-in catalog: harness Workspace apps + the Salesforce OAuth pilot.
APP_CATALOG: list[dict[str, Any]] = [
    {"id": "gmail", "source": "harness", "initialLevel": 1, "initialStatus": "connected"},
    {"id": "drive", "source": "harness", "initialLevel": 1, "initialStatus": "connected"},
    {"id": "docs", "source": "harness", "initialLevel": 0, "initialStatus": "connected"},
    {"id": "sheets", "source": "harness", "initialLevel": 0, "initialStatus": "connected"},
    {"id": "slides", "source": "harness", "initialLevel": 0, "initialStatus": "connected"},
    {"id": "chat", "source": "harness", "initialLevel": 0, "initialStatus": "connected"},
    {"id": "keep", "source": "harness", "initialLevel": 0, "initialStatus": "connected"},
    {"id": "apps-script", "source": "harness", "initialLevel": 0, "initialStatus": "connected"},
    {"id": "salesforce", "source": "oauth", "initialLevel": 0, "initialStatus": "off"},
]


def default_apps() -> dict[str, dict[str, Any]]:
    """Fresh per-app state for one person, from the built-in catalog."""
    return {
        entry["id"]: {
            "id": entry["id"],
            "status": entry["initialStatus"],
            "source": entry["source"],
            "level": entry["initialLevel"],
        }
        for entry in APP_CATALOG
    }


def app_allows(app: dict[str, Any], cls: str) -> bool:
    """Tool-boundary gate: may this app perform ``cls`` at its level?

    OFF (or not connected) allows nothing.
    """
    if app.get("status") != "connected":
        return False
    return app.get("level", 0) >= CLASS_MIN_LEVEL.get(cls, 99)


def app_capabilities(app: dict[str, Any]) -> dict[str, bool]:
    """The unlocked tool classes of one app."""
    return {cls: app_allows(app, cls) for cls in CLASS_MIN_LEVEL}


def merge_apps(stored: Any) -> dict[str, dict[str, Any]]:
    """Merge stored per-app state over the built-in defaults (mirror of mergeApps)."""
    apps = default_apps()
    if not isinstance(stored, dict):
        return apps
    for app_id, raw in stored.items():
        if not isinstance(raw, dict):
            continue
        if raw.get("status") not in ("connected", "connecting", "off"):
            continue
        if raw.get("level") not in APP_LEVELS:
            continue
        base = apps.get(app_id)
        name = raw.get("name")
        apps[app_id] = {
            "id": app_id,
            "name": name if isinstance(name, str) and name else (base or {}).get("name"),
            "status": raw["status"],
            "source": (base or {}).get("source", "oauth" if raw.get("source") == "oauth" else "harness"),
            "level": raw["level"],
        }
    return apps


def policy_from_raw(raw: Any) -> dict[str, Any]:
    """Normalize a raw stored policy (v1 files have no ``apps``) — mirror of policyFromRaw."""
    base = {
        "requireConsent": True,
        "logAll": True,
        "maxPermission": "view",
        "allowedRecipients": None,
        "deniedRecipients": [],
        "piiPatterns": [
            r"\b[\w.+-]+@[\w-]+\.[a-z]{2,}\b",
            "sk_test_",
            "6LdpuLQp",
        ],
        "apps": default_apps(),
    }
    if not isinstance(raw, dict):
        return base

    def strings(value: Any) -> list[str] | None:
        return [v for v in value if isinstance(v, str)] if isinstance(value, list) else None

    def clean_list(value: Any, fallback: Any) -> Any:
        cleaned = strings(value)
        return fallback if cleaned is None else cleaned

    return {
        "requireConsent": raw.get("requireConsent") if isinstance(raw.get("requireConsent"), bool) else base["requireConsent"],
        "logAll": raw.get("logAll") if isinstance(raw.get("logAll"), bool) else base["logAll"],
        "maxPermission": "edit" if raw.get("maxPermission") == "edit" else "view",
        "allowedRecipients": clean_list(raw.get("allowedRecipients"),
                                        None if raw.get("allowedRecipients") is None else base["allowedRecipients"]),
        "deniedRecipients": clean_list(raw.get("deniedRecipients"), base["deniedRecipients"]),
        "piiPatterns": clean_list(raw.get("piiPatterns"), base["piiPatterns"]),
        "apps": merge_apps(raw.get("apps")),
    }


#: The default policy (fresh copy per read; ``load_policy`` normalizes).
DEFAULT_POLICY: dict[str, Any] = policy_from_raw(None)


def agentia_home() -> Path:
    """Resolve the agentiaDSH home (``AGENTIA_HOME`` override, else ``~/.dsh-agentia``)."""
    override = os.environ.get(ENV_HOME)
    return Path(override) if override else Path.home() / ".dsh-agentia"


def _paths(home: Path) -> dict[str, Path]:
    return {"home": home, "policy": home / "policy.json",
            "log": home / "shares.jsonl", "pending": home / "pending.json"}


def load_policy(home: Path | None = None) -> dict[str, Any]:
    """Read the policy; fall back to the defaults when absent or invalid.

    v1 files (no ``apps`` field) migrate to the v2 shape through
    ``policy_from_raw``.
    """
    path = _paths(home or agentia_home())["policy"]
    try:
        data = json.loads(path.read_text("utf-8"))
    except (OSError, ValueError):
        return policy_from_raw(None)
    return policy_from_raw(data)


def _pii_match(pattern: str, candidate: str) -> bool:
    """Compile one pattern (invalid regexes fall back to a literal match)."""
    try:
        return re.search(pattern, candidate, re.IGNORECASE) is not None
    except re.error:
        return pattern.lower() in candidate.lower()


def evaluate(request: dict[str, Any], policy: dict[str, Any]) -> dict[str, Any]:
    """Evaluate one share request against one policy (mirror of evaluatePolicy).

    Returns ``{"status": "allow" | "deny" | "pending", "reasons": [...]}``.
    """
    reasons: list[str] = []
    recipient = request.get("recipient") or {}
    sub = recipient.get("sub", "")
    if sub in (policy.get("deniedRecipients") or []):
        reasons.append("recipient-denied")
    allowed = policy.get("allowedRecipients")
    if allowed is not None and sub not in allowed:
        reasons.append("recipient-not-allowed")
    permission = request.get("permission", "view")
    if PERMISSION_RANK.get(permission, 0) > PERMISSION_RANK.get(policy.get("maxPermission"), 0):
        reasons.append("permission-exceeds-max")
    if reasons:
        return {"status": "deny", "reasons": reasons}

    target = request.get("target") or {}
    surfaces = [target.get("title") or "", request.get("payloadSummary") or ""]
    surfaces = [s for s in surfaces if s]
    patterns = policy.get("piiPatterns") or []
    if any(_pii_match(p, s) for p in patterns for s in surfaces):
        return {"status": "pending", "reasons": ["pii-detected"]}
    if policy.get("requireConsent"):
        return {"status": "pending", "reasons": ["consent-required"]}
    return {"status": "allow", "reasons": []}


def log_event(event: str, home: Path | None = None, **fields: Any) -> dict[str, Any]:
    """Append one audit event to the shared JSONL log (timestamped now)."""
    paths = _paths(home or agentia_home())
    paths["home"].mkdir(parents=True, exist_ok=True)
    record = {"ts": datetime.now(timezone.utc).isoformat(), "event": event, **fields}
    with paths["log"].open("a", encoding="utf-8") as handle:
        handle.write(json.dumps(record, ensure_ascii=False) + "\n")
    return record


def read_log(home: Path | None = None, limit: int | None = None) -> list[dict[str, Any]]:
    """Read the audit log, oldest first; corrupt lines are skipped."""
    paths = _paths(home or agentia_home())
    if not paths["log"].exists():
        return []
    events: list[dict[str, Any]] = []
    for line in paths["log"].read_text("utf-8").splitlines():
        line = line.strip()
        if not line:
            continue
        try:
            parsed = json.loads(line)
        except ValueError:
            continue
        if isinstance(parsed, dict) and "ts" in parsed and "event" in parsed:
            events.append(parsed)
    return events[-limit:] if limit is not None else events


def load_pending(home: Path | None = None) -> list[dict[str, Any]]:
    """Read the pending consent queue (empty when absent or invalid)."""
    paths = _paths(home or agentia_home())
    try:
        data = json.loads(paths["pending"].read_text("utf-8"))
    except (OSError, ValueError):
        return []
    return data if isinstance(data, list) else []


def save_pending(requests: list[dict[str, Any]], home: Path | None = None) -> list[dict[str, Any]]:
    """Write the pending consent queue (full replace)."""
    paths = _paths(home or agentia_home())
    paths["home"].mkdir(parents=True, exist_ok=True)
    paths["pending"].write_text(json.dumps(requests, ensure_ascii=False, indent=2) + "\n", "utf-8")
    return requests


def check_share_request(request: dict[str, Any], home: Path | None = None) -> dict[str, Any]:
    """Validate one share request: evaluate, audit, and queue when pending.

    Returns ``{"decision": "allow" | "deny" | "pending", "reasons": [...]}``.
    """
    paths = _paths(home or agentia_home())
    policy = load_policy(paths["home"])
    decision = evaluate(request, policy)
    if policy.get("logAll"):
        log_event("share-requested", home=paths["home"],
                  requestId=request.get("requestId"), source=request.get("source"),
                  targetId=(request.get("target") or {}).get("id"),
                  targetTitle=(request.get("target") or {}).get("title"),
                  recipientSub=(request.get("recipient") or {}).get("sub"),
                  permission=request.get("permission"),
                  decision=decision["status"], reasons=decision["reasons"])
    if decision["status"] == "pending":
        queue = load_pending(paths["home"])
        if not any(r.get("requestId") == request.get("requestId") for r in queue):
            save_pending(queue + [request], paths["home"])
    return {"decision": decision["status"], "reasons": decision["reasons"]}


def decide(request_id: str, decision: str, actor: str, home: Path | None = None) -> bool:
    """Record a human consent decision for one queued request.

    Returns True when the request was in the queue and the decision was
    recorded (``share-decided`` + ``share-granted`` when allow).
    """
    paths = _paths(home or agentia_home())
    queue = load_pending(paths["home"])
    request = next((r for r in queue if r.get("requestId") == request_id), None)
    if request is None:
        return False
    save_pending([r for r in queue if r.get("requestId") != request_id], paths["home"])
    log_event("share-decided", home=paths["home"], requestId=request_id,
              decision=decision, actor=actor,
              source=request.get("source"),
              targetId=(request.get("target") or {}).get("id"),
              recipientSub=(request.get("recipient") or {}).get("sub"),
              permission=request.get("permission"))
    if decision == "allow":
        log_event("share-granted", home=paths["home"], requestId=request_id,
                  source=request.get("source"),
                  targetId=(request.get("target") or {}).get("id"),
                  recipientSub=(request.get("recipient") or {}).get("sub"),
                  permission=request.get("permission"))
    return True

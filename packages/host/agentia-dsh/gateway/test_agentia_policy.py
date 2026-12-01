"""Tests for agentia_policy.py — mirror of tests/policy.spec.ts (TS half).

Run:  python3 -m unittest discover -s packages/host/agentia-dsh/gateway -p 'test_*.py'
or:   python3 packages/host/agentia-dsh/gateway/test_agentia_policy.py
"""

from __future__ import annotations

import json
import sys
import tempfile
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))

import agentia_policy as ap  # noqa: E402


def make_request(**overrides):
    request = {
        "requestId": "req-1",
        "source": "session-share",
        "target": {"type": "session", "id": "sess-1", "title": "Weekly sync"},
        "recipient": {"sub": "user-a", "email": "a@example.com"},
        "permission": "view",
        "requestedAt": "2026-11-30T00:00:00Z",
    }
    request.update(overrides)
    return request


def make_policy(**overrides):
    policy = dict(ap.DEFAULT_POLICY)
    policy.update(overrides)
    return policy


class EvaluateTests(unittest.TestCase):
    def test_denies_recipient_on_deny_list(self):
        outcome = ap.evaluate(make_request(recipient={"sub": "bad"}),
                              make_policy(deniedRecipients=["bad"]))
        self.assertEqual(outcome["status"], "deny")
        self.assertEqual(outcome["reasons"], ["recipient-denied"])

    def test_denies_recipient_outside_allow_list(self):
        outcome = ap.evaluate(make_request(recipient={"sub": "other"}),
                              make_policy(allowedRecipients=["user-a"]))
        self.assertEqual(outcome["status"], "deny")
        self.assertEqual(outcome["reasons"], ["recipient-not-allowed"])

    def test_allows_recipient_on_allow_list_subject_to_consent(self):
        outcome = ap.evaluate(make_request(), make_policy(allowedRecipients=["user-a"]))
        self.assertEqual(outcome["status"], "pending")
        self.assertEqual(outcome["reasons"], ["consent-required"])

    def test_denies_permission_above_max(self):
        outcome = ap.evaluate(make_request(permission="edit"),
                              make_policy(maxPermission="view"))
        self.assertEqual(outcome["status"], "deny")
        self.assertEqual(outcome["reasons"], ["permission-exceeds-max"])

    def test_collects_several_deny_reasons(self):
        outcome = ap.evaluate(
            make_request(permission="edit", recipient={"sub": "bad"}),
            make_policy(maxPermission="view", deniedRecipients=["bad"],
                        allowedRecipients=["user-a"]))
        self.assertEqual(outcome["status"], "deny")
        self.assertEqual(outcome["reasons"],
                         ["recipient-denied", "recipient-not-allowed", "permission-exceeds-max"])

    def test_pii_in_title_forces_decision_even_without_consent(self):
        request = make_request()
        request["target"]["title"] = "contact su1@vr2.in"
        outcome = ap.evaluate(request, make_policy(requireConsent=False))
        self.assertEqual(outcome["status"], "pending")
        self.assertEqual(outcome["reasons"], ["pii-detected"])

    def test_pii_in_payload_summary(self):
        outcome = ap.evaluate(make_request(payloadSummary="stripe key sk_test_51OMRNG here"),
                              make_policy(requireConsent=False))
        self.assertEqual(outcome["status"], "pending")
        self.assertEqual(outcome["reasons"], ["pii-detected"])

    def test_requires_consent_for_clean_requests(self):
        outcome = ap.evaluate(make_request(), make_policy(requireConsent=True))
        self.assertEqual(outcome["status"], "pending")
        self.assertEqual(outcome["reasons"], ["consent-required"])

    def test_allows_clean_requests_without_consent(self):
        outcome = ap.evaluate(make_request(), make_policy(requireConsent=False))
        self.assertEqual(outcome["status"], "allow")
        self.assertEqual(outcome["reasons"], [])

    def test_empty_surfaces_are_not_matched(self):
        request = make_request()
        request["target"] = {"type": "session", "id": "sess-1"}
        request.pop("payloadSummary", None)
        outcome = ap.evaluate(request, make_policy(requireConsent=False, piiPatterns=[".*"]))
        self.assertEqual(outcome["status"], "allow")

    def test_invalid_pattern_falls_back_to_literal(self):
        request = make_request()
        request["target"]["title"] = "the a(b marker"
        outcome = ap.evaluate(request, make_policy(requireConsent=False, piiPatterns=["a(b"]))
        self.assertEqual(outcome["status"], "pending")
        self.assertEqual(outcome["reasons"], ["pii-detected"])


class PolicyFileTests(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory(prefix="agentia-py-")
        self.addCleanup(self.tmp.cleanup)
        self.home = Path(self.tmp.name)

    def test_load_policy_falls_back_to_defaults(self):
        self.assertEqual(ap.load_policy(self.home), dict(ap.DEFAULT_POLICY))

    def test_load_policy_merges_partial_file(self):
        (self.home / "policy.json").write_text(json.dumps({"requireConsent": False}))
        policy = ap.load_policy(self.home)
        self.assertFalse(policy["requireConsent"])
        self.assertEqual(policy["maxPermission"], "view")

    def test_load_policy_ignores_corrupt_file(self):
        (self.home / "policy.json").write_text("not json")
        self.assertEqual(ap.load_policy(self.home), dict(ap.DEFAULT_POLICY))

    def test_v1_file_migrates_to_v2_with_default_apps(self):
        (self.home / "policy.json").write_text(json.dumps(
            {"requireConsent": False, "logAll": True, "maxPermission": "edit",
             "allowedRecipients": ["a@vr2.in"], "deniedRecipients": [], "piiPatterns": []}))
        policy = ap.load_policy(self.home)
        self.assertFalse(policy["requireConsent"])
        self.assertEqual(policy["maxPermission"], "edit")
        self.assertEqual(policy["apps"], ap.default_apps())
        self.assertEqual(policy["apps"]["gmail"]["level"], 1)
        self.assertEqual(policy["apps"]["salesforce"]["status"], "off")


class AppAccessTests(unittest.TestCase):
    """The v2 per-app level gate, shared table with tests/apps.spec.ts."""

    def test_default_apps_catalog(self):
        apps = ap.default_apps()
        self.assertEqual(sorted(apps), sorted([
            "gmail", "drive", "docs", "sheets", "slides", "chat", "keep",
            "apps-script", "salesforce"]))
        self.assertEqual(apps["gmail"], {"id": "gmail", "status": "connected",
                                         "source": "harness", "level": 1})
        self.assertEqual(apps["drive"]["level"], 1)
        self.assertEqual(apps["chat"]["level"], 0)
        self.assertEqual(apps["salesforce"]["status"], "off")
        self.assertEqual(apps["salesforce"]["source"], "oauth")

    def test_app_allows_matrix(self):
        for level in ap.APP_LEVELS:
            app = {"id": "x", "status": "connected", "source": "harness", "level": level}
            self.assertEqual(
                ap.app_capabilities(app),
                {"read": level >= 1, "draft": level >= 2, "write": level >= 3},
                f"level {level}")

    def test_not_connected_allows_nothing(self):
        for status in ("off", "connecting"):
            app = {"id": "x", "status": status, "source": "harness", "level": 3}
            self.assertFalse(ap.app_allows(app, "read"))
            self.assertFalse(ap.app_capabilities(app)["write"])

    def test_merge_apps_keeps_stored_state(self):
        stored = {"gmail": {"status": "connected", "source": "harness", "level": 3},
                  "hubspot": {"name": "Hubspot", "status": "off", "source": "oauth", "level": 0}}
        apps = ap.merge_apps(stored)
        self.assertEqual(apps["gmail"]["level"], 3)
        self.assertEqual(apps["gmail"]["source"], "harness")
        self.assertEqual(apps["hubspot"]["name"], "Hubspot")
        self.assertEqual(apps["hubspot"]["source"], "oauth")
        self.assertEqual(apps["drive"]["level"], 1)  # untouched catalog entry

    def test_merge_apps_skips_malformed_entries(self):
        stored = {"drive": {"status": "flying", "source": "harness", "level": 1},
                  "docs": {"status": "connected", "source": "harness", "level": 9},
                  "sheets": "nope"}
        apps = ap.merge_apps(stored)
        self.assertEqual(apps["drive"]["level"], 1)  # bad status: catalog default kept
        self.assertEqual(apps["docs"]["level"], 0)  # bad level: catalog default kept
        self.assertEqual(apps["sheets"], {"id": "sheets", "status": "connected",
                                          "source": "harness", "level": 0})

    def test_policy_from_raw_normalizes(self):
        policy = ap.policy_from_raw({"requireConsent": "yes", "maxPermission": "edit",
                                     "deniedRecipients": ["a", 42], "apps": None})
        self.assertTrue(policy["requireConsent"])
        self.assertEqual(policy["maxPermission"], "edit")
        self.assertEqual(policy["deniedRecipients"], ["a"])
        self.assertEqual(policy["apps"], ap.default_apps())
        self.assertEqual(ap.policy_from_raw("junk"), ap.policy_from_raw(None))


class RequestFlowTests(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory(prefix="agentia-py-")
        self.addCleanup(self.tmp.cleanup)
        self.home = Path(self.tmp.name)

    def test_pending_request_is_queued_and_audited(self):
        outcome = ap.check_share_request(make_request(), self.home)
        self.assertEqual(outcome["decision"], "pending")
        queue = ap.load_pending(self.home)
        self.assertEqual([r["requestId"] for r in queue], ["req-1"])
        events = ap.read_log(self.home)
        self.assertEqual([e["event"] for e in events], ["share-requested"])

    def test_duplicate_request_is_not_queued_twice(self):
        ap.check_share_request(make_request(), self.home)
        ap.check_share_request(make_request(), self.home)
        self.assertEqual(len(ap.load_pending(self.home)), 1)

    def test_deny_is_not_queued(self):
        outcome = ap.check_share_request(make_request(permission="edit"), self.home)
        self.assertEqual(outcome["decision"], "deny")
        self.assertEqual(ap.load_pending(self.home), [])

    def test_log_all_false_skips_request_event(self):
        (self.home / "policy.json").write_text(json.dumps(
            {"requireConsent": False, "logAll": False, "maxPermission": "view",
             "allowedRecipients": None, "deniedRecipients": [], "piiPatterns": []}))
        outcome = ap.check_share_request(make_request(), self.home)
        self.assertEqual(outcome["decision"], "allow")
        self.assertEqual(ap.read_log(self.home), [])

    def test_decide_records_allow_with_grant_event(self):
        ap.check_share_request(make_request(), self.home)
        self.assertTrue(ap.decide("req-1", "allow", "su1@vr2.in", self.home))
        self.assertEqual(ap.load_pending(self.home), [])
        events = ap.read_log(self.home)
        self.assertEqual([e["event"] for e in events],
                         ["share-requested", "share-decided", "share-granted"])
        self.assertEqual(events[1]["actor"], "su1@vr2.in")

    def test_decide_records_deny_without_grant(self):
        ap.check_share_request(make_request(), self.home)
        self.assertTrue(ap.decide("req-1", "deny", "su1@vr2.in", self.home))
        events = ap.read_log(self.home)
        self.assertEqual([e["event"] for e in events], ["share-requested", "share-decided"])

    def test_decide_unknown_request_fails(self):
        self.assertFalse(ap.decide("nope", "allow", "su1@vr2.in", self.home))

    def test_read_log_skips_corrupt_lines_and_applies_limit(self):
        log = self.home / "shares.jsonl"
        self.home.mkdir(parents=True, exist_ok=True)
        log.write_text('{"ts":"T1","event":"share-requested"}\nnot json\n{"ts":"T2","event":"share-decided"}\n{"ts":"T3"}\n')
        events = ap.read_log(self.home)
        self.assertEqual([e["ts"] for e in events], ["T1", "T2"])
        self.assertEqual([e["ts"] for e in ap.read_log(limit=1, home=self.home)], ["T2"])

    def test_env_home_override(self):
        override = self.home / "alt"
        old = __import__("os").environ.get("AGENTIA_HOME")
        __import__("os").environ["AGENTIA_HOME"] = str(override)
        try:
            self.assertEqual(ap.agentia_home(), override)
        finally:
            if old is None:
                del __import__("os").environ["AGENTIA_HOME"]
            else:
                __import__("os").environ["AGENTIA_HOME"] = old


if __name__ == "__main__":
    unittest.main()

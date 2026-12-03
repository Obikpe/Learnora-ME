"""Tests for database-backed authentication and API rate limiting."""
import asyncio
import os
import unittest
from datetime import date, datetime, timezone
from types import SimpleNamespace
from unittest.mock import AsyncMock, MagicMock, Mock, patch

os.environ.setdefault("APP_ENV", "development")
os.environ.setdefault("SUPABASE_URL", "https://example.supabase.co")
os.environ.setdefault("SUPABASE_SERVICE_ROLE_KEY", "unit-test-service-key")

from fastapi import HTTPException
from routers import auth
from starlette.requests import Request
from starlette.responses import Response


class PersistentRateLimitTests(unittest.TestCase):
    def setUp(self):
        self.client = Mock()
        self.original_client = auth.supabase
        auth.supabase = self.client
        self.addCleanup(setattr, auth, "supabase", self.original_client)

    def test_production_limit_uses_hashed_shared_database_bucket(self):
        self.client.rpc.return_value.execute.return_value = SimpleNamespace(data=True)
        with patch.object(auth, "APP_ENV", "production"):
            self.assertTrue(auth._limited("cohort:ada:203.0.113.1"))
        name, args = self.client.rpc.call_args.args
        self.assertEqual(name, "check_auth_rate_limit")
        self.assertEqual(len(args["p_bucket_key"]), 64)
        self.assertNotIn("ada", args["p_bucket_key"])
        self.assertEqual(args["p_max_attempts"], auth.MAX_FAILS)
        self.assertEqual(args["p_window_seconds"], auth.WINDOW)

    def test_persistent_limit_fails_closed_if_database_is_unavailable(self):
        self.client.rpc.side_effect = RuntimeError("database unavailable")
        with patch.object(auth, "APP_ENV", "production"):
            self.assertTrue(auth._limited("login:some-user:203.0.113.1"))

    def test_verification_token_claim_is_an_atomic_compare_and_swap(self):
        query = MagicMock()
        query.update.return_value = query
        query.eq.return_value = query
        query.is_.return_value = query
        query.gt.return_value = query
        query.execute.return_value = SimpleNamespace(data=[{"id": "token-1", "used_at": "2026-12-03T06:00:00Z"}])
        now = datetime(2026, 12, 3, 6, 0, tzinfo=timezone.utc)
        with patch.object(auth.supabase, "table", return_value=query) as table:
            result = auth._claim_email_verification_token("token-1", now)
        self.assertEqual(result["id"], "token-1")
        table.assert_called_once_with("email_verification_tokens")
        query.eq.assert_called_once_with("id", "token-1")
        query.is_.assert_called_once_with("used_at", "null")
        query.gt.assert_called_once_with("expires_at", now.isoformat())

    def test_verification_token_claim_rejects_a_lost_race(self):
        query = MagicMock()
        query.update.return_value = query
        query.eq.return_value = query
        query.is_.return_value = query
        query.gt.return_value = query
        query.execute.return_value = SimpleNamespace(data=[])
        with patch.object(auth.supabase, "table", return_value=query):
            with self.assertRaises(HTTPException) as raised:
                auth._claim_email_verification_token(
                    "token-1", datetime(2026, 12, 3, 6, 0, tzinfo=timezone.utc)
                )
        self.assertEqual(raised.exception.status_code, 400)

    def test_verification_token_claim_fails_closed_on_database_error(self):
        query = MagicMock()
        query.update.return_value = query
        query.eq.return_value = query
        query.is_.return_value = query
        query.gt.return_value = query
        query.execute.side_effect = RuntimeError("database unavailable")
        with patch.object(auth.supabase, "table", return_value=query):
            with self.assertRaises(HTTPException) as raised:
                auth._claim_email_verification_token(
                    "token-1", datetime(2026, 12, 3, 6, 0, tzinfo=timezone.utc)
                )
        self.assertEqual(raised.exception.status_code, 503)

    def test_email_flow_buckets_are_purpose_identifier_and_ip_scoped(self):
        request = Request({
            "type": "http",
            "method": "POST",
            "path": "/api/auth/register",
            "headers": [],
            "client": ("203.0.113.44", 43123),
            "server": ("testserver", 80),
            "scheme": "https",
        })
        registration = auth._email_flow_rate_keys("registration", "user@example.test", request)
        resend = auth._email_flow_rate_keys("resend-verification", "user@example.test", request)
        self.assertIn("registration-identifier:user@example.test", registration[0])
        self.assertIn("203.0.113.44", registration[2])
        self.assertNotEqual(registration, resend)

    def test_email_flow_limiter_checks_identifier_and_ip_buckets(self):
        keys = ("identifier", "identifier-ip", "ip")
        with patch.object(auth, "_limited", side_effect=[False, False, True]) as limited:
            self.assertTrue(auth._email_flow_is_limited(keys))
        self.assertEqual(limited.call_count, 3)
        self.assertEqual(limited.call_args_list[2].kwargs["max_attempts"], auth.IP_MAX_FAILS)

    def test_email_flow_attempt_fails_closed_when_persistent_counter_fails(self):
        with patch.object(auth, "_record_failure", side_effect=RuntimeError("db unavailable")):
            with self.assertRaises(HTTPException) as raised:
                auth._record_email_flow_attempt(("one", "two", "three"))
        self.assertEqual(raised.exception.status_code, 503)

    def test_registration_is_rate_limited_before_password_or_identity_work(self):
        request = Request({
            "type": "http",
            "method": "POST",
            "path": "/api/auth/register",
            "headers": [],
            "client": ("203.0.113.44", 43123),
            "server": ("testserver", 80),
            "scheme": "https",
        })
        payload = auth.RegisterRequest(
            email="user@example.test",
            password="StrongPass123!",
            date_of_birth=date(2000, 1, 1),
            age_13_plus_confirmed=True,
            age_information_truthful=True,
        )
        with patch.object(auth, "_email_flow_is_limited", return_value=True), patch.object(
            auth, "check_password_rules"
        ) as password_check, patch.object(auth, "_find_user") as find_user:
            with self.assertRaises(HTTPException) as raised:
                auth.register(payload, request)
        self.assertEqual(raised.exception.status_code, 429)
        password_check.assert_not_called()
        find_user.assert_not_called()

    def test_verification_is_rate_limited_before_token_lookup(self):
        request = Request({
            "type": "http",
            "method": "POST",
            "path": "/api/auth/verify-email",
            "headers": [],
            "client": ("203.0.113.44", 43123),
            "server": ("testserver", 80),
            "scheme": "https",
        })
        with patch.object(auth, "_email_flow_is_limited", return_value=True), patch.object(
            auth.supabase, "table"
        ) as table:
            with self.assertRaises(HTTPException) as raised:
                auth.verify_email(auth.VerifyEmailRequest(token="valid-looking-token"), request, Response())
        self.assertEqual(raised.exception.status_code, 429)
        table.assert_not_called()

    def test_resend_rate_limit_keeps_generic_response_and_skips_account_lookup(self):
        request = Request({
            "type": "http",
            "method": "POST",
            "path": "/api/auth/resend-verification",
            "headers": [],
            "client": ("203.0.113.44", 43123),
            "server": ("testserver", 80),
            "scheme": "https",
        })
        with patch.object(auth, "_email_flow_is_limited", return_value=True), patch.object(
            auth, "_find_user"
        ) as find_user:
            result = auth.resend_verification(
                auth.ResendVerificationRequest(email="user@example.test"), request
            )
        self.assertEqual(result["status"], "success")
        self.assertIn("If an unverified account exists", result["message"])
        find_user.assert_not_called()

    def test_record_and_clear_use_service_role_rpc_with_digest(self):
        self.client.rpc.return_value.execute.return_value = SimpleNamespace(data=None)
        with patch.object(auth, "APP_ENV", "production"):
            auth._record_failure("login:some-user:203.0.113.1")
            auth._clear_failures("login:some-user:203.0.113.1")
        self.assertEqual(self.client.rpc.call_count, 2)
        self.assertEqual(self.client.rpc.call_args_list[0].args[0], "record_auth_rate_failure")
        self.assertEqual(self.client.rpc.call_args_list[1].args[0], "clear_auth_rate_limit")
        self.assertEqual(len(self.client.rpc.call_args_list[0].args[1]["p_bucket_key"]), 64)

class PersistentApiRateLimitTests(unittest.TestCase):
    def _request(self):
        return Request({
            "type": "http",
            "method": "GET",
            "path": "/api/test",
            "headers": [],
            "client": ("203.0.113.44", 43123),
            "server": ("testserver", 80),
            "scheme": "https",
        })

    def test_production_api_requests_use_shared_database_bucket(self):
        import main

        client = Mock()
        client.rpc.return_value.execute.return_value = SimpleNamespace(data=False)
        next_handler = AsyncMock(return_value=Response("ok"))
        with patch.object(main.auth, "supabase", client), patch.dict(os.environ, {"APP_ENV": "production", "VERCEL": "0"}):
            response = asyncio.run(main.distributed_api_rate_limit(self._request(), next_handler))
        self.assertEqual(response.status_code, 200)
        client.rpc.assert_called_once_with(
            "consume_api_rate_limit",
            {
                "p_bucket_key": client.rpc.call_args.args[1]["p_bucket_key"],
                "p_max_requests": main.API_RATE_LIMIT_REQUESTS,
                "p_window_seconds": main.API_RATE_LIMIT_WINDOW_SECONDS,
            },
        )
        self.assertEqual(len(client.rpc.call_args.args[1]["p_bucket_key"]), 64)
        next_handler.assert_awaited_once()

    def test_production_api_limiter_fails_closed_if_database_is_unavailable(self):
        import main

        client = Mock()
        client.rpc.side_effect = RuntimeError("database unavailable")
        next_handler = AsyncMock(return_value=Response("should not run"))
        with patch.object(main.auth, "supabase", client), patch.dict(os.environ, {"APP_ENV": "production", "VERCEL": "0"}):
            response = asyncio.run(main.distributed_api_rate_limit(self._request(), next_handler))
        self.assertEqual(response.status_code, 503)
        next_handler.assert_not_awaited()

    def test_production_api_limiter_returns_429_when_bucket_is_limited(self):
        import main

        client = Mock()
        client.rpc.return_value.execute.return_value = SimpleNamespace(data=True)
        next_handler = AsyncMock(return_value=Response("should not run"))
        with patch.object(main.auth, "supabase", client), patch.dict(os.environ, {"APP_ENV": "production", "VERCEL": "0"}):
            response = asyncio.run(main.distributed_api_rate_limit(self._request(), next_handler))
        self.assertEqual(response.status_code, 429)
        next_handler.assert_not_awaited()


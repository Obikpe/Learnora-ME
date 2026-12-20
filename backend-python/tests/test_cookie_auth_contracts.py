"""Regression tests for HttpOnly cookie sessions and bearer compatibility."""
import os
import time
import unittest
from datetime import datetime, timedelta, timezone
from types import SimpleNamespace
from unittest.mock import patch

os.environ.setdefault("APP_ENV", "development")
os.environ.setdefault("SUPABASE_URL", "https://example.supabase.co")
os.environ.setdefault("SUPABASE_SERVICE_ROLE_KEY", "unit-test-service-key")

from fastapi import HTTPException, Response
from fastapi.security import HTTPAuthorizationCredentials
from starlette.requests import Request
from routers import auth


def make_request(origin=None, cookie=None):
    headers = []
    if origin:
        headers.append((b"origin", origin.encode()))
    if cookie:
        headers.append((b"cookie", cookie.encode()))
    return Request({"type":"http","method":"POST","path":"/api/auth/login","headers":headers,"client":("127.0.0.1",12345),"server":("testserver",80),"scheme":"http"})


class CookieAuthContractTests(unittest.TestCase):
    def test_trusted_browser_gets_persistent_httponly_cookies_and_no_jwt_in_json(self):
        request = make_request("http://localhost:3000")
        response = Response()
        token = auth.make_token("learner@example.com", "normal", "learner")
        payload = {"success": True, "token": token, "access_token": token, "user": {"id": "u1"}}

        class InsertQuery:
            def __init__(self): self.payload = None
            def insert(self, payload): self.payload = payload; return self
            def execute(self): return SimpleNamespace(data=[{"session_id": self.payload["session_id"]}])

        class FakeDatabase:
            def __init__(self): self.query = InsertQuery()
            def table(self, _name): return self.query

        database = FakeDatabase()
        with patch.object(auth, "APP_ENV", "development"), patch.object(auth, "supabase", database):
            result = auth.deliver_auth_token(request, response, token, payload)

        self.assertEqual(result, {"success": True, "user": {"id": "u1"}})
        cookies = "\n".join(value.decode() for name, value in response.raw_headers if name == b"set-cookie").lower()
        self.assertIn("phx_token=", cookies)
        self.assertIn("phx_refresh=", cookies)
        self.assertIn("httponly", cookies)
        self.assertIn("samesite=lax", cookies)
        self.assertIn("path=/", cookies)
        self.assertEqual(len(database.query.payload["refresh_token_hash"]), 64)
        self.assertNotIn(database.query.payload["refresh_token_hash"], cookies)

    def test_production_cookie_is_secure(self):
        request = make_request("https://learnora-me-v02.vercel.app")
        response = Response()
        token = auth.make_token("learner@example.com", "normal", "learner")

        class InsertQuery:
            def insert(self, payload): self.payload = payload; return self
            def execute(self): return SimpleNamespace(data=[{"session_id": self.payload["session_id"]}])

        class FakeDatabase:
            def __init__(self): self.query = InsertQuery()
            def table(self, _name): return self.query

        with patch.object(auth, "APP_ENV", "production"), patch.object(auth, "supabase", FakeDatabase()):
            result = auth.deliver_auth_token(request, response, token, {"access_token": token})
        self.assertEqual(result, {})
        cookies = "\n".join(value.decode() for name, value in response.raw_headers if name == b"set-cookie").lower()
        self.assertIn("secure", cookies)
        self.assertIn("phx_refresh=", cookies)
        self.assertIn("max-age=259200", cookies)

    def test_untrusted_origin_cannot_establish_cookie_session(self):
        request = make_request("https://attacker.example")
        with patch.object(auth, "APP_ENV", "development"):
            with self.assertRaises(HTTPException) as raised:
                auth.deliver_auth_token(request, Response(), "secret-jwt", {"token": "secret-jwt"})
        self.assertEqual(raised.exception.status_code, 403)

    def test_untrusted_refresh_origin_does_not_clear_existing_browser_cookies(self):
        request = make_request("https://attacker.example", "phx_refresh=still-valid")
        response = Response()
        with patch.object(auth, "APP_ENV", "production"):
            with self.assertRaises(HTTPException) as raised:
                auth.refresh_browser_session(request, response)
        self.assertEqual(raised.exception.status_code, 403)
        self.assertNotIn("set-cookie", response.headers)

    def test_non_browser_client_retains_bearer_token_response(self):
        request = make_request()
        payload = {"success": True, "access_token": "secret-jwt"}
        with patch.object(auth, "APP_ENV", "production"):
            result = auth.deliver_auth_token(request, Response(), "secret-jwt", payload)
        self.assertEqual(result["access_token"], "secret-jwt")

    def test_cookie_is_preferred_over_bearer_and_bearer_remains_supported(self):
        request = make_request(cookie="phx_token=cookie-jwt")
        creds = HTTPAuthorizationCredentials(scheme="Bearer", credentials="header-jwt")
        self.assertEqual(auth._request_auth_token(request, creds), "cookie-jwt")
        self.assertEqual(auth._request_auth_token(make_request(), creds), "header-jwt")

    def test_token_ttl_is_capped_at_fifteen_minutes(self):
        self.assertLessEqual(auth.TOKEN_TTL, 900)
        self.assertGreaterEqual(auth.TOKEN_TTL, 60)

    def test_logout_persists_a_hash_of_the_token(self):
        token = auth.jwt.encode({"sub": "learner@example.com", "exp": time.time() + 300}, auth.JWT_SECRET, algorithm=auth.ALGORITHM)
        class Query:
            def __init__(self): self.payload = None
            def delete(self): return self
            def lt(self, *_args): return self
            def upsert(self, payload, **_kwargs): self.payload = payload; return self
            def execute(self): return SimpleNamespace(data=[])
        query = Query()
        with patch.object(auth.supabase, "table", return_value=query) as table:
            self.assertTrue(auth.revoke_auth_token(token))
        table.assert_called_with("revoked_auth_tokens")
        self.assertEqual(len(query.payload["token_hash"]), 64)
        self.assertNotEqual(query.payload["token_hash"], token)
        self.assertNotIn("token", query.payload)

    def test_primary_production_frontend_origin_is_trusted_for_cookie_sessions(self):
        self.assertIn("https://learnorame.vercel.app", auth._cookie_auth_origins())

    def test_password_change_invalidates_sessions_issued_before_change(self):
        changed_at = datetime.fromtimestamp(time.time() + 60, timezone.utc).isoformat()
        with self.assertRaises(HTTPException) as raised:
            auth._assert_session_not_before_password_change(
                {"iat": time.time() - 60},
                {"password_changed_at": changed_at},
            )
        self.assertEqual(raised.exception.status_code, 401)

    def test_fresh_session_after_password_change_remains_valid(self):
        changed_at = datetime.now(timezone.utc).isoformat()
        fresh = auth.make_token("learner@example.com", "normal", "learner")
        payload = auth.jwt.decode(fresh, auth.JWT_SECRET, algorithms=[auth.ALGORITHM])
        auth._assert_session_not_before_password_change(payload, {"password_changed_at": changed_at})

    def test_revoked_token_is_rejected_on_authenticated_requests(self):
        digest = auth._auth_token_hash("signed-token-value")
        class Query:
            def select(self, *_args): return self
            def eq(self, *_args): return self
            def gt(self, *_args): return self
            def limit(self, *_args): return self
            def execute(self): return SimpleNamespace(data=[{"token_hash": digest}])
        with patch.object(auth.supabase, "table", return_value=Query()):
            with self.assertRaises(HTTPException) as raised:
                auth.assert_token_not_revoked("signed-token-value")
        self.assertEqual(raised.exception.status_code, 401)

    def test_browser_session_trust_is_checked_server_side(self):
        class Query:
            def select(self, *_args): return self
            def eq(self, *_args): return self
            def is_(self, *_args): return self
            def limit(self, *_args): return self
            def execute(self): return SimpleNamespace(data=[])
        with patch.object(auth.supabase, "table", return_value=Query()):
            with self.assertRaises(HTTPException) as raised:
                auth.assert_browser_session_trusted("trusted-session-id")
        self.assertEqual(raised.exception.status_code, 401)

    def test_refresh_survives_two_days_without_password_login(self):
        raw_refresh = "one-time-refresh-secret"
        created_at = (datetime.now(timezone.utc) - timedelta(days=2)).isoformat()
        session_row = {
            "session_id": "trusted-session-id-12345678901234567890",
            "account_type": "learner",
            "email": "learner@example.com",
            "role": "normal",
            "refresh_token_hash": auth._hash_token(raw_refresh),
            "created_at": created_at,
            "trusted": True,
            "revoked_at": None,
        }

        class Query:
            def __init__(self, mode):
                self.mode = mode
                self.payload = None
            def select(self, *_args): return self
            def eq(self, *_args): return self
            def is_(self, *_args): return self
            def limit(self, *_args): return self
            def update(self, payload):
                self.mode = "update"
                self.payload = payload
                return self
            def execute(self):
                if self.mode == "lookup":
                    return SimpleNamespace(data=[session_row])
                return SimpleNamespace(data=[{"session_id": session_row["session_id"]}])

        class FakeDatabase:
            def __init__(self): self.calls = 0; self.update_query = None
            def table(self, _name):
                self.calls += 1
                query = Query("lookup" if self.calls == 1 else "update")
                if self.calls == 2: self.update_query = query
                return query

        database = FakeDatabase()
        request = make_request("http://localhost:3000", f"phx_refresh={raw_refresh}")
        response = Response()
        account = {
            "email": "learner@example.com",
            "role": "normal",
            "email_verified_at": created_at,
            "sub_status": "free",
            "account_status": "active",
            "password_changed_at": None,
        }
        with patch.object(auth, "APP_ENV", "development"), \
             patch.object(auth, "supabase", database), \
             patch.object(auth, "_find_user", return_value=account):
            result = auth.refresh_browser_session(request, response)

        self.assertEqual(result["status"], "success")
        self.assertEqual(database.calls, 2)
        self.assertNotIn("refresh_token_hash", database.update_query.payload)
        self.assertEqual(auth._hash_token(raw_refresh), session_row["refresh_token_hash"])
        refresh_cookie = next(value.decode() for name, value in response.raw_headers if name == b"set-cookie" and value.startswith(b"phx_refresh="))
        self.assertIn("phx_refresh=" + raw_refresh, refresh_cookie)
        cookies = "\n".join(value.decode() for name, value in response.raw_headers if name == b"set-cookie").lower()
        self.assertIn("phx_token=", cookies)
        self.assertIn("phx_refresh=", cookies)
        self.assertLessEqual(int(refresh_cookie.lower().split("max-age=")[1].split(";")[0]), 259200)

    def test_individual_learner_session_lifetime_is_three_days(self):
        self.assertEqual(auth.browser_session_max_age_seconds("learner", "normal"), 259200)
        self.assertEqual(auth.browser_session_max_age_seconds("learner", "witstart"), 31536000)
        self.assertEqual(auth.browser_session_max_age_seconds("cohort", "cohort_learner"), 31536000)
        self.assertEqual(auth.browser_session_max_age_seconds("admin", "staff_admin"), 31536000)

    def test_individual_learner_session_expires_after_three_days(self):
        raw_refresh = "expired-three-day-refresh-secret"
        created_at = (datetime.now(timezone.utc) - timedelta(days=4)).isoformat()
        session_row = {
            "session_id": "expired-session-id-12345678901234567890",
            "account_type": "learner",
            "email": "learner@example.com",
            "role": "normal",
            "refresh_token_hash": auth._hash_token(raw_refresh),
            "created_at": created_at,
            "trusted": True,
            "revoked_at": None,
        }

        class Query:
            def __init__(self, mode):
                self.mode = mode
                self.payload = None
            def select(self, *_args): return self
            def eq(self, *_args): return self
            def is_(self, *_args): return self
            def limit(self, *_args): return self
            def update(self, payload):
                self.mode = "update"
                self.payload = payload
                return self
            def execute(self):
                if self.mode == "lookup":
                    return SimpleNamespace(data=[session_row])
                return SimpleNamespace(data=[{"session_id": session_row["session_id"]}])

        class FakeDatabase:
            def __init__(self): self.calls = 0; self.update_query = None
            def table(self, _name):
                self.calls += 1
                query = Query("lookup" if self.calls == 1 else "update")
                if self.calls == 2: self.update_query = query
                return query

        database = FakeDatabase()
        request = make_request("http://localhost:3000", f"phx_refresh={raw_refresh}")
        response = Response()
        account = {
            "email": "learner@example.com",
            "role": "normal",
            "email_verified_at": created_at,
            "sub_status": "free",
            "account_status": "active",
            "password_changed_at": None,
        }
        with patch.object(auth, "APP_ENV", "development"), \
             patch.object(auth, "supabase", database), \
             patch.object(auth, "_find_user", return_value=account):
            with self.assertRaises(HTTPException) as raised:
                auth.refresh_browser_session(request, response)

        self.assertEqual(raised.exception.status_code, 401)
        self.assertEqual(database.calls, 2)
        self.assertFalse(database.update_query.payload["trusted"])
        self.assertIsNotNone(database.update_query.payload["revoked_at"])
        self.assertIn("max-age=0", response.headers.get("set-cookie", "").lower())

    def test_password_change_reissues_only_the_current_browser_session(self):
        from types import SimpleNamespace

        class UpdateQuery:
            def __init__(self):
                self.payload = None
            def update(self, payload):
                self.payload = payload
                return self
            def eq(self, *_args):
                return self
            def execute(self):
                return SimpleNamespace(data=[{"id": "admin-1"}])

        class InsertQuery:
            def insert(self, payload):
                self.payload = payload
                return self
            def execute(self):
                return SimpleNamespace(data=[{"session_id": self.payload["session_id"]}])

        class FakeDatabase:
            def __init__(self):
                self.query = UpdateQuery()
                self.session_query = InsertQuery()
            def table(self, name):
                return self.session_query if name == "auth_sessions" else self.query

        database = FakeDatabase()
        request = make_request("http://localhost:3000")
        response = Response()
        user = SimpleNamespace(email="admin@example.com", role="admin", account_type="admin", id="admin-1")
        payload = auth.ChangePasswordRequest(
            current_password="OldSecurePassword123!",
            new_password="NewSecurePassword456!",
            confirm_password="NewSecurePassword456!",
        )
        with patch.object(auth, "check_password_rules"), \
             patch.object(auth, "_find_admin", return_value={"id": "admin-1", "password_hash": "stored"}), \
             patch.object(auth, "verify_password", return_value=(True, False)), \
             patch.object(auth, "hash_password", return_value="new-hash"), \
             patch.object(auth, "supabase", database), \
             patch.object(auth, "log_audit_event"), \
             patch.object(auth, "log_security_event"):
            result = auth.change_password(payload, request, response, user)

        self.assertEqual(result["status"], "success")
        self.assertNotIn("access_token", result)
        cookie = response.headers.get("set-cookie", "")
        self.assertIn("phx_token=", cookie)
        fresh_token = cookie.split("phx_token=", 1)[1].split(";", 1)[0]
        fresh_payload = auth.jwt.decode(fresh_token, auth.JWT_SECRET, algorithms=[auth.ALGORITHM])
        changed_at = datetime.fromisoformat(database.query.payload["password_changed_at"]).timestamp()
        self.assertGreaterEqual(float(fresh_payload["iat"]), changed_at)

    def test_logout_revokes_cookie_token_before_success(self):
        request = make_request(cookie="phx_token=signed-token")
        response = Response()
        with patch.object(auth, "revoke_auth_token") as revoke:
            result = auth.logout(request, response)
        revoke.assert_called_once_with("signed-token")
        self.assertTrue(result["success"])
        self.assertIn("max-age=0", response.headers.get("set-cookie", "").lower())

    def test_logout_cookie_is_expired(self):
        response = Response()
        with patch.object(auth, "APP_ENV", "development"):
            auth.clear_auth_cookie(response, auth.TEAM_COOKIE_NAME)
        cookie = response.headers.get("set-cookie", "").lower()
        self.assertIn("learnora_team_token=", cookie)
        self.assertIn("max-age=0", cookie)
        self.assertIn("httponly", cookie)


    def test_email_verification_keeps_fastapi_response_for_cookie_creation(self):
        from datetime import timedelta

        raw_token = "one-time-verification-token"
        now = datetime.now(timezone.utc)
        token_row = {
            "id": "verification-token-1",
            "user_id": "learner-1",
            "email": "learner@example.com",
            "token_hash": auth._hash_token(raw_token),
            "expires_at": (now + timedelta(minutes=30)).isoformat(),
            "used_at": None,
        }
        user_row = {
            "id": "learner-1",
            "email": "learner@example.com",
            "name": "Learner",
            "role": "normal",
            "sub_status": "pending",
            "is_paid": False,
            "trial_ends_at": None,
            "expires_at": None,
            "email_verified_at": None,
        }

        class Query:
            def __init__(self, table, operation):
                self.table = table
                self.operation = operation
                self.payload = None
            def select(self, *_args): return self
            def update(self, payload):
                self.operation = "update"
                self.payload = payload
                return self
            def insert(self, payload):
                self.operation = "insert"
                self.payload = payload
                return self
            def eq(self, *_args): return self
            def is_(self, *_args): return self
            def gt(self, *_args): return self
            def limit(self, *_args): return self
            def execute(self):
                if self.table == "email_verification_tokens" and self.operation == "select":
                    return SimpleNamespace(data=[token_row])
                if self.table == "email_verification_tokens" and self.operation == "update":
                    return SimpleNamespace(data=[token_row] if self.payload and "used_at" in self.payload else [])
                if self.table == "users" and self.operation == "select":
                    return SimpleNamespace(data=[user_row])
                if self.table == "users" and self.operation == "update":
                    return SimpleNamespace(data=[{**user_row, **self.payload}])
                if self.table == "auth_sessions" and self.operation == "insert":
                    return SimpleNamespace(data=[{"session_id": self.payload["session_id"]}])
                return SimpleNamespace(data=[])

        class FakeDatabase:
            def table(self, name):
                return Query(name, "select")

        request = make_request("http://localhost:3000")
        response = Response()
        with patch.object(auth, "APP_ENV", "development"), \
             patch.object(auth, "supabase", FakeDatabase()), \
             patch.object(auth, "_email_flow_rate_keys", return_value=("a", "b", "c")), \
             patch.object(auth, "_email_flow_is_limited", return_value=False), \
             patch.object(auth, "_record_email_flow_attempt"), \
             patch.object(auth, "free_access_mode_enabled", return_value=True), \
             patch.object(auth, "is_individual_learner", return_value=True), \
             patch.object(auth, "log_audit_event"):
            result = auth.verify_email(auth.VerifyEmailRequest(token=raw_token), request, response)

        self.assertEqual(result["status"], "success")
        self.assertEqual(result["email"], "learner@example.com")
        cookies = "\n".join(value.decode() for name, value in response.raw_headers if name == b"set-cookie").lower()
        self.assertIn("phx_token=", cookies)
        self.assertIn("phx_refresh=", cookies)

    def test_reopening_used_verification_link_succeeds_for_verified_account(self):
        token_row = {
            "id": "verification-token-1",
            "user_id": "learner-1",
            "email": "learner@example.com",
            "token_hash": auth._hash_token("used-token"),
            "expires_at": datetime.now(timezone.utc).isoformat(),
            "used_at": datetime.now(timezone.utc).isoformat(),
        }

        class Query:
            def __init__(self, table):
                self.table = table
            def select(self, *_args): return self
            def eq(self, *_args): return self
            def limit(self, *_args): return self
            def execute(self):
                if self.table == "email_verification_tokens":
                    return SimpleNamespace(data=[token_row])
                return SimpleNamespace(data=[{
                    "email": "learner@example.com",
                    "sub_status": "expired",
                    "email_verified_at": datetime.now(timezone.utc).isoformat(),
                }])

        class FakeDatabase:
            def table(self, name): return Query(name)

        request = make_request()
        with patch.object(auth, "supabase", FakeDatabase()), \
             patch.object(auth, "_email_flow_rate_keys", return_value=("a", "b", "c")), \
             patch.object(auth, "_email_flow_is_limited", return_value=False), \
             patch.object(auth, "_record_email_flow_attempt"):
            result = auth.verify_email(auth.VerifyEmailRequest(token="used-token"), request, Response())

        self.assertEqual(result["status"], "success")
        self.assertEqual(result["email"], "learner@example.com")

if __name__ == "__main__":
    unittest.main()

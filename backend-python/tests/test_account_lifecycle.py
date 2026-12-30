"""Account deletion confirmation and retained-history regression contracts."""

import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]


class AccountLifecycleContractTests(unittest.TestCase):
    def test_deletion_requires_a_single_use_email_confirmation(self):
        source = (ROOT / "backend-python/routers/account_lifecycle.py").read_text(encoding="utf-8")
        self.assertIn('@router.post("/request-deletion")', source)
        self.assertIn('@router.post("/confirm-deletion")', source)
        self.assertIn("auth._generate_raw_token()", source)
        self.assertIn("auth._hash_token(raw_token)", source)
        self.assertIn("DELETION_TOKEN_TTL_MINUTES = 60", source)
        self.assertIn("ConfirmDeletionRequest", source)

    def test_organisation_and_cohort_members_must_be_released_before_self_deletion(self):
        source = (ROOT / "backend-python/routers/account_lifecycle.py").read_text(encoding="utf-8")
        guard = source.split("def _require_individual_learner(", 1)[1].split("@router.post(\"/request-deletion\")", 1)[0]
        self.assertIn('table("organisation_members")', guard)
        self.assertIn('table("cohort_members")', guard)
        self.assertIn('if (', guard)
        self.assertIn("organisation must release the account", guard)

    def test_managed_identity_is_rechecked_when_confirmation_link_is_used(self):
        source = (ROOT / "backend-python/routers/account_lifecycle.py").read_text(encoding="utf-8")
        confirmation = source.split('def confirm_account_deletion(', 1)[1]
        self.assertIn("auth._active_organisation_context(", confirmation)
        self.assertIn("fail_closed=True", confirmation)
        self.assertIn("organisation must release the account", confirmation)

    def test_active_recurring_subscriptions_are_cancelled_before_deletion(self):
        source = (ROOT / "backend-python/routers/account_lifecycle.py").read_text(encoding="utf-8")
        cancel_at = source.index("billing.cancel_learner_subscription(learner)")
        finalize_at = source.index('auth.supabase.rpc(\n        "complete_learner_account_deletion"')
        self.assertLess(cancel_at, finalize_at)
        self.assertIn('["active", "past_due", "paused"]', source)

    def test_final_erasure_keeps_account_archive_and_permanent_learner_history(self):
        migration = (ROOT / "supabase/migrations/20261109190944_erase_learner_records_after_recovery.sql").read_text(encoding="utf-8")
        self.assertIn("INSERT INTO public.deleted_account_history", migration)
        self.assertIn("'{}'::jsonb", migration)
        self.assertIn("DELETE FROM public.users WHERE id = v_user.id", migration)
        self.assertIn("user_id", migration)
        self.assertIn("learner_id", migration)
        self.assertIn("FOR UPDATE SKIP LOCKED", migration)
        self.assertIn("DELETE FROM public.audit_logs", migration)
        self.assertNotIn("UPDATE public.users", migration)
        self.assertNotIn("email = 'deleted+'", migration)
        permanent_history = (ROOT / "supabase/migrations/20261221030000_permanent_learner_history_archive.sql").read_text(encoding="utf-8")
        self.assertIn("CREATE TABLE IF NOT EXISTS public.learner_history_records", permanent_history)
        self.assertIn("capture_learner_deactivation_history", permanent_history)
        self.assertIn("learner_history_records_backup", permanent_history)

    def test_account_deletion_history_is_not_browser_readable(self):
        migration = (ROOT / "supabase/migrations/20261109160440_learner_account_deletion_lifecycle.sql").read_text(encoding="utf-8")
        self.assertIn("ENABLE ROW LEVEL SECURITY", migration)
        self.assertIn("REVOKE ALL ON public.deleted_account_history FROM PUBLIC, anon, authenticated", migration)
        self.assertIn("GRANT ALL ON public.deleted_account_history TO service_role", migration)

    def test_learner_settings_and_confirmation_page_are_connected(self):
        settings = (ROOT / "frontend-v02/components/dashboard/AccountSettings.tsx").read_text(encoding="utf-8")
        confirmation = (ROOT / "frontend-v02/app/confirm-account-deletion/page.tsx").read_text(encoding="utf-8")
        self.assertIn("/account-lifecycle/request-deletion", settings)
        self.assertIn("Request account deletion", settings)
        self.assertIn("/account-lifecycle/confirm-deletion", confirmation)
        self.assertIn("mailto:learnorame@gmail.com", confirmation)

    def test_confirmed_deletion_starts_a_30_day_recovery_period(self):
        source = (ROOT / "backend-python/routers/account_lifecycle.py").read_text(encoding="utf-8")
        migration = (ROOT / "supabase/migrations/20261109190939_learner_deletion_grace_and_marketing_consent.sql").read_text(encoding="utf-8")
        self.assertIn("ACCOUNT_RECOVERY_DAYS = 30", source)
        self.assertIn('@router.post("/reactivate")', source)
        self.assertIn('@router.get("/finalize-expired")', source)
        self.assertIn("account_status = 'deactivation_pending'", migration)
        self.assertIn("p_deleted_at + interval '30 days'", migration)
        self.assertIn("finalize_expired_learner_account_deletions", migration)
        self.assertIn("FOR UPDATE SKIP LOCKED", migration)

    def test_signup_routes_recoverable_accounts_without_sending_reactivation_email(self):
        source = (ROOT / "backend-python/routers/auth.py").read_text(encoding="utf-8")
        registration = source.split('"/register"', 1)[1].split("# VERIFY EMAIL", 1)[0]
        self.assertIn("generic_registration_response", registration)
        self.assertIn("return generic_registration_response", registration)
        self.assertNotIn("ACCOUNT_DEACTIVATED:", registration)
        self.assertNotIn("_send_email(", registration)
        self.assertNotIn("/reactivate-account#token=", registration)
        self.assertIn("marketing_email_opt_in: bool = False", source)

    def test_reactivation_email_is_requested_explicitly_and_password_is_required(self):
        source = (ROOT / "backend-python/routers/account_lifecycle.py").read_text(encoding="utf-8")
        self.assertIn('@router.post("/request-reactivation")', source)
        self.assertIn('@router.post("/reactivate")', source)
        self.assertIn("class RequestReactivationRequest", source)
        self.assertIn("password: str = Field(min_length=1", source)
        self.assertIn("auth.verify_password(payload.password", source)
        self.assertIn("auth._send_email(", source)
        self.assertIn("account_reactivation_token_hash", source)

    def test_marketing_consent_is_optional_and_can_be_withdrawn(self):
        migration = (ROOT / "supabase/migrations/20261109190939_learner_deletion_grace_and_marketing_consent.sql").read_text(encoding="utf-8")
        lifecycle = (ROOT / "backend-python/routers/account_lifecycle.py").read_text(encoding="utf-8")
        signup = (ROOT / "frontend-v02/app/register/page.tsx").read_text(encoding="utf-8")
        self.assertIn("marketing_email_opt_in boolean NOT NULL DEFAULT false", migration)
        self.assertIn("marketing_in_app_opt_in boolean NOT NULL DEFAULT false", migration)
        self.assertIn("learner_marketing_unsubscribe_tokens", migration)
        self.assertIn('@router.patch("/marketing-preferences")', lifecycle)
        self.assertIn('@router.post("/marketing-unsubscribe")', lifecycle)
        self.assertIn("auth._hash_token(raw_token)", lifecycle)
        self.assertIn("ACCOUNT_DELETION_FINALIZER_ENABLED", lifecycle)
        self.assertIn("marketingEmailOptIn,setMarketingEmailOptIn]=useState(false)", signup)
        self.assertIn("marketing_email_opt_in: marketingEmailOptIn", (ROOT / "frontend-v02/lib/api/auth.ts").read_text(encoding="utf-8"))

    def test_deletion_reasons_are_visible_to_authorised_admins(self):
        admin = (ROOT / "backend-python/routers/admin.py").read_text(encoding="utf-8")
        frontend = (ROOT / "frontend-v02/app/dashboard/admin/[section]/page.tsx").read_text(encoding="utf-8")
        self.assertIn('@router.get("/account-lifecycle")', admin)
        self.assertIn("deletion_reason_details", admin)
        self.assertIn("Account deletion activity", frontend)
        self.assertIn("deletion_reason", frontend)

    def test_mobile_notification_preview_is_compact_and_menus_dismiss_exclusively(self):
        sidebar = (ROOT / "frontend-v02/components/dashboard/Sidebar.tsx").read_text(encoding="utf-8")
        topbar = (ROOT / "frontend-v02/components/dashboard/Topbar.tsx").read_text(encoding="utf-8")
        self.assertIn("createPortal", sidebar)
        self.assertIn("document.body", sidebar)
        self.assertNotIn("createPortal", topbar)
        self.assertIn("absolute right-0 top-full", topbar)
        self.assertIn("w-[min(22rem,calc(100vw-1.5rem))]", topbar)
        self.assertIn('window.matchMedia("(max-width: 1023px)")', topbar)
        self.assertIn("closeOnOutsideInteraction", topbar)
        self.assertIn("notificationMenuRef", topbar)
        self.assertIn("accountMenuRef", topbar)
        self.assertIn("setPreviewOpen(false)", topbar)
        self.assertIn("setAccountOpen(false)", topbar)


    def test_self_deactivation_sends_temporary_deactivation_notice(self):
        source = (ROOT / "backend-python/routers/account_lifecycle.py").read_text(encoding="utf-8")
        self.assertIn("Your Learnora account has been temporarily deactivated", source)
        self.assertIn("You can reactivate the same account", source)
        self.assertIn("selecting Reactivate account", source)
        self.assertIn("email_sent", source)

    def test_learner_can_reactivate_directly_after_a_valid_login_attempt(self):
        source = (ROOT / "backend-python/routers/account_lifecycle.py").read_text(encoding="utf-8")
        login = (ROOT / "frontend-v02/app/login/page.tsx").read_text(encoding="utf-8")
        self.assertIn('@router.post("/reactivate-with-password")', source)
        self.assertIn("auth.verify_password(payload.password", source)
        self.assertIn("account_restriction_reason", source)
        self.assertIn("Reactivate account", login)
        self.assertIn("/account-lifecycle/reactivate-with-password", login)
        self.assertIn('message.startsWith("ACCOUNT_DEACTIVATED:")', login)

    def test_staff_enforced_deletion_blocks_email_reuse_but_self_deletion_does_not(self):
        migration = (ROOT / "supabase/migrations/20261221020000_preserve_deleted_account_history_and_block_staff_deleted_emails.sql").read_text(encoding="utf-8")
        auth = (ROOT / "backend-python/routers/auth.py").read_text(encoding="utf-8")
        self.assertIn("signup_blocked boolean NOT NULL DEFAULT false", migration)
        self.assertIn("v_user.account_restriction_reason IS NOT NULL", migration)
        self.assertIn("users_reject_staff_deleted_email_reuse", migration)
        self.assertIn("_email_blocked_after_staff_deletion(email)", auth)
        self.assertIn("registration_blocked_after_staff_enforced_deletion", auth)
        self.assertIn("google_sign_in_blocked_after_staff_enforced_deletion", auth)
        retention = (ROOT / "supabase/migrations/20261221050000_limit_email_retention_to_staff_bans.sql").read_text(encoding="utf-8")
        self.assertIn("ALTER COLUMN original_email DROP NOT NULL", retention)
        self.assertIn("NEW.signup_blocked", retention)
        self.assertIn("deleted_account_history_restrict_email_retention", retention)

    def test_deleted_account_archive_retains_counts_and_deletion_source(self):
        migration = (ROOT / "supabase/migrations/20261221020000_preserve_deleted_account_history_and_block_staff_deleted_emails.sql").read_text(encoding="utf-8")
        admin = (ROOT / "backend-python/routers/admin.py").read_text(encoding="utf-8")
        page = (ROOT / "frontend-v02/app/dashboard/admin/[section]/page.tsx").read_text(encoding="utf-8")
        self.assertIn("deletion_source", migration)
        self.assertIn("signup_blocked", migration)
        self.assertIn("total_learner_accounts_ever", admin)
        self.assertIn("archived_learner_count", admin)
        self.assertIn("Learners in permanent history archive", page)
        self.assertIn("Deleted account archive", page)


    def test_google_sign_in_can_offer_direct_reactivation(self):
        auth = (ROOT / "backend-python/routers/auth.py").read_text(encoding="utf-8")
        lifecycle = (ROOT / "backend-python/routers/account_lifecycle.py").read_text(encoding="utf-8")
        google_ui = (ROOT / "frontend-v02/components/auth/GoogleSignIn.tsx").read_text(encoding="utf-8")
        self.assertIn('return {"status": "account_deactivated", "email": email}', auth)
        self.assertIn('@router.post("/reactivate-with-google")', lifecycle)
        self.assertIn("auth._verified_google_claims(payload.credential, nonce)", lifecycle)
        self.assertIn("auth_identities", lifecycle)
        self.assertIn("Reactivate account", google_ui)

    def test_permanent_history_is_append_only_and_has_a_separate_backup(self):
        migration = (ROOT / "supabase/migrations/20261221030000_permanent_learner_history_archive.sql").read_text(encoding="utf-8")
        self.assertIn("CREATE TABLE IF NOT EXISTS public.learner_history_records", migration)
        self.assertIn("CREATE TABLE IF NOT EXISTS public.learner_history_records_backup", migration)
        self.assertIn("first_name text", migration)
        self.assertIn("last_name text", migration)
        self.assertIn("organisation_name text", migration)
        self.assertIn("cohort_name text", migration)
        self.assertIn("academic_year integer", migration)
        self.assertIn("track_name text", migration)
        self.assertIn("courses jsonb", migration)
        self.assertIn("lesson_progress jsonb", migration)
        self.assertIn("prevent_learner_history_mutation", migration)
        self.assertIn("backup_learner_history_record", migration)
        self.assertIn("capture_archived_cohort_member_history", migration)
        self.assertIn("capture_learner_deactivation_history", migration)

if __name__ == "__main__":
    unittest.main()


    def test_marketing_unsubscribe_only_disables_email_marketing(self):
        source = (ROOT / "backend-python/routers/account_lifecycle.py").read_text(encoding="utf-8")
        preferences = source.split('@router.patch("/marketing-preferences")', 1)[1].split('@router.post("/marketing-unsubscribe")', 1)[0]
        unsubscribe = source.split('@router.post("/marketing-unsubscribe")', 1)[1]
        self.assertIn('"marketing_email_opt_in": payload.enabled', preferences)
        self.assertNotIn('"marketing_in_app_opt_in"', preferences)
        self.assertIn('"marketing_email_opt_in": False', unsubscribe)
        self.assertNotIn('"marketing_in_app_opt_in"', unsubscribe)
        unsubscribe_page = (ROOT / "frontend-v02/app/unsubscribe/page.tsx").read_text(encoding="utf-8")
        self.assertIn("Your in-app notifications will remain available", unsubscribe_page)
        self.assertNotIn("promotional in-app notifications", unsubscribe_page)

    def test_notification_automation_has_a_protected_daily_worker_and_durable_delivery_log(self):
        migration = (ROOT / "supabase/migrations/20261116072916_notification_email_automation.sql").read_text(encoding="utf-8")
        router = (ROOT / "backend-python/routers/notifications.py").read_text(encoding="utf-8")
        service = (ROOT / "backend-python/services/notification_service.py").read_text(encoding="utf-8")
        vercel = (ROOT / "backend-python/vercel.json").read_text(encoding="utf-8")
        self.assertIn("learner_notification_deliveries", migration)
        self.assertIn("claim_learner_notification_delivery", migration)
        self.assertIn("finish_learner_notification_delivery", migration)
        self.assertIn('@router.get("/process-automation")', router)
        self.assertIn("CRON_SECRET", router)
        self.assertIn("send_post_setup_welcome", service)
        self.assertIn('"event_key", "welcome:initial-setup:v1"', service)
        self.assertIn("welcome_retries", service)
        self.assertIn("_process_deadline_reminders", service)
        self.assertIn("_process_inactivity_reminders", service)
        self.assertIn("_process_weekly_in_app_summaries", service)
        self.assertIn("send_marketing_campaign_email_once", service)
        self.assertIn("create_learner_notification", service)
        self.assertIn("notify_security_event", service)
        self.assertIn("_process_security_alert_retries", service)
        progress = (ROOT / "backend-python/routers/progress.py").read_text(encoding="utf-8")
        courses = (ROOT / "backend-python/routers/courses.py").read_text(encoding="utf-8")
        credentials = (ROOT / "backend-python/routers/credentials.py").read_text(encoding="utf-8")
        community = (ROOT / "backend-python/routers/community.py").read_text(encoding="utf-8")
        cohort_learning = (ROOT / "backend-python/routers/cohort_learning.py").read_text(encoding="utf-8")
        self.assertIn("lesson-completed:", progress)
        self.assertIn("quiz-passed:", progress)
        self.assertIn("assignment-submitted:", progress)
        self.assertIn("course-completed:", progress)
        self.assertIn("_notify_course_enrolment", courses)
        self.assertIn("certificate-issued:", credentials)
        self.assertIn("discussion-reply:", community)
        self.assertIn("_notify_cohort_member", cohort_learning)
        self.assertIn("cohort-course-assigned:", cohort_learning)
        self.assertIn("cohort-lesson-completed:", cohort_learning)
        auth_source = (ROOT / "backend-python/routers/auth.py").read_text(encoding="utf-8")
        self.assertIn("security:password-change", auth_source)
        self.assertIn("security:password-reset", auth_source)
        self.assertIn("/api/notifications/process-automation", vercel)
        self.assertIn('"schedule": "0 8 * * *"', vercel)

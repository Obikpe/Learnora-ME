"""Static regression checks for cross-layer frontend security contracts."""
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]


class FrontendSecurityContractTests(unittest.TestCase):
    def test_browser_auth_uses_cookie_session_and_clears_legacy_bearer_storage(self):
        client = (ROOT / "frontend-v02" / "lib" / "api" / "client.ts").read_text(encoding="utf-8")
        auth = (ROOT / "frontend-v02" / "lib" / "api" / "auth.ts").read_text(encoding="utf-8")
        self.assertIn('sessionStorage.setItem("phx_token", "cookie-session")', client)
        self.assertIn('localStorage.removeItem("phx_token")', client)
        self.assertIn('sessionStorage.removeItem("phx_token")', client)
        self.assertIn('sessionStorage.setItem("phx_session_epoch"', client)
        self.assertIn('localStorage.setItem("phx_logged_out", "1")', client)
        self.assertNotIn('sessionStorage.setItem("phx_logged_out", "1")', client)
        self.assertIn("credentials", client)
        self.assertIn("same-origin", client)
        self.assertIn('return "cookie-session:" +', auth)
        self.assertNotIn('localStorage.getItem("phx_token")', client)
        self.assertNotIn('localStorage.getItem("phx_token")', auth)

    def test_login_requires_server_verified_cookie_session_before_redirect(self):
        login = (ROOT / "frontend-v02" / "app" / "login" / "page.tsx").read_text(encoding="utf-8")
        self.assertIn("me=await currentUser()", login)
        self.assertIn("clearToken()", login)
        self.assertNotIn("verifiedMe||result", login)
        self.assertIn('me.account_type === "learner" && safeNext', login)
        self.assertIn('router.push(safeNext)', login)
        self.assertIn('router.push(safeNext || "/dashboard/cohort")', login)
        self.assertIn("Your sign-in was accepted, but Learnora could not load your account details", login)
        dashboard = (ROOT / "frontend-v02" / "app" / "dashboard" / "page.tsx").read_text(encoding="utf-8")
        self.assertIn('if (status === 401) location.replace("/login?next=%2Fdashboard")', dashboard)
        self.assertNotIn("status === 401 || status === 403", dashboard)

    def test_dashboard_preserves_last_successful_data_on_transient_failure(self):
        dashboard = (ROOT / "frontend-v02" / "app" / "dashboard" / "page.tsx").read_text(encoding="utf-8")
        client = (ROOT / "frontend-v02" / "lib" / "api" / "client.ts").read_text(encoding="utf-8")
        self.assertIn("if (progressData)", dashboard)
        self.assertIn("setLearning(progressData)", dashboard)
        self.assertNotIn("setLearning(null)", dashboard)
        self.assertIn("loadCoreProgress()", dashboard)
        self.assertIn("setError(\"Your learning records are temporarily unavailable.", dashboard)
        self.assertIn("setTimeout(() => { void load(user); }, 8000)", dashboard)
        self.assertNotIn("Try again", dashboard)
        self.assertIn("this.status = details.status", client)
        self.assertIn("status: response.status", client)
        # Summary refresh runs independently so it cannot delay the core course list.
        self.assertIn("if (active) setActivitySummary(summary)", dashboard)
        self.assertIn('request<any>("/evidence/me")', dashboard)

    def test_dashboard_session_gate_recovers_from_temporary_verification_failures(self):
        guard = (ROOT / "frontend-v02" / "components" / "dashboard" / "DashboardSessionGuard.tsx").read_text(encoding="utf-8")
        self.assertIn("status === 401", guard)
        self.assertNotIn("status === 401 || status === 403", guard)
        self.assertIn("status === 409", guard)
        self.assertIn("We could not verify your Learnora session", guard)
        self.assertIn("verifySessionWithRetry()", guard)
        self.assertIn("setTimeout(() => { void validate(); }, 8000)", guard)
        self.assertNotIn("Try again", guard)
        self.assertIn('"/login?next="', guard)
        self.assertNotIn('window.location.replace("/")', guard)

    def test_individual_dashboard_sections_do_not_expose_assigned_account_discovery(self):
        page = (ROOT / "frontend-v02" / "app" / "dashboard" / "[section]" / "page.tsx").read_text(encoding="utf-8")
        self.assertIn("const assignedOnly=Boolean(", page)
        self.assertIn('location.href=me.account_type==="cohort"?"/dashboard/cohort":"/dashboard"', page)
        self.assertIn('me.account_type!=="learner"||me.role!=="normal"', page)
        self.assertIn('memberships.some((membership:any)=>membership.status==="active")', page)

    def test_active_learnora_me_ui_has_no_product_specific_legacy_workspace(self):
        root = ROOT / "frontend-v02"
        sidebar = (root / "components" / "dashboard" / "Sidebar.tsx").read_text(encoding="utf-8")
        section = (root / "app" / "dashboard" / "[section]" / "page.tsx").read_text(encoding="utf-8")
        courses = (root / "app" / "courses" / "page.tsx").read_text(encoding="utf-8")
        tracks = (root / "app" / "tracks" / "page.tsx").read_text(encoding="utf-8")
        legacy_route = (root / "app" / "dashboard" / "witstart" / "page.tsx").read_text(encoding="utf-8")
        self.assertNotIn("witstart", sidebar.lower())
        self.assertNotIn("witstart", section.lower())
        self.assertNotIn("witstart", courses.lower())
        self.assertNotIn("witstart", tracks.lower())
        self.assertIn('redirect("/dashboard")', legacy_route)

    def test_ai_tutor_is_hidden_and_unavailable_during_active_quizzes(self):
        legacy_route = (ROOT / "frontend-v02" / "app" / "dashboard" / "learning" / "[courseId]" / "page.tsx").read_text(encoding="utf-8")
        ai_api = (ROOT / "backend-python" / "routers" / "ai.py").read_text(encoding="utf-8")
        ai_page = (ROOT / "frontend-v02" / "app" / "dashboard" / "ai" / "page.tsx").read_text(encoding="utf-8")
        self.assertIn('redirect("/courses/"+encodeURIComponent(params.courseId))', legacy_route)
        self.assertIn("if body.assessment_id:", ai_api)
        self.assertIn("AI tutor is unavailable for quiz and assessment content.", ai_api)
        self.assertNotIn("_assert_no_active_quiz_session", ai_api)
        self.assertIn("isQuizActiveInThisTab()", ai_page)
        self.assertIn("AI chat is paused while a graded assessment is active.", ai_page)
        self.assertIn("Submit the assessment before returning to Pheonix.", ai_page)
        self.assertIn("if (quizActive)", ai_page)
        self.assertIn("disabled={quizActive}", ai_page)
        self.assertNotIn("/progress/quiz-sessions/me", ai_page)

    def test_certificate_verification_has_one_route_and_displays_revocation(self):
        route = ROOT / "frontend-v02" / "app" / "verify-certificate"
        self.assertTrue((route / "[certificateNumber]" / "page.tsx").is_file())
        self.assertFalse((route / "[number]").exists(), "Next.js cannot define duplicate dynamic route folders.")
        page = (route / "[certificateNumber]" / "page.tsx").read_text(encoding="utf-8")
        self.assertIn('data.status==="revoked"', page)
        self.assertIn("Revoked record", page)

    def test_frontend_api_proxies_are_configured_for_same_origin_cookies(self):
        for relative in ("frontend-v02/next.config.mjs", "frontend-team/next.config.mjs"):
            source = (ROOT / relative).read_text(encoding="utf-8")
            with self.subTest(config=relative):
                self.assertIn("API_PROXY_TARGET", source)
                self.assertIn("http://localhost:8000", source)
                self.assertIn("/api/:path*", source)

    def test_email_token_pages_support_new_fragments_and_existing_query_links(self):
        for relative in ("frontend-v02/app/verify-email/page.tsx", "frontend-v02/app/reset-password/page.tsx"):
            source = (ROOT / relative).read_text(encoding="utf-8")
            with self.subTest(page=relative):
                self.assertIn("window.location.hash", source)
                self.assertIn("window.location.search", source)
                self.assertIn("window.history.replaceState", source)

    def test_frontend_security_headers_include_csp_and_clickjacking_protection(self):
        for app in ("frontend-v02", "frontend-team"):
            config = ROOT / app / "vercel.json"
            self.assertTrue(config.is_file(), f"Missing {config}")
            content = config.read_text(encoding="utf-8")
            with self.subTest(app=app):
                self.assertIn("Content-Security-Policy", content)
                self.assertIn("X-Frame-Options", content)
                self.assertIn("X-Content-Type-Options", content)


    def test_hard_refresh_preserves_the_requested_route_and_renews_before_render(self):
        proxy = (ROOT / "frontend-v02" / "proxy.ts").read_text(encoding="utf-8")
        server_auth = (ROOT / "frontend-v02" / "lib" / "server" / "auth.ts").read_text(encoding="utf-8")
        self.assertIn('requestHeaders.set("x-learnora-path"', proxy)
        self.assertIn('"/api/auth/refresh"', proxy)
        self.assertIn('request.cookies.set(name, value)', proxy)
        self.assertIn('request.cookies.getAll()', proxy)
        self.assertIn('matcher: ["/((?!api|_next/static|_next/image|favicon.ico).*)"]', proxy)
        course_page = (ROOT / "frontend-v02" / "app" / "courses" / "[id]" / "page.tsx").read_text(encoding="utf-8")
        course_client = (ROOT / "frontend-v02" / "app" / "courses" / "[id]" / "CourseDetailClient.tsx").read_text(encoding="utf-8")
        server_auth = (ROOT / "frontend-v02" / "lib" / "server" / "auth.ts").read_text(encoding="utf-8")
        self.assertIn("getServerCourseEnrolled(id)", course_page)
        self.assertIn("initialEnrolled={initialEnrolled}", course_page)
        self.assertIn("useState(Boolean(initialEnrolled))", course_client)
        self.assertIn("getServerCourseEnrolled", server_auth)
        self.assertIn("Your current page has been kept open", course_client)
        creator = (ROOT / "frontend-v02" / "app" / "dashboard" / "creator" / "page.tsx").read_text(encoding="utf-8")
        tracks = (ROOT / "frontend-v02" / "app" / "dashboard" / "tracks" / "page.tsx").read_text(encoding="utf-8")
        generic_section = (ROOT / "frontend-v02" / "app" / "dashboard" / "[section]" / "page.tsx").read_text(encoding="utf-8")
        notifications = (ROOT / "frontend-v02" / "app" / "dashboard" / "notifications" / "page.tsx").read_text(encoding="utf-8")
        self.assertIn("sessionUser || await currentUser()", creator)
        self.assertIn("sessionUser || await currentUser()", tracks)
        self.assertIn("sessionUser||await currentUser()", generic_section)
        self.assertNotIn("status === 401 || e?.status === 403", notifications)
        workspace = (ROOT / "frontend-v02" / "components" / "course" / "CourseWorkspace.tsx").read_text(encoding="utf-8")
        self.assertIn("learnora_course_scroll:", workspace)
        self.assertIn("window.requestAnimationFrame", workspace)
        self.assertNotIn('window.scrollTo({top:0,behavior:"smooth"})', workspace)
        self.assertNotIn('catch(()=>{if(assignedLearner)window.location.replace', course_client)
        self.assertIn('return { status: "unavailable", user: null }', server_auth)
        self.assertIn('cache: "no-store"', server_auth)

    def test_cross_tab_sessions_do_not_use_tab_scoped_logout_markers(self):
        client = (ROOT / "frontend-v02" / "lib" / "api" / "client.ts").read_text(encoding="utf-8")
        auth = (ROOT / "frontend-v02" / "lib" / "api" / "auth.ts").read_text(encoding="utf-8")
        guard = (ROOT / "frontend-v02" / "components" / "dashboard" / "DashboardSessionGuard.tsx").read_text(encoding="utf-8")
        course = (ROOT / "frontend-v02" / "components" / "course" / "CourseWorkspace.tsx").read_text(encoding="utf-8")
        for source in (client, auth, guard, course):
            self.assertNotIn('sessionStorage.getItem("phx_logged_out")', source)
            self.assertNotIn('sessionStorage.setItem("phx_logged_out"', source)
        self.assertIn('localStorage.setItem("phx_logged_out", "1")', client)

    def test_temporary_server_auth_failure_keeps_dashboard_route_renderable(self):
        guard = (ROOT / "frontend-v02" / "components" / "dashboard" / "DashboardSessionGuard.tsx").read_text(encoding="utf-8")
        self.assertIn("if (!authorised && !retryable)", guard)
        self.assertIn("setRetryable(true)", guard)

    def test_teams_sessions_do_not_expire_after_ten_minutes_of_inactivity(self):
        guard = (ROOT / "frontend-team" / "components" / "SessionGuard.tsx").read_text(encoding="utf-8")
        api = (ROOT / "frontend-team" / "lib" / "api.ts").read_text(encoding="utf-8")
        login = (ROOT / "frontend-team" / "app" / "login" / "page.tsx").read_text(encoding="utf-8")
        self.assertNotIn("IDLE_LIMIT_MS", guard)
        self.assertNotIn("checkIdle", guard)
        self.assertNotIn("reason=idle", guard)
        self.assertNotIn("learnora_team_last_activity", api)
        self.assertIn("teamMe()", guard)
        self.assertIn("INTERNAL_TOKEN_TTL", (ROOT / "backend-python" / "routers" / "internal_auth.py").read_text(encoding="utf-8"))
        self.assertNotIn("period of inactivity", login)

    def test_landing_hero_keeps_side_by_side_course_preview_without_pause_button(self):
        landing = (ROOT / "frontend-v02" / "components" / "public" / "LandingPage.tsx").read_text(encoding="utf-8")
        css = (ROOT / "frontend-v02" / "app" / "landing.css").read_text(encoding="utf-8")
        self.assertIn("setInterval", landing)
        self.assertIn("landing-hero-product", landing)
        self.assertNotIn("landing-slide-pause", landing)
        self.assertNotIn("Pause", landing)
        self.assertNotIn("Play", landing)
        self.assertIn("@media (min-width: 1001px)", css)
        self.assertIn("padding-top: 22px", css)
        self.assertIn("align-items: start", css)

    def test_cookie_choices_are_shown_to_first_time_visitors_from_the_root_layout(self):
        layout = (ROOT / "frontend-v02" / "app" / "layout.tsx").read_text(encoding="utf-8")
        consent = (ROOT / "frontend-v02" / "components" / "public" / "CookieConsent.tsx").read_text(encoding="utf-8")
        self.assertIn("<CookieConsent />", layout)
        self.assertIn("setVisible(!saved)", consent)
        self.assertIn("Reject optional", consent)
        self.assertIn("Customise", consent)
        self.assertIn("Accept optional", consent)

    def test_registration_collects_birth_date_and_requires_both_age_declarations(self):
        register = (ROOT / "frontend-v02" / "app" / "register" / "page.tsx").read_text(encoding="utf-8")
        api = (ROOT / "frontend-v02" / "lib" / "api" / "auth.ts").read_text(encoding="utf-8")
        self.assertIn('type="date"', register)
        self.assertIn('max={maxBirthDate}', register)
        self.assertIn("I confirm that I am at least 13 years old", register)
        self.assertIn("accurate and truthful", register)
        self.assertIn("!ageConfirmed||!truthConfirmed||!ageIsValid", register)
        self.assertIn("date_of_birth: dateOfBirth", api)
        self.assertIn("age_13_plus_confirmed: age13PlusConfirmed", api)
        self.assertIn("age_information_truthful: ageInformationTruthful", api)

    def test_dashboard_greeting_uses_server_computed_birthday_flag(self):
        dashboard = (ROOT / "frontend-v02" / "app" / "dashboard" / "page.tsx").read_text(encoding="utf-8")
        auth = (ROOT / "backend-python" / "routers" / "auth.py").read_text(encoding="utf-8")
        self.assertIn('user.is_birthday_today ? "Happy Birthday" : "Welcome back"', dashboard)
        self.assertIn('"is_birthday_today": birthday_today', auth)
        self.assertNotIn('"date_of_birth": user.date_of_birth', auth)


    def test_individual_community_audience_and_question_composer_contract(self):
        community_ui = (ROOT / "frontend-v02" / "components" / "dashboard" / "CommunityBoard.tsx").read_text(encoding="utf-8")
        community_api = (ROOT / "backend-python" / "routers" / "community.py").read_text(encoding="utf-8")
        self.assertIn('category === "question" ? title.trim() : body.trim()', community_ui)
        self.assertIn('category === "discussion" && !body.trim()', community_ui)
        self.assertIn('category !== "question" && active.body !== active.title', community_ui)
        self.assertIn('category !== "question" && item.body !== item.title', community_ui)
        self.assertIn("_ensure_individual_community_user(user)", community_api)
        self.assertIn('user.account_type != "learner"', community_api)
        self.assertIn('user.role != "normal"', community_api)
        self.assertIn("_individual_author_ids(candidate_ids: list[str])", community_api)
        self.assertIn('organisation_members', community_api)
        self.assertNotIn('@router.post("/discussions/{discussion_id}/reactions")', community_api)


if __name__ == "__main__":
    unittest.main()

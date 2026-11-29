import os
import ipaddress
from pathlib import Path
from dotenv import load_dotenv

# 1. LOAD ENV BEFORE ANYTHING THAT READS IT
ENV_PATH = Path(__file__).parent / ".env"
load_dotenv(dotenv_path=ENV_PATH, override=False)

# 2. NOW import routers
from routers import auth, grading, progress, billing, account_lifecycle, webhooks, community, grader, admin, organisations, organisation_members, courses, course_access, course_content, internal_auth, internal_staff, internal_teams, commercial, creator, lifecycle, learning_structure, media, access, organisation_teams, ai, creator_finance, evidence, internal_operations, internal_content, ai_profiles, public_directory, internal_tracks, internal_assessments, learner_onboarding, learning_plans, cohort_learners, cohort_learning, notifications as notifications_router, credentials, internal_projects, internal_course_studio
from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from starlette.exceptions import HTTPException as StarletteHTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from starlette.concurrency import run_in_threadpool
from contextlib import asynccontextmanager
@asynccontextmanager
async def lifespan(app: FastAPI):
    # Supabase is managed externally via SQL, no local init_db needed
    print("Backend startup: Connected to Supabase PostgreSQL")
    yield

app = FastAPI(
    title="Learnora - Python Backend",
    version="2.0.0-secure",
    lifespan=lifespan,
    docs_url="/docs" if os.getenv("APP_ENV", "production").strip().lower() != "production" else None,
    redoc_url="/redoc" if os.getenv("APP_ENV", "production").strip().lower() != "production" else None,
    openapi_url="/openapi.json" if os.getenv("APP_ENV", "production").strip().lower() != "production" else None,
)


def _api_error_response(status_code: int, message: str, code: str, headers: dict[str, str] | None = None) -> JSONResponse:
    return JSONResponse(
        status_code=status_code,
        content={"error": message, "message": message, "code": code},
        headers=headers,
    )


@app.exception_handler(StarletteHTTPException)
async def handle_http_exception(request: Request, exc: StarletteHTTPException):
    status_messages = {
        404: ("We couldn’t find the requested resource. It may have been moved or is no longer available.", "NOT_FOUND"),
        405: ("This action is not supported for the requested resource.", "METHOD_NOT_ALLOWED"),
        406: ("The requested response format is not available.", "NOT_ACCEPTABLE"),
        411: ("The request is missing required length information.", "LENGTH_REQUIRED"),
        412: ("The requested information has changed. Refresh and try again.", "PRECONDITION_FAILED"),
        414: ("The requested address is too long.", "URI_TOO_LONG"),
        416: ("The requested file section is not available.", "RANGE_NOT_SATISFIABLE"),
        417: ("The request could not be processed as submitted.", "EXPECTATION_FAILED"),
        421: ("The request reached an unavailable service.", "MISDIRECTED_REQUEST"),
        423: ("The requested resource is currently locked.", "LOCKED"),
        424: ("A required step could not be completed.", "FAILED_DEPENDENCY"),
        425: ("The request cannot be processed yet. Please try again shortly.", "TOO_EARLY"),
        426: ("The client connection needs an update before this request can continue.", "UPGRADE_REQUIRED"),
        428: ("Refresh the requested information before trying again.", "PRECONDITION_REQUIRED"),
        431: ("The request headers are too large. Clear site data and try again.", "REQUEST_HEADER_FIELDS_TOO_LARGE"),
        451: ("This resource is unavailable because of a legal restriction.", "UNAVAILABLE_FOR_LEGAL_REASONS"),
        500: ("Learnora couldn’t complete this request because of an unexpected server problem. Please try again.", "INTERNAL_SERVER_ERROR"),
        502: ("Learnora could not get a response from a service it depends on. Please try again shortly.", "BAD_GATEWAY"),
        501: ("This action is not supported by the current service.", "NOT_IMPLEMENTED"),
        505: ("The service does not support this connection protocol.", "HTTP_VERSION_NOT_SUPPORTED"),
        408: ("The request took too long. Please try again.", "REQUEST_TIMEOUT"),
        413: ("The submitted file or request is too large.", "PAYLOAD_TOO_LARGE"),
        429: ("Too many requests were made. Please wait before trying again.", "RATE_LIMITED"),
        503: ("This service is temporarily unavailable. Please try again shortly.", "SERVICE_UNAVAILABLE"),
        504: ("The service took too long to respond. Please try again.", "GATEWAY_TIMEOUT"),
    }
    fallback, code = status_messages.get(
        exc.status_code,
        ("We couldn’t complete this request. Please try again.", "REQUEST_FAILED"),
    )
    detail = exc.detail
    message = fallback if exc.status_code >= 500 else (detail.strip() if isinstance(detail, str) and detail.strip() not in {"Not Found", "Internal Server Error"} else fallback)
    return _api_error_response(exc.status_code, message, code, exc.headers)


@app.exception_handler(RequestValidationError)
async def handle_validation_exception(request: Request, exc: RequestValidationError):
    issues = []
    for item in exc.errors()[:4]:
        location = [str(part) for part in item.get("loc", []) if part not in {"body", "query", "path"}]
        field = " ".join(location).replace("_", " ").strip()
        if field:
            issues.append(f"{field}: {item.get('msg', 'Check this value')}")
        else:
            issues.append(str(item.get("msg", "Check the submitted information")))
    message = "Some of the information submitted is invalid. " + "; ".join(issues) if issues else "Some of the information submitted is invalid. Check your entries and try again."
    return _api_error_response(422, message, "VALIDATION_FAILED")


@app.exception_handler(Exception)
async def handle_unexpected_exception(request: Request, exc: Exception):
    print(f"Unhandled API error: {type(exc).__name__} on {request.method} {request.url.path}")
    return _api_error_response(
        500,
        "Learnora couldn’t complete this request because of an unexpected server problem. Please try again.",
        "INTERNAL_SERVER_ERROR",
    )



def _trusted_rate_limit_ip(request: Request) -> str:
    """Use Vercel's normalised client IP only on Vercel; otherwise use the peer address."""
    if os.getenv("VERCEL", "").strip() == "1":
        candidate = (request.headers.get("x-real-ip") or "").strip()
        if candidate:
            try:
                return str(ipaddress.ip_address(candidate))
            except ValueError:
                pass
    if request.client and request.client.host:
        try:
            return str(ipaddress.ip_address(request.client.host))
        except ValueError:
            pass
    return "unknown"


def _api_rate_limit_bucket_key(request: Request, client_ip: str) -> str:
    """Give verified sessions per-account buckets; keep anonymous traffic IP-bucketed.

    This prevents learners sharing a school or office NAT from consuming one
    another's normal authenticated API allowance. Invalid/expired tokens never
    grant a per-account bucket and fall back to the trusted IP.
    """
    token = (request.cookies.get(auth.AUTH_COOKIE_NAME) or "").strip()
    if not token:
        authorization = request.headers.get("authorization", "")
        scheme, separator, credentials = authorization.partition(" ")
        if separator and scheme.lower() == "bearer":
            token = credentials.strip()

    if token:
        try:
            payload = auth.jwt.decode(
                token,
                auth.JWT_SECRET,
                algorithms=[auth.ALGORITHM],
            )
            subject = auth.norm_email(str(payload.get("sub") or payload.get("email") or ""))
            account_type = str(payload.get("account_type") or "account").strip().lower()
            if subject:
                return auth._rate_limit_digest(f"api:user:{account_type}:{subject}")
        except Exception:
            # An invalid token is not trusted for identity-based rate limiting.
            pass

    return auth._rate_limit_digest(f"api:ip:{client_ip}")


# Shared PostgreSQL rate limiting is used in production so counters survive
# serverless instance churn. Local development remains deterministic.
API_RATE_LIMIT_REQUESTS = max(1, int(os.getenv("API_RATE_LIMIT_REQUESTS", "60")))
API_RATE_LIMIT_WINDOW_SECONDS = max(1, int(os.getenv("API_RATE_LIMIT_WINDOW_SECONDS", "60")))
_RATE_LIMIT_EXEMPT_PATHS = {"/", "/api/health"}


# CORS Middleware (Correctly placed to handle preflight OPTIONS requests)
origins = [
    "https://thepheonixanalytics.com",
    "https://www.thepheonixanalytics.com",
    "https://teamslearnora.vercel.app",
    "https://learnora-me-v02.vercel.app",
    "https://learnorame.vercel.app",
]

if os.getenv("APP_ENV", "production").strip().lower() != "production":
    origins.extend(["http://localhost:3000", "http://localhost:3001"])

internal_frontend = os.getenv("INTERNAL_FRONTEND_URL", "").rstrip("/")
if internal_frontend and internal_frontend not in origins:
    origins.append(internal_frontend)

frontend = os.getenv("FRONTEND_URL", "").rstrip("/")
if frontend and frontend not in origins:
    origins.append(frontend)

app.add_middleware(
    CORSMiddleware,
    allow_origins=origins,
    # Preview origins must be explicitly allow-listed; do not trust every deployment
    # that happens to match a Vercel team naming convention.
    allow_credentials=True,
    allow_methods=["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allow_headers=[
    "Content-Type",
    "Authorization",
    "X-Requested-With",
    "X-Organisation-ID",
    ],
)

def _rate_limit_cors_headers(request: Request, retry_after: str) -> dict[str, str]:
    headers = {"Retry-After": retry_after, "Vary": "Origin"}
    origin = request.headers.get("origin", "")
    if origin in origins:
        headers["Access-Control-Allow-Origin"] = origin
        headers["Access-Control-Allow-Credentials"] = "true"
    return headers


@app.middleware("http")
async def distributed_api_rate_limit(request: Request, call_next):
    if (
        os.getenv("APP_ENV", "production").strip().lower() != "production"
        or request.method == "OPTIONS"
        or request.url.path in _RATE_LIMIT_EXEMPT_PATHS
    ):
        return await call_next(request)

    client_ip = _trusted_rate_limit_ip(request)
    bucket_key = _api_rate_limit_bucket_key(request, client_ip)
    try:
        # The shared Supabase client is synchronous. Keep its network wait off
        # the ASGI event loop so one slow rate-limit RPC cannot stall unrelated
        # requests handled by the same function instance.
        result = await run_in_threadpool(lambda: auth.supabase.rpc("consume_api_rate_limit", {
            "p_bucket_key": bucket_key,
            "p_max_requests": API_RATE_LIMIT_REQUESTS,
            "p_window_seconds": API_RATE_LIMIT_WINDOW_SECONDS,
        }).execute())
        limited = getattr(result, "data", None)
        if not isinstance(limited, bool):
            if isinstance(limited, list) and limited and isinstance(limited[0], dict):
                limited = limited[0].get("consume_api_rate_limit", limited[0].get("limited"))
            elif isinstance(limited, dict):
                limited = limited.get("consume_api_rate_limit", limited.get("limited"))
        if not isinstance(limited, bool):
            raise RuntimeError("Unexpected response from shared API rate limiter")
    except Exception as exc:
        print(f"Shared API rate-limit check failed: {type(exc).__name__}")
        return JSONResponse(
            status_code=503,
            content={"error": "Request protection is temporarily unavailable. Please retry shortly.", "message": "Request protection is temporarily unavailable. Please retry shortly.", "code": "RATE_LIMIT_PROTECTION_UNAVAILABLE"},
            headers=_rate_limit_cors_headers(request, "5"),
        )

    if limited:
        return JSONResponse(
            status_code=429,
            content={"error": "Rate limit exceeded. Please retry after the rate-limit window.", "message": "Rate limit exceeded. Please retry after the rate-limit window.", "code": "RATE_LIMITED"},
            headers=_rate_limit_cors_headers(request, str(API_RATE_LIMIT_WINDOW_SECONDS)),
        )
    return await call_next(request)



@app.middleware("http")
async def add_security_headers(request: Request, call_next):
    response = await call_next(request)
    response.headers["X-Frame-Options"] = "DENY"
    response.headers["X-Content-Type-Options"] = "nosniff"
    response.headers["Referrer-Policy"] = "strict-origin-when-cross-origin"
    response.headers["Permissions-Policy"] = "camera=(), microphone=(), geolocation=()"
    # API responses can contain account, learning, and payment information.
    # Never allow browsers or intermediary caches to retain them.
    if request.url.path.startswith("/api/"):
        response.headers["Cache-Control"] = "no-store"
    # The production API does not serve interactive docs; constrain any
    # accidental HTML/error response without breaking local Swagger tooling.
    if os.getenv("APP_ENV", "production").strip().lower() == "production":
        response.headers["Content-Security-Policy"] = "default-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'none'"
    if request.url.scheme == "https":
        response.headers["Strict-Transport-Security"] = "max-age=31536000; includeSubDomains"
    return response

# Routers
app.include_router(auth.router, prefix="/api/auth", tags=["auth"])
app.include_router(account_lifecycle.router)
app.include_router(grading.router, prefix="/api/grading", tags=["grading"])
# The progress router already declares its /api/progress prefix.
# Do not add it a second time here.
app.include_router(progress.router)
app.include_router(billing.router, prefix="/api/billing", tags=["billing"])
app.include_router(admin.router, prefix="/api/admin", tags=["admin"])
app.include_router(webhooks.router, prefix="/api/webhooks", tags=["webhooks"])
app.include_router(community.router, prefix="/api/community", tags=["community"])
app.include_router(grader.router, prefix="/api/grader", tags=["grader"])


# Learnora V1 organisation architecture
app.include_router(organisations.router)
app.include_router(cohort_learners.router)
app.include_router(cohort_learning.router)
app.include_router(organisation_members.router)
app.include_router(courses.router)
app.include_router(course_access.router)
app.include_router(course_content.router)

# Internal Learnora staff platform. Security is enforced by backend authentication + staff membership + granular permissions.
app.include_router(internal_auth.router)
app.include_router(internal_staff.router)
app.include_router(internal_teams.router)
app.include_router(internal_operations.router)
app.include_router(internal_content.router)
app.include_router(internal_tracks.router)
app.include_router(internal_assessments.router)
app.include_router(commercial.router)
app.include_router(creator.router)
app.include_router(lifecycle.router)
app.include_router(learning_structure.router)
app.include_router(media.router)
app.include_router(access.router)
app.include_router(organisation_teams.router)
app.include_router(ai.router)
app.include_router(ai_profiles.router)
app.include_router(creator_finance.router)
app.include_router(evidence.router)
app.include_router(credentials.router)
app.include_router(internal_projects.router)
app.include_router(internal_course_studio.router)
app.include_router(public_directory.router)
app.include_router(learner_onboarding.router)
app.include_router(learning_plans.router)
app.include_router(notifications_router.router)
@app.get("/")
def health():
    return {"status": "ok", "service": "learnora-backend", "version": "2.0.0-secure"}

@app.get("/api/health")
def api_health():
    # Liveness only: confirms that the FastAPI process is serving requests.
    return {"status": "ok", "service": "learnora-backend", "version": "2.0.0"}


@app.get("/api/ready")
def api_ready():
    """Readiness probe for deployment checks; never returns credentials or raw DB errors."""
    configured = bool(
        getattr(auth, "SUPABASE_URL", "")
        and getattr(auth, "SUPABASE_KEY", "")
        and getattr(auth, "JWT_SECRET", "")
    )
    if not configured:
        return JSONResponse(
            status_code=503,
            content={"status": "not_ready", "error": "Learnora is temporarily unable to reach its data service. Please try again shortly.", "message": "Learnora is temporarily unable to reach its data service. Please try again shortly.", "code": "SERVICE_UNAVAILABLE"},
        )

    try:
        # auth.py owns the shared service-role client and uses public.users
        # as the canonical learner account table.
        auth.supabase.table("users").select("id").limit(1).execute()
    except Exception as exc:
        # Keep the response safe; detailed provider errors can contain internals.
        print(f"Readiness database probe failed: {type(exc).__name__}")
        return JSONResponse(
            status_code=503,
            content={"status": "not_ready", "error": "Learnora is temporarily unable to reach its data service. Please try again shortly.", "message": "Learnora is temporarily unable to reach its data service. Please try again shortly.", "code": "SERVICE_UNAVAILABLE"},
        )

    return {"status": "ready"}

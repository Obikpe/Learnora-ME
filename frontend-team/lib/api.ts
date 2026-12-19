// Keep browser API calls on the Teams origin. next.config.mjs proxies /api/*
// to the backend, allowing the HttpOnly staff cookie to remain first-party.
const BASE = "";
type CacheEntry = { expiresAt: number; value: unknown };
const memoryCache = new Map<string, CacheEntry>();
const pendingRequests = new Map<string, Promise<unknown>>();
const CACHE_PREFIX = "learnora_team_api_cache_v1:";

export const token = () => {
  if (typeof window === "undefined") return "";
  localStorage.removeItem("learnora_team_token");
  const stored = sessionStorage.getItem("learnora_team_token") || "";
  if (stored && stored !== "cookie-session") { sessionStorage.removeItem("learnora_team_token"); return ""; }
  return stored;
};

export const setToken = () => {
  if (typeof window === "undefined") return;
  invalidateApiCache();
  localStorage.removeItem("learnora_team_token");
  sessionStorage.removeItem("learnora_team_logged_out");
  sessionStorage.setItem("learnora_team_session_epoch", String(Date.now()) + "-" + Math.random().toString(36).slice(2));
  sessionStorage.setItem("learnora_team_token", "cookie-session");
  sessionStorage.setItem("learnora_team_last_activity", String(Date.now()));
};

export function invalidateApiCache() {
  memoryCache.clear();
  pendingRequests.clear();
  if (typeof window === "undefined") return;
  try {
    for (let index = sessionStorage.length - 1; index >= 0; index--) {
      const key = sessionStorage.key(index);
      if (key?.startsWith(CACHE_PREFIX)) sessionStorage.removeItem(key);
    }
  } catch {}
}

export const clearToken = async (): Promise<boolean> => {
  if (typeof window === "undefined") return true;
  invalidateApiCache();
  sessionStorage.removeItem("learnora_team_token");
  sessionStorage.removeItem("learnora_team_session_epoch");
  localStorage.removeItem("learnora_team_token");
  sessionStorage.setItem("learnora_team_logged_out", "1");
  sessionStorage.removeItem("learnora_team_last_activity");
  try {
    const response = await fetch(`${BASE}/api/internal/auth/logout`, {
      method: "POST",
      credentials: "include",
      keepalive: true,
      cache: "no-store",
    });
    return response.ok;
  } catch {
    return false;
  }
};

export class ApiRequestError extends Error {
  status: number;
  code: string;
  retryAfter?: number;
  constructor(message: string, status: number, code = "REQUEST_FAILED", retryAfter?: number) {
    super(message);
    this.name = "ApiRequestError";
    this.status = status;
    this.code = code;
    this.retryAfter = retryAfter;
  }
}

function serverMessage(body: unknown): string {
  if (!body || typeof body !== "object") return "";
  const record = body as Record<string, unknown>;
  for (const value of [record.detail, record.message, record.error]) {
    if (typeof value === "string" && value.trim() && !/^(internal server error|request failed|error)$/i.test(value.trim())) return value.trim();
  }
  return "";
}

function messageForStatus(status: number): { message: string; code: string } {
  if (status === 400) return { message: "Some of the information is missing or invalid. Check your entries and try again.", code: "INVALID_REQUEST" };
  if (status === 401) return { message: "Your workspace session has expired. Sign in again to continue.", code: "SESSION_EXPIRED" };
  if (status === 403) return { message: "You do not have permission to perform this action in the Learnora workspace.", code: "ACCESS_DENIED" };
  if (status === 404) return { message: "We couldn’t find the requested workspace record. It may have been moved or removed. Refresh and try again.", code: "NOT_FOUND" };
  if (status === 408 || status === 504) return { message: "This request timed out before Learnora could confirm the result. Check the page or activity history before trying again.", code: "REQUEST_TIMEOUT" };
  if (status === 405) return { message: "This action is not available for the selected workspace resource.", code: "METHOD_NOT_ALLOWED" };
  if (status === 406) return { message: "The workspace cannot provide this information in the requested format.", code: "NOT_ACCEPTABLE" };
  if (status === 411) return { message: "The request is missing required length information. Please try again.", code: "LENGTH_REQUIRED" };
  if (status === 412 || status === 428) return { message: "This information has changed. Refresh the page before trying again.", code: "PRECONDITION_FAILED" };
  if (status === 414) return { message: "The requested address is too long. Return to the previous page and try again.", code: "URI_TOO_LONG" };
  if (status === 416) return { message: "The requested file section is no longer available. Refresh and try again.", code: "RANGE_NOT_SATISFIABLE" };
  if (status === 417) return { message: "The workspace could not process this request. Please try again.", code: "EXPECTATION_FAILED" };
  if (status === 421) return { message: "The request reached an unavailable service. Please try again shortly.", code: "MISDIRECTED_REQUEST" };
  if (status === 423) return { message: "This workspace item is currently locked and cannot be changed.", code: "LOCKED" };
  if (status === 424) return { message: "A required step could not be completed. Complete the previous step and try again.", code: "FAILED_DEPENDENCY" };
  if (status === 425) return { message: "This request cannot be processed yet. Please wait and try again.", code: "TOO_EARLY" };
  if (status === 426) return { message: "Your browser or connection needs an update before this action can continue.", code: "UPGRADE_REQUIRED" };
  if (status === 431) return { message: "The request contains too much browser data. Clear site data, sign in again and retry.", code: "REQUEST_HEADER_FIELDS_TOO_LARGE" };
  if (status === 451) return { message: "This content is unavailable because of a legal restriction.", code: "UNAVAILABLE_FOR_LEGAL_REASONS" };
  if (status === 501) return { message: "This action is not supported by the current Learnora service.", code: "NOT_IMPLEMENTED" };
  if (status === 505) return { message: "The service does not support this connection protocol. Update your browser and try again.", code: "HTTP_VERSION_NOT_SUPPORTED" };
  if (status === 409) return { message: "This change conflicts with a newer update. Refresh the page and try again.", code: "CONFLICT" };
  if (status === 410) return { message: "This link or record is no longer available. Request a new link if you still need access.", code: "GONE" };
  if (status === 413) return { message: "This file or request is too large. Choose a smaller file and try again.", code: "PAYLOAD_TOO_LARGE" };
  if (status === 415) return { message: "This file format is not supported. Choose a supported format and try again.", code: "UNSUPPORTED_MEDIA_TYPE" };
  if (status === 422) return { message: "Some of the information could not be accepted. Review the fields and try again.", code: "VALIDATION_FAILED" };
  if (status === 429) return { message: "Too many requests were made in a short time. Wait a moment and try again.", code: "RATE_LIMITED" };
  if (status === 502) return { message: "Learnora lost contact with a service before confirming the result. Check whether your change was saved before retrying.", code: "BAD_GATEWAY" };
  if (status === 503) return { message: "The Learnora workspace is temporarily unavailable. If you were submitting a change, check its status before trying again.", code: "SERVICE_UNAVAILABLE" };
  if (status >= 500) return { message: "Learnora couldn’t complete this request because of a server problem. Please try again.", code: "SERVER_ERROR" };
  return { message: "We couldn’t complete that action. Check your information and try again.", code: "REQUEST_FAILED" };
}

function cacheableGet(path: string) {
  if (/^\/(ai|notifications|billing|payments|webhooks|audit|security|logs|course-studio)(\/|$)/.test(path)) return 0;
  if (path.startsWith("/content/")) return 30_000;
  return 15_000;
}

function readCached<T>(key: string): T | undefined {
  const now = Date.now();
  const value = memoryCache.get(key);
  if (value && value.expiresAt > now) return value.value as T;
  if (value) memoryCache.delete(key);
  try {
    const raw = sessionStorage.getItem(key);
    if (!raw) return undefined;
    const entry = JSON.parse(raw) as CacheEntry;
    if (!entry || entry.expiresAt <= now) { sessionStorage.removeItem(key); return undefined; }
    memoryCache.set(key, entry);
    return entry.value as T;
  } catch { return undefined; }
}

function storeCached(key: string, value: unknown, lifetime: number) {
  const entry = { expiresAt: Date.now() + lifetime, value };
  memoryCache.set(key, entry);
  try {
    const serialised = JSON.stringify(entry);
    if (serialised.length <= 120_000) sessionStorage.setItem(key, serialised);
  } catch {}
}

export async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  const method = (init.method || "GET").toUpperCase();
  const headers = new Headers(init.headers);
  if (!headers.has("Content-Type") && init.body && !(typeof FormData !== "undefined" && init.body instanceof FormData)) headers.set("Content-Type", "application/json");
  const accessToken = token();
  if (accessToken && accessToken !== "cookie-session") headers.set("Authorization", `Bearer ${accessToken}`);

  const lifetime = method === "GET" ? cacheableGet(path) : 0;
  const cacheKey = lifetime && typeof window !== "undefined"
    ? CACHE_PREFIX + (sessionStorage.getItem("learnora_team_session_epoch") || "implicit-session") + ":" + path
    : "";
  if (cacheKey) {
    const cached = readCached<T>(cacheKey);
    if (cached !== undefined) return cached;
    const pending = pendingRequests.get(cacheKey);
    if (pending) return pending as Promise<T>;
  }

  const pending = (async () => {
    let response: Response;
    try {
      response = await fetch(`${BASE}/api/internal${path}`, {
        ...init, method, headers, cache: "no-store", credentials: "include",
      });
    } catch {
      throw new ApiRequestError("We couldn’t reach Learnora. Check your internet connection and try again.", 0, "NETWORK_ERROR");
    }
    const body = await response.json().catch(() => ({}));
    if (!response.ok) {
      if (response.status === 401 && typeof window !== "undefined") {
        invalidateApiCache();
        sessionStorage.removeItem("learnora_team_token");
        sessionStorage.removeItem("learnora_team_session_epoch");
        sessionStorage.setItem("learnora_team_logged_out", "1");
      }
      const fallback = messageForStatus(response.status);
      const retryHeader = response.headers.get("Retry-After");
      const retryAfter = retryHeader && Number.isFinite(Number(retryHeader)) && Number(retryHeader) >= 0 ? Number(retryHeader) : undefined;
      const message = response.status >= 500 && path !== "/operations/assistant/ask"
        ? fallback.message
        : serverMessage(body) || fallback.message;
      throw new ApiRequestError(message, response.status, fallback.code, retryAfter);
    }
    if (cacheKey) storeCached(cacheKey, body, lifetime);
    else if (method !== "GET" && !/^\/(ai|notifications|analytics|usage)(\/|$)/.test(path)) invalidateApiCache();
    return body as T;
  })();

  if (cacheKey) {
    pendingRequests.set(cacheKey, pending);
    pending.finally(() => { if (pendingRequests.get(cacheKey) === pending) pendingRequests.delete(cacheKey); }).catch(() => {});
  }
  return pending;
}

export async function publicAuthRequest<T>(path: string, init: RequestInit = {}): Promise<T> {
  const method = (init.method || "GET").toUpperCase();
  const headers = new Headers(init.headers);
  if (!headers.has("Content-Type") && init.body) headers.set("Content-Type", "application/json");
  let response: Response;
  try {
    response = await fetch(`${BASE}/api/auth${path}`, {
      ...init, method, headers, cache: "no-store", credentials: "include",
    });
  } catch {
    throw new ApiRequestError("We couldn’t reach Learnora. Check your internet connection and try again.", 0, "NETWORK_ERROR");
  }
  const body = await response.json().catch(() => ({}));
  if (!response.ok) {
    const fallback = messageForStatus(response.status);
    throw new ApiRequestError(response.status >= 500 ? fallback.message : serverMessage(body) || fallback.message, response.status, fallback.code);
  }
  return body as T;
}

export const teamForgotPassword = (email: string) =>
  request<any>("/auth/forgot-password", { method: "POST", body: JSON.stringify({ email }) });
export const teamAcceptInvitation = (payload: { token: string; new_password: string; confirm_password: string }) =>
  request<any>("/auth/accept-invitation", { method: "POST", body: JSON.stringify(payload) });
export const teamResetPassword = (payload: { token: string; new_password: string; confirm_password: string }) =>
  request<any>("/auth/reset-password", { method: "POST", body: JSON.stringify(payload) });

export const teamLogin = (email: string, password: string) =>
  request<any>("/auth/login", { method: "POST", body: JSON.stringify({ email, password }) });
export const teamMe = async () => {
  const result = await request<any>("/auth/me");
  return result?.staff && typeof result.staff === "object" ? result.staff : result;
};
export const teamChangePassword = (payload: { current_password: string; new_password: string; confirm_password: string }) =>
  request<any>("/auth/change-password", { method: "POST", body: JSON.stringify(payload) });
export const staffNotifications = (limit = 50, unreadOnly = false) =>
  request<any>(`/notifications/me?limit=${limit}&unread_only=${unreadOnly ? "true" : "false"}`);
export const staffUnreadNotificationCount = () => request<any>("/notifications/unread-count");
export const markStaffNotificationRead = (id: string) =>
  request<any>(`/notifications/${encodeURIComponent(id)}/read`, { method: "PATCH" });
export const markAllStaffNotificationsRead = () =>
  request<any>("/notifications/read-all", { method: "POST" });
export const staff = () => request<any>("/staff");
export const staffRoles = () => request<any>("/staff/roles/catalog");
export const departments = () => request<any>("/departments");
export const teams = () => request<any>("/teams");
export const teamMembers = (id: string) => request<any>(`/teams/${encodeURIComponent(id)}/members`);
export const staffDetails = (id: string) => request<any>(`/staff/${encodeURIComponent(id)}`);
export const createStaff = (payload: any) => request<any>("/staff", { method: "POST", body: JSON.stringify(payload) });
export const resendStaffInvitation = (id: string) =>
  request<any>(`/staff/${encodeURIComponent(id)}/resend-invitation`, { method: "POST" });
export const updateStaff = (id: string, payload: any) => request<any>(`/staff/${encodeURIComponent(id)}`, { method: "PATCH", body: JSON.stringify(payload) });
export const assignStaffRole = (id: string, roleSlug: string) => request<any>(`/staff/${encodeURIComponent(id)}/roles`, { method: "POST", body: JSON.stringify({ role_slug: roleSlug }) });
export const removeStaffRole = (id: string, roleSlug: string) => request<any>(`/staff/${encodeURIComponent(id)}/roles/${encodeURIComponent(roleSlug)}`, { method: "DELETE" });
export const createDepartment = (payload: any) => request<any>("/departments", { method: "POST", body: JSON.stringify(payload) });
export const updateDepartment = (id: string, payload: any) => request<any>(`/departments/${encodeURIComponent(id)}`, { method: "PATCH", body: JSON.stringify(payload) });
export const createTeam = (payload: any) => request<any>("/teams", { method: "POST", body: JSON.stringify(payload) });
export const updateTeam = (id: string, payload: any) => request<any>(`/teams/${encodeURIComponent(id)}`, { method: "PATCH", body: JSON.stringify(payload) });
export const addTeamMember = (id: string, payload: any) => request<any>(`/teams/${encodeURIComponent(id)}/members`, { method: "POST", body: JSON.stringify(payload) });
export const removeTeamMember = (id: string, staffId: string) => request<any>(`/teams/${encodeURIComponent(id)}/members/${encodeURIComponent(staffId)}`, { method: "DELETE" });
export const aiHealth = () => request<any>("/ai/health");
export const aiProfiles = () => request<any>("/ai/profiles");
export const updateAiProfile = (key: string, payload: any) =>
  request<any>(`/ai/profiles/${encodeURIComponent(key)}`, { method: "PATCH", body: JSON.stringify(payload) });
export const testAiProfile = (key: string) =>
  request<any>(`/ai/profiles/${encodeURIComponent(key)}/test`, { method: "POST" });
export const courseStudioJobs = () => request<any>("/course-studio/jobs");

export const staffAssistantAsk = (payload: {
  message: string;
  page_key: string;
  page_title: string;
  page_context?: string;
  history?: Array<{ role: "user" | "assistant"; content: string }>;
}) => request<{
  success: boolean;
  content: string;
  provider?: string | null;
  model?: string | null;
  latency_ms?: number | null;
  fallback_used?: boolean;
  fallback_reason?: string | null;
  read_only: boolean;
  context_source?: string;
  context_updated_at?: string;
}>("/operations/assistant/ask", { method: "POST", body: JSON.stringify(payload) });

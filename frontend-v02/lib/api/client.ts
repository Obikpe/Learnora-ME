const BASE = "";

type CacheEntry = { expiresAt: number; value: unknown };
const memoryCache = new Map<string, CacheEntry>();
const inFlight = new Map<string, Promise<unknown>>();
const CACHE_PREFIX = "learnora_api_cache_v1:";

export class ApiRequestError extends Error {
  status?: number;
  code?: string;
  retryAfter?: number;

  constructor(message: string, details: { status?: number; code?: string; retryAfter?: number } = {}) {
    super(message);
    this.name = "ApiRequestError";
    this.status = details.status;
    this.code = details.code;
    this.retryAfter = details.retryAfter;
  }
}

export const token = () => {
  if (typeof window === "undefined") return "";
  if (localStorage.getItem("phx_logged_out") === "1") return "";
  localStorage.removeItem("phx_token");
  const value = sessionStorage.getItem("phx_token") || "";
  if (value && value !== "cookie-session") {
    sessionStorage.removeItem("phx_token");
    return "";
  }
  return value;
};

export const setToken = (_v: string) => {
  if (typeof window === "undefined") return;
  invalidateRequestCache();
  for (let index = sessionStorage.length - 1; index >= 0; index--) {
    const key = sessionStorage.key(index);
    if (key?.startsWith("learnora_current_user_cache:")) sessionStorage.removeItem(key);
  }
  localStorage.removeItem("phx_token");
  localStorage.removeItem("phx_logged_out");
  localStorage.removeItem("learnora_google_auto_select_disabled");
  localStorage.setItem("phx_session_hint", "1");
  sessionStorage.setItem("phx_session_epoch", String(Date.now()) + "-" + Math.random().toString(36).slice(2));
  sessionStorage.setItem("phx_token", "cookie-session");
};

export const organisationContext = () => typeof window === "undefined" ? "" : localStorage.getItem("learnora_organisation_id") || "";
export const setOrganisationContext = (id: string) => { if (typeof window !== "undefined") { localStorage.setItem("learnora_organisation_id", id); invalidateRequestCache(); } };
export const clearOrganisationContext = () => { if (typeof window !== "undefined") { localStorage.removeItem("learnora_organisation_id"); invalidateRequestCache(); } };

function clearStoredCache() {
  if (typeof window === "undefined") return;
  try {
    for (let index = sessionStorage.length - 1; index >= 0; index--) {
      const key = sessionStorage.key(index);
      if (key?.startsWith(CACHE_PREFIX) || key?.startsWith("learnora_current_user_cache:")) sessionStorage.removeItem(key);
    }
  } catch {}
}

export function invalidateRequestCache() {
  memoryCache.clear();
  inFlight.clear();
  clearStoredCache();
}

export const clearToken = async (): Promise<boolean> => {
  if (typeof window === "undefined") return true;
  invalidateRequestCache();
  for (let index = sessionStorage.length - 1; index >= 0; index--) {
    const key = sessionStorage.key(index);
    if (key?.startsWith("learnora_current_user_cache:")) sessionStorage.removeItem(key);
  }
  for (let index = sessionStorage.length - 1; index >= 0; index--) {
    const key = sessionStorage.key(index);
    if (key && (key.startsWith("learnora_") || key.startsWith("phx_"))) sessionStorage.removeItem(key);
  }
  sessionStorage.removeItem("phx_token");
  sessionStorage.removeItem("phx_session_epoch");
  localStorage.removeItem("phx_token");
  localStorage.removeItem("phx_session_hint");
  localStorage.removeItem("learnora_organisation_id");
  localStorage.setItem("phx_logged_out", "1");
  clearOrganisationContext();
  try {
    const response = await fetch("/api/auth/logout", {
      method: "POST",
      credentials: "same-origin",
      keepalive: true,
      cache: "no-store",
    });
    return response.ok;
  } catch {
    return false;
  }
};

function cacheLifetime(path: string) {
  // Programme Capstone structure varies by the signed-in learner's prerequisites.
  if (/^\/public\/courses\/[^/]+\/structure$/.test(path)) return 0;
  if (path === "/auth/me" || path === "/auth/google/nonce") return 0;
  if (/^\/public\/(courses|tracks)(\/|$)/.test(path)) return 5 * 60_000;
  if (path === "/access/mode") return 5 * 60_000;
  if (path === "/learner/onboarding") return 2 * 60_000;
  if (/^\/progress\/(learning-summary|learning-sessions)([?\/]|$)/.test(path)) return 0;
  if (path === "/progress/me") return 60_000;
  if (path === "/evidence/me" || path === "/credentials/me") return 30_000;
  if (/^\/(notifications|ai|billing|payments|webhooks|admin|analytics|audit|reports)(\/|$)/.test(path)) return 0;
  return 20_000;
}

function mutationInvalidatesCache(path: string) {
  return !/^\/(ai|notifications|analytics|usage)(\/|$)/.test(path);
}

function cacheKey(path: string) {
  const isPublic = (path.startsWith("/public/") && !/^\/public\/courses\/[^/]+\/structure$/.test(path)) || path === "/access/mode";
  if (isPublic) return CACHE_PREFIX + "public:" + path;
  if (typeof window === "undefined") return "";
  const epoch = sessionStorage.getItem("phx_session_epoch") || "implicit-session";
  return CACHE_PREFIX + epoch + ":" + organisationContext() + ":" + path;
}

function readCache<T>(key: string): T | undefined {
  const now = Date.now();
  const memory = memoryCache.get(key);
  if (memory && memory.expiresAt > now) return memory.value as T;
  if (memory) memoryCache.delete(key);
  if (typeof window === "undefined") return undefined;
  try {
    const raw = sessionStorage.getItem(key);
    if (!raw) return undefined;
    const entry = JSON.parse(raw) as CacheEntry;
    if (!entry || entry.expiresAt <= now) { sessionStorage.removeItem(key); return undefined; }
    memoryCache.set(key, entry);
    return entry.value as T;
  } catch { return undefined; }
}

function writeCache(key: string, value: unknown, lifetime: number) {
  if (!key || !lifetime) return;
  const entry = { expiresAt: Date.now() + lifetime, value };
  memoryCache.set(key, entry);
  if (typeof window === "undefined") return;
  try {
    const serialised = JSON.stringify(entry);
    if (serialised.length <= 180_000) sessionStorage.setItem(key, serialised);
  } catch {}
}

function serverMessage(body: unknown): string {
  if (!body || typeof body !== "object") return "";
  const record = body as Record<string, unknown>;
  for (const value of [record.detail, record.message, record.error]) {
    if (typeof value === "string" && value.trim() && !/^(internal server error|request failed|error)$/i.test(value.trim())) {
      return value.trim();
    }
  }
  return "";
}

function messageForStatus(status: number, path: string): { message: string; code: string } {
  if (status === 400) return { message: "Some of the information is missing or invalid. Check your entries and try again.", code: "INVALID_REQUEST" };
  if (status === 401) return { message: "Your session has expired. Sign in again to continue.", code: "SESSION_EXPIRED" };
  if (status === 403) return { message: "You do not have permission to do that. If you think this is a mistake, contact your organisation manager or Learnora support.", code: "ACCESS_DENIED" };
  if (status === 404) return { message: path.startsWith("/public/") ? "We couldn’t find that course or learning track. It may have been unpublished or moved." : "We couldn’t find the information you requested. Refresh the page and try again.", code: "NOT_FOUND" };
  if (status === 408 || status === 504) return { message: "This request timed out before Learnora could confirm the result. Check the page or activity history before trying again.", code: "REQUEST_TIMEOUT" };
  if (status === 405) return { message: "This action is not available for the selected resource.", code: "METHOD_NOT_ALLOWED" };
  if (status === 406) return { message: "Learnora cannot provide this information in the requested format.", code: "NOT_ACCEPTABLE" };
  if (status === 411) return { message: "The request is missing required length information. Please try again.", code: "LENGTH_REQUIRED" };
  if (status === 412 || status === 428) return { message: "This information has changed. Refresh the page before trying again.", code: "PRECONDITION_FAILED" };
  if (status === 414) return { message: "The requested address is too long. Return to the previous page and try again.", code: "URI_TOO_LONG" };
  if (status === 416) return { message: "The requested file section is no longer available. Refresh and try again.", code: "RANGE_NOT_SATISFIABLE" };
  if (status === 417) return { message: "Learnora could not process this request. Please try again.", code: "EXPECTATION_FAILED" };
  if (status === 421) return { message: "The request reached an unavailable service. Please try again shortly.", code: "MISDIRECTED_REQUEST" };
  if (status === 423) return { message: "This item is currently locked and cannot be changed.", code: "LOCKED" };
  if (status === 424) return { message: "A required step could not be completed. Complete the previous step and try again.", code: "FAILED_DEPENDENCY" };
  if (status === 425) return { message: "This request cannot be processed yet. Please wait and try again.", code: "TOO_EARLY" };
  if (status === 426) return { message: "Your browser or connection needs an update before this action can continue.", code: "UPGRADE_REQUIRED" };
  if (status === 431) return { message: "The request contains too much browser data. Clear site data, sign in again and retry.", code: "REQUEST_HEADER_FIELDS_TOO_LARGE" };
  if (status === 451) return { message: "This content is unavailable because of a legal restriction.", code: "UNAVAILABLE_FOR_LEGAL_REASONS" };
  if (status === 501) return { message: "This action is not supported by the current Learnora service.", code: "NOT_IMPLEMENTED" };
  if (status === 505) return { message: "The service does not support this connection protocol. Update your browser and try again.", code: "HTTP_VERSION_NOT_SUPPORTED" };
  if (status === 409) return { message: "This action conflicts with a more recent change. Refresh the page and try again.", code: "CONFLICT" };
  if (status === 410) return { message: "This link or item is no longer available. Request a new link if you still need access.", code: "GONE" };
  if (status === 413) return { message: "This file or request is too large. Choose a smaller file and try again.", code: "PAYLOAD_TOO_LARGE" };
  if (status === 415) return { message: "This file format is not supported. Choose a supported format and try again.", code: "UNSUPPORTED_MEDIA_TYPE" };
  if (status === 422) return { message: "Some of the information could not be accepted. Review the highlighted fields and try again.", code: "VALIDATION_FAILED" };
  if (status === 429) return { message: "You’ve made several requests in a short time. Please wait a moment before trying again.", code: "RATE_LIMITED" };
  if (status === 502) return { message: "Learnora lost contact with a service before confirming the result. Check whether your change was saved before retrying.", code: "BAD_GATEWAY" };
  if (status === 503) return { message: path.includes("/ai/ask") ? "The AI assistant is temporarily unavailable. Your prompt has not been saved as an AI response. Please try again shortly." : path.includes("/progress/quizzes/") ? "The assessment could not be loaded or prepared right now. Your previous scores are still saved. Please try again shortly." : "This request could not be completed right now. If you were submitting a change, check its status before trying again.", code: "SERVICE_UNAVAILABLE" };
  if (status >= 500) return { message: "Learnora couldn’t complete this request because of a server problem. Your work has not been confirmed as saved. Please try again.", code: "SERVER_ERROR" };
  return { message: "We couldn’t complete that action. Check your information and try again.", code: "REQUEST_FAILED" };
}

let refreshPromise: Promise<boolean> | null = null;

async function refreshBrowserSession(): Promise<boolean> {
  if (!refreshPromise) {
    const performRefresh = async (): Promise<boolean> => {
      let response: Response;
      try {
        response = await fetch("/api/auth/refresh", {
          method: "POST",
          credentials: "same-origin",
          cache: "no-store",
          headers: { "Content-Type": "application/json" },
        });
      } catch {
        throw new ApiRequestError("We couldn’t verify your Learnora session because the service could not be reached. Check your connection and try again.", { code: "SESSION_REFRESH_NETWORK_ERROR" });
      }
      if (response.ok) return true;
      if (response.status === 401) return false;
      const body = await response.json().catch(() => null);
      const fallback = messageForStatus(response.status, "/auth/refresh");
      throw new ApiRequestError(serverMessage(body) || fallback.message, {
        status: response.status,
        code: "SESSION_REFRESH_FAILED",
      });
    };
    const lockManager = typeof navigator !== "undefined"
      ? (navigator as unknown as { locks?: { request(name: string, callback: () => Promise<boolean>): Promise<boolean> } }).locks
      : undefined;
    const operation = lockManager
      ? lockManager.request("learnora-auth-refresh", performRefresh)
      : performRefresh();
    refreshPromise = operation.finally(() => { refreshPromise = null; });
  }
  return refreshPromise;
}
function markBrowserSessionExpired() {
  if (typeof window === "undefined") return;
  invalidateRequestCache();
  sessionStorage.removeItem("phx_token");
  sessionStorage.removeItem("phx_session_epoch");
  localStorage.setItem("phx_logged_out", "1");
  localStorage.removeItem("phx_session_hint");
}

export async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  const method = (init.method || "GET").toUpperCase();
  const headers = new Headers(init.headers);
  if (!headers.has("Content-Type") && !(typeof FormData !== "undefined" && init.body instanceof FormData)) headers.set("Content-Type", "application/json");
  const t = token();
  if (t && t !== "cookie-session") headers.set("Authorization", "Bearer " + t);
  const org = organisationContext();
  if (org && !headers.has("X-Organisation-ID")) headers.set("X-Organisation-ID", org);

  const lifetime = method === "GET" ? cacheLifetime(path) : 0;
  const key = lifetime ? cacheKey(path) : "";
  if (key) {
    const cached = readCache<T>(key);
    if (cached !== undefined) return cached;
    const pending = inFlight.get(key);
    if (pending) return pending as Promise<T>;
  }

  const url = BASE + "/api" + path;
  const pending = (async () => {
    let response: Response;
    try {
      response = await fetch(url, {
        ...init,
        method,
        headers,
        cache: "no-store",
        credentials: "same-origin",
      });
    } catch (cause) {
      const aborted = cause instanceof Error && cause.name === "AbortError";
      throw new ApiRequestError(
        aborted
          ? "This request was cancelled before it finished. Please try again."
          : "We couldn’t reach Learnora. Check your internet connection and try again.",
        { code: aborted ? "REQUEST_ABORTED" : "NETWORK_ERROR" },
      );
    }

    if (response.status === 401 && typeof window !== "undefined" && ![
      "/auth/login", "/auth/register", "/auth/google", "/auth/refresh", "/auth/logout",
      "/auth/forgot-password", "/auth/reset-password", "/auth/verify-email",
      "/auth/resend-verification",
    ].includes(path)) {
      const renewed = await refreshBrowserSession();
      if (renewed) {
        try {
          response = await fetch(url, {
            ...init,
            method,
            headers,
            cache: "no-store",
            credentials: "same-origin",
          });
        } catch {
          throw new ApiRequestError("We couldn’t reach Learnora after renewing your session. Check your connection and try again.", { code: "NETWORK_ERROR" });
        }
      } else {
        markBrowserSessionExpired();
      }
    }

    const body = await response.json().catch(() => null);
    if (!response.ok) {
      if (response.status === 401 && typeof window !== "undefined") markBrowserSessionExpired();
      const fallback = messageForStatus(response.status, path);
      const retryHeader = response.headers.get("Retry-After");
      const retryAfter = retryHeader && Number.isFinite(Number(retryHeader)) && Number(retryHeader) >= 0 ? Number(retryHeader) : undefined;
      const message = response.status >= 500 && !path.startsWith("/ai/ask")
        ? fallback.message
        : serverMessage(body) || fallback.message;
      throw new ApiRequestError(message, {
        status: response.status,
        code: fallback.code,
        retryAfter,
      });
    }
    if (key) writeCache(key, body, lifetime);
    else if (method !== "GET" && mutationInvalidatesCache(path)) invalidateRequestCache();
    return body as T;
  })();

  if (key) {
    inFlight.set(key, pending);
    pending.finally(() => { if (inFlight.get(key) === pending) inFlight.delete(key); }).catch(() => {});
  }
  return pending;
}

export async function streamRequest(
  path: string,
  init: RequestInit,
  onEvent: (event: string, data: any) => void,
): Promise<void> {
  const method = (init.method || "POST").toUpperCase();
  const headers = new Headers(init.headers);
  if (!headers.has("Content-Type")) headers.set("Content-Type", "application/json");
  if (!headers.has("Accept")) headers.set("Accept", "text/event-stream");
  const t = token();
  if (t && t !== "cookie-session") headers.set("Authorization", "Bearer " + t);
  const org = organisationContext();
  if (org && !headers.has("X-Organisation-ID")) headers.set("X-Organisation-ID", org);
  const url = BASE + "/api" + path;

  const send = () => fetch(url, {
    ...init,
    method,
    headers,
    cache: "no-store",
    credentials: "same-origin",
  });

  let response: Response;
  try {
    response = await send();
  } catch (cause) {
    const aborted = cause instanceof Error && cause.name === "AbortError";
    throw new ApiRequestError(
      aborted ? "This request was cancelled." : "We couldn’t reach Learnora. Check your connection and try again.",
      { code: aborted ? "REQUEST_ABORTED" : "NETWORK_ERROR" },
    );
  }

  if (response.status === 401 && typeof window !== "undefined" && ![
    "/auth/login", "/auth/register", "/auth/google", "/auth/refresh", "/auth/logout",
    "/auth/forgot-password", "/auth/reset-password", "/auth/verify-email",
    "/auth/resend-verification",
  ].includes(path)) {
    const renewed = await refreshBrowserSession();
    if (renewed) {
      try {
        response = await send();
      } catch {
        throw new ApiRequestError("We couldn’t reach Learnora after renewing your session.", { code: "NETWORK_ERROR" });
      }
    } else {
      markBrowserSessionExpired();
    }
  }

  if (!response.ok) {
    const body = await response.json().catch(() => null);
    if (response.status === 401 && typeof window !== "undefined") markBrowserSessionExpired();
    const fallback = messageForStatus(response.status, path);
    throw new ApiRequestError(
      response.status >= 500 && !path.startsWith("/ai/ask")
        ? fallback.message
        : serverMessage(body) || fallback.message,
      { status: response.status, code: fallback.code },
    );
  }

  if (!response.body) {
    throw new ApiRequestError("The AI service returned an empty response stream.", { code: "EMPTY_STREAM" });
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  let completionReceived = false;

  const dispatch = (block: string) => {
    let eventName = "message";
    const dataLines: string[] = [];
    for (const line of block.split(/\r?\n/)) {
      if (line.startsWith("event:")) eventName = line.slice(6).trim();
      else if (line.startsWith("data:")) dataLines.push(line.slice(5).trimStart());
    }
    if (!dataLines.length) return;
    const raw = dataLines.join("\n");
    let data: any;
    try {
      data = JSON.parse(raw);
    } catch {
      return;
    }
    if (eventName === "error") {
      throw new ApiRequestError(
        typeof data?.message === "string" ? data.message : "Pheonix couldn’t finish that answer. Your message is still here. Please try again.",
        { code: "AI_STREAM_ERROR", status: 503 },
      );
    }
    if (eventName === "done") completionReceived = true;
    onEvent(eventName, data);
  };

  try {
    while (true) {
      const { value, done } = await reader.read();
      if (value) buffer += decoder.decode(value, { stream: !done });
      if (done) buffer += decoder.decode();
      buffer = buffer.replace(/\r\n/g, "\n");
      let boundary = buffer.indexOf("\n\n");
      while (boundary !== -1) {
        const block = buffer.slice(0, boundary);
        buffer = buffer.slice(boundary + 2);
        dispatch(block);
        boundary = buffer.indexOf("\n\n");
      }
      if (done) break;
    }
    if (buffer.trim()) dispatch(buffer);
    if (!completionReceived) {
      throw new ApiRequestError(
        "Pheonix couldn’t finish that answer. Your message is still here. Please try again.",
        { code: "AI_STREAM_INCOMPLETE", status: 503 },
      );
    }
  } catch (error) {
    await reader.cancel().catch(() => {});
    if (error instanceof ApiRequestError) throw error;
    if (error instanceof Error && error.name === "AbortError") {
      throw new ApiRequestError("This request was cancelled.", { code: "REQUEST_ABORTED" });
    }
    throw new ApiRequestError("The AI response stream was interrupted. Please try again.", { code: "STREAM_INTERRUPTED" });
  } finally {
    reader.releaseLock();
  }
}


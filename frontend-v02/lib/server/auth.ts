import { cookies, headers } from "next/headers";

export type ServerSessionResult =
  | { status: "authenticated"; user: any }
  | { status: "anonymous"; user: null }
  | { status: "unavailable"; user: null };

function apiOrigin() {
  return (process.env.API_PROXY_TARGET || (process.env.NODE_ENV === "development" ? "http://localhost:8000" : "https://learnora-backend.vercel.app")).replace(/\/+$/, "");
}

export async function getServerCurrentUser(): Promise<ServerSessionResult> {
  const cookieStore = await cookies();
  const accessToken = cookieStore.get("phx_token")?.value || "";
  const refreshToken = cookieStore.get("phx_refresh")?.value || "";
  const requestHeaders = await headers();
  const isDocumentRequest = (requestHeaders.get("accept") || "").includes("text/html");
  const refreshUnavailable = requestHeaders.get("x-learnora-auth-refresh-unavailable") === "1";
  if (!accessToken) {
    if (refreshToken && (!isDocumentRequest || refreshUnavailable)) return { status: "unavailable", user: null };
    return { status: "anonymous", user: null };
  }

  if (refreshToken && !isDocumentRequest) {
    try {
      const encoded = accessToken.split(".")[1] || "";
      const base64 = encoded.replace(/-/g, "+").replace(/_/g, "/");
      const payload = JSON.parse(atob(base64.padEnd(Math.ceil(base64.length / 4) * 4, "=")));
      if (!Number.isFinite(Number(payload.exp)) || Number(payload.exp) * 1000 <= Date.now() + 90_000) {
        return { status: "unavailable", user: null };
      }
    } catch {
      return { status: "unavailable", user: null };
    }
  }

  try {
    const response = await fetch(apiOrigin() + "/api/auth/me", {
      method: "GET",
      headers: { cookie: "phx_token=" + accessToken },
      cache: "no-store",
      signal: AbortSignal.timeout(8000),
    });

    if (response.ok) {
      const user = await response.json();
      return user && typeof user === "object"
        ? { status: "authenticated", user }
        : { status: "unavailable", user: null };
    }

    if (response.status === 401 || response.status === 403) {
      if (refreshUnavailable) {
        return { status: "unavailable", user: null };
      }
      return { status: "anonymous", user: null };
    }

    return { status: "unavailable", user: null };
  } catch {
    return { status: "unavailable", user: null };
  }
}

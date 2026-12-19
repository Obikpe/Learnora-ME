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
  if (!accessToken) return { status: "anonymous", user: null };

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
      const requestHeaders = await headers();
      if (requestHeaders.get("x-learnora-auth-refresh-unavailable") === "1") {
        return { status: "unavailable", user: null };
      }
      return { status: "anonymous", user: null };
    }

    return { status: "unavailable", user: null };
  } catch {
    return { status: "unavailable", user: null };
  }
}

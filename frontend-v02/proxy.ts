import { NextRequest, NextResponse } from "next/server";

const API_ORIGIN = (
  process.env.API_PROXY_TARGET ||
  (process.env.NODE_ENV === "development"
    ? "http://localhost:8000"
    : "https://learnora-backend.vercel.app")
).replace(/\\/+$/, "");

const TRUSTED_FRONTEND_ORIGINS = new Set([
  "https://learnora-me-v02.vercel.app",
  "https://learnorame.vercel.app",
  "https://teamslearnora.vercel.app",
  "https://thepheonixanalytics.com",
  "https://www.thepheonixanalytics.com",
  ...(process.env.FRONTEND_URL ? [process.env.FRONTEND_URL.replace(/\\/+$/, "")] : []),
]);

function accessTokenNeedsRefresh(token: string | undefined): boolean {
  if (!token) return true;
  try {
    const encoded = token.split(".")[1] || "";
    const base64 = encoded.replace(/-/g, "+").replace(/_/g, "/");
    const payload = JSON.parse(atob(base64.padEnd(Math.ceil(base64.length / 4) * 4, "=")));
    const expiresAt = Number(payload.exp);
    return !Number.isFinite(expiresAt) || expiresAt <= Date.now() / 1000 + 120;
  } catch {
    return true;
  }
}

function setCookieHeaders(headers: Headers): string[] {
  const extended = headers as Headers & { getSetCookie?: () => string[] };
  if (typeof extended.getSetCookie === "function") return extended.getSetCookie();
  const combined = headers.get("set-cookie");
  return combined ? combined.split(/,(?=\\s*[^;,=\\s]+=)/g) : [];
}

function applySetCookieToRequest(request: NextRequest, cookie: string) {
  const pair = cookie.split(";", 1)[0];
  const separator = pair.indexOf("=");
  if (separator <= 0) return;
  const name = pair.slice(0, separator).trim();
  const value = pair.slice(separator + 1);
  if (!name) return;
  if (!value || /(?:^|;)\\s*max-age=0(?:;|$)/i.test(cookie)) request.cookies.delete(name);
  else request.cookies.set(name, value);
}

export async function proxy(request: NextRequest) {
  const requestHeaders = new Headers(request.headers);
  requestHeaders.set("x-learnora-path", request.nextUrl.pathname + request.nextUrl.search);

  const accessToken = request.cookies.get("phx_token")?.value;
  const refreshToken = request.cookies.get("phx_refresh")?.value;
  const origin = request.nextUrl.origin;

  if (
    !refreshToken ||
    !accessTokenNeedsRefresh(accessToken) ||
    !TRUSTED_FRONTEND_ORIGINS.has(origin)
  ) {
    return NextResponse.next({ request: { headers: requestHeaders } });
  }

  try {
    const refreshed = await fetch(API_ORIGIN + "/api/auth/refresh", {
      method: "POST",
      headers: {
        cookie: "phx_refresh=" + refreshToken + (accessToken ? "; phx_token=" + accessToken : ""),
        origin,
      },
      cache: "no-store",
      redirect: "manual",
      signal: AbortSignal.timeout(6000),
    });

    const cookies = setCookieHeaders(refreshed.headers);
    if (!refreshed.ok && refreshed.status !== 401) {
      // A network, service, or origin problem must never sign the user out.
      return NextResponse.next({ request: { headers: requestHeaders } });
    }

    for (const cookie of cookies) applySetCookieToRequest(request, cookie);
    requestHeaders.set(
      "cookie",
      request.cookies.getAll().map(({ name, value }) => name + "=" + value).join("; "),
    );

    const response = NextResponse.next({ request: { headers: requestHeaders } });
    for (const cookie of cookies) response.headers.append("set-cookie", cookie);
    return response;
  } catch {
    // Keep the original cookies and requested URL when the refresh service is unreachable.
    return NextResponse.next({ request: { headers: requestHeaders } });
  }
}

export const config = {
  matcher: ["/((?!api|_next/static|_next/image|favicon.ico).*)"],
};

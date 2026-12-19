import { NextRequest, NextResponse } from "next/server";

const ACCESS_COOKIE = "phx_token";
const REFRESH_COOKIE = "phx_refresh";

function accessTokenNeedsRefresh(token: string): boolean {
  try {
    const encoded = token.split(".")[1];
    if (!encoded) return true;
    const base64 = encoded.replace(/-/g, "+").replace(/_/g, "/");
    const payload = JSON.parse(atob(base64.padEnd(Math.ceil(base64.length / 4) * 4, "=")));
    const expiresAt = Number(payload.exp) * 1000;
    return !Number.isFinite(expiresAt) || expiresAt <= Date.now() + 90_000;
  } catch {
    return true;
  }
}

function applyAuthCookies(response: NextResponse, upstream: Response, secure: boolean) {
  const cookieHeaders = typeof upstream.headers.getSetCookie === "function"
    ? upstream.headers.getSetCookie()
    : [upstream.headers.get("set-cookie") || ""];

  for (const header of cookieHeaders) {
    const match = header.match(/^(phx_token|phx_refresh)=([^;]*)/i);
    if (!match) continue;
    const maxAgeMatch = header.match(/max-age=(\d+)/i);
    response.cookies.set(match[1], match[2], {
      httpOnly: true,
      secure,
      sameSite: "lax",
      path: "/",
      ...(maxAgeMatch ? { maxAge: Number(maxAgeMatch[1]) } : {}),
    });
  }
}

export async function proxy(request: NextRequest) {
  const requestHeaders = new Headers(request.headers);
  requestHeaders.set("x-learnora-path", request.nextUrl.pathname + request.nextUrl.search);
  const isDocumentRequest = (request.headers.get("accept") || "").includes("text/html");
  const accessToken = request.cookies.get(ACCESS_COOKIE)?.value || "";
  const refreshToken = request.cookies.get(REFRESH_COOKIE)?.value || "";

  const next = () => NextResponse.next({ request: { headers: requestHeaders } });
  if (!isDocumentRequest || !refreshToken || (accessToken && !accessTokenNeedsRefresh(accessToken))) {
    return next();
  }

  const backendOrigin = (process.env.API_PROXY_TARGET || (process.env.NODE_ENV === "development" ? "http://localhost:8000" : "https://learnora-backend.vercel.app")).replace(/\/+$/, "");

  try {
    const upstream = await fetch(backendOrigin + "/api/auth/refresh", {
      method: "POST",
      headers: {
        cookie: REFRESH_COOKIE + "=" + refreshToken,
        origin: request.nextUrl.origin,
      },
      cache: "no-store",
      redirect: "manual",
      signal: AbortSignal.timeout(8000),
    });

    const response = next();
    applyAuthCookies(response, upstream, request.nextUrl.protocol === "https:");

    if (!upstream.ok && upstream.status !== 401 && upstream.status !== 403) {
      requestHeaders.set("x-learnora-auth-refresh-unavailable", "1");
      return NextResponse.next({ request: { headers: requestHeaders } });
    }
    return response;
  } catch {
    requestHeaders.set("x-learnora-auth-refresh-unavailable", "1");
    return NextResponse.next({ request: { headers: requestHeaders } });
  }
}

export const config = {
  matcher: ["/dashboard/:path*", "/courses/:path*"],
};

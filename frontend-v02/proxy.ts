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

function readAuthCookieUpdates(upstream: Response) {
  const headersWithCookies = upstream.headers as Headers & { getSetCookie?: () => string[] };
  const cookieHeaders = typeof headersWithCookies.getSetCookie === "function"
    ? headersWithCookies.getSetCookie()
    : [upstream.headers.get("set-cookie") || ""];
  return cookieHeaders.flatMap(header => {
    const match = header.match(/^(phx_token|phx_refresh)=([^;]*)/i);
    if (!match) return [];
    const maxAgeMatch = header.match(/max-age=([0-9]+)/i);
    return [{
      name: match[1],
      value: match[2],
      maxAge: maxAgeMatch ? Number(maxAgeMatch[1]) : undefined,
    }];
  });
}

function updateForwardedCookies(requestHeaders: Headers, updates: ReturnType<typeof readAuthCookieUpdates>) {
  const cookieMap = new Map<string, string>();
  for (const part of (requestHeaders.get("cookie") || "").split(";")) {
    const trimmed = part.trim();
    if (!trimmed) continue;
    const separator = trimmed.indexOf("=");
    if (separator < 0) cookieMap.set(trimmed, "");
    else cookieMap.set(trimmed.slice(0, separator), trimmed.slice(separator + 1));
  }
  for (const update of updates) {
    if (update.maxAge === 0 || update.value === "") cookieMap.delete(update.name);
    else cookieMap.set(update.name, update.value);
  }
  requestHeaders.set("cookie", Array.from(cookieMap, ([name, value]) => name + "=" + value).join("; "));
}

function applyAuthCookies(response: NextResponse, updates: ReturnType<typeof readAuthCookieUpdates>, secure: boolean) {
  for (const update of updates) {
    response.cookies.set(update.name, update.value, {
      httpOnly: true,
      secure,
      sameSite: "lax",
      path: "/",
      ...(update.maxAge !== undefined ? { maxAge: update.maxAge } : {}),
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

    if (!upstream.ok && upstream.status !== 401 && upstream.status !== 403) {
      requestHeaders.set("x-learnora-auth-refresh-unavailable", "1");
      return next();
    }

    const cookieUpdates = readAuthCookieUpdates(upstream);
    updateForwardedCookies(requestHeaders, cookieUpdates);
    const response = next();
    applyAuthCookies(response, cookieUpdates, request.nextUrl.protocol === "https:");
    return response;
  } catch {
    requestHeaders.set("x-learnora-auth-refresh-unavailable", "1");
    return NextResponse.next({ request: { headers: requestHeaders } });
  }
}

export const config = {
  matcher: ["/dashboard/:path*", "/courses/:path*"],
};

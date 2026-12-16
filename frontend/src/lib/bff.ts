import { NextRequest, NextResponse } from "next/server";

export function getBackendBaseUrl(): string {
  const raw =
    process.env.BACKEND_API_URL ||
    process.env.NEXT_PUBLIC_API_BASE_URL ||
    "http://127.0.0.1:8000";
  return raw.replace(/\/+$/, "");
}

export const BACKEND_BASE_URL = getBackendBaseUrl();

export const ACCESS_COOKIE = "nb_bff_access";
export const REFRESH_COOKIE = "nb_bff_refresh";
export const DEMO_MODE_COOKIE = "nb_demo_mode";

export interface RefreshedTokens {
  access_token: string;
  refresh_token: string;
  expires_in: number;
}

interface RefreshCoordinatorState {
  inFlight: Map<string, Promise<RefreshedTokens | null>>;
  recent: Map<string, { tokens: RefreshedTokens; expiresAt: number }>;
}

const globalForBff = globalThis as unknown as {
  __nbRefreshCoordinator?: RefreshCoordinatorState;
};

function getRefreshCoordinator(): RefreshCoordinatorState {
  if (!globalForBff.__nbRefreshCoordinator) {
    globalForBff.__nbRefreshCoordinator = {
      inFlight: new Map(),
      recent: new Map(),
    };
  }
  return globalForBff.__nbRefreshCoordinator;
}

export function isHttpsRequest(req?: NextRequest): boolean {
  if (!req) return false;
  const proto = req.headers.get("x-forwarded-proto") || req.nextUrl.protocol;
  return proto.startsWith("https");
}

export function setSessionCookies(
  response: NextResponse,
  accessToken: string,
  refreshToken: string,
  expiresInSeconds = 900,
  req?: NextRequest
): void {
  const secure = isHttpsRequest(req);
  response.cookies.set(ACCESS_COOKIE, accessToken, {
    httpOnly: true,
    sameSite: "lax",
    secure,
    path: "/",
    maxAge: expiresInSeconds,
  });
  response.cookies.set(REFRESH_COOKIE, refreshToken, {
    httpOnly: true,
    sameSite: "lax",
    secure,
    path: "/",
    maxAge: 14 * 24 * 60 * 60,
  });
  response.cookies.set(DEMO_MODE_COOKIE, "", {
    httpOnly: true,
    sameSite: "lax",
    secure,
    path: "/",
    maxAge: 0,
  });
}

export function clearSessionCookies(response: NextResponse): void {
  response.cookies.set(ACCESS_COOKIE, "", { httpOnly: true, path: "/", maxAge: 0 });
  response.cookies.set(REFRESH_COOKIE, "", { httpOnly: true, path: "/", maxAge: 0 });
  response.cookies.set(DEMO_MODE_COOKIE, "", { httpOnly: true, path: "/", maxAge: 0 });
}

/**
 * Single-flight refresh token exchange.
 * Prevents parallel BFF requests (e.g. 16 dashboard fetches when the 15-min access JWT expires)
 * from reusing the same rotated refresh token and triggering backend session revocation.
 */
export async function refreshBackendTokens(
  refreshToken: string
): Promise<RefreshedTokens | null> {
  if (!refreshToken) return null;
  const state = getRefreshCoordinator();
  const now = Date.now();

  // Prune expired cache entries
  for (const [key, entry] of state.recent.entries()) {
    if (entry.expiresAt <= now) {
      state.recent.delete(key);
    }
  }

  const cached = state.recent.get(refreshToken);
  if (cached && cached.expiresAt > now) {
    return cached.tokens;
  }

  const existing = state.inFlight.get(refreshToken);
  if (existing) {
    return existing;
  }

  const promise = (async (): Promise<RefreshedTokens | null> => {
    try {
      const res = await fetch(`${getBackendBaseUrl()}/api/v1/auth/refresh`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ refresh_token: refreshToken }),
        cache: "no-store",
      });
      if (!res.ok) return null;
      const tokens = (await res.json()) as RefreshedTokens;
      // Cache briefly so sibling parallel requests arriving milliseconds later share the new tokens
      state.recent.set(refreshToken, {
        tokens,
        expiresAt: Date.now() + 20_000,
      });
      return tokens;
    } catch {
      return null;
    } finally {
      state.inFlight.delete(refreshToken);
    }
  })();

  state.inFlight.set(refreshToken, promise);
  return promise;
}

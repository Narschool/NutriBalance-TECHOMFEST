import { NextRequest, NextResponse } from "next/server";
import {
  ACCESS_COOKIE,
  DEMO_MODE_COOKIE,
  REFRESH_COOKIE,
  clearSessionCookies,
  getBackendBaseUrl,
  refreshBackendTokens,
  setSessionCookies,
} from "@/lib/bff";

export async function GET(req: NextRequest) {
  let accessToken = req.cookies.get(ACCESS_COOKIE)?.value;
  const refreshToken = req.cookies.get(REFRESH_COOKIE)?.value;
  const hasOfflineDemoCookie =
    req.cookies.get(DEMO_MODE_COOKIE)?.value === "offline_demo";

  const backendBase = getBackendBaseUrl();
  // Always prefer an active backend session over any stale offline_demo cookie
  if (accessToken || refreshToken) {
    try {
      let upstream = accessToken
        ? await fetch(`${backendBase}/api/v1/auth/me`, {
            headers: { Authorization: `Bearer ${accessToken}` },
            cache: "no-store",
          })
        : null;

      let refreshed: {
        access_token: string;
        refresh_token: string;
        expires_in: number;
      } | null = null;

      if ((!upstream || upstream.status === 401) && refreshToken) {
        refreshed = await refreshBackendTokens(refreshToken);
        if (refreshed) {
          accessToken = refreshed.access_token;
          upstream = await fetch(`${backendBase}/api/v1/auth/me`, {
            headers: { Authorization: `Bearer ${accessToken}` },
            cache: "no-store",
          });
        }
      }

      if (upstream && upstream.ok) {
        const data = await upstream.json();
        const res = NextResponse.json({
          authenticated: true,
          mode: "backend",
          user: data.user,
          session_id: data.session_id,
          onboarding_completed: Boolean(data.onboarding_completed),
        });
        if (refreshed) {
          setSessionCookies(
            res,
            refreshed.access_token,
            refreshed.refresh_token,
            refreshed.expires_in,
            req
          );
        } else if (hasOfflineDemoCookie) {
          res.cookies.set(DEMO_MODE_COOKIE, "", {
            httpOnly: true,
            path: "/",
            maxAge: 0,
          });
        }
        return res;
      }

      // Token truly invalid/revoked -> clear stale session cookies cleanly
      const res = NextResponse.json({
        authenticated: false,
        mode: "guest",
        user: null,
      });
      clearSessionCookies(res);
      return res;
    } catch {
      // Backend temporarily unreachable -> fall through below
    }
  }

  if (hasOfflineDemoCookie) {
    // Check if backend came back online so users aren't trapped in offline_demo forever
    try {
      const health = await fetch(`${backendBase}/health`, {
        cache: "no-store",
      });
      if (health.ok) {
        const res = NextResponse.json({
          authenticated: false,
          mode: "guest",
          user: null,
        });
        clearSessionCookies(res);
        return res;
      }
    } catch {
      // Backend still offline -> allow offline preview
    }
    return NextResponse.json({
      authenticated: true,
      mode: "offline_demo",
      user: {
        id: "demo-alex-001",
        email: "alex@nutribalance.id",
        full_name: "Alex",
        status: "active",
        email_verified_at: null,
        created_at: new Date().toISOString(),
      },
    });
  }

  return NextResponse.json({ authenticated: false, mode: "guest", user: null });
}

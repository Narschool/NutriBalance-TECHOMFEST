import { NextRequest, NextResponse } from "next/server";
import { DEMO_MODE_COOKIE, getBackendBaseUrl, setSessionCookies } from "@/lib/bff";

const DEMO_EMAIL = "alex@nutribalance.id";
const DEMO_PASSWORD = "NutriDemoPassword2026!";

interface DemoBackendTokens {
  user: Record<string, unknown>;
  session_id: string;
  onboarding_completed: boolean;
  access_token: string;
  refresh_token: string;
  expires_in: number;
}

const globalForDemo = globalThis as unknown as {
  __nbDemoLoginPromise?: Promise<DemoBackendTokens | null>;
};

async function authenticateDemoAgainstBackend(): Promise<DemoBackendTokens | null> {
  const backendBase = getBackendBaseUrl();
  const tryLogin = async () =>
    fetch(`${backendBase}/api/v1/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: DEMO_EMAIL, password: DEMO_PASSWORD }),
      cache: "no-store",
    });

  let loginRes = await tryLogin();

  if (loginRes.status === 401) {
    const regRes = await fetch(`${backendBase}/api/v1/auth/register`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        email: DEMO_EMAIL,
        password: DEMO_PASSWORD,
        full_name: "Alex",
        privacy_consent_accepted: true,
      }),
      cache: "no-store",
    });

    if (regRes.ok) {
      const regData = await regRes.json();
      await fetch(`${backendBase}/api/v1/profile`, {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${regData.access_token}`,
        },
        body: JSON.stringify({
          full_name: "Alex",
          onboarding_completed: true,
          age_years: 20,
          biological_sex: "male",
          activity_level: "moderate",
          weight_kg: 65.0,
          height_cm: 172.0,
          cooking_availability: "minimal",
          max_cooking_minutes: 20,
          budget: { currency: "IDR", daily_budget: 30000, weekly_budget: 210000 },
        }),
      });
      return {
        user: regData.user,
        session_id: regData.session_id,
        onboarding_completed: true,
        access_token: regData.access_token,
        refresh_token: regData.refresh_token,
        expires_in: regData.expires_in,
      };
    }

    // If concurrent request just registered the demo user (409), retry login once
    if (regRes.status === 409) {
      loginRes = await tryLogin();
    } else {
      loginRes = regRes;
    }
  }

  if (loginRes.ok) {
    const data = await loginRes.json();
    return {
      user: data.user,
      session_id: data.session_id,
      onboarding_completed: Boolean(data.onboarding_completed),
      access_token: data.access_token,
      refresh_token: data.refresh_token,
      expires_in: data.expires_in,
    };
  }

  return null;
}

export async function POST(req: NextRequest) {
  try {
    if (!globalForDemo.__nbDemoLoginPromise) {
      globalForDemo.__nbDemoLoginPromise = authenticateDemoAgainstBackend().finally(
        () => {
          globalForDemo.__nbDemoLoginPromise = undefined;
        }
      );
    }
    const tokens = await globalForDemo.__nbDemoLoginPromise;
    if (tokens) {
      const res = NextResponse.json({
        authenticated: true,
        mode: "backend",
        user: tokens.user,
        session_id: tokens.session_id,
        onboarding_completed: tokens.onboarding_completed,
      });
      setSessionCookies(
        res,
        tokens.access_token,
        tokens.refresh_token,
        tokens.expires_in,
        req
      );
      return res;
    }
  } catch {
    // Backend not reachable — fall back cleanly to offline preview mode
  }

  const offlineRes = NextResponse.json({
    authenticated: true,
    mode: "offline_demo",
    user: {
      id: "demo-alex-001",
      email: DEMO_EMAIL,
      full_name: "Alex",
      status: "active",
      email_verified_at: null,
      created_at: new Date().toISOString(),
    },
  });
  offlineRes.cookies.set(DEMO_MODE_COOKIE, "offline_demo", {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    maxAge: 60 * 5,
  });
  return offlineRes;
}

import { NextRequest, NextResponse } from "next/server";
import { getBackendBaseUrl, setSessionCookies } from "@/lib/bff";

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const upstream = await fetch(`${getBackendBaseUrl()}/api/v1/auth/register`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
      cache: "no-store",
    });
    const data = await upstream.json();
    if (!upstream.ok) {
      return NextResponse.json(data, { status: upstream.status });
    }
    const res = NextResponse.json(
      {
        authenticated: true,
        mode: "backend",
        user: data.user,
        session_id: data.session_id,
        onboarding_completed: Boolean(data.onboarding_completed),
      },
      { status: 201 }
    );
    setSessionCookies(res, data.access_token, data.refresh_token, data.expires_in, req);
    return res;
  } catch {
    return NextResponse.json(
      {
        error: {
          code: "BACKEND_UNREACHABLE",
          message: "Server backend NutriBalance belum aktif.",
        },
      },
      { status: 503 }
    );
  }
}

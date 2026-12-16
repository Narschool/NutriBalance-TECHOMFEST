import { NextRequest, NextResponse } from "next/server";
import { ACCESS_COOKIE, clearSessionCookies, getBackendBaseUrl } from "@/lib/bff";

export async function POST(req: NextRequest) {
  const accessToken = req.cookies.get(ACCESS_COOKIE)?.value;
  if (accessToken) {
    try {
      await fetch(`${getBackendBaseUrl()}/api/v1/auth/logout`, {
        method: "POST",
        headers: { Authorization: `Bearer ${accessToken}` },
        cache: "no-store",
      });
    } catch {
      // Ignore upstream errors when clearing local session
    }
  }
  const res = NextResponse.json({ message: "Logged out" });
  clearSessionCookies(res);
  return res;
}

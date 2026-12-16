import { NextRequest, NextResponse } from "next/server";
import {
  ACCESS_COOKIE,
  REFRESH_COOKIE,
  getBackendBaseUrl,
  refreshBackendTokens,
  setSessionCookies,
} from "@/lib/bff";

async function proxyHandler(
  req: NextRequest,
  context: { params: Promise<{ path: string[] }> }
) {
  const { path } = await context.params;
  const targetPath = path.join("/");
  const search = req.nextUrl.search || "";
  const targetUrl = `${getBackendBaseUrl()}/api/v1/${targetPath}${search}`;

  let accessToken = req.cookies.get(ACCESS_COOKIE)?.value;
  const refreshToken = req.cookies.get(REFRESH_COOKIE)?.value;

  const contentType = req.headers.get("content-type") || "";
  const isBodyMethod = !["GET", "HEAD"].includes(req.method);
  const rawBody = isBodyMethod ? await req.arrayBuffer() : undefined;

  const buildHeaders = (token?: string): Record<string, string> => {
    const headers: Record<string, string> = {};
    if (token) headers.Authorization = `Bearer ${token}`;
    if (contentType) headers["Content-Type"] = contentType;
    return headers;
  };

  try {
    let upstream = await fetch(targetUrl, {
      method: req.method,
      headers: buildHeaders(accessToken),
      body: rawBody,
      cache: "no-store",
    });

    let refreshed: {
      access_token: string;
      refresh_token: string;
      expires_in: number;
    } | null = null;

    if (upstream.status === 401 && refreshToken) {
      refreshed = await refreshBackendTokens(refreshToken);
      if (refreshed) {
        accessToken = refreshed.access_token;
        upstream = await fetch(targetUrl, {
          method: req.method,
          headers: buildHeaders(accessToken),
          body: rawBody,
          cache: "no-store",
        });
      }
    }

    const upstreamContentType = upstream.headers.get("content-type") || "application/json";
    if (upstream.status === 401) {
      return NextResponse.json(
        {
          error: {
            code: "SESSION_EXPIRED",
            message:
              "Sesi login kamu sudah berakhir atau perlu diperbarui. Silakan masuk kembali.",
          },
        },
        { status: 401 }
      );
    }

    const respBytes = await upstream.arrayBuffer();
    const res = new NextResponse(respBytes, {
      status: upstream.status,
      headers: {
        "Content-Type": upstreamContentType,
      },
    });
    if (refreshed) {
      setSessionCookies(
        res,
        refreshed.access_token,
        refreshed.refresh_token,
        refreshed.expires_in,
        req
      );
    }
    return res;
  } catch {
    return NextResponse.json(
      {
        error: {
          code: "BACKEND_UNREACHABLE",
          message: "Tidak dapat terhubung ke server backend NutriBalance.",
        },
      },
      { status: 503 }
    );
  }
}

export const GET = proxyHandler;
export const POST = proxyHandler;
export const PUT = proxyHandler;
export const PATCH = proxyHandler;
export const DELETE = proxyHandler;

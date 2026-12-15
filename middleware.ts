import { NextResponse, type NextRequest } from "next/server";
import { isOwnerEmail } from "@/lib/auth-edge";
import { updateSession } from "@/lib/supabase/middleware";

const PROTECTED_API_PREFIXES = [
  "/api/dashboard",
  "/api/portfolio",
  "/api/projects",
  "/api/learnhub",
] as const;

const PUBLIC_API_PREFIXES = [
  "/api/chat/portfolio",
  "/api/cron/sync-github",
] as const;

function isProtectedDashboardRoute(pathname: string): boolean {
  return pathname === "/dashboard" || pathname.startsWith("/dashboard/");
}

function isProtectedApiRoute(pathname: string): boolean {
  if (PUBLIC_API_PREFIXES.some((prefix) => pathname.startsWith(prefix))) {
    return false;
  }
  return PROTECTED_API_PREFIXES.some((prefix) => pathname.startsWith(prefix));
}

export async function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;

  const isDashboard = isProtectedDashboardRoute(pathname);
  const isProtectedApi = isProtectedApiRoute(pathname);
  const isLoginPage = pathname === "/login";

  if (!isDashboard && !isProtectedApi && !isLoginPage) {
    return NextResponse.next();
  }

  const { user, response } = await updateSession(request);
  const isOwner = Boolean(user && isOwnerEmail(user.email));

  // If the authenticated owner visits /login without an explicit error param, send them to /dashboard.
  if (isLoginPage) {
    if (isOwner && !request.nextUrl.searchParams.has("error")) {
      return NextResponse.redirect(new URL("/dashboard", request.url));
    }
    return response;
  }

  if (isProtectedApi) {
    if (!isOwner) {
      return NextResponse.json(
        {
          error: user
            ? "Unauthorized: single-owner access only."
            : "Authentication required.",
        },
        { status: 401 }
      );
    }
    return response;
  }

  if (isDashboard && !isOwner) {
    const loginUrl = new URL("/login", request.url);
    if (user) {
      loginUrl.searchParams.set("error", "unauthorized");
    } else {
      loginUrl.searchParams.set("next", pathname);
    }
    return NextResponse.redirect(loginUrl);
  }

  return response;
}

export const config = {
  matcher: [
    "/dashboard/:path*",
    "/login",
    "/api/dashboard/:path*",
    "/api/portfolio/:path*",
    "/api/projects/:path*",
    "/api/learnhub/:path*",
  ],
};

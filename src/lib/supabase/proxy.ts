import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { ONBOARDING_COOKIE } from "@/lib/onboarding";

const PUBLIC_PATHS = ["/login", "/auth", "/api/health"];

/** Refreshes the Supabase session cookie and redirects signed-out users to /login. */
export async function updateSession(request: NextRequest) {
  let response = NextResponse.next({ request });

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value }) =>
            request.cookies.set(name, value),
          );
          response = NextResponse.next({ request });
          cookiesToSet.forEach(({ name, value, options }) =>
            response.cookies.set(name, value, options),
          );
        },
      },
    },
  );

  // Do not run code between createServerClient and getClaims():
  // getClaims() validates the JWT and refreshes the session if needed.
  const { data } = await supabase.auth.getClaims();
  const isSignedIn = Boolean(data?.claims);

  const path = request.nextUrl.pathname;
  const isPublic = PUBLIC_PATHS.some((p) => path.startsWith(p));

  if (!isSignedIn && !isPublic) {
    const url = request.nextUrl.clone();
    url.pathname = "/login";
    return NextResponse.redirect(url);
  }

  if (isSignedIn && path === "/login") {
    const url = request.nextUrl.clone();
    url.pathname = "/";
    return NextResponse.redirect(url);
  }

  // ── Onboarding gate ──────────────────────────────────────────────────
  // Users whose profile isn't set up yet go to /onboarding; finished users
  // aren't sent there again (except to edit: /onboarding?mode=edit). The
  // database is the source of truth; a cookie holding the user id remembers
  // "completed" so normal navigation costs no extra query.
  if (isSignedIn && !isPublic && !path.startsWith("/api")) {
    const userId = String(data!.claims.sub);
    const onOnboarding = path.startsWith("/onboarding");
    const editing = request.nextUrl.searchParams.get("mode") === "edit";
    let completed = request.cookies.get(ONBOARDING_COOKIE)?.value === userId;

    if (!completed) {
      const { data: row, error } = await supabase
        .from("profiles")
        .select("onboarding_completed")
        .eq("id", userId)
        .maybeSingle();
      // Lookup failed (e.g. migration 0005 not run yet): never block the app.
      if (error || !row) return response;
      completed = Boolean(row.onboarding_completed);
      if (completed) {
        response.cookies.set(ONBOARDING_COOKIE, userId, {
          path: "/",
          maxAge: 60 * 60 * 24 * 400,
          sameSite: "lax",
          httpOnly: true,
        });
      }
    }

    if (!completed && !onOnboarding) {
      const url = request.nextUrl.clone();
      url.pathname = "/onboarding";
      url.search = "";
      return NextResponse.redirect(url);
    }
    if (completed && onOnboarding && !editing) {
      const url = request.nextUrl.clone();
      url.pathname = "/";
      url.search = "";
      const redirect = NextResponse.redirect(url);
      response.cookies.getAll().forEach((c) => redirect.cookies.set(c));
      return redirect;
    }
  }

  return response;
}

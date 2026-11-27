import { NextResponse, type NextRequest } from "next/server";
import { SESSION_COOKIE, sessionCookieOptions, signSession, verifySession } from "@/lib/session-token";

/** /q/<token> = client share links for quotes (the page itself checks the token); /files/photo = master-data photos they show. */
const PUBLIC_PATHS = ["/login", "/setup", "/q", "/files/photo"];
/** Re-issue the cookie at most this often (sliding 12h idle timeout). */
const REFRESH_AFTER_SECONDS = 10 * 60;

// Optimistic check only: real authorization happens on the server next to the data.
export async function proxy(req: NextRequest) {
  const { pathname } = req.nextUrl;
  const isPublic = PUBLIC_PATHS.some((p) => pathname === p || pathname.startsWith(p + "/"));
  const session = await verifySession(req.cookies.get(SESSION_COOKIE)?.value);

  if (!session && !isPublic) {
    const url = new URL("/login", req.url);
    if (pathname !== "/") url.searchParams.set("next", pathname);
    return NextResponse.redirect(url);
  }

  const res = NextResponse.next();
  // Sliding expiry. Only on full page loads (not server actions, RSC fetches or prefetches),
  // so an in-flight background request can never re-set the cookie after sign-out.
  const isDocument = req.method === "GET" && !req.headers.has("rsc") && !req.headers.has("next-router-prefetch");
  if (session && isDocument && Date.now() / 1000 - session.iat > REFRESH_AFTER_SECONDS) {
    res.cookies.set(SESSION_COOKIE, await signSession({ uid: session.uid, sv: session.sv }), sessionCookieOptions);
  }
  return res;
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon\\.ico|.*\\.(?:png|jpg|jpeg|svg|webp|ico)$).*)"],
};

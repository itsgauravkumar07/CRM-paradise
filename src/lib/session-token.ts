// Edge/proxy-safe token helpers (no DB, no server-only).
import { SignJWT, jwtVerify } from "jose";

export const SESSION_COOKIE = "py_session";
/** Sessions expire after 12 hours without activity (refreshed by the proxy on page loads). */
export const SESSION_IDLE_SECONDS = 12 * 60 * 60;

export type SessionPayload = { uid: string; sv: number };

function key() {
  const secret = process.env.SESSION_SECRET;
  if (!secret || secret.length < 32) throw new Error("SESSION_SECRET must be set to at least 32 characters.");
  return new TextEncoder().encode(secret);
}

export async function signSession(p: SessionPayload) {
  return new SignJWT({ ...p })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime(`${SESSION_IDLE_SECONDS}s`)
    .sign(key());
}

export async function verifySession(token: string | undefined): Promise<(SessionPayload & { iat: number }) | null> {
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, key(), { algorithms: ["HS256"] });
    if (typeof payload.uid !== "string" || typeof payload.sv !== "number") return null;
    return { uid: payload.uid, sv: payload.sv, iat: payload.iat ?? 0 };
  } catch {
    return null;
  }
}

export const sessionCookieOptions = {
  httpOnly: true,
  sameSite: "lax" as const,
  secure: process.env.NODE_ENV === "production",
  path: "/",
  maxAge: SESSION_IDLE_SECONDS,
};

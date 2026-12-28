/**
 * Admin sign-in: one shared password in the ADMIN_PASSWORD variable, and a
 * signed cookie. Changing the password signs everyone out.
 */
import { createHash, createHmac, timingSafeEqual } from "node:crypto";

export const SESSION_COOKIE = "rivit_admin";
export const SESSION_SECONDS = 7 * 24 * 60 * 60;
const MIN_PASSWORD = 12;

/** The configured password, or null when it is missing or too short to use. */
export function adminPassword(env: NodeJS.ProcessEnv = process.env): string | null {
  const p = env.ADMIN_PASSWORD ?? "";
  return p.length >= MIN_PASSWORD ? p : null;
}

const same = (a: string, b: string) =>
  timingSafeEqual(createHash("sha256").update(a).digest(), createHash("sha256").update(b).digest());

export const passwordMatches = (given: string, password: string) => same(given, password);

const sign = (expires: string, password: string) =>
  createHmac("sha256", password).update(`rivit-admin-session:${expires}`).digest("base64url");

export function createSession(password: string, now = Date.now()): string {
  const expires = String(now + SESSION_SECONDS * 1000);
  return `${expires}.${sign(expires, password)}`;
}

export function sessionValid(token: string | undefined, password: string | null, now = Date.now()): boolean {
  if (!token || !password) return false;
  const [expires, signature, ...rest] = token.split(".");
  if (!expires || !signature || rest.length > 0) return false;
  return same(signature, sign(expires, password)) && Number(expires) > now;
}

import type { APIRoute } from "astro";
import { SESSION_COOKIE, SESSION_SECONDS, adminPassword, createSession, passwordMatches } from "../../../server/auth";
import { RateLimit, clientIp, json, readJson } from "../../../server/http";

export const prerender = false;

const WINDOW = 15 * 60 * 1000;
const perIp = new RateLimit(10, WINDOW);
// Backstop in case the visitor address can't be trusted.
const overall = new RateLimit(200, WINDOW);

export const POST: APIRoute = async ({ request, clientAddress, cookies }) => {
  const password = adminPassword();
  if (!password) return json(503, { error: "Sign-in is not set up" });

  const ip = clientIp(request, clientAddress);
  if (perIp.blocked(ip) || overall.blocked("all")) {
    return json(429, { error: "Too many tries. Wait 15 minutes and try again." });
  }

  const body = (await readJson(request)) as { password?: unknown } | null;
  if (typeof body?.password !== "string" || !passwordMatches(body.password, password)) {
    perIp.add(ip);
    overall.add("all");
    return json(401, { error: "That password isn't right." });
  }

  cookies.set(SESSION_COOKIE, createSession(password), {
    path: "/",
    httpOnly: true,
    sameSite: "strict",
    secure: import.meta.env.PROD,
    maxAge: SESSION_SECONDS,
  });
  return json(200, { ok: true });
};

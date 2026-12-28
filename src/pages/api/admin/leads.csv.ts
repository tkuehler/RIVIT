import type { APIRoute } from "astro";
import { SESSION_COOKIE, adminPassword, sessionValid } from "../../../server/auth";
import { leadsCsv } from "../../../server/csv";
import { json } from "../../../server/http";
import { leadStore } from "../../../server/leads";

export const prerender = false;

export const GET: APIRoute = ({ cookies }) => {
  if (!sessionValid(cookies.get(SESSION_COOKIE)?.value, adminPassword())) return json(401, { error: "Sign in first" });
  const day = new Date().toISOString().slice(0, 10);
  return new Response(leadsCsv(leadStore().all()), {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="rivit-leads-${day}.csv"`,
      "Cache-Control": "no-store",
    },
  });
};

import type { APIRoute } from "astro";
import { RateLimit, clientIp, json, readJson } from "../../server/http";
import { leadStore, parseLead } from "../../server/leads";

export const prerender = false;

const limit = new RateLimit(30, 10 * 60 * 1000);

export const POST: APIRoute = async ({ request, clientAddress }) => {
  const ip = clientIp(request, clientAddress);
  if (limit.blocked(ip)) return json(429, { error: "Too many requests" });
  limit.add(ip);

  const lead = parseLead(await readJson(request));
  if (!lead) return json(400, { error: "Invalid lead" });
  try {
    leadStore().save(lead);
  } catch (err) {
    console.error("Lead could not be saved:", err);
    return json(500, { error: "Could not save" });
  }
  return json(200, { ok: true });
};

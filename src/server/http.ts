export function json(status: number, body: Record<string, unknown>): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json", "Cache-Control": "no-store" },
  });
}

/**
 * Reads a JSON body. Requiring the JSON content type also keeps other sites'
 * forms out: browsers won't send it cross-site without a CORS preflight.
 */
export async function readJson(request: Request): Promise<unknown> {
  if (!request.headers.get("content-type")?.toLowerCase().startsWith("application/json")) return null;
  try {
    return await request.json();
  } catch {
    return null;
  }
}

/** Railway's edge puts the visitor's address in X-Real-IP. */
export const clientIp = (request: Request, fallback: string) => request.headers.get("x-real-ip") ?? fallback;

/** Counts events per key in a fixed time window. In memory: one server process. */
export class RateLimit {
  private hits = new Map<string, { count: number; resetAt: number }>();
  constructor(
    private max: number,
    private windowMs: number,
  ) {}

  blocked(key: string, now = Date.now()): boolean {
    const h = this.hits.get(key);
    return !!h && h.resetAt > now && h.count >= this.max;
  }

  add(key: string, now = Date.now()): void {
    const h = this.hits.get(key);
    if (h && h.resetAt > now) {
      h.count++;
      return;
    }
    if (this.hits.size > 5000) for (const [k, v] of this.hits) if (v.resetAt <= now) this.hits.delete(k);
    this.hits.set(key, { count: 1, resetAt: now + this.windowMs });
  }
}

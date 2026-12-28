/**
 * Lead store: one SQLite file. On Railway it must sit on a volume, because the
 * container's own disk is wiped on every deploy. Railway sets
 * RAILWAY_VOLUME_MOUNT_PATH once a volume is attached to the service.
 */
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";

export const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

/** Text columns a visitor can fill, with the longest value we keep. */
const LIMITS = {
  email: 254,
  name: 200,
  company: 200,
  product: 60,
  partNo: 80,
  spec: 600,
  notes: 5000,
} as const;
type LeadText = keyof typeof LIMITS;

export type LeadInput = Record<LeadText, string> & { visitId: string; source: "configurator" | "contact" };
export type Lead = LeadInput & { id: number; createdAt: string; updatedAt: string };

/** Checks an untrusted request body. Returns null when it isn't a usable lead. */
export function parseLead(body: unknown): LeadInput | null {
  if (typeof body !== "object" || body === null || Array.isArray(body)) return null;
  const b = body as Record<string, unknown>;
  const text = (key: LeadText) => (typeof b[key] === "string" ? b[key].trim().slice(0, LIMITS[key]) : "");

  const { visitId, source } = b;
  if (typeof visitId !== "string" || !/^[\w-]{8,64}$/.test(visitId)) return null;
  if (source !== "configurator" && source !== "contact") return null;
  const email = text("email");
  if (!EMAIL_RE.test(email)) return null;

  return {
    visitId,
    source,
    email,
    name: text("name"),
    company: text("company"),
    product: text("product"),
    partNo: text("partNo"),
    spec: text("spec"),
    notes: text("notes"),
  };
}

export class LeadStore {
  private db: DatabaseSync;

  constructor(file: string) {
    this.db = new DatabaseSync(file);
    this.db.exec(`
      PRAGMA journal_mode = WAL;
      PRAGMA busy_timeout = 5000;
      CREATE TABLE IF NOT EXISTS leads (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        visit_id TEXT NOT NULL,
        source TEXT NOT NULL,
        email TEXT NOT NULL,
        name TEXT NOT NULL,
        company TEXT NOT NULL,
        product TEXT NOT NULL,
        part_no TEXT NOT NULL,
        spec TEXT NOT NULL,
        notes TEXT NOT NULL,
        UNIQUE (visit_id, source, email, product, part_no)
      );
    `);
  }

  /**
   * Adds a row. The same visitor sending the same part again in one visit
   * (for example, download after adding notes) updates their row instead.
   */
  save(lead: LeadInput, now = new Date()): void {
    const at = now.toISOString();
    this.db
      .prepare(
        `INSERT INTO leads (created_at, updated_at, visit_id, source, email, name, company, product, part_no, spec, notes)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT (visit_id, source, email, product, part_no) DO UPDATE SET
           updated_at = excluded.updated_at, name = excluded.name, company = excluded.company,
           spec = excluded.spec, notes = excluded.notes`,
      )
      .run(at, at, lead.visitId, lead.source, lead.email, lead.name, lead.company, lead.product, lead.partNo, lead.spec, lead.notes);
  }

  /** Newest first. */
  all(): Lead[] {
    return this.db
      .prepare(
        `SELECT id, created_at AS createdAt, updated_at AS updatedAt, visit_id AS visitId, source, email,
                name, company, product, part_no AS partNo, spec, notes
         FROM leads ORDER BY id DESC`,
      )
      .all() as unknown as Lead[];
  }

  close(): void {
    this.db.close();
  }
}

/** Where the lead file goes, and whether it will still be there after a deploy. */
export function storageLocation(env: NodeJS.ProcessEnv = process.env): { dir: string; permanent: boolean } {
  if (env.RAILWAY_VOLUME_MOUNT_PATH) return { dir: env.RAILWAY_VOLUME_MOUNT_PATH, permanent: true };
  return { dir: env.LEADS_DIR || ".data", permanent: !env.RAILWAY_ENVIRONMENT_NAME };
}

let store: LeadStore | undefined;
export function leadStore(): LeadStore {
  if (!store) {
    const { dir } = storageLocation();
    mkdirSync(dir, { recursive: true });
    store = new LeadStore(join(dir, "leads.db"));
  }
  return store;
}

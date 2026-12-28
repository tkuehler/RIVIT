import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { SESSION_SECONDS, adminPassword, createSession, sessionValid } from "./auth";
import { leadsCsv } from "./csv";
import { RateLimit } from "./http";
import { LeadStore, parseLead, storageLocation, type LeadInput } from "./leads";

const body = {
  visitId: "visit-0001",
  source: "configurator",
  email: " dana@example.com ",
  partNo: "RVT-42U-36P",
  notes: "50 psig",
};
const lead = (over: object = {}) => parseLead({ ...body, ...over }) as LeadInput;

describe("parseLead", () => {
  it("trims text and fills missing fields", () => {
    expect(lead()).toMatchObject({ email: "dana@example.com", name: "", notes: "50 psig" });
  });
  it("rejects bad input", () => {
    for (const bad of [null, [], "x", { ...body, email: "nope" }, { ...body, source: "x" }, { ...body, visitId: 5 }]) {
      expect(parseLead(bad)).toBeNull();
    }
  });
  it("caps long text", () => {
    expect(lead({ notes: "x".repeat(9000) }).notes).toHaveLength(5000);
  });
});

describe("LeadStore", () => {
  let dir: string;
  beforeEach(() => (dir = mkdtempSync(join(tmpdir(), "leads-"))));
  afterEach(() => rmSync(dir, { recursive: true, force: true }));

  it("keeps leads across a restart, newest first", () => {
    const file = join(dir, "leads.db");
    const first = new LeadStore(file);
    first.save(lead());
    first.save(lead({ visitId: "visit-0002", email: "lee@example.com" }));
    first.close();
    const again = new LeadStore(file);
    expect(again.all().map((l) => l.email)).toEqual(["lee@example.com", "dana@example.com"]);
    again.close();
  });
  it("updates the row for the same part in one visit, and adds one for a new part", () => {
    const store = new LeadStore(join(dir, "leads.db"));
    store.save(lead());
    store.save(lead({ notes: "now 100 psig" }));
    expect(store.all().map((l) => l.notes)).toEqual(["now 100 psig"]);
    store.save(lead({ partNo: "RVT-48U-40P" }));
    expect(store.all()).toHaveLength(2);
    store.close();
  });
});

describe("storageLocation", () => {
  it("is permanent only on a volume when running on Railway", () => {
    expect(storageLocation({ RAILWAY_ENVIRONMENT_NAME: "production" }).permanent).toBe(false);
    expect(storageLocation({ RAILWAY_ENVIRONMENT_NAME: "production", RAILWAY_VOLUME_MOUNT_PATH: "/data" })).toEqual({
      dir: "/data",
      permanent: true,
    });
  });
});

describe("leadsCsv", () => {
  it("escapes quotes and disarms formulas", () => {
    const csv = leadsCsv([
      { ...lead({ name: '=HYPERLINK("x")', notes: 'say "hi",\nok' }), id: 1, createdAt: "2026-12-28T17:31:00.000Z", updatedAt: "" },
    ]);
    expect(csv).toContain(`"'=HYPERLINK(""x"")"`);
    expect(csv).toContain('"say ""hi"",\nok"');
    expect(csv).toContain('"2026-12-28 17:31"');
  });
});

describe("admin session", () => {
  const pw = "correct horse battery";
  it("accepts its own cookie until it expires or the password changes", () => {
    const token = createSession(pw, 0);
    expect(sessionValid(token, pw, 1000)).toBe(true);
    expect(sessionValid(token, pw, SESSION_SECONDS * 1000 + 1)).toBe(false);
    expect(sessionValid(token, "a different password", 1000)).toBe(false);
    expect(sessionValid(token.replace(/^\d+/, "99999999999999"), pw, 1000)).toBe(false);
    expect(sessionValid(undefined, pw)).toBe(false);
    expect(sessionValid(token, null, 1000)).toBe(false);
  });
  it("refuses a missing or short password", () => {
    expect(adminPassword({})).toBeNull();
    expect(adminPassword({ ADMIN_PASSWORD: "short" })).toBeNull();
  });
});

describe("RateLimit", () => {
  it("blocks at the limit and resets after the window", () => {
    const l = new RateLimit(2, 1000);
    l.add("a", 0);
    l.add("a", 0);
    expect(l.blocked("a", 500)).toBe(true);
    expect(l.blocked("b", 500)).toBe(false);
    expect(l.blocked("a", 1001)).toBe(false);
  });
});

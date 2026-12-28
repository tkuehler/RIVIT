/** One id per page visit, so repeat sends of the same part update one row. */
const visitId =
  typeof crypto.randomUUID === "function"
    ? crypto.randomUUID()
    : Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => b.toString(16).padStart(2, "0")).join("");

export interface LeadFields {
  source: "configurator" | "contact";
  email: string;
  name?: string;
  company?: string;
  product?: string;
  partNo?: string;
  spec?: string;
  notes?: string;
}

/** Saves a lead on the server. Resolves to false if it was not saved. */
export async function submitLead(lead: LeadFields): Promise<boolean> {
  try {
    const r = await fetch("/api/leads", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...lead, visitId }),
      keepalive: true,
    });
    return r.ok;
  } catch {
    return false;
  }
}

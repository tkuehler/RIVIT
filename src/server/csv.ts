import type { Lead } from "./leads";

/** Spreadsheet columns, shared by the admin table and the download. */
export const COLUMNS: { label: string; value: (l: Lead) => string }[] = [
  { label: "Received (UTC)", value: (l) => l.createdAt.slice(0, 16).replace("T", " ") },
  { label: "Email", value: (l) => l.email },
  { label: "Name", value: (l) => l.name },
  { label: "Company", value: (l) => l.company },
  { label: "Product", value: (l) => l.product },
  { label: "Part number", value: (l) => l.partNo },
  { label: "Configuration", value: (l) => l.spec },
  { label: "Notes", value: (l) => l.notes },
  { label: "Came from", value: (l) => (l.source === "contact" ? "Contact page" : "Configurator") },
];

/**
 * Visitors control these values. A cell starting with = + - @ would run as a
 * formula in Excel or Sheets, so those get a leading apostrophe.
 */
function cell(v: string): string {
  const safe = /^[\s]*[=+\-@]/.test(v) ? `'${v}` : v;
  return `"${safe.replace(/"/g, '""')}"`;
}

export function leadsCsv(leads: Lead[]): string {
  const rows = [COLUMNS.map((c) => cell(c.label)), ...leads.map((l) => COLUMNS.map((c) => cell(c.value(l))))];
  // The byte-order mark makes Excel read accents and dashes correctly.
  return "\uFEFF" + rows.map((r) => r.join(",")).join("\r\n") + "\r\n";
}

/**
 * Pure configurator logic: no DOM. Ported 1:1 from the v1 prototype so the
 * part number, estimate, drawing and packet behave exactly as before.
 */
import {
  HEIGHT_MM,
  LEAD,
  PRICING,
  QDC_LABEL,
  QTY,
  TEST_LABEL,
  type Feed,
  type Height,
  type Material,
  type Qdc,
  type TestLevel,
  type Whips,
} from "../data/catalog";

export interface ConfigState {
  height: Height;
  ports: number;
  material: Material;
  qdc: Qdc;
  feed: Feed;
  whips: Whips;
  test: TestLevel;
  qty: number;
}

export interface Requester {
  name?: string;
  company?: string;
  email?: string;
  notes?: string;
}

export const DEFAULT_STATE: ConfigState = {
  height: "42U",
  ports: 36,
  material: "304L",
  qdc: "UQD",
  feed: "BOT",
  whips: "no",
  test: "HYDHE",
  qty: 1,
};

export function partCode(s: ConfigState): string {
  return (
    `RVT-${s.height}-${s.ports}P-${s.material}-${s.qdc}-${s.feed}` +
    (s.whips === "yes" ? "-WHIP" : "") +
    `-${s.test}`
  );
}

export function money(n: number): string {
  return "$" + Math.round(n).toLocaleString("en-US");
}

export function clampQty(n: number): number {
  return Math.min(QTY.max, Math.max(QTY.min, Math.round(n)));
}

export type BreakdownRow = { label: string; amount: number; kind: "" | "qdc" };

export interface Estimate {
  rows: BreakdownRow[];
  perSet: number;
  discount: number;
  total: number;
}

export function estimate(s: ConfigState): Estimate {
  const base = PRICING.base[s.height];
  const fab = s.ports * PRICING.fabPerPort;
  const qdc = s.ports * PRICING.qdcPerPort[s.qdc];
  const whips = s.whips === "yes" ? s.ports * PRICING.whipPerPort : 0;
  const test = PRICING.test[s.test];
  const subtotal = base + fab + qdc + whips + test;
  const materialAdj = s.material === "316L" ? subtotal * PRICING.premium316L : 0;
  const perSetList = subtotal + materialAdj;
  const discount = PRICING.qtyBreaks.find(([min]) => s.qty >= min)?.[1] ?? 0;
  const perSet = perSetList * (1 - discount);
  const rows: BreakdownRow[] = [
    { label: "Headers, cut & build", amount: base + fab, kind: "" as const },
    { label: "Quick disconnects", amount: qdc, kind: "qdc" as const },
    { label: "Hose whips", amount: whips, kind: "" as const },
    { label: "Testing & dossier", amount: test, kind: "" as const },
    { label: "316L material premium", amount: materialAdj, kind: "" as const },
  ].filter((r) => r.amount > 0);
  return { rows, perSet, discount, total: perSet * s.qty };
}

export interface LeadWindow {
  text: string;
  standard: boolean;
}

export function leadWindow(s: ConfigState): LeadWindow {
  const standard = s.ports >= LEAD.standardMinPorts && s.qdc !== "ORB" && s.whips === "no";
  if (s.qty >= LEAD.volumeQty) return { text: LEAD.volume, standard: false };
  if (standard) return { text: LEAD.standard, standard: true };
  return { text: LEAD.builtToOrder, standard: false };
}

export function specLines(s: ConfigState): Array<[string, string]> {
  return [
    ["Rack / header", `${s.height} · ${HEIGHT_MM[s.height].toLocaleString("en-US")} mm`],
    ["Ports", `${s.ports} per header · ${s.ports * 2} total`],
    ["Material", `${s.material} SS, passivated`],
    ["Disconnects", QDC_LABEL[s.qdc]],
    ["Feed", (s.feed === "TOP" ? "Top" : "Bottom") + (s.whips === "yes" ? " · hose whips" : "")],
    ["Testing", TEST_LABEL[s.test]],
  ];
}

export function copySpecText(s: ConfigState): string {
  return (
    `${partCode(s)} — ${s.height}, ${s.ports} ports/header, ${s.material}, ${QDC_LABEL[s.qdc]}, ` +
    `${s.feed === "TOP" ? "top" : "bottom"} feed, ${TEST_LABEL[s.test]}, qty ${s.qty} set(s). ` +
    `Prototype est. ${money(estimate(s).perSet)}/set.`
  );
}

/* ---------- drawing ---------- */

export interface DrawingColors {
  supply: string;
  ret: string;
  dim: string;
  text: string;
}

/** On-page colours (CSS variables) and print colours for the downloaded sheet. */
export const SCREEN_COLORS: DrawingColors = {
  supply: "var(--cool)",
  ret: "var(--ret)",
  dim: "var(--line2)",
  text: "var(--ink3)",
};
export const PRINT_COLORS: DrawingColors = {
  supply: "#256b87",
  ret: "#b33127",
  dim: "#9aa0a3",
  text: "#66665e",
};

const MONO = "IBM Plex Mono,monospace";

/** Inner SVG markup for the supply/return pair. Fits viewBox "42 0 346 334". */
export function drawingSvg(s: ConfigState, c: DrawingColors = SCREEN_COLORS): string {
  const top = 34;
  const bottom = 282;
  const h = bottom - top;
  const mid = (top + bottom) / 2;
  let out = "";
  out += `<line x1="96" y1="${top}" x2="96" y2="${bottom}" stroke="${c.dim}"/>`;
  out += `<line x1="88" y1="${top}" x2="104" y2="${top}" stroke="${c.dim}"/><line x1="88" y1="${bottom}" x2="104" y2="${bottom}" stroke="${c.dim}"/>`;
  out += `<text x="82" y="${mid}" fill="${c.text}" font-family="${MONO}" font-size="11" text-anchor="middle" transform="rotate(-90 82 ${mid})">${s.height} · ${HEIGHT_MM[s.height].toLocaleString("en-US")} mm</text>`;
  out += `<rect x="150" y="${top}" width="34" height="${h}" rx="4" fill="none" stroke="${c.supply}" stroke-width="1.8"/>`;
  out += `<rect x="286" y="${top}" width="34" height="${h}" rx="4" fill="none" stroke="${c.ret}" stroke-width="1.8"/>`;
  // Header labels move below the headers on top feed so they don't collide with the feed lines.
  const headLabelY = s.feed === "TOP" ? bottom + 18 : top - 10;
  out += `<text x="167" y="${headLabelY}" fill="${c.supply}" font-family="${MONO}" font-size="11" text-anchor="middle">SUPPLY</text>`;
  out += `<text x="303" y="${headLabelY}" fill="${c.ret}" font-family="${MONO}" font-size="11" text-anchor="middle">RETURN</text>`;

  const shown = Math.min(s.ports, 24);
  const whipLen = s.whips === "yes" ? 34 : 14;
  for (let i = 0; i < shown; i++) {
    const y = top + 16 + (h - 32) * (shown === 1 ? 0.5 : i / (shown - 1));
    out += `<line x1="184" y1="${y}" x2="${184 + whipLen}" y2="${y}" stroke="${c.supply}" stroke-width="2"/>`;
    out += `<circle cx="${188 + whipLen}" cy="${y}" r="4.5" fill="none" stroke="${c.supply}" stroke-width="1.8"/>`;
    out += `<line x1="286" y1="${y}" x2="${286 - whipLen}" y2="${y}" stroke="${c.ret}" stroke-width="2"/>`;
    out += `<circle cx="${282 - whipLen}" cy="${y}" r="4.5" fill="none" stroke="${c.ret}" stroke-width="1.8"/>`;
  }
  if (s.ports > shown) {
    out += `<text x="235" y="${bottom + 46}" fill="${c.text}" font-family="${MONO}" font-size="10.5" text-anchor="middle">… ${s.ports} ports total, evenly pitched</text>`;
  }
  const feedY = s.feed === "TOP" ? top : bottom;
  const dir = s.feed === "TOP" ? -1 : 1;
  out += `<path d="M167 ${feedY} v${22 * dir} h-44" fill="none" stroke="${c.supply}" stroke-width="2.4" class="flowline"/>`;
  out += `<path d="M303 ${feedY} v${22 * dir} h44" fill="none" stroke="${c.ret}" stroke-width="2.4" class="flowline"/>`;
  const labelY = s.feed === "TOP" ? 28 : bottom + 38; // top feed: below the feed line
  out += `<text x="118" y="${labelY}" fill="${c.text}" font-family="${MONO}" font-size="10.5" text-anchor="middle">CDU IN</text>`;
  out += `<text x="352" y="${labelY}" fill="${c.text}" font-family="${MONO}" font-size="10.5" text-anchor="middle">CDU OUT</text>`;
  return out;
}

/* ---------- quote packet ---------- */

export function packetText(s: ConfigState, r: Requester = {}): string {
  const est = estimate(s);
  const lead = leadWindow(s);
  const name = r.name?.trim() ?? "";
  const company = r.company?.trim() ?? "";
  const email = r.email?.trim() ?? "";
  const notes = r.notes?.trim() ?? "";
  const lines = [
    "RIVIT — DRAWING + QUOTE PACKET",
    "================================================",
    "Part number:      " + partCode(s),
    `Configuration:    ${s.height} rack · ${s.ports} ports/header · supply + return set`,
    `Header material:  ${s.material} stainless, passivated`,
    "Quick disconnects: " + QDC_LABEL[s.qdc],
    "Feed:             " +
      (s.feed === "TOP" ? "Top" : "Bottom") +
      (s.whips === "yes" ? " · EPDM hose whips, 12 in, pre-assembled" : " · QDCs on header"),
    "Test level:       " + TEST_LABEL[s.test],
    `Quantity:         ${s.qty} set${s.qty > 1 ? "s" : ""}`,
    "",
    "ESTIMATE (prototype — not a quote; firm price confirmed against QDC stock)",
    "  Per set:        " +
      money(est.perSet) +
      (est.discount ? `  (includes ${Math.round(est.discount * 100)}% quantity adjustment)` : ""),
    "  Total:          " + money(est.total),
    "  Target ship:    " + lead.text + " from order",
    "",
    "INCLUDED: cut, cleaned & passivated headers · disconnects installed ·",
    "pressure testing to spec · brackets & hardware · serialized test dossier.",
  ];
  if (name || company || email) {
    lines.push("", "REQUESTED BY", "  " + [name, company, email].filter(Boolean).join(" · "));
  }
  if (notes) lines.push("", "SPEC NOTES", "  " + notes.replace(/\n/g, "\n  "));
  lines.push("", "Next step: reply with this packet for a firm quote and dimensioned drawing.");
  return lines.join("\n");
}

function esc(t: string): string {
  return t.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

/** Standalone printable SVG sheet: drawing + packet text. */
export function drawingSheet(s: ConfigState, r: Requester = {}): string {
  const inner = drawingSvg(s, PRINT_COLORS);
  const lines = packetText(s, r).split("\n");
  const text = lines
    .map(
      (l, i) =>
        `<text x="60" y="${700 + i * 21}" font-family="monospace" font-size="14.5" fill="#1c1a16" xml:space="preserve">${esc(l)}</text>`,
    )
    .join("");
  const height = 740 + lines.length * 21;
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" width="920" height="${height}" viewBox="0 0 920 ${height}">` +
    `<rect width="920" height="${height}" fill="#f4efe2"/>` +
    `<rect x="24" y="24" width="872" height="${height - 48}" fill="none" stroke="#1c1a16" stroke-width="2"/>` +
    `<text x="60" y="66" font-family="monospace" font-size="21" letter-spacing="7" fill="#3d5566">RIVIT</text>` +
    `<text x="860" y="66" font-family="monospace" font-size="13" text-anchor="end" fill="#55534b">REV A · NTS</text>` +
    `<g transform="translate(105,86) scale(1.55)">${inner}</g>` +
    `<line x1="60" y1="668" x2="860" y2="668" stroke="#1c1a16" stroke-width="1.5"/>${text}</svg>`
  );
}

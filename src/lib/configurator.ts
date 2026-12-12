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
  /** Object lines and text. */
  ink: string;
  /** Dimension, extension and leader lines; frame. */
  thin: string;
  /** Secondary text. */
  muted: string;
}

/** On-page colours (CSS variables) and print colours for the downloaded sheet. */
export const SCREEN_COLORS: DrawingColors = {
  ink: "var(--ink)",
  thin: "var(--ink3)",
  muted: "var(--ink2)",
};
export const PRINT_COLORS: DrawingColors = {
  ink: "#111111",
  thin: "#555555",
  muted: "#333333",
};

/** viewBox for drawingSvg(). */
export const DRAWING_VIEWBOX = "0 0 560 420";

const MONO = "IBM Plex Mono,monospace";

function txt(x: number, y: number, s: string, fill: string, size = 9.5, anchor = "start", extra = ""): string {
  return `<text x="${x}" y="${y}" fill="${fill}" font-family="${MONO}" font-size="${size}" text-anchor="${anchor}"${extra}>${s}</text>`;
}
function ln(x1: number, y1: number, x2: number, y2: number, stroke: string, w = 0.75): string {
  return `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${stroke}" stroke-width="${w}"/>`;
}
/** Filled arrowhead pointing from (x1,y1) toward (x2,y2), tip at (x2,y2). */
function arrow(x1: number, y1: number, x2: number, y2: number, fill: string): string {
  const a = Math.atan2(y2 - y1, x2 - x1);
  const L = 7;
  const W = 2.2;
  const bx = x2 - L * Math.cos(a);
  const by = y2 - L * Math.sin(a);
  const px = -Math.sin(a) * W;
  const py = Math.cos(a) * W;
  const f = (n: number) => n.toFixed(2);
  return `<path d="M${f(x2)} ${f(y2)}L${f(bx + px)} ${f(by + py)}L${f(bx - px)} ${f(by - py)}Z" fill="${fill}"/>`;
}
/** Dimension line with arrowheads at both ends. */
function dim(x1: number, y1: number, x2: number, y2: number, c: string): string {
  return ln(x1, y1, x2, y2, c, 0.6) + arrow(x2, y2, x1, y1, c) + arrow(x1, y1, x2, y2, c);
}
function esc(t: string): string {
  return t.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

/**
 * Preliminary arrangement drawing of the supply/return pair: front view,
 * overall-length and section dimensions, port callout, feed notes and a title
 * block. Single-weight line work, no colour coding. Fits DRAWING_VIEWBOX.
 * Geometry is schematic (NTS); only the labelled values carry meaning.
 */
export function drawingSvg(s: ConfigState, c: DrawingColors = SCREEN_COLORS): string {
  const top = 62;
  const bottom = 332;
  const h = bottom - top;
  const W = 22; // header width on the sheet
  const sx = 132; // supply header left edge
  const rx = 262; // return header left edge
  let o = "";

  // sheet frame
  o += `<rect x="6" y="6" width="548" height="408" fill="none" stroke="${c.thin}" stroke-width="0.75"/>`;

  // headers (object lines)
  o += `<rect x="${sx}" y="${top}" width="${W}" height="${h}" fill="none" stroke="${c.ink}" stroke-width="1.4"/>`;
  o += `<rect x="${rx}" y="${top}" width="${W}" height="${h}" fill="none" stroke="${c.ink}" stroke-width="1.4"/>`;
  // end caps
  for (const x of [sx, rx]) {
    o += ln(x, top + 5, x + W, top + 5, c.ink, 0.8) + ln(x, bottom - 5, x + W, bottom - 5, c.ink, 0.8);
  }

  // ports
  const shown = Math.min(s.ports, 24);
  const stub = s.whips === "yes" ? 30 : 12;
  const qdcW = 9;
  const qdcH = Math.max(4, Math.min(8, (h - 40) / shown - 2.5));
  const ys: number[] = [];
  for (let i = 0; i < shown; i++) {
    const y = top + 20 + (h - 40) * (shown === 1 ? 0.5 : i / (shown - 1));
    ys.push(y);
    const sEnd = sx + W + stub;
    o += ln(sx + W, y, sEnd, y, c.ink, s.whips === "yes" ? 1.6 : 1.1);
    o += `<rect x="${sEnd}" y="${(y - qdcH / 2).toFixed(2)}" width="${qdcW}" height="${qdcH.toFixed(2)}" fill="none" stroke="${c.ink}" stroke-width="0.9"/>`;
    const rEnd = rx - stub;
    o += ln(rx, y, rEnd, y, c.ink, s.whips === "yes" ? 1.6 : 1.1);
    o += `<rect x="${rEnd - qdcW}" y="${(y - qdcH / 2).toFixed(2)}" width="${qdcW}" height="${qdcH.toFixed(2)}" fill="none" stroke="${c.ink}" stroke-width="0.9"/>`;
  }

  // overall length dimension (left)
  const dx = 84;
  o += ln(sx - 4, top, dx - 6, top, c.thin, 0.5) + ln(sx - 4, bottom, dx - 6, bottom, c.thin, 0.5);
  o += dim(dx, top, dx, bottom, c.thin);
  const mid = (top + bottom) / 2;
  o += txt(dx - 6, mid, `${HEIGHT_MM[s.height].toLocaleString("en-US")} [${s.height}]`, c.ink, 10, "middle", ` transform="rotate(-90 ${dx - 6} ${mid})"`);

  // header section dimension (top of supply)
  const dy = top - 18;
  o += ln(sx, top - 4, sx, dy - 5, c.thin, 0.5) + ln(sx + W, top - 4, sx + W, dy - 5, c.thin, 0.5);
  o += ln(sx - 22, dy, sx, dy, c.thin, 0.6) + arrow(sx - 22, dy, sx, dy, c.thin);
  o += ln(sx + W, dy, sx + W + 22, dy, c.thin, 0.6) + arrow(sx + W + 22, dy, sx + W, dy, c.thin);
  o += txt(sx + W / 2, dy - 6, "38", c.ink, 10, "middle");

  // view labels
  o += txt(sx + W / 2, bottom + 30, "SUPPLY", c.ink, 9.5, "middle");
  o += txt(rx + W / 2, bottom + 30, "RETURN", c.ink, 9.5, "middle");

  // feed connections
  const fy = s.feed === "TOP" ? top : bottom;
  const dir = s.feed === "TOP" ? -1 : 1;
  for (const x of [sx, rx]) {
    const cx = x + W / 2;
    o += `<rect x="${cx - 5}" y="${dir < 0 ? fy - 14 : fy}" width="10" height="14" fill="none" stroke="${c.ink}" stroke-width="1.1"/>`;
  }

  // port callout (leader from first return-side QDC)
  const firstY = ys[0] ?? top + 20;
  const lx = 336;
  const ly = 92;
  o += ln(rx + W + 2, firstY, lx - 4, ly, c.thin, 0.6) + arrow(lx - 4, ly, rx + W + 2, firstY, c.thin);
  o += txt(lx, ly - 4, `${s.ports}X PORTS PER HEADER, EQ. SP.`, c.ink, 9.5);
  o += txt(lx, ly + 9, esc(QDC_LABEL[s.qdc].toUpperCase()), c.muted, 9);
  if (s.whips === "yes") o += txt(lx, ly + 22, "EPDM HOSE WHIPS, 12 IN", c.muted, 9);
  if (s.ports > shown) o += txt(lx, ly + (s.whips === "yes" ? 35 : 22), `${shown} OF ${s.ports} SHOWN`, c.muted, 9);

  // general notes
  const ny = 168;
  o += txt(lx, ny, "NOTES:", c.ink, 9.5);
  const notes = [
    `1. MATL: ${s.material} SS, PASSIVATED.`,
    `2. ${s.feed === "TOP" ? "TOP" : "BOTTOM"} FEED, CDU SUPPLY / RETURN.`,
    `3. TEST: ${TEST_LABEL[s.test].toUpperCase()}.`,
    "4. DIMS IN MM. SCHEMATIC, NTS.",
  ];
  notes.forEach((n, i) => (o += txt(lx, ny + 14 + i * 13, esc(n), c.muted, 8.5)));

  // title block
  const tx = 330;
  const ty = 290;
  const tw = 224;
  const rows = [
    ["PART NO.", partCode(s)],
    ["DESC.", "MANIFOLD SET, SUPPLY + RETURN"],
    ["QTY", `${s.qty} SET${s.qty > 1 ? "S" : ""}`],
    ["STATUS", "PRELIMINARY · FOR QUOTE"],
  ];
  o += `<rect x="${tx}" y="${ty}" width="${tw}" height="114" fill="none" stroke="${c.ink}" stroke-width="1"/>`;
  o += txt(tx + 8, ty + 17, "RIVIT", c.ink, 13, "start", ' font-weight="600" letter-spacing="3"');
  o += txt(tx + tw - 8, ty + 17, "SCALE NTS · REV A", c.muted, 8.5, "end");
  rows.forEach(([k, v], i) => {
    const y = ty + 26 + i * 22;
    o += ln(tx, y, tx + tw, y, c.ink, 0.6);
    o += txt(tx + 6, y + 9, k, c.muted, 7);
    o += txt(tx + 6, y + 19, esc(v), c.ink, k === "PART NO." ? 8.6 : 9);
  });
  return o;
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


/** Standalone printable SVG sheet: the drawing on top, packet text below. */
export function drawingSheet(s: ConfigState, r: Requester = {}): string {
  const inner = drawingSvg(s, PRINT_COLORS);
  const lines = packetText(s, r).split("\n");
  const text = lines
    .map(
      (l, i) =>
        `<text x="60" y="${712 + i * 21}" font-family="monospace" font-size="14.5" fill="#111" xml:space="preserve">${esc(l)}</text>`,
    )
    .join("");
  const height = 752 + lines.length * 21;
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" width="920" height="${height}" viewBox="0 0 920 ${height}">` +
    `<rect width="920" height="${height}" fill="#ffffff"/>` +
    `<g transform="translate(40,30) scale(1.5)">${inner}</g>` +
    `<line x1="60" y1="682" x2="860" y2="682" stroke="#111" stroke-width="1"/>${text}</svg>`
  );
}

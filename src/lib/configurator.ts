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
  type Bleed,
  type Shutoff,
} from "../data/catalog";

export interface ConfigState {
  height: Height;
  ports: number;
  material: Material;
  qdc: Qdc;
  feed: Feed;
  whips: Whips;
  /** Air bleed valve port at the top end of each header. */
  bleed: Bleed;
  /** Shutoff (isolation) ball valve at the top of each header. */
  shutoff: Shutoff;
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
  bleed: "no",
  shutoff: "no",
  test: "HYDHE",
  qty: 1,
};

export function partCode(s: ConfigState): string {
  return (
    `RVT-${s.height}-${s.ports}P-${s.material}-${s.qdc}-${s.feed}` +
    (s.whips === "yes" ? "-WHIP" : "") +
    (s.bleed === "yes" ? "-BV" : "") +
    (s.shutoff === "yes" ? "-SV" : "") +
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

export function topValves(s: ConfigState): string {
  const v = [s.bleed === "yes" ? "Air bleed" : "", s.shutoff === "yes" ? "Shutoff ball valve" : ""].filter(Boolean);
  return v.length ? v.join(" + ") : "None";
}

export function specLines(s: ConfigState): Array<[string, string]> {
  return [
    ["Rack / header", `${s.height} · ${HEIGHT_MM[s.height].toLocaleString("en-US")} mm`],
    ["Ports", `${s.ports} per header · ${s.ports * 2} total`],
    ["Material", `${s.material} SS, passivated`],
    ["Disconnects", QDC_LABEL[s.qdc]],
    ["Feed", (s.feed === "TOP" ? "Top" : "Bottom") + (s.whips === "yes" ? " · hose whips" : "")],
    ["Top valves", topValves(s)],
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
  /** Sheet background. */
  paper: string;
  /** Object lines and lettering. */
  ink: string;
  /** Dimension, extension, leader and hatch lines. */
  thin: string;
}

/** The drawing is always a paper sheet, on screen and in the download. */
export const SCREEN_COLORS: DrawingColors = { paper: "#f6f5f1", ink: "#121212", thin: "#3a3a3a" };
export const PRINT_COLORS: DrawingColors = { paper: "#ffffff", ink: "#000000", thin: "#2a2a2a" };

export const SHEET_W = 1100;
export const SHEET_H = 712;
/** viewBox for drawingSvg(). */
export const DRAWING_VIEWBOX = `0 0 ${SHEET_W} ${SHEET_H}`;

const FONT = "Barlow,Arial Narrow,Arial,sans-serif";
const IN = 25.4;
/** Port pitch: 1U (44.45 mm), matching rack-unit spacing on catalog manifolds. */
export const PORT_PITCH_MM = 44.45;
/** Unported length at each end (mm). TBC: placeholder, same as the CAD configurator. */
export const END_ZONE_MM = 150;

/** 1U pitch when the ports fit the header; otherwise equal spacing within the ported length. */
export function portPitchMM(s: ConfigState): number {
  const usable = HEIGHT_MM[s.height] - 2 * END_ZONE_MM;
  return (s.ports - 1) * PORT_PITCH_MM <= usable ? PORT_PITCH_MM : usable / (s.ports - 1);
}
/** Header tube: 1.5 in square. */
export const TUBE_MM = 38.1;
/** Recommended header wall: 0.120 in (11 ga, 3.05 mm). See README "Header wall". */
export const WALL_MM = 3.05;
export const WALL_IN = "0.120";

const f1 = (n: number) => n.toFixed(1);
const f2 = (n: number) => n.toFixed(2);
function esc(t: string): string {
  return t.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

/** Small SVG pen for engineering line work. */
class Pen {
  o = "";
  constructor(private c: DrawingColors) {}
  line(x1: number, y1: number, x2: number, y2: number, w = 0.6, col = this.c.thin) {
    this.o += `<line x1="${f1(x1)}" y1="${f1(y1)}" x2="${f1(x2)}" y2="${f1(y2)}" stroke="${col}" stroke-width="${w}"/>`;
  }
  obj(x1: number, y1: number, x2: number, y2: number, w = 1.5) {
    this.line(x1, y1, x2, y2, w, this.c.ink);
  }
  rect(x: number, y: number, w: number, h: number, sw = 1.5, fill = "none", col = this.c.ink) {
    this.o += `<rect x="${f1(x)}" y="${f1(y)}" width="${f1(w)}" height="${f1(h)}" fill="${fill}" stroke="${col}" stroke-width="${sw}"/>`;
  }
  path(d: string, sw = 0.6, fill = "none", col = this.c.thin) {
    this.o += `<path d="${d}" fill="${fill}" stroke="${col}" stroke-width="${sw}" stroke-linejoin="round"/>`;
  }
  text(x: number, y: number, s: string, size = 11, anchor = "start", extra = "") {
    this.o += `<text x="${f1(x)}" y="${f1(y)}" fill="${this.c.ink}" font-family="${FONT}" font-size="${size}" text-anchor="${anchor}" letter-spacing=".04em"${extra}>${esc(s)}</text>`;
  }
  /** Filled arrowhead with its tip at (x2,y2). */
  arrow(x1: number, y1: number, x2: number, y2: number) {
    const a = Math.atan2(y2 - y1, x2 - x1);
    const L = 8;
    const W = 2;
    const bx = x2 - L * Math.cos(a);
    const by = y2 - L * Math.sin(a);
    const px = -Math.sin(a) * W;
    const py = Math.cos(a) * W;
    this.o += `<path d="M${f2(x2)} ${f2(y2)}L${f2(bx + px)} ${f2(by + py)}L${f2(bx - px)} ${f2(by - py)}Z" fill="${this.c.thin}"/>`;
  }
  /** Horizontal dimension between x1 and x2 at height y, with extension lines from yFrom. */
  hdim(x1: number, x2: number, y: number, yFrom: number, label: string) {
    const dir = y > yFrom ? 1 : -1;
    this.line(x1, yFrom + 3 * dir, x1, y + 4 * dir, 0.45);
    this.line(x2, yFrom + 3 * dir, x2, y + 4 * dir, 0.45);
    this.line(x1, y, x2, y, 0.5);
    this.arrow(x2, y, x1, y);
    this.arrow(x1, y, x2, y);
    this.text((x1 + x2) / 2, y - 4, label, 11, "middle");
  }
  /** Ball valve in a horizontal line: body, ball, stem and lever. Spans x..x+26 around centre y. */
  valve(x: number, y: number) {
    this.path(`M${x} ${y - 9}L${x + 13} ${y}L${x} ${y + 9}Z M${x + 26} ${y - 9}L${x + 13} ${y}L${x + 26} ${y + 9}Z`, 1.3, "none", this.c.ink);
    this.o += `<circle cx="${x + 13}" cy="${y}" r="3.2" fill="${this.c.ink}"/>`;
    this.obj(x + 13, y - 3, x + 13, y - 16, 1.2);
    this.obj(x + 13, y - 16, x + 34, y - 20, 2);
  }
  /** Item balloon with a leader to (tx,ty). */
  balloon(cx: number, cy: number, n: number, tx: number, ty: number) {
    const a = Math.atan2(ty - cy, tx - cx);
    this.line(cx + 10 * Math.cos(a), cy + 10 * Math.sin(a), tx, ty, 0.5);
    this.o += `<circle cx="${f1(tx)}" cy="${f1(ty)}" r="1.6" fill="${this.c.thin}"/>`;
    this.o += `<circle cx="${f1(cx)}" cy="${f1(cy)}" r="10" fill="${this.c.paper}" stroke="${this.c.ink}" stroke-width="0.8"/>`;
    this.text(cx, cy + 4, String(n), 11, "middle");
  }
  /** Fillet-weld symbol: leader from (tx,ty) to a reference line starting at (rx,ry). */
  weld(tx: number, ty: number, rx: number, ry: number, note: string, all = false) {
    this.line(tx, ty, rx, ry, 0.5);
    this.arrow(rx, ry, tx, ty);
    this.line(rx, ry, rx + 70, ry, 0.6);
    // fillet triangle on the arrow side (below the reference line)
    this.path(`M${rx + 26} ${ry}L${rx + 26} ${ry + 10}L${rx + 36} ${ry}`, 0.8, "none", this.c.ink);
    if (all) this.o += `<circle cx="${rx}" cy="${ry}" r="4" fill="none" stroke="${this.c.ink}" stroke-width="0.8"/>`;
    this.text(rx + 74, ry + 4, note, 10);
  }
  /** Zig-zag break line, vertical, from y1 to y2 at x. */
  brk(x: number, y1: number, y2: number) {
    const m = (y1 + y2) / 2;
    this.path(`M${x} ${y1 - 8}L${x} ${m - 9}L${x - 6} ${m - 3}L${x + 6} ${m + 3}L${x} ${m + 9}L${x} ${y2 + 8}`, 0.7, "none", this.c.ink);
  }
  hatch(x: number, y: number, w: number, h: number, gap = 4) {
    const id = `h${Math.round(x)}${Math.round(y)}`;
    this.o += `<clipPath id="${id}"><rect x="${f1(x)}" y="${f1(y)}" width="${f1(w)}" height="${f1(h)}"/></clipPath><g clip-path="url(#${id})">`;
    for (let k = -h; k < w; k += gap) this.line(x + k, y + h, x + k + h, y, 0.4);
    this.o += "</g>";
  }
}

/**
 * Header fabrication drawing, laid out like a real print: B-size sheet with
 * zone border, front view with break lines, section A-A through a port,
 * fillet-weld callouts, item balloons, parts list, notes, revision block and
 * title block. One header shown; the return header is the mirror.
 * Hose whips are excluded (separate drawing). Values marked * are TBC.
 */
export function drawingSvg(s: ConfigState, c: DrawingColors = SCREEN_COLORS): string {
  const p = new Pen(c);
  const lenMM = HEIGHT_MM[s.height];
  const portWord = s.qdc === "ORB" ? "SAE ORB PORT, PLUGGED" : `WELD-ON PORT FOR ${QDC_LABEL[s.qdc].toUpperCase()}`;
  const feedEnd = s.feed === "TOP" ? "TOP" : "BOTTOM";

  // sheet + border + zones
  p.rect(0, 0, SHEET_W, SHEET_H, 0, c.paper, c.paper);
  p.rect(12, 12, SHEET_W - 24, SHEET_H - 24, 0.8);
  p.rect(28, 28, SHEET_W - 56, SHEET_H - 56, 1.6);
  const zx = (SHEET_W - 56) / 6;
  const zy = (SHEET_H - 56) / 4;
  for (let i = 0; i < 6; i++) {
    const x = 28 + zx * (i + 0.5);
    p.text(x, 24, String(6 - i), 9, "middle");
    p.text(x, SHEET_H - 16, String(6 - i), 9, "middle");
    if (i) {
      p.line(28 + zx * i, 12, 28 + zx * i, 28, 0.6);
      p.line(28 + zx * i, SHEET_H - 28, 28 + zx * i, SHEET_H - 12, 0.6);
    }
  }
  for (let j = 0; j < 4; j++) {
    const y = 28 + zy * (j + 0.5) + 3;
    p.text(20, y, "DCBA"[j], 9, "middle");
    p.text(SHEET_W - 20, y, "DCBA"[j], 9, "middle");
    if (j) {
      p.line(12, 28 + zy * j, 28, 28 + zy * j, 0.6);
      p.line(SHEET_W - 28, 28 + zy * j, SHEET_W - 12, 28 + zy * j, 0.6);
    }
  }

  // ---------- FRONT VIEW ----------
  const T = 34; // tube height on sheet (38.1 mm)
  const ty = 250; // tube top
  const tb = ty + T;
  const topLeft = s.feed === "TOP";
  const svLeft = s.shutoff === "yes" && topLeft;
  const x0 = svLeft ? 136 : 96; // left end (feed end)
  const x1 = 776; // right end
  const capW = 6;
  const pitch = 56;
  const firstX = x0 + capW + 58;
  const bx1 = 430; // break
  const bx2 = 452;
  const leftPorts: number[] = [];
  for (let x = firstX; x < bx1 - 30; x += pitch) leftPorts.push(x);
  const rightPorts = [x1 - capW - 58 - pitch, x1 - capW - 58];
  const ports = s.ports <= leftPorts.length + rightPorts.length ? leftPorts.slice(0, Math.max(1, s.ports - 2)) : leftPorts;

  // tube body (outer + inner wall shown dashed? no: solid thin hidden-free; wall shown in section only)
  for (const [a, b] of [
    [x0, bx1],
    [bx2, x1],
  ] as const) {
    p.obj(a, ty, b, ty);
    p.obj(a, tb, b, tb);
  }
  p.brk(bx1, ty, tb);
  p.brk(bx2, ty, tb);
  // end caps (plate) with fillet welds
  for (const [x, dir] of [
    [x0, -1],
    [x1, 1],
  ] as const) {
    p.rect(dir < 0 ? x - capW : x, ty - 3, capW, T + 6, 1.4);
    p.obj(x, ty, x, tb, 1.4);
    p.path(`M${x} ${ty}L${x + 5 * -dir} ${ty}L${x} ${ty - 3}Z`, 0.5, c.ink, c.ink);
    p.path(`M${x} ${tb}L${x + 5 * -dir} ${tb}L${x} ${tb + 3}Z`, 0.5, c.ink, c.ink);
  }
  // feed connection on left end cap (CDU side)
  const fy = ty + T / 2;
  const cx0 = svLeft ? x0 - capW - 34 : x0 - capW; // outer face of whatever sits on the end cap
  if (svLeft) {
    p.obj(x0 - capW, fy - 5, x0 - capW - 4, fy - 5, 1.2);
    p.obj(x0 - capW, fy + 5, x0 - capW - 4, fy + 5, 1.2);
    p.valve(x0 - capW - 30, fy);
    p.obj(cx0, fy - 5, cx0 + 4, fy - 5, 1.2);
    p.obj(cx0, fy + 5, cx0 + 4, fy + 5, 1.2);
  }
  p.rect(cx0 - 30, fy - 11, 30, 22, 1.4);
  p.obj(cx0 - 30, fy - 6, cx0 - 44, fy - 6, 1.2);
  p.obj(cx0 - 30, fy + 6, cx0 - 44, fy + 6, 1.2);
  p.obj(cx0 - 44, fy - 6, cx0 - 44, fy + 6, 1.2);
  p.path(`M${x0 - capW} ${fy - 11}L${x0 - capW + 4} ${fy - 11}L${x0 - capW} ${fy - 14}Z`, 0.5, c.ink, c.ink);
  p.path(`M${x0 - capW} ${fy + 11}L${x0 - capW + 4} ${fy + 11}L${x0 - capW} ${fy + 14}Z`, 0.5, c.ink, c.ink);
  p.text(84, tb + 28, `${feedEnd} END`, 10, "middle");
  p.text(x1 + 6, tb + 96, `${feedEnd === "TOP" ? "BOTTOM" : "TOP"} END`, 10, "middle");
  p.text(84, tb + 40, "CDU CONNECTION", 10, "middle");

  // port fittings: boss welded into penetration, threaded bore shown by thread lines
  const fitW = 18;
  const fitH = 26;
  const drawFitting = (x: number) => {
    p.rect(x - fitW / 2, ty - fitH, fitW, fitH, 1.4);
    p.line(x - 5, ty - fitH, x - 5, ty - fitH + 12, 0.5);
    p.line(x + 5, ty - fitH, x + 5, ty - fitH + 12, 0.5);
    p.obj(x - fitW / 2 - 2, ty - fitH + 3, x + fitW / 2 + 2, ty - fitH + 3, 1);
    // fillet welds at the tube face
    p.path(`M${x - fitW / 2} ${ty}L${x - fitW / 2 - 5} ${ty}L${x - fitW / 2} ${ty - 5}Z`, 0.5, c.ink, c.ink);
    p.path(`M${x + fitW / 2} ${ty}L${x + fitW / 2 + 5} ${ty}L${x + fitW / 2} ${ty - 5}Z`, 0.5, c.ink, c.ink);
    // centre mark
    p.line(x, ty - fitH - 8, x, ty - fitH - 2, 0.4);
    p.line(x, tb + 2, x, tb + 8, 0.4);
  };
  ports.forEach(drawFitting);
  rightPorts.forEach(drawFitting);

  // top-end options
  let item = 5;
  const extraBom: Array<[string, string, string, string]> = [];
  if (s.bleed === "yes") {
    const bx = topLeft ? x0 + capW + 26 : x1 - capW - 24;
    p.rect(bx - 5, ty - 10, 10, 10, 1.2);
    p.rect(bx - 7, ty - 18, 14, 8, 1.2);
    p.rect(bx - 3, ty - 23, 6, 5, 1);
    p.path(`M${bx - 5} ${ty}L${bx - 9} ${ty}L${bx - 5} ${ty - 4}Z M${bx + 5} ${ty}L${bx + 9} ${ty}L${bx + 5} ${ty - 4}Z`, 0.5, c.ink, c.ink);
    p.balloon(bx + (topLeft ? -30 : 30), ty - 64, item, bx, ty - 22);
    extraBom.push([String(item++), "1", "AIR BLEED VALVE, MANUAL, 1/4 NPT*", "SS / PER MFR"]);
  }
  if (s.shutoff === "yes") {
    if (!topLeft) {
      p.obj(x1 + capW, fy - 5, x1 + capW + 4, fy - 5, 1.2);
      p.obj(x1 + capW, fy + 5, x1 + capW + 4, fy + 5, 1.2);
      p.valve(x1 + capW + 4, fy);
      p.rect(x1 + capW + 30, fy - 6, 8, 12, 1.2);
      p.balloon(x1 + capW + 66, fy + 22, item, x1 + capW + 22, fy + 6);
    } else {
      p.balloon(x0 - capW + 8, fy + 46, item, x0 - capW - 17, fy + 8);
    }
    extraBom.push([String(item++), "1", "BALL VALVE, SHUTOFF, FULL PORT*", "SS / PER MFR"]);
  }

  // cutting plane A-A through first port
  const ax = ports[0];
  p.line(ax, ty - fitH - 40, ax, ty - fitH - 22, 2.2, c.ink);
  p.line(ax, tb + 22, ax, tb + 40, 2.2, c.ink);
  p.line(ax, ty - fitH - 40, ax + 16, ty - fitH - 40, 0.8);
  p.arrow(ax, ty - fitH - 40, ax + 18, ty - fitH - 40);
  p.line(ax, tb + 40, ax + 16, tb + 40, 0.8);
  p.arrow(ax, tb + 40, ax + 18, tb + 40);
  p.text(ax + 26, ty - fitH - 36, "A", 13, "middle", ' font-weight="600"');
  p.text(ax + 26, tb + 44, "A", 13, "middle", ' font-weight="600"');

  // dimensions
  p.hdim(x0, x1, tb + 74, tb, `${lenMM.toLocaleString("en-US")} [${f2(lenMM / IN)}]  ${s.height}`);
  const p2 = ports[1] ?? rightPorts[0];
  const pitchMM = portPitchMM(s);
  const pitchLabel =
    pitchMM === PORT_PITCH_MM
      ? `${s.ports - 1}X ${PORT_PITCH_MM} [${f2(PORT_PITCH_MM / IN)}] = 1U`
      : `${s.ports - 1}X ${f1(pitchMM)} [${f2(pitchMM / IN)}] EQ SP*`;
  p.hdim(ports[0], p2, ty - fitH - 58, ty - fitH, pitchLabel);
  p.text((x0 + x1) / 2, tb + 112, `FRONT VIEW — ${s.ports} PORTS, ${s.ports - ports.length - rightPorts.length} NOT SHOWN AT BREAK`, 11, "middle", ' font-weight="600"');

  // weld callouts
  const wx = rightPorts[0];
  p.weld(wx - fitW / 2 - 2, ty - 2, wx - 130, ty - 62, `${s.ports}X TYP, ALL AROUND`, true);
  p.weld(x1 + 3, tb + 2, x1 + 30, tb + 34, "2X END CAP, ALL AROUND", true);

  // balloons
  p.balloon(bx1 - 50, tb + 40, 1, bx1 - 50, tb);
  p.balloon(x1 + 58, ty - 34, 2, x1 + capW / 2, ty - 2);
  p.balloon(ports[ports.length - 1] + 46, ty - fitH - 30, 3, ports[ports.length - 1] + fitW / 2, ty - fitH + 8);
  p.balloon(cx0 - 6, fy - 62, 4, cx0 - 16, fy - 11);

  // ---------- SECTION A-A ----------
  const sx = 880;
  const sy = 150;
  const S = 104; // 38.1 mm at ~2.7x the front view: SCALE 2:1 nominal
  const wall = 8; // *TBC
  p.text(sx + S / 2, sy - 56, "SECTION A-A", 12, "middle", ' font-weight="600"');
  p.text(sx + S / 2, sy - 43, "SCALE 2:1", 10, "middle");
  // tube wall ring (hatched)
  p.hatch(sx, sy + 18, S, wall);
  p.hatch(sx, sy + 18 + S - wall, S, wall);
  p.hatch(sx, sy + 18, wall, S);
  p.hatch(sx + S - wall, sy + 18, wall, S);
  p.rect(sx, sy + 18, S, S, 1.6);
  p.rect(sx + wall, sy + 18 + wall, S - 2 * wall, S - 2 * wall, 1.2);
  // penetration + fitting through top wall
  const fx = sx + S / 2;
  const fw = 44;
  const fh = 52;
  const ftop = sy + 18 - fh + 10;
  p.rect(fx - fw / 2, ftop, fw, fh, 1.6, c.paper);
  p.hatch(fx - fw / 2, ftop, 12, fh);
  p.hatch(fx + fw / 2 - 12, ftop, 12, fh);
  p.rect(fx - fw / 2, ftop, fw, fh, 1.6);
  p.obj(fx - fw / 2 + 12, ftop, fx - fw / 2 + 12, ftop + fh, 1);
  p.obj(fx + fw / 2 - 12, ftop, fx + fw / 2 - 12, ftop + fh, 1);
  for (let k = 0; k < 6; k++) {
    const yy = ftop + 4 + k * 4;
    p.line(fx - fw / 2 + 12, yy, fx - fw / 2 + 15, yy + 2, 0.5);
    p.line(fx + fw / 2 - 12, yy, fx + fw / 2 - 15, yy + 2, 0.5);
  }
  // fillet welds at tube face
  p.path(`M${fx - fw / 2} ${sy + 18}L${fx - fw / 2 - 10} ${sy + 18}L${fx - fw / 2} ${sy + 8}Z`, 0.6, c.ink, c.ink);
  p.path(`M${fx + fw / 2} ${sy + 18}L${fx + fw / 2 + 10} ${sy + 18}L${fx + fw / 2} ${sy + 8}Z`, 0.6, c.ink, c.ink);
  // section dims
  p.hdim(sx, sx + S, sy + 18 + S + 30, sy + 18 + S, `□${TUBE_MM} [1.50]`);
  p.line(sx + S - wall / 2, sy + 18 + S / 2, sx + S + 34, sy + 18 + S / 2 + 30, 0.5);
  p.arrow(sx + S + 34, sy + 18 + S / 2 + 30, sx + S - wall / 2, sy + 18 + S / 2);
  p.text(sx + S + 10, sy + 18 + S / 2 + 44, `t = ${WALL_MM} [${WALL_IN}]`, 10);
  p.text(fx + fw / 2 + 8, ftop - 4, "PORT, ITEM 3", 10);

  // ---------- PARTS LIST ----------
  const bomX = 640;
  const cols = [0, 34, 70, 300];
  const bom: Array<[string, string, string, string]> = [
    ...extraBom.reverse(),
    ["4", "1", `INLET/OUTLET FITTING, ${feedEnd} END*`, `${s.material} SS`],
    ["3", String(s.ports), portWord, s.qdc === "ORB" ? `${s.material} SS` : "PER QDC MFR"],
    ["2", "2", "END CAP, PLATE*", `${s.material} SS`],
    ["1", "1", `TUBE, SQ ${TUBE_MM} [1.50] X ${WALL_MM} [${WALL_IN}] WALL, L ${lenMM}`, `${s.material} SS`],
    ["ITEM", "QTY", "DESCRIPTION", "MATERIAL"],
  ];
  const rh = 15;
  const bomY = 545 - rh * bom.length;
  p.rect(bomX, bomY, 430, rh * bom.length, 1.2);
  bom.forEach((r, i) => {
    const y = bomY + rh * i;
    if (i) p.line(bomX, y, bomX + 430, y, 0.6);
    r.forEach((t, k) => p.text(bomX + cols[k] + 5, y + 11, t, 9.5, "start", i === bom.length - 1 ? ' font-weight="600"' : ""));
  });
  for (const cx of cols.slice(1)) p.line(bomX + cx, bomY, bomX + cx, bomY + rh * bom.length, 0.6);

  // ---------- NOTES ----------
  const notes = [
    "NOTES:",
    `1. MATERIAL: ${s.material} STAINLESS. MTRs / EN 10204 3.1 ON REQUEST.`,
    "2. WELDS PER RIVIT WPS. PENETRATIONS DEBURRED BEFORE WELDING.",
    "3. PASSIVATE PER ASTM A967 AFTER WELDING. FLUSH, CAP AND SEAL.",
    "4. SEAL SURFACES Ra 1.6 µm MAX.",
    `5. TEST: ${TEST_LABEL[s.test].toUpperCase()}. HYDRO 1.5X DESIGN PRESSURE.`,
    "6. QTY 2 PER SET: SUPPLY AS SHOWN, RETURN MIRROR IMAGE.",
    s.whips === "yes" ? "7. HOSE WHIPS ON SEPARATE DRAWING." : "7. DIMS IN MM [IN]. * = TO BE CONFIRMED.",
    ...(s.whips === "yes" ? ["8. DIMS IN MM [IN]. * = TO BE CONFIRMED."] : []),
  ];
  notes.forEach((n, i) => p.text(48, 492 + i * 15, n, 10, "start", i === 0 ? ' font-weight="600"' : ""));

  // ---------- PORT LAYOUT (whole set, for quoting) ----------
  const ox = 120;
  const ow = 440;
  const oy = 428;
  p.text(48, oy - 6, `PORT LAYOUT, SET OF 2: ${s.ports * 2} PORTS TOTAL`, 11, "start", ' font-weight="600"');
  const pitchPx = (portPitchMM(s) / lenMM) * ow;
  const span = pitchPx * (s.ports - 1);
  const start = ox + (ow - span) / 2;
  const rowsO: Array<[string, number]> = [
    ["SUPPLY", oy + 12],
    ["RETURN", oy + 34],
  ];
  for (const [label, y] of rowsO) {
    p.text(48, y + 4, label, 9.5);
    p.rect(ox, y - 3, ow, 6, 0.9);
    for (let i = 0; i < s.ports; i++) {
      const x = start + pitchPx * i;
      p.obj(x, y - 3, x, y - 7, 0.9);
      p.o += `<circle cx="${f1(x)}" cy="${f1(y - 9)}" r="1.7" fill="none" stroke="${c.ink}" stroke-width="0.8"/>`;
    }
    const topX = topLeft ? ox : ox + ow;
    if (s.bleed === "yes") p.path(`M${topX - 3} ${y - 3}L${topX} ${y - 10}L${topX + 3} ${y - 3}Z`, 0.6, c.ink, c.ink);
    if (s.shutoff === "yes") p.rect(topLeft ? ox - 9 : ox + ow + 1, y - 4, 8, 8, 0.9);
    p.text(ox + ow + 16, y + 4, `${s.ports} PORTS`, 9.5);
  }

  // ---------- REVISION BLOCK ----------
  const rvX = 760;
  p.rect(rvX, 28, SHEET_W - 28 - rvX, 40, 1);
  p.line(rvX, 42, SHEET_W - 28, 42, 0.6);
  for (const cx of [36, 230]) p.line(rvX + cx, 28, rvX + cx, 68, 0.6);
  p.text(rvX + 18, 39, "REV", 9, "middle", ' font-weight="600"');
  p.text(rvX + 40, 39, "DESCRIPTION", 9, "start", ' font-weight="600"');
  p.text(rvX + 236, 39, "DATE", 9, "start", ' font-weight="600"');
  p.text(rvX + 18, 59, "A", 10, "middle");
  p.text(rvX + 40, 59, "PRELIMINARY, FOR QUOTE", 10);
  p.text(rvX + 236, 59, "—", 10);

  // ---------- TITLE BLOCK ----------
  const tx = 640;
  const tyb = 560;
  const tw = SHEET_W - 28 - tx;
  const th = SHEET_H - 28 - tyb;
  p.rect(tx, tyb, tw, th, 1.6);
  p.line(tx, tyb + 36, tx + tw, tyb + 36, 0.8);
  p.line(tx, tyb + 72, tx + tw, tyb + 72, 0.8);
  p.line(tx, tyb + 100, tx + tw, tyb + 100, 0.8);
  p.line(tx + 150, tyb, tx + 150, tyb + 36, 0.8);
  p.text(tx + 12, tyb + 26, "RIVIT", 22, "start", ' font-weight="700" letter-spacing=".18em"');
  p.text(tx + 160, tyb + 15, "NEW BRAUNFELS, TEXAS", 9);
  p.text(tx + 160, tyb + 29, "UNLESS NOTED: DIMS MM [IN]", 9);
  p.text(tx + 8, tyb + 48, "TITLE", 8);
  p.text(tx + 8, tyb + 65, `HEADER, COOLANT MANIFOLD, ${s.height}, ${s.ports} PORT`, 13, "start", ' font-weight="600"');
  const cells: Array<[string, string, number]> = [
    ["DWG NO.", partCode(s), 0],
    ["REV", "A", 300],
    ["SCALE", "NTS", 350],
  ];
  for (const [k, v, cx] of cells) {
    if (cx) p.line(tx + cx, tyb + 72, tx + cx, tyb + 100, 0.8);
    p.text(tx + cx + 8, tyb + 82, k, 8);
    p.text(tx + cx + 8, tyb + 96, v, cx ? 11 : 10.5, "start", ' font-weight="600"');
  }
  const meta: Array<[string, string, number]> = [
    ["DRAWN", "CONFIGURATOR", 0],
    ["CHECKED", "—", 110],
    ["SET QTY", String(s.qty), 200],
    ["SHEET", "1 OF 1", 300],
  ];
  for (const [k, v, cx] of meta) {
    if (cx) p.line(tx + cx, tyb + 100, tx + cx, tyb + th, 0.8);
    p.text(tx + cx + 8, tyb + 110, k, 8);
    p.text(tx + cx + 8, tyb + 120, v, 10);
  }
  // third-angle projection symbol
  const px = 560;
  const py = 650;
  p.o += `<g stroke="${c.ink}" stroke-width="0.9" fill="none"><path d="M${px} ${py - 8}L${px + 22} ${py - 13}L${px + 22} ${py + 13}L${px} ${py + 8}Z"/><circle cx="${px + 44}" cy="${py}" r="13"/><circle cx="${px + 44}" cy="${py}" r="6"/></g>`;
  p.text(px + 22, py + 30, "THIRD ANGLE", 8, "middle");

  return p.o;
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
    "Top valves:       " + topValves(s) + (s.bleed === "yes" || s.shutoff === "yes" ? " (each header; priced on quote)" : ""),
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


/** Standalone printable SVG: the drawing sheet, with the packet text below it. */
export function drawingSheet(s: ConfigState, r: Requester = {}): string {
  const inner = drawingSvg(s, PRINT_COLORS);
  const lines = packetText(s, r).split("\n");
  const text = lines
    .map(
      (l, i) =>
        `<text x="60" y="${SHEET_H + 50 + i * 21}" font-family="monospace" font-size="14.5" fill="#111" xml:space="preserve">${esc(l)}</text>`,
    )
    .join("");
  const height = SHEET_H + 80 + lines.length * 21;
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" width="${SHEET_W}" height="${height}" viewBox="0 0 ${SHEET_W} ${height}">` +
    `<rect width="${SHEET_W}" height="${height}" fill="#ffffff"/>${inner}${text}</svg>`
  );
}

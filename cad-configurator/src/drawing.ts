/**
 * Approval drawing generator: ANSI B (17 x 11 in) sheet, third-angle
 * projection, drawn in sheet millimetres. Pure string output so it can be
 * shown on screen, downloaded as SVG, printed to PDF, or rendered on a
 * server later without changes.
 *
 * Style: black line work on white, ISO-ish line weights, no colour fills,
 * no dashed lines.
 */
import type { Dim, ManifoldModel } from "./model";

export interface Approval {
  decision: "" | "APPROVED" | "APPROVED AS NOTED" | "REVISE & RESUBMIT";
  name: string;
  company: string;
  signature: string;
  date: string;
  notes: string;
}

export const EMPTY_APPROVAL: Approval = { decision: "", name: "", company: "", signature: "", date: "", notes: "" };

const W = 431.8;
const H = 279.4;
const FONT = "'Helvetica Neue', Arial, sans-serif";
const THICK = 0.45;
const MED = 0.3;
const THIN = 0.15;

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const f = (n: number) => (Math.round(n * 1000) / 1000).toString();
const fmt = (n: number) => (Number.isInteger(n) ? n.toString() : n.toFixed(2).replace(/0$/, ""));
const dimText = (dm: Dim, prefix = "") => `${prefix}${fmt(dm.value)}${dm.src === "TBC" ? "*" : ""}`;

class Svg {
  out: string[] = [];
  line(x1: number, y1: number, x2: number, y2: number, w = MED) {
    this.out.push(`<line x1="${f(x1)}" y1="${f(y1)}" x2="${f(x2)}" y2="${f(y2)}" stroke-width="${w}"/>`);
  }
  rect(x: number, y: number, w: number, h: number, sw = MED, fill = "none") {
    this.out.push(
      `<rect x="${f(x)}" y="${f(y)}" width="${f(w)}" height="${f(h)}" stroke-width="${sw}" fill="${fill}"/>`,
    );
  }
  circle(cx: number, cy: number, r: number, sw = MED) {
    this.out.push(`<circle cx="${f(cx)}" cy="${f(cy)}" r="${f(r)}" stroke-width="${sw}" fill="none"/>`);
  }
  path(d: string, sw = MED, fill = "none") {
    this.out.push(`<path d="${d}" stroke-width="${sw}" fill="${fill}"/>`);
  }
  text(
    x: number,
    y: number,
    s: string,
    size = 2.2,
    anchor: "start" | "middle" | "end" = "start",
    weight = 400,
    extra = "",
  ) {
    this.out.push(
      `<text x="${f(x)}" y="${f(y)}" font-size="${size}" text-anchor="${anchor}" font-weight="${weight}" ${extra}>${esc(s)}</text>`,
    );
  }
  arrow(x: number, y: number, dx: number, dy: number) {
    // Filled arrowhead with its tip at (x, y), pointing along (dx, dy).
    const len = 2.4;
    const wid = 0.8;
    const n = Math.hypot(dx, dy) || 1;
    const ux = dx / n;
    const uy = dy / n;
    const bx = x - ux * len;
    const by = y - uy * len;
    this.out.push(
      `<path d="M${f(x)},${f(y)} L${f(bx - uy * wid)},${f(by + ux * wid)} L${f(bx + uy * wid)},${f(by - ux * wid)} Z" fill="#111" stroke="none"/>`,
    );
  }
  /** Horizontal dimension between x1 and x2, extension lines from yFrom down/up to yDim. */
  dimH(x1: number, x2: number, yFrom1: number, yFrom2: number, yDim: number, label: string) {
    const gap = 1;
    const over = 1.5;
    const s1 = Math.sign(yDim - yFrom1) || 1;
    const s2 = Math.sign(yDim - yFrom2) || 1;
    this.line(x1, yFrom1 + s1 * gap, x1, yDim + s1 * over, THIN);
    this.line(x2, yFrom2 + s2 * gap, x2, yDim + s2 * over, THIN);
    this.line(x1, yDim, x2, yDim, THIN);
    this.arrow(x1, yDim, -1, 0);
    this.arrow(x2, yDim, 1, 0);
    this.text((x1 + x2) / 2, yDim - 0.9, label, 2.2, "middle");
  }
  dimV(y1: number, y2: number, xFrom1: number, xFrom2: number, xDim: number, label: string) {
    const gap = 1;
    const over = 1.5;
    const s1 = Math.sign(xDim - xFrom1) || 1;
    const s2 = Math.sign(xDim - xFrom2) || 1;
    this.line(xFrom1 + s1 * gap, y1, xDim + s1 * over, y1, THIN);
    this.line(xFrom2 + s2 * gap, y2, xDim + s2 * over, y2, THIN);
    this.line(xDim, y1, xDim, y2, THIN);
    this.arrow(xDim, y1, 0, -1);
    this.arrow(xDim, y2, 0, 1);
    const cy = (y1 + y2) / 2;
    this.text(xDim - 0.9, cy, label, 2.2, "middle", 400, `transform="rotate(-90 ${f(xDim - 0.9)} ${f(cy)})"`);
  }
  /** Leader with arrow at (x1,y1), shoulder, and text. */
  leader(x1: number, y1: number, x2: number, y2: number, label: string, right = true) {
    this.line(x1, y1, x2, y2, THIN);
    const sx = x2 + (right ? 4 : -4);
    this.line(x2, y2, sx, y2, THIN);
    this.arrow(x1, y1, x1 - x2, y1 - y2);
    this.text(sx + (right ? 0.8 : -0.8), y2 + 0.8, label, 2.1, right ? "start" : "end");
  }
  centerMark(cx: number, cy: number, r: number) {
    this.line(cx - r, cy, cx + r, cy, THIN);
    this.line(cx, cy - r, cx, cy + r, THIN);
  }
  toString() {
    return this.out.join("\n");
  }
}

function pickScale(totalMm: number, avail: number): number {
  for (const d of [5, 8, 10, 15]) if (totalMm / d <= avail) return d;
  return 20;
}

export function renderDrawing(m: ManifoldModel, approval: Approval = EMPTY_APPROVAL, dateStr = today()): string {
  const g = new Svg();
  const L = m.length.value;
  const T = m.tube.size.value;
  const feedLen = m.inlet.stubLen.value + m.inlet.valveLen.value + m.inlet.barbLen.value;
  const feedTop = m.inlet.end === "TOP";
  const div = pickScale(L + feedLen + 60, 360);
  const s = 1 / div;

  /* ---------- sheet border + zones ---------- */
  g.rect(5, 5, W - 10, H - 10, THICK);
  g.rect(10, 10, W - 20, H - 20, MED);
  const cols = 8;
  const rows = 4;
  for (let i = 0; i <= cols; i++) {
    const x = 10 + ((W - 20) / cols) * i;
    if (i > 0 && i < cols) {
      g.line(x, 5, x, 10, THIN);
      g.line(x, H - 10, x, H - 5, THIN);
    }
    if (i < cols) {
      const cx = x + (W - 20) / cols / 2;
      g.text(cx, 8.6, String(cols - i), 2.2, "middle");
      g.text(cx, H - 6.4, String(cols - i), 2.2, "middle");
    }
  }
  for (let j = 0; j <= rows; j++) {
    const y = 10 + ((H - 20) / rows) * j;
    if (j > 0 && j < rows) {
      g.line(5, y, 10, y, THIN);
      g.line(W - 10, y, W - 5, y, THIN);
    }
    if (j < rows) {
      const cy = y + (H - 20) / rows / 2 + 0.8;
      const letter = "DCBA"[j];
      g.text(7.5, cy, letter, 2.2, "middle");
      g.text(W - 7.5, cy, letter, 2.2, "middle");
    }
  }

  /* ---------- placement ---------- */
  // Drawn extent along the header axis, feed assembly included.
  const extentMm = L + feedLen + (m.whips ? 0 : 0) + 30;
  const extent = extentMm * s;
  const viewLeft = 20 + (390 - extent) / 2 + (feedTop ? 0 : feedLen * s);
  const X = (yModel: number) => viewLeft + yModel * s; // header axis -> sheet x
  const xD = X(0);
  const xEnd = X(L);
  const t = T * s;
  const qLen = m.qdc.length * s;

  /* ---------- TOP VIEW (looking down on the header, front face up) ---------- */
  const rearY = 80;
  const frontY = rearY - t;
  g.rect(xD, frontY, xEnd - xD, t, THICK);
  // End-cap weld lines.
  g.line(X(6), frontY, X(6), rearY, THIN);
  g.line(X(L - 6), frontY, X(L - 6), rearY, THIN);
  const hexW = (m.qdc.hexAF / Math.sqrt(3)) * 2 * s;
  const bodyW = m.qdc.bodyDia * s;
  for (const p of m.ports.positions) {
    const cx = X(p);
    const hexH = m.qdc.hexLen * s;
    g.rect(cx - hexW / 2, frontY - hexH, hexW, hexH, THIN);
    if (!m.qdc.plug) g.rect(cx - bodyW / 2, frontY - qLen, bodyW, qLen - hexH, THIN);
    if (m.whips) {
      const top = frontY - qLen;
      const w = m.whips.od.value * s;
      g.line(cx - w / 2, top, cx - w / 2, top - 6, THIN);
      g.line(cx + w / 2, top, cx + w / 2, top - 6, THIN);
      g.path(`M${f(cx - w / 2)},${f(top - 6)} q${f(w / 4)},-0.8 ${f(w / 2)},0 t${f(w / 2)},0`, THIN);
    }
  }
  // Mounting buttons on rear face.
  const bw = m.brackets.width.value * s;
  const bh = m.brackets.height.value * s * 0.6;
  for (const b of m.brackets.positions) g.rect(X(b) - bw / 2, rearY, bw, bh, THIN);
  // Feed assembly (stub, valve, barb) drawn along the axis.
  const drawFeed = (yC: number, h: number) => {
    const dir = feedTop ? 1 : -1;
    const x0 = feedTop ? xEnd : xD;
    const stub = m.inlet.stubLen.value * s;
    const valve = m.inlet.valveLen.value * s;
    const barb = m.inlet.barbLen.value * s;
    const od = m.inlet.od.value * s;
    const xs = (a: number, b: number) => [x0 + dir * a, x0 + dir * b].sort((p, q) => p - q);
    let [a, b] = xs(0, stub);
    g.rect(a, yC - od / 2, b - a, od, MED);
    [a, b] = xs(stub, stub + valve);
    const vh = 60 * s;
    g.rect(a, yC - vh / 2, b - a, vh, MED);
    g.line(a + 16 * s, yC - vh / 2, a + 16 * s, yC + vh / 2, THIN);
    g.line(b - 16 * s, yC - vh / 2, b - 16 * s, yC + vh / 2, THIN);
    [a, b] = xs(stub + valve, stub + valve + barb);
    const bh2 = 30 * s;
    g.rect(a, yC - bh2 / 2, b - a, bh2, MED);
    // Hose break line.
    const xe = feedTop ? b : a;
    g.path(
      `M${f(xe)},${f(yC - bh2 / 2 - 1)} q${f(dir * 1.2)},${f(bh2 / 4 + 0.5)} 0,${f(bh2 / 2 + 1)} t0,${f(bh2 / 2 + 1)}`,
      THIN,
    );
    return h;
  };
  drawFeed(frontY + t / 2, t);
  // Valve handle in top view (points toward the front).
  {
    const dir = feedTop ? 1 : -1;
    const x0 = (feedTop ? xEnd : xD) + dir * (m.inlet.stubLen.value + m.inlet.valveLen.value / 2) * s;
    const vTop = frontY + t / 2 - 30 * s;
    g.rect(x0 - 3 * s, vTop - 20 * s, 6 * s, 20 * s, THIN);
    g.rect(x0 - 7 * s, vTop - 20 * s - 60 * s, 14 * s, 60 * s, THIN);
  }
  // Air bleeder / drain on the non-feed end (axial).
  {
    const x0 = feedTop ? xD : xEnd;
    const fit = feedTop ? m.drain : m.vent;
    const dir = feedTop ? -1 : 1;
    const len = fit.bossLen.value * s;
    const r = (fit.bossDia.value / 2) * s;
    const xa = Math.min(x0, x0 + dir * len);
    g.rect(xa, frontY + t / 2 - r, len, 2 * r, MED);
  }

  g.text(xD, rearY + 9.5, "TOP VIEW  (SUPPLY AND RETURN HEADERS IDENTICAL)", 2.4, "start", 700);
  // Top-view dimensions.
  const xR = xEnd + (feedTop ? feedLen * s + 6 : 14);
  g.dimV(frontY, rearY, xEnd, xEnd, xR, dimText(m.tube.size));
  g.dimV(frontY - qLen, frontY, X(m.ports.positions.at(-1)!), xEnd, xR + 8, `(${fmt(m.qdc.length)})`);
  {
    const dir = feedTop ? 1 : -1;
    const x0 = feedTop ? xEnd : xD;
    const x1 = x0 + dir * feedLen * s;
    g.dimH(Math.min(x0, x1), Math.max(x0, x1), frontY, frontY, frontY - 12, `(${fmt(feedLen)})`);
  }
  g.leader(
    X(m.ports.positions[1]) + bodyW / 2,
    frontY - qLen * 0.6,
    X(m.ports.positions[Math.min(4, m.ports.count - 1)]),
    frontY - qLen - 9,
    m.qdc.plug
      ? `${m.ports.count * 2}X ORB PLUG, ${m.ports.thread}`
      : `${m.ports.count * 2}X ${m.qdc.label.toUpperCase()} SOCKET (ENVELOPE)`,
  );
  {
    const b = m.brackets.positions[1];
    g.leader(X(b) + bw / 2, rearY + bh, X(b) + 18, rearY + bh + 4.5, `${m.brackets.positions.length * 2}X MOUNTING BUTTON`);
  }

  /* ---------- FRONT VIEW (looking at the ports) ---------- */
  const yS = 110;
  const gapS = m.headerGap.value * s;
  const yR = yS + gapS;
  for (const [yc, name] of [
    [yS, "SUPPLY"],
    [yR, "RETURN"],
  ] as const) {
    g.rect(xD, yc - t / 2, xEnd - xD, t, THICK);
    g.line(X(6), yc - t / 2, X(6), yc + t / 2, THIN);
    g.line(X(L - 6), yc - t / 2, X(L - 6), yc + t / 2, THIN);
    for (const p of m.ports.positions) {
      g.circle(X(p), yc, (m.qdc.plug ? m.qdc.hexAF / 2 : m.qdc.bodyDia / 2) * s, THIN);
      g.circle(X(p), yc, (m.ports.spotfaceDia.value / 2) * s, MED);
    }
    drawFeed(yc, t);
    const x0 = feedTop ? xD : xEnd;
    const fit = feedTop ? m.drain : m.vent;
    const dir = feedTop ? -1 : 1;
    const len = fit.bossLen.value * s;
    const r = (fit.bossDia.value / 2) * s;
    g.rect(Math.min(x0, x0 + dir * len), yc - r, len, 2 * r, MED);
    const lx = feedTop ? xD - len - 3 : xEnd + len + 3;
    g.text(lx, yc + 0.8, name, 2.2, feedTop ? "end" : "start", 700);
  }
  // Cutting plane A-A between two mid-length ports, viewed toward datum D.
  {
    const k = Math.max(1, Math.floor(m.ports.count / 4));
    const xc = X((m.ports.positions[k - 1] + m.ports.positions[k]) / 2);
    const yTop = yS - t / 2 - 5;
    const yBot = yR + t / 2 + 3.5;
    g.line(xc, yTop, xc, yTop + 3.5, 0.6);
    g.line(xc, yBot - 1.5, xc, yBot + 2, 0.6);
    g.line(xc, yTop, xc - 4, yTop, THIN);
    g.line(xc, yBot + 2, xc - 4, yBot + 2, THIN);
    g.arrow(xc - 4, yTop, -1, 0);
    g.arrow(xc - 4, yBot + 2, -1, 0);
    g.text(xc - 6.5, yTop + 0.9, "A", 2.6, "middle", 700);
    g.text(xc - 6.5, yBot + 2.9, "A", 2.6, "middle", 700);
  }
  // Datum D flag on the bottom end face.
  {
    const yb = yS - t / 2 - 7;
    g.line(xD, yS - t / 2 - 1, xD, yb + 2.5, THIN);
    g.rect(xD - 2.2, yb - 2.2, 4.4, 4.4, THIN);
    g.text(xD, yb + 0.8, "D", 2.4, "middle", 700);
  }
  // Front-view dimensions.
  const p0 = m.ports.positions[0];
  const pN = m.ports.positions.at(-1)!;
  const yDim1 = yR + t / 2 + 8;
  const yDim2 = yDim1 + 9;
  g.dimH(xD, X(p0), yR, yR, yDim1, dimText(m.ports.first));
  g.dimH(
    X(p0),
    X(pN),
    yR,
    yR,
    yDim1,
    `${m.ports.count - 1}X ${dimText(m.ports.pitch)} = ${fmt(Math.round((pN - p0) * 100) / 100)}`,
  );
  g.dimH(xD, xEnd, yR + t / 2, yR + t / 2, yDim2, `${fmt(L)}`);
  g.dimV(yS, yR, xD, xD, xD - (feedTop ? 8 : feedLen * s + 14), dimText(m.headerGap));
  g.leader(
    X(m.ports.positions[2]) + (m.ports.spotfaceDia.value / 2) * s * 0.7,
    yS - (m.ports.spotfaceDia.value / 2) * s * 0.7,
    X(m.ports.positions[Math.min(6, m.ports.count - 1)]),
    yS - t / 2 - 8,
    `${m.ports.count * 2}X ${m.ports.thread} ORB, SPOTFACE Ø${fmt(m.ports.spotfaceDia.value)}`,
  );
  {
    const dir = feedTop ? 1 : -1;
    const xv = (feedTop ? xEnd : xD) + dir * (m.inlet.stubLen.value + m.inlet.valveLen.value / 2) * s;
    g.leader(xv, yR + (30 * s), xv + dir * 6, yR + t / 2 + 6, `2X ${m.inlet.label}`, feedTop);
  }
  g.text(xD, yDim2 + 7, `FRONT VIEW   SCALE 1:${div}`, 2.4, "start", 700);

  /* ---------- SECTION A-A (end view) ---------- */
  {
    const sd = 2;
    const ss = 1 / sd;
    const cx0 = 22 + ((m.headerGap.value + T) * ss) / 2 - (m.headerGap.value * ss) / 2 + 6;
    const rearSec = 238;
    const tt = T * ss;
    const wall = m.tube.wall.value * ss;
    for (const i of [0, 1]) {
      const cx = cx0 + i * m.headerGap.value * ss;
      const x = cx - tt / 2;
      const y = rearSec - tt;
      g.rect(x, y, tt, tt, THICK);
      g.rect(x + wall, y + wall, tt - 2 * wall, tt - 2 * wall, MED);
      // Section hatch on the wall (45°, solid thin lines).
      const step = 1.2;
      for (let k = -tt; k < tt * 2; k += step) {
        segClipHatch(g, x, y, tt, wall, k);
      }
      // Coupling profile.
      const hw = (m.qdc.hexAF / Math.sqrt(3)) * ss;
      const hl = m.qdc.hexLen * ss;
      g.rect(cx - hw, y - hl, 2 * hw, hl, MED);
      if (!m.qdc.plug) {
        const bwS = (m.qdc.bodyDia / 2) * ss;
        g.rect(cx - bwS, y - m.qdc.length * ss, 2 * bwS, m.qdc.length * ss - hl, MED);
      }
      // Button.
      const br = (m.brackets.width.value / 2) * ss;
      g.rect(cx - 2.5 * ss, rearSec, 5 * ss, 8 * ss, THIN);
      g.rect(cx - br, rearSec + 8 * ss, 2 * br, 4 * ss, THIN);
      g.centerMark(cx, y + tt / 2, tt / 2 + 2);
    }
    const yTop = rearSec - tt - m.qdc.length * ss;
    const xLeft = cx0 - tt / 2;
    const xRight = cx0 + m.headerGap.value * ss + tt / 2;
    g.dimH(xLeft, xLeft + tt, rearSec, rearSec, rearSec + 12, `${dimText(m.tube.size)} SQ`);
    g.dimH(cx0, cx0 + m.headerGap.value * ss, rearSec - tt / 2, rearSec - tt / 2, yTop - 5, dimText(m.headerGap));
    g.dimV(yTop, rearSec, xRight, xRight, xRight + 7, `(${fmt(T + m.qdc.length)})`);
    g.leader(xLeft + tt - wall / 2, rearSec - tt * 0.3, xLeft + tt + 8, rearSec + 6, `WALL ${dimText(m.tube.wall)}`);
    g.text(xLeft, rearSec + 22, `SECTION A-A   SCALE 1:${sd}`, 2.4, "start", 700);
  }

  /* ---------- NOTES ---------- */
  {
    const x = 128;
    let y = 172;
    g.text(x, y, "NOTES:", 2.4, "start", 700);
    y += 4.4;
    m.notes.forEach((n, i) => {
      g.text(x, y, `${i + 1}.  ${n}`, 2.0);
      y += 3.9;
    });
  }

  /* ---------- REVISION BLOCK ---------- */
  {
    const x = 271.8;
    const y = 10;
    const w = W - 10 - x;
    g.rect(x, y, w, 15, MED);
    g.text(x + w / 2, y + 3.6, "REVISIONS", 2.2, "middle", 700);
    g.line(x, y + 5, x + w, y + 5, THIN);
    g.line(x, y + 9.5, x + w, y + 9.5, THIN);
    const c = [0, 12, 102, 130, w];
    for (const cx of c.slice(1, -1)) g.line(x + cx, y + 5, x + cx, y + 15, THIN);
    ["REV", "DESCRIPTION", "DATE", "BY"].forEach((h, i) => g.text(x + (c[i] + c[i + 1]) / 2, y + 8.4, h, 1.9, "middle", 700));
    ["A", "ISSUED FOR CUSTOMER APPROVAL", dateStr, "CFG"].forEach((v, i) =>
      g.text(x + (c[i] + c[i + 1]) / 2, y + 13.2, v, 1.9, "middle"),
    );
  }

  /* ---------- BOM ---------- */
  {
    const x = 271.8;
    const w = W - 10 - x;
    const rh = 4.6;
    const rowsN = m.bom.length + 1;
    const yBottom = 214;
    const y = yBottom - rh * rowsN - 5;
    g.text(x + w / 2, y + 3.6, "BILL OF MATERIALS (PER SET)", 2.2, "middle", 700);
    g.rect(x, y, w, yBottom - y, MED);
    g.line(x, y + 5, x + w, y + 5, THIN);
    const c = [0, 8, 38, 118, 138, w];
    const hy = y + 5;
    for (let i = 0; i <= rowsN; i++) g.line(x, hy + i * rh, x + w, hy + i * rh, THIN);
    for (const cx of c.slice(1, -1)) g.line(x + cx, hy, x + cx, yBottom, THIN);
    ["ITEM", "PART NO.", "DESCRIPTION", "MATERIAL", "QTY"].forEach((h, i) =>
      g.text(x + (c[i] + c[i + 1]) / 2, hy + 3.3, h, 1.8, "middle", 700),
    );
    m.bom.forEach((r, i) => {
      const ry = hy + (i + 1) * rh + 3.3;
      g.text(x + (c[0] + c[1]) / 2, ry, String(r.item), 1.7, "middle");
      g.text(x + c[1] + 1, ry, r.partNo, 1.6);
      g.text(x + c[2] + 1, ry, r.description, 1.6, "start", 400, `textLength="${Math.min(78, r.description.length * 1.02)}" lengthAdjust="spacingAndGlyphs"`);
      g.text(x + (c[3] + c[4]) / 2, ry, r.material, 1.6, "middle");
      g.text(x + (c[4] + c[5]) / 2, ry, String(r.qty), 1.7, "middle");
    });
  }

  /* ---------- CUSTOMER APPROVAL ---------- */
  {
    const x = 125;
    const y = 214;
    const w = 271.8 - x;
    const h = H - 10 - y;
    g.rect(x, y, w, h, MED);
    g.line(x, y + 5, x + w, y + 5, THIN);
    g.text(x + 2, y + 3.6, "CUSTOMER APPROVAL", 2.2, "start", 700);
    g.text(x + w - 2, y + 3.6, "SIGN AND RETURN TO RELEASE FOR FABRICATION", 1.7, "end");
    const opts: Approval["decision"][] = ["APPROVED", "APPROVED AS NOTED", "REVISE & RESUBMIT"];
    opts.forEach((o, i) => {
      const bx = x + 3 + i * 47;
      const by = y + 8;
      g.rect(bx, by, 3.2, 3.2, MED);
      if (approval.decision === o) {
        g.line(bx + 0.5, by + 1.7, bx + 1.4, by + 2.7, 0.45);
        g.line(bx + 1.4, by + 2.7, bx + 2.8, by + 0.4, 0.45);
      }
      g.text(bx + 4.6, by + 2.6, o, 2.0);
    });
    const fields: Array<[string, string, number, number]> = [
      ["NAME", approval.name, 0, 18],
      ["COMPANY", approval.company, 1, 18],
      ["SIGNATURE", approval.signature, 0, 30],
      ["DATE", approval.date, 1, 30],
    ];
    for (const [label, val, col, dy] of fields) {
      const fx = x + 3 + col * (w / 2);
      const fy = y + dy;
      g.text(fx, fy, label, 1.7, "start", 700);
      g.line(fx, fy + 6, fx + w / 2 - 7, fy + 6, THIN);
      if (val) {
        const sig = label === "SIGNATURE";
        g.text(
          fx + 1,
          fy + 5,
          sig ? val : val.toUpperCase(),
          sig ? 4.2 : 2.3,
          "start",
          400,
          sig ? `font-family="'Snell Roundhand','Segoe Script','Brush Script MT',cursive" font-style="italic"` : "",
        );
      }
    }
    g.text(x + 3, y + h - 3, "COMMENTS:", 1.7, "start", 700);
    if (approval.notes) g.text(x + 20, y + h - 3, approval.notes.toUpperCase().slice(0, 90), 1.8);
  }

  /* ---------- TITLE BLOCK ---------- */
  {
    const x = 271.8;
    const y = 214;
    const w = W - 10 - x;
    const h = H - 10 - y;
    g.rect(x, y, w, h, THICK);
    // Row 1: brand.
    g.line(x, y + 13, x + w, y + 13, MED);
    g.text(x + 3, y + 9.6, "RIVIT", 8, "start", 800, `letter-spacing="1.2"`);
    g.text(x + w - 3, y + 5.6, "CUSTOM STAINLESS COOLANT MANIFOLDS", 1.8, "end");
    g.text(x + w - 3, y + 9.4, "NEW BRAUNFELS, TEXAS", 1.8, "end");
    // Row 2: title.
    g.line(x, y + 25, x + w, y + 25, MED);
    g.text(x + 2, y + 16, "TITLE", 1.5, "start", 700);
    g.text(x + 2, y + 20, m.title, 2.6, "start", 700);
    g.text(x + 2, y + 23.6, `${m.state.material} SS · ${m.qdc.label.toUpperCase()} · ${m.state.feed === "TOP" ? "TOP" : "BOTTOM"} FEED`, 1.8);
    // Row 3: drawing number + rev.
    g.line(x, y + 35, x + w, y + 35, MED);
    g.line(x + w - 18, y + 25, x + w - 18, y + 35, MED);
    g.text(x + 2, y + 28, "DWG NO.", 1.5, "start", 700);
    g.text(x + 2, y + 33, m.partNo, 2.6, "start", 700);
    g.text(x + w - 16, y + 28, "REV", 1.5, "start", 700);
    g.text(x + w - 9, y + 33.4, "A", 4, "middle", 700);
    // Row 4: size / scale / qty / sheet.
    g.line(x, y + 44, x + w, y + 44, MED);
    const r4 = [0, 22, 52, 90, w];
    for (const cx of r4.slice(1, -1)) g.line(x + cx, y + 35, x + cx, y + 44, THIN);
    const r4v: Array<[string, string]> = [
      ["SIZE", "B"],
      ["SCALE", `1:${div}`],
      ["QTY (SETS)", String(m.state.qty)],
      ["SHEET", "1 OF 1"],
    ];
    r4v.forEach(([k, v], i) => {
      g.text(x + r4[i] + 2, y + 38, k, 1.5, "start", 700);
      g.text(x + r4[i] + 2, y + 42.4, v, 2.3);
    });
    // Row 5: drawn / units / projection.
    const r5 = [0, 52, 90, w];
    for (const cx of r5.slice(1, -1)) g.line(x + cx, y + 44, x + cx, y + h, THIN);
    g.text(x + 2, y + 47, "DRAWN", 1.5, "start", 700);
    g.text(x + 2, y + 51.6, `RIVIT CONFIGURATOR  ${dateStr}`, 1.8);
    g.text(x + 54, y + 47, "UNITS", 1.5, "start", 700);
    g.text(x + 54, y + 51.6, "MM", 2.3);
    g.text(x + 92, y + 47, "THIRD ANGLE PROJECTION", 1.5, "start", 700);
    thirdAngle(g, x + 108, y + 50.6);
  }

  /* ---------- top-left status ---------- */
  g.text(14, 15.5, "CONFIGURATOR PROTOTYPE · NOT FOR FABRICATION UNTIL CHECKED BY RIVIT ENGINEERING", 2.0, "start", 700);
  m.warnings.forEach((wn, i) => g.text(14, 19.5 + i * 3.6, `NOTE: ${wn.toUpperCase()}`, 1.8));

  return (
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}mm" height="${H}mm" ` +
    `font-family="${FONT}" stroke="#111" fill="#111" stroke-linecap="square">` +
    `<rect x="0" y="0" width="${W}" height="${H}" fill="#fff" stroke="none"/>` +
    `<g fill="none">${""}</g>` +
    `<g>${g.toString().replace(/<text /g, '<text stroke="none" ')}</g></svg>`
  );
}

/** Hatch line clipped to the wall band of a square tube (outer minus inner). */
function segClipHatch(g: Svg, x: number, y: number, size: number, wall: number, k: number) {
  // Line: from (x + k, y + size) going up-right at 45°.
  const pts: Array<[number, number]> = [];
  for (let tt = 0; tt <= size * 1.5; tt += 0.05) {
    const px = x + k + tt;
    const py = y + size - tt;
    const inOuter = px >= x && px <= x + size && py >= y && py <= y + size;
    const inInner = px > x + wall && px < x + size - wall && py > y + wall && py < y + size - wall;
    pts.push(inOuter && !inInner ? [px, py] : [NaN, NaN]);
  }
  let start: [number, number] | null = null;
  let prev: [number, number] | null = null;
  for (const p of pts) {
    if (!Number.isNaN(p[0])) {
      if (!start) start = p;
      prev = p;
    } else if (start && prev) {
      g.line(start[0], start[1], prev[0], prev[1], 0.1);
      start = prev = null;
    }
  }
  if (start && prev) g.line(start[0], start[1], prev[0], prev[1], 0.1);
}

function thirdAngle(g: Svg, cx: number, cy: number) {
  // Truncated cone (side) + concentric circles (end), third-angle arrangement.
  g.path(`M${f(cx - 9)},${f(cy - 2.2)} L${f(cx - 3)},${f(cy - 3.4)} L${f(cx - 3)},${f(cy + 3.4)} L${f(cx - 9)},${f(cy + 2.2)} Z`, MED);
  g.line(cx - 10, cy, cx - 2, cy, THIN);
  g.circle(cx + 4, cy, 3.4, MED);
  g.circle(cx + 4, cy, 2.2, MED);
}

function today(): string {
  return new Date().toISOString().slice(0, 10);
}

/**
 * Parametric manifold model: turns the site's configurator state into a
 * dimensioned geometry description. Both the 3D viewer and the approval
 * drawing read from this one object, so they can never disagree.
 *
 * Geometry basis: OCP Open Rack V3 blind-mate manifold design reference
 * (2D drawings, 2024-03-25; spec rev 1.0), OWFa 1.0. Values taken from that
 * reference are tagged `src: "OCP"`. Everything else is a RIVIT placeholder
 * (`src: "TBC"`) until RIVIT engineering confirms it, and the drawing marks
 * those dimensions with an asterisk.
 */
import { HEIGHT_MM, QDC_LABEL, TEST_LABEL } from "../../data/catalog";
import { partCode, type ConfigState } from "../configurator";

export type Source = "OCP" | "VENDOR" | "CATALOG" | "TBC";

export interface Dim {
  value: number;
  src: Source;
}

const d = (value: number, src: Source): Dim => ({ value, src });

/**
 * Port pitch: one EIA rack unit. Real in-rack manifolds put one port pair per
 * U; Vertiv's published 36/42/48-port lengths (1719/1986/2252 mm) step by
 * exactly 44.4 mm per port.
 */
export const RU = 44.45;

export interface QdcEnvelope {
  /** Body diameter, mm. */
  bodyDia: number;
  /** Protrusion from the tube front face, mm (includes hex). */
  length: number;
  hexAF: number;
  hexLen: number;
  label: string;
  /** true when the part is a capped ORB plug, not a coupling. */
  plug: boolean;
}

export interface BomRow {
  item: number;
  partNo: string;
  description: string;
  material: string;
  qty: number;
}

export interface ManifoldModel {
  state: ConfigState;
  partNo: string;
  title: string;
  /** Header (tube) length, datum D to far end. */
  length: Dim;
  tube: { size: Dim; wall: Dim };
  /** Centre-to-centre spacing of supply and return headers. */
  headerGap: Dim;
  ports: {
    count: number;
    /** Port centres measured from datum D (feed-end face). */
    positions: number[];
    pitch: Dim;
    first: Dim;
    spotfaceDia: Dim;
    thread: string;
  };
  qdc: QdcEnvelope;
  /** Feed end: 1" stub, isolation ball valve, hose barb (as on Vertiv / nVent units). */
  inlet: { end: "BOT" | "TOP"; od: Dim; stubLen: Dim; valveLen: Dim; barbLen: Dim; label: string };
  /** Air bleeder at the high end, drain valve at the low end of each header. */
  vent: { label: string; bossDia: Dim; bossLen: Dim };
  drain: { label: string; bossDia: Dim; bossLen: Dim };
  endCap: { thickness: Dim };
  /** PDU-style button hangers on the rear face (nVent / CoolIT "installs like a PDU"). */
  brackets: { positions: number[]; width: Dim; height: Dim; thickness: Dim };
  whips: { length: Dim; od: Dim } | null;
  bom: BomRow[];
  notes: string[];
  warnings: string[];
}

/**
 * QDC envelopes. These are generic cylinders sized to keep clearance honest,
 * NOT vendor geometry. Replace with vendor STEP once downloaded.
 */
const QDC_ENVELOPE: Record<ConfigState["qdc"], Omit<QdcEnvelope, "label">> = {
  UQD: { bodyDia: 26, length: 48, hexAF: 27, hexLen: 10, plug: false },
  STB: { bodyDia: 26, length: 50, hexAF: 27, hexLen: 10, plug: false },
  CPC: { bodyDia: 30, length: 54, hexAF: 30, hexLen: 10, plug: false },
  UQDB: { bodyDia: 28, length: 40, hexAF: 30, hexLen: 8, plug: false },
  ORB: { bodyDia: 0, length: 9, hexAF: 22, hexLen: 9, plug: true },
};

const END_ZONE = 150; // TBC: clearance from each end before the first port

export function buildModel(s: ConfigState): ManifoldModel {
  const warnings: string[] = [];
  const L = HEIGHT_MM[s.height];
  const zone = L - 2 * END_ZONE;
  let pitch = RU;
  if ((s.ports - 1) * RU > zone) {
    pitch = Math.floor((zone / (s.ports - 1)) * 2) / 2;
    warnings.push(
      `${s.ports} ports do not fit at 1U (44.45 mm) pitch in a ${s.height} header; pitch tightened to ${pitch} mm. Check against server spacing.`,
    );
  }
  const span = (s.ports - 1) * pitch;
  const first = Math.round((END_ZONE + (zone - span) / 2) * 100) / 100;
  const positions = Array.from({ length: s.ports }, (_, i) => first + i * pitch);

  const qdc: QdcEnvelope = { ...QDC_ENVELOPE[s.qdc], label: QDC_LABEL[s.qdc] };

  // RIVIT standard: 1.5 in (38.1 mm) square tube, 0.120 in (3.05 mm) wall (Dec 16, 2026; pending first-article test).
  const tubeSize = d(38.1, "CATALOG");
  const bracketW = d(16, "TBC");
  const brackets = [END_ZONE / 2, L / 2, L - END_ZONE / 2].map((v) => Math.round(v));
  // Keep the middle bracket in the widest gap between ports near centre.
  const mid = L / 2;
  const nearest = positions.reduce((a, b) => (Math.abs(b - mid) < Math.abs(a - mid) ? b : a), positions[0]);
  brackets[1] = Math.round(nearest + pitch / 2);

  const mat = `${s.material} SS`;
  const portsTotal = s.ports * 2;
  const whips = s.whips === "yes" ? { length: d(600, "TBC"), od: d(19, "TBC") } : null;

  const bom: BomRow[] = [
    { item: 1, partNo: `RVT-HDR-${s.height}-S`, description: `HEADER TUBE, SUPPLY, 38.1 SQ x ${L}`, material: mat, qty: 1 },
    { item: 2, partNo: `RVT-HDR-${s.height}-R`, description: `HEADER TUBE, RETURN, 38.1 SQ x ${L}`, material: mat, qty: 1 },
    { item: 3, partNo: "RVT-CAP-381", description: "END CAP PLATE, 38.1 SQ x 6", material: mat, qty: 4 },
    { item: 4, partNo: "RVT-BOSS-0816", description: "PORT BOSS, 3/4-16 UNF-2B ORB", material: mat, qty: portsTotal },
    {
      item: 5,
      partNo: qdc.plug ? "RVT-PLUG-0816" : `RVT-QDC-${s.qdc}`,
      description: qdc.plug ? "ORB PLUG, 3/4-16, CAPPED" : `QUICK DISCONNECT SOCKET, ${qdc.label.toUpperCase()}`,
      material: qdc.plug ? mat : "PER VENDOR",
      qty: portsTotal,
    },
    { item: 6, partNo: "RVT-BV-100", description: 'ISOLATION BALL VALVE, 1" FULL PORT, w/ 1" HOSE BARB', material: mat, qty: 2 },
    { item: 7, partNo: "RVT-VENT-14", description: "AIR BLEEDER VALVE, 1/4", material: mat, qty: 2 },
    { item: 8, partNo: "RVT-DRN-14", description: "DRAIN VALVE, 1/4, CAPPED", material: mat, qty: 2 },
    { item: 9, partNo: "RVT-BTN-M6", description: "MOUNTING BUTTON, PDU STYLE, M6", material: mat, qty: 6 },
  ];
  if (whips) {
    bom.push({ item: 10, partNo: "RVT-WHIP-600", description: "HOSE WHIP, EPDM, 600 LG", material: "EPDM / SS", qty: portsTotal });
  }

  const notes = [
    "ALL DIMENSIONS IN MILLIMETRES. DIMENSIONS IN ( ) ARE REFERENCE.",
    `MATERIAL: ${s.material} STAINLESS STEEL. PASSIVATE AFTER WELDING.`,
    "PORTS 3/4-16 UNF-2B PER ISO 11926-1; MIN. 3 FULL THREADS.",
    "CLEAN, DEBURR, FREE OF METAL SHAVINGS BEFORE ASSEMBLY.",
    `TEST: ${TEST_LABEL[s.test].toUpperCase()}. TEST PRESSURE PER CUSTOMER SPEC.`,
    "QUICK DISCONNECTS SHOWN AS ENVELOPE ONLY; INTERFACE PER VENDOR DWG.",
    "GEOMETRY BASIS: OCP ORV3 MANIFOLD REFERENCE; 1U PORT PITCH.",
    "* DIMENSION PENDING RIVIT ENGINEERING REVIEW.",
  ];

  return {
    state: s,
    partNo: partCode(s),
    title: `RACK MANIFOLD ASSY, ${s.height}, ${s.ports} PORT`,
    length: d(L, "CATALOG"),
    tube: { size: tubeSize, wall: d(3.05, "TBC") },
    headerGap: d(120, "TBC"),
    ports: {
      count: s.ports,
      positions,
      pitch: d(pitch, pitch === RU ? "VENDOR" : "TBC"),
      first: d(first, "TBC"),
      spotfaceDia: d(30, "OCP"),
      thread: "3/4-16 UNF-2B",
    },
    qdc,
    inlet: { end: s.feed, od: d(33.4, "TBC"), stubLen: d(60, "TBC"), valveLen: d(95, "TBC"), barbLen: d(55, "TBC"), label: '1" BALL VALVE + HOSE BARB' },
    vent: { label: "1/4 AIR BLEEDER", bossDia: d(16, "TBC"), bossLen: d(22, "TBC") },
    drain: { label: "1/4 DRAIN VALVE", bossDia: d(16, "TBC"), bossLen: d(30, "TBC") },
    endCap: { thickness: d(6, "TBC") },
    brackets: { positions: brackets, width: bracketW, height: d(22, "TBC"), thickness: d(12, "TBC") },
    whips,
    bom,
    notes,
    warnings,
  };
}

/**
 * Home-page 3D hotspots: one feature line and one benefit line per part.
 * Only claims the rest of the site already makes; no prices, lead times or ratings.
 * `at` returns the anchor in assembly-root coordinates (Y up the header,
 * supply header at x = 0, return at x = headerGap, couplings face +Z).
 */
import type { ManifoldModel } from "../lib/three/model";

export interface Hotspot {
  name: string;
  feature: string;
  benefit: string;
  at: (m: ManifoldModel) => [number, number, number];
}

const mid = (m: ManifoldModel, f: number) => m.ports.positions[Math.round((m.ports.count - 1) * f)];

export const HOTSPOTS: Hotspot[] = [
  {
    name: "Header",
    feature: "1.5 in square 304L or 316L stainless, passivated.",
    benefit: "Flat faces for square-on ports and clean welds. One part, cut to your rack height.",
    at: (m) => [0, mid(m, 0.62) + m.ports.pitch.value / 2, m.tube.size.value / 2],
  },
  {
    name: "Welded ports",
    feature: "Port bosses TIG-welded to the header, one per rack unit.",
    benefit: "Every server lines up with a port. No threaded joints in the header wall.",
    at: (m) => [0, mid(m, 0.3), m.tube.size.value / 2 + 3],
  },
  {
    name: "Quick disconnects",
    feature: "Parker or Stäubli UQD, CPC, or blind-mate UQDB. Installed and torqued.",
    benefit: "Disconnects are the long-lead part. We stock them.",
    at: (m) => [m.headerGap.value, mid(m, 0.45), m.tube.size.value / 2 + m.qdc.length],
  },
  {
    name: "Isolation valve",
    feature: "Full-port ball valve and hose barb at the feed.",
    benefit: "Isolate the rack for service without draining the loop.",
    at: (m) => {
      const y = m.inlet.stubLen.value + m.inlet.valveLen.value / 2;
      return [0, m.inlet.end === "TOP" ? m.length.value + y : -y, 28];
    },
  },
  {
    name: "Air bleed",
    feature: "Bleed valve at the high end of each header.",
    benefit: "Purge air on fill. Optional shutoff on top.",
    at: (m) => [m.headerGap.value, m.inlet.end === "TOP" ? m.length.value - 30 : m.length.value + m.vent.bossLen.value * 0.7, 0],
  },
  {
    name: "Drain",
    feature: "Capped drain at the low end.",
    benefit: "Empty a header on the bench, not on the floor.",
    at: (m) => [m.headerGap.value + m.tube.size.value / 2 + m.drain.bossLen.value * 0.7, 30, 0],
  },
  {
    name: "Mounting",
    feature: "PDU-style mounting buttons on the back face.",
    benefit: "Hangs in the rack like a PDU. No custom brackets.",
    at: (m) => [m.headerGap.value, m.brackets.positions[2], -m.tube.size.value / 2 - 12],
  },
  {
    name: "Tested + marked",
    feature: "Hydro-tested every unit, helium on spec. Part number marked on the header.",
    benefit: "The test record ships with the serial number.",
    at: (m) => [0, m.ports.positions[m.ports.count - 1] + 70, m.tube.size.value / 2 + 1],
  },
];

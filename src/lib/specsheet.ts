/**
 * Spec-sheet content for a configured set: computed weights and volumes, a
 * materials table and wetted materials. Level of detail modelled on published
 * rack-manifold spec sheets (Dec 16, 2026, Travis); values are RIVIT's own.
 * Rows with `tbc: true` are placeholders pending RIVIT engineering.
 */
import { HEIGHT_MM, QDC_LABEL } from "../data/catalog";
import { TUBE_MM, WALL_IN, WALL_MM, type ConfigState } from "./configurator";

/** 304L / 316L density, kg/mm³ (7.93 / 8.0 g/cm³). */
const DENSITY: Record<ConfigState["material"], number> = { "304L": 7.93e-6, "316L": 8.0e-6 };
const END_CAP_MM = 6;

export interface MaterialRow {
  component: string;
  detail: string;
  material: string;
  tbc?: boolean;
}

export interface SpecSheet {
  /** Bare weldment per header (tube + 2 end caps), kg. */
  headerDryKg: number;
  /** Internal coolant volume per header, litres. */
  headerVolumeL: number;
  setDryKg: number;
  setFilledKg: number;
  setVolumeL: number;
  materials: MaterialRow[];
  wetted: string[];
  ratings: Array<[string, string, boolean?]>;
}

const r1 = (n: number) => Math.round(n * 10) / 10;

export function specSheet(s: ConfigState): SpecSheet {
  const L = HEIGHT_MM[s.height];
  const inner = TUBE_MM - 2 * WALL_MM;
  const steelArea = TUBE_MM ** 2 - inner ** 2;
  const rho = DENSITY[s.material];
  const tubeKg = steelArea * (L - 2 * END_CAP_MM) * rho;
  const capsKg = 2 * TUBE_MM ** 2 * END_CAP_MM * rho;
  const headerDryKg = tubeKg + capsKg;
  const headerVolumeL = (inner ** 2 * (L - 2 * END_CAP_MM)) / 1e6;
  const mat = `${s.material} stainless steel`;
  const qdc = s.qdc === "ORB" ? null : QDC_LABEL[s.qdc];

  const materials: MaterialRow[] = [
    { component: "Header tube", detail: `1.5 in sq × ${WALL_IN} in wall (□${TUBE_MM} × ${WALL_MM} mm) × ${L} mm`, material: mat },
    { component: "End cap", detail: `Plate, ${END_CAP_MM} mm, TIG welded all around`, material: mat, tbc: true },
    { component: "Port boss", detail: `Weld-on, 3/4-16 UNF-2B (ORB-8), ${s.ports} per header`, material: mat },
    qdc
      ? { component: "Quick disconnect", detail: `${qdc}, installed and torqued`, material: "Per manufacturer datasheet" }
      : { component: "Port plug", detail: "ORB-8 plug, capped", material: mat, tbc: true },
    { component: "O-ring, ORB port", detail: "Per port", material: "EPDM", tbc: true },
    { component: "Feed valve", detail: '1 in full-port ball valve with hose barb', material: "Stainless steel; EPDM / PTFE seals", tbc: true },
  ];
  if (s.bleed === "yes") materials.push({ component: "Air bleed valve", detail: "Top end, each header", material: "Stainless steel", tbc: true });
  if (s.shutoff === "yes") materials.push({ component: "Shutoff ball valve", detail: "Top end, each header", material: "Stainless steel; PTFE seats", tbc: true });
  if (s.whips === "yes") {
    materials.push(
      { component: "Hose whip", detail: `12 in, one per port (${s.ports * 2} per set)`, material: "EPDM", tbc: true },
      { component: "Hose clamp", detail: "Stepless ear, two per whip", material: "304 stainless steel", tbc: true },
    );
  }
  materials.push(
    { component: "Mounting button", detail: "PDU-style, rear face, 3 per header", material: mat, tbc: true },
    { component: "Finish", detail: "Passivated after welding (ASTM A967), flushed, capped", material: "—" },
  );

  const wetted = [mat, qdc ? `${qdc} wetted materials (per manufacturer)` : "ORB plugs: " + mat, "EPDM seals", "Ball valve seats (PTFE)"];
  if (s.whips === "yes") wetted.push("EPDM hose");

  const dry = headerDryKg * 2;
  const vol = headerVolumeL * 2;
  return {
    headerDryKg: r1(headerDryKg),
    headerVolumeL: r1(headerVolumeL),
    setDryKg: r1(dry),
    setFilledKg: r1(dry + vol),
    setVolumeL: r1(vol),
    materials,
    wetted,
    ratings: [
      ["Design pressure", "Rated on your quote · 50 psig OCP basis", true],
      ["Test", "Hydrostatic 1.5× design pressure, every unit"],
      ["Fluid temperature", "Up to 60 °C", true],
      ["Coolant", "Water or PG-25 with inhibitors", true],
    ],
  };
}

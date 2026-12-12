import { describe, expect, it } from "vitest";
import { DEFAULT_STATE } from "../../src/lib/configurator";
import { HEIGHT_MM } from "../../src/data/catalog";
import { RU, buildModel } from "./model";
import { renderDrawing } from "./drawing";

describe("buildModel", () => {
  it("places one port per U, inside the header, for the default config", () => {
    const m = buildModel(DEFAULT_STATE);
    expect(m.ports.positions).toHaveLength(DEFAULT_STATE.ports);
    expect(m.ports.pitch.value).toBe(RU);
    expect(m.ports.positions[0]).toBeGreaterThan(0);
    expect(m.ports.positions.at(-1)!).toBeLessThan(m.length.value);
    expect(m.warnings).toHaveLength(0);
  });

  it("tightens the pitch and warns when ports do not fit at 1U", () => {
    const m = buildModel({ ...DEFAULT_STATE, height: "42U", ports: 48 });
    expect(m.ports.pitch.value).toBeLessThan(RU);
    expect(m.ports.pitch.src).toBe("TBC");
    expect(m.ports.positions.at(-1)!).toBeLessThanOrEqual(HEIGHT_MM["42U"] - 150);
    expect(m.warnings[0]).toMatch(/pitch tightened/);
  });

  it("BOM quantities follow the configuration", () => {
    const m = buildModel({ ...DEFAULT_STATE, ports: 24, whips: "yes" });
    const qty = (pn: RegExp) => m.bom.find((r) => pn.test(r.partNo))!.qty;
    expect(qty(/QDC/)).toBe(48);
    expect(qty(/WHIP/)).toBe(48);
    expect(m.bom.some((r) => /PLUG/.test(r.partNo))).toBe(false);
  });

  it("uses capped ORB plugs when no disconnect is chosen", () => {
    const m = buildModel({ ...DEFAULT_STATE, qdc: "ORB" });
    expect(m.qdc.plug).toBe(true);
    expect(m.bom.some((r) => r.partNo === "RVT-PLUG-0816")).toBe(true);
  });
});

describe("renderDrawing", () => {
  it("carries part number, revision and sign-off into the sheet", () => {
    const m = buildModel(DEFAULT_STATE);
    const svg = renderDrawing(
      m,
      { decision: "APPROVED", name: "A. Person", company: "Co", signature: "A. Person", date: "2026-12-12", notes: "" },
      "2026-12-12",
    );
    expect(svg.startsWith("<svg")).toBe(true);
    expect(svg).toContain(m.partNo);
    expect(svg).toContain("ISSUED FOR CUSTOMER APPROVAL");
    expect(svg).toContain("A. PERSON");
    expect(svg).not.toMatch(/stroke-dasharray/);
  });
});

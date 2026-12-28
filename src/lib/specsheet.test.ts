import { describe, expect, it } from "vitest";
import { DEFAULT_STATE } from "./configurator";
import { specSheet } from "./specsheet";

describe("specSheet", () => {
  it("computes weldment weight and volume for the default 42U set", () => {
    const s = specSheet(DEFAULT_STATE);
    // □38.1 × 3.05 wall: steel area ≈ 428 mm², bore 32 × 32 mm.
    expect(s.headerDryKg).toBeGreaterThan(6);
    expect(s.headerDryKg).toBeLessThan(7);
    expect(s.headerVolumeL).toBeCloseTo(1.9, 1);
    expect(s.setFilledKg).toBeCloseTo(s.setDryKg + s.setVolumeL, 1);
  });
  it("adds rows for options", () => {
    const base = specSheet(DEFAULT_STATE).materials.length;
    const full = specSheet({ ...DEFAULT_STATE, bleed: "yes", shutoff: "yes", whips: "yes" }).materials;
    expect(full.length).toBe(base + 4);
    expect(full.some((r) => r.component === "Hose whip")).toBe(true);
  });
  it("uses plugs when no QDC is chosen", () => {
    expect(specSheet({ ...DEFAULT_STATE, qdc: "ORB" }).materials.some((r) => r.component === "Port plug")).toBe(true);
  });
});

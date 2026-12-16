import { describe, expect, it } from "vitest";
import {
  DEFAULT_STATE,
  clampQty,
  drawingSheet,
  drawingSvg,
  estimate,
  leadWindow,
  packetText,
  partCode,
  type ConfigState,
} from "./configurator";

const s = (over: Partial<ConfigState> = {}): ConfigState => ({ ...DEFAULT_STATE, ...over });

describe("partCode", () => {
  it("matches the prototype default", () => {
    expect(partCode(DEFAULT_STATE)).toBe("RVT-42U-36P-304L-UQD-BOT-HYDHE");
  });
  it("adds WHIP when hose whips are on", () => {
    expect(partCode(s({ whips: "yes", feed: "TOP", test: "FULL" }))).toBe(
      "RVT-42U-36P-304L-UQD-TOP-WHIP-FULL",
    );
  });
});

describe("estimate (same numbers as the v1 prototype)", () => {
  it("default config", () => {
    // 2450 + 36*34 + 36*92 + 780 = 7766
    const e = estimate(DEFAULT_STATE);
    expect(Math.round(e.perSet)).toBe(7766);
    expect(e.discount).toBe(0);
    expect(e.rows.map((r) => r.label)).toEqual([
      "Headers, cut & build",
      "Quick disconnects",
      "Testing & dossier",
    ]);
  });
  it("316L, 52U, whips, qty 10", () => {
    // base 2880 + fab 48*34=1632 + qdc 48*150=7200 + whips 48*78=3744 + test 1150 = 16606
    // *1.16 = 19262.96 ; *0.9 = 17336.664
    const e = estimate(s({ height: "52U", ports: 48, material: "316L", qdc: "CPC", whips: "yes", test: "FULL", qty: 10 }));
    expect(e.discount).toBe(0.1);
    expect(e.perSet).toBeCloseTo(17336.664, 3);
    expect(e.total).toBeCloseTo(173366.64, 2);
  });
});

describe("leadWindow", () => {
  it("standard config", () => expect(leadWindow(DEFAULT_STATE)).toEqual({ text: "2–4 weeks", standard: true }));
  it("few ports is built to order", () => expect(leadWindow(s({ ports: 24 })).standard).toBe(false));
  it("volume orders", () => expect(leadWindow(s({ qty: 20 })).text).toBe("4–6 weeks"));
});

describe("drawing + packet", () => {
  it("draws a fabrication sheet with break, section and title block", () => {
    const svg = drawingSvg(s({ ports: 48 }));
    expect(svg).toContain("SECTION A-A");
    expect(svg).toContain("47X 33.3 [1.31] EQ SP*"); // 48 ports do not fit a 42U header at 1U
    expect(drawingSvg(DEFAULT_STATE)).toContain("35X 44.45 [1.75] = 1U");
    expect(svg).toContain("NOT SHOWN AT BREAK");
    expect(svg).toContain("RVT-42U-48P-304L-UQD-BOT-HYDHE");
    expect(svg).toContain("□38.1 [1.50]");
  });
  it("is monochrome with no dashed or dotted lines", () => {
    expect(drawingSvg(DEFAULT_STATE)).not.toMatch(/accent|var\(--|#c4554b|dasharray/);
  });
  it("adds top valves to part number, drawing and parts list", () => {
    const st = s({ bleed: "yes", shutoff: "yes" });
    expect(partCode(st)).toBe("RVT-42U-36P-304L-UQD-BOT-BV-SV-HYDHE");
    const svg = drawingSvg(st);
    expect(svg).toContain("AIR BLEED VALVE");
    expect(svg).toContain("BALL VALVE, SHUTOFF");
    expect(drawingSvg(DEFAULT_STATE)).not.toContain("BALL VALVE");
  });
  it("shows the whole set's port count and the 0.120 in wall", () => {
    const svg = drawingSvg(s({ ports: 42 }));
    expect(svg).toContain("SET OF 2: 84 PORTS TOTAL");
    expect(svg).toContain("3.05 [0.120] WALL");
  });
  it("notes hose whips go on a separate drawing", () => {
    expect(drawingSvg(s({ whips: "yes" }))).toContain("HOSE WHIPS ON SEPARATE DRAWING");
  });
  it("packet includes requester and escapes in the sheet", () => {
    const r = { name: "A", company: "B & <C>", notes: "line1\nline2" };
    expect(packetText(DEFAULT_STATE, r)).toContain("A · B & <C>");
    expect(drawingSheet(DEFAULT_STATE, r)).toContain("B &amp; &lt;C&gt;");
  });
  it("clampQty", () => {
    expect(clampQty(0)).toBe(1);
    expect(clampQty(500)).toBe(200);
  });
});

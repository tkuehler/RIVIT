/**
 * Configurator options and PROTOTYPE estimate inputs.
 *
 * Every number here is carried over unchanged from the v1 prototype
 * (reference-site/rivet-site.html). Lines marked UNTRACED are not backed by
 * anything in website-handoff.md or research/ — they are placeholders until
 * Travis supplies the QDC price list, fab rates and test costs. The site must
 * keep labelling the result a "prototype estimate" until they are replaced.
 */

export const HEIGHTS = ["42U", "48U", "52U"] as const;
export type Height = (typeof HEIGHTS)[number];

export const MATERIALS = ["304L", "316L"] as const;
export type Material = (typeof MATERIALS)[number];

export const QDCS = ["UQD", "STB", "CPC", "UQDB", "ORB"] as const;
export type Qdc = (typeof QDCS)[number];

export const FEEDS = ["BOT", "TOP"] as const;
export type Feed = (typeof FEEDS)[number];

export const WHIPS = ["no", "yes"] as const;
export type Whips = (typeof WHIPS)[number];

export const BLEED = ["no", "yes"] as const;
export type Bleed = (typeof BLEED)[number];

export const SHUTOFF = ["no", "yes"] as const;
export type Shutoff = (typeof SHUTOFF)[number];

export const TESTS = ["HYD", "HYDHE", "FULL"] as const;
export type TestLevel = (typeof TESTS)[number];

export const PORTS = { min: 12, max: 48, step: 6 } as const;
export const QTY = { min: 1, max: 200 } as const;

/** Header length per rack height (mm), as shown in the prototype. */
export const HEIGHT_MM: Record<Height, number> = { "42U": 1867, "48U": 2134, "52U": 2311 };

export const QDC_LABEL: Record<Qdc, string> = {
  UQD: "Parker UQD",
  STB: "Stäubli UQD",
  CPC: "CPC Everis LQ",
  UQDB: "Blind-mate UQDB",
  ORB: "None — ORB ports, capped",
};

export const TEST_LABEL: Record<TestLevel, string> = {
  HYD: "Hydrostatic 1.5×",
  HYDHE: "Hydrostatic + helium",
  FULL: "Full dossier (helium, certs, cleanliness)",
};

/** Estimate inputs (USD). */
export const PRICING = {
  /** UNTRACED: header base cost per set, by height. */
  base: { "42U": 2450, "48U": 2710, "52U": 2880 } as Record<Height, number>,
  /** UNTRACED: cut/build labour per port. */
  fabPerPort: 34,
  /**
   * Disconnect cost per port, both headers. Parker UQD is loosely anchored to
   * the $28–$65 per half distributor range (research); the others are UNTRACED.
   */
  qdcPerPort: { UQD: 92, STB: 118, CPC: 150, UQDB: 164, ORB: 14 } as Record<Qdc, number>,
  /** UNTRACED: EPDM hose whip per port. */
  whipPerPort: 78,
  /** UNTRACED: test cost per set (memory note: flagged in Dec 12 review). */
  test: { HYD: 420, HYDHE: 780, FULL: 1150 } as Record<TestLevel, number>,
  /** UNTRACED: 316L premium as a fraction of subtotal. */
  premium316L: 0.16,
  /** UNTRACED: quantity breaks [min qty, discount]. Highest match wins. */
  qtyBreaks: [
    [20, 0.14],
    [10, 0.1],
    [5, 0.06],
    [2, 0.03],
  ] as Array<[number, number]>,
} as const;

/**
 * Ship windows. "2–4 weeks for standard configs" is the stated target in the
 * handoff brief; the 3–5 and 4–6 week windows are UNTRACED prototype guesses.
 */
export const LEAD = {
  standard: "2–4 weeks",
  builtToOrder: "3–5 weeks",
  volume: "4–6 weeks",
  volumeQty: 20,
  standardMinPorts: 36,
} as const;

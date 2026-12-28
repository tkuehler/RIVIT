/**
 * Copy and camera shots for the scrolling actuator on /rotors.
 * Benefits are qualitative and generally accepted for press-and-sinter parts (sources in README, "Rotors page").
 * No tolerances, prices, lead times, volumes or customer names until Travis supplies them.
 */
import type { PartKey } from "../lib/three/actuator";

export interface Spot {
  name: string;
  feature: string;
  benefit: string;
  /** Part the dot rides on, and where (mm, in that part's assembled frame). */
  part: PartKey;
  at: [number, number, number];
  /** Spots on a planet gear ride with that gear. */
  child?: string;
  /** On the overview, the dot scrolls to this step. */
  to?: string;
}
export interface Step {
  id: string;
  kicker: string;
  title: string;
  body: string;
  spots: Spot[];
  /** Scroll through the spots one at a time. */
  walk?: boolean;
  /** Parts that stay lit; the rest fade out. Empty = whole unit. */
  focus: PartKey[];
  /** 0 = assembled, 1 = fully exploded. */
  spread: number;
  /** Camera direction, and the height of the view in mm. */
  dir: [number, number, number];
  view: number;
}

export const STEPS: Step[] = [
  {
    id: "unit",
    kicker: "Powder metal · Micro motors · Mini actuators",
    title: "Rotors, <span class='out'>pressed.</span>",
    body: "Rotors, gears, rings and brake parts made at volume for the people building robot joints. Scroll to take one apart.",
    spots: [],
    focus: [],
    spread: 0,
    dir: [0.72, 0.3, 0.8],
    view: 150,
  },
  {
    id: "parts",
    kicker: "Inside the joint",
    title: "Four part families. One shop.",
    body: "The bright parts are the ones we press. The dark parts are yours.",
    spots: [
      { name: "Gears", feature: "Sun and planet gears", benefit: "Teeth, web and bore formed together.", part: "sun", at: [0, 0, 28], to: "gears" },
      { name: "Rings", feature: "Internal ring gears", benefit: "Internal teeth without a broach.", part: "ring", at: [0, 41.5, 28], to: "rings" },
      { name: "Rotors", feature: "Motor rotors", benefit: "Back iron, pockets and hub in one part.", part: "rotor", at: [0, 38, -6.5], to: "rotor" },
      { name: "Brakes", feature: "Friction discs and armature plates", benefit: "Slots, lugs and grooves pressed in.", part: "disc", at: [0, 26, -16], to: "brakes" },
    ],
    focus: [],
    spread: 0.62,
    dir: [0.7, 0.36, 0.78],
    view: 300,
  },
  {
    id: "gears",
    kicker: "Gears",
    title: "Every tooth from the tool.",
    body: "Sun and planet gears pressed to shape, so the tooth form repeats from part to part.",
    spots: [
      { name: "Tooth form", feature: "The involute is in the die", benefit: "No hobbing pass on every gear. Teeth can be rolled or ground after sintering when the mesh calls for it.", part: "planets", child: "planet0", at: [13.6, 0, 27] },
      { name: "Web holes", feature: "Weight out at no extra step", benefit: "Openings are formed in the same press stroke as the teeth. Less mass to spin up.", part: "planets", child: "planet1", at: [0, 8.2, 27] },
      { name: "Bore", feature: "Porosity you can use", benefit: "Sintered pores can hold oil, so a small gear can carry its own lubricant.", part: "planets", child: "planet2", at: [4.5, 0, 28] },
    ],
    focus: ["sun", "planets"],
    spread: 1,
    dir: [0.42, 0.24, 0.9],
    view: 96,
  },
  {
    id: "rings",
    kicker: "Rings",
    title: "Internal teeth, no broach.",
    body: "Ring gears are slow to cut and thin enough to move while you cut them. Pressing forms the inside and outside together.",
    spots: [
      { name: "Internal teeth", feature: "Formed, not shaped", benefit: "The core rod leaves the full tooth pattern when the part ejects.", part: "ring", at: [-35.6, 0, 28] },
      { name: "Bolt pattern", feature: "Holes in the same stroke", benefit: "Mounting holes line up with the teeth because one tool makes both.", part: "ring", at: [0, 42, 28] },
      { name: "Outside diameter", feature: "Machined where it fits", benefit: "Pilots and bearing seats are finished in house after sintering.", part: "ring", at: [41, 20, 22] },
    ],
    focus: ["ring"],
    spread: 1,
    dir: [0.5, 0.26, 0.86],
    view: 124,
  },
  {
    id: "rotor",
    kicker: "Rotors",
    title: "The rotor is one part.",
    body: "A machined rotor is a hub, a back iron and a row of milled pockets. Pressed, it all comes out of one tool.",
    walk: true,
    spots: [
      { name: "Magnet pockets", feature: "Pockets formed in the press", benefit: "Magnets drop in against formed walls. No milled pocket per pole, and less fixturing at assembly.", part: "rotor", at: [0, 37.6, -6.6] },
      { name: "Back iron", feature: "Flux path and structure together", benefit: "Soft magnetic iron grades let the part that carries the magnets also carry the flux.", part: "rotor", at: [27.3, 27.3, -9] },
      { name: "Lightening slots", feature: "Low inertia by design", benefit: "Take out mass near the hub without adding machine time. Lighter rotors change direction faster.", part: "rotor", at: [-15.7, 6.5, -9.2] },
      { name: "Integral hub", feature: "Fewer parts to stack", benefit: "Hub, web and drive lugs are pressed as one piece, so there is less to align, stake or glue.", part: "rotor", at: [0, -10.5, -5] },
      { name: "Bearing bore", feature: "Machined where it counts", benefit: "Bores and faces that set the air gap are finished on our own CNC machines.", part: "rotor", at: [5.6, 0, -8] },
    ],
    focus: ["rotor"],
    spread: 1,
    dir: [0.44, 0.3, 0.88],
    view: 104,
  },
  {
    id: "brakes",
    kicker: "Brakes",
    title: "Holding power, thin package.",
    body: "Friction discs and armature plates for the power-off brakes that hold a joint in place.",
    spots: [
      { name: "Friction face", feature: "Blended as powder", benefit: "Metals and friction ingredients mix before pressing, so the face can be tuned to the stop you need.", part: "disc", at: [0, 21, -15.9] },
      { name: "Drive slots", feature: "Anti-rotation built in", benefit: "Slots and lugs are pressed to shape, with no separate broaching step.", part: "disc", at: [-9.6, 0, -17] },
      { name: "Armature plate", feature: "Magnetic and flat", benefit: "Pressed in soft magnetic iron, then faced in house where the gap matters.", part: "plate", at: [23, -13.2, -22.6] },
    ],
    focus: ["disc", "plate"],
    spread: 1,
    dir: [0.62, 0.3, 0.74],
    view: 92,
  },
  {
    id: "built",
    kicker: "Back together",
    title: "Your actuator. Our parts inside.",
    body: "Send a model or a drawing. We will tell you which parts should be pressed and which should not.",
    spots: [],
    focus: [],
    spread: 0,
    dir: [-0.62, 0.34, 0.8],
    view: 150,
  },
];

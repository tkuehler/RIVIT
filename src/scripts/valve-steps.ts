/**
 * Copy and camera shots for the scrolling cartridge valve on /valves.
 * Which parts suit powder metal is RIVIT's working list, pending Travis's confirmation (Dec 28).
 * Benefits are qualitative and general to press-and-sinter parts (sources in README, "Valves page").
 * No tolerances, pressures, prices, lead times, volumes or customer names until Travis supplies them.
 */
import type { ValveKey } from "../lib/three/valve";
import type { Step } from "./scroll-scene";

export interface ValveStep extends Step<ValveKey> {
  /** Lean of the valve on screen, radians. -PI/2 stands it upright, coil on top. */
  tilt: number;
  /** 1 = the cutaway wedge is out of the body and coil. */
  cut: number;
  /** Brightness of the parts RIVIT does not press. */
  dim: number;
  /** Axial offsets that replace the exploded ones, to bring focus parts together. */
  place?: Partial<Record<ValveKey, number>>;
}

export const VALVE_STEPS: ValveStep[] = [
  {
    id: "valve",
    kicker: "Powder metal · Solenoid valves · Cartridge valves",
    title: "Valve parts, <span class='out'>pressed.</span>",
    body: "Armatures, pole pieces, flux washers and hardware, made at volume for the people building cartridge valves. Scroll to open one up.",
    spots: [],
    focus: [],
    spread: 0,
    dir: [-0.86, 0.2, 0.46],
    view: 205,
    tilt: -1.2,
    cut: 0,
    dim: 1,
  },
  {
    id: "shift",
    kicker: "How it shifts",
    title: "Power on. Spool moves.",
    body: "The coil makes the field. Powder-metal parts can carry it.",
    walk: true,
    spots: [
      { name: "Coil on", feature: "Current makes the field", benefit: "The winding is copper. The path around it is iron.", part: "coil", at: [-7, -12.1, 46] },
      { name: "Flux path", feature: "Washers close the loop", benefit: "Field runs up the shell, across the washers, and down through the armature and pole piece.", part: "washerB", at: [-19.6, 0, 66.5] },
      { name: "Armature", feature: "Pulled onto the pole piece", benefit: "The gap closes and the armature pushes the pin.", part: "armature", at: [-8, 0, 52] },
      { name: "Spool", feature: "One port closes, one opens", benefit: "The groove slides from the upper port to the lower port. The middle port stays connected.", part: "spool", at: [-3.6, 0, -34] },
      { name: "Spring", feature: "Power off, back to rest", benefit: "The return spring sits on a pressed seat at the nose.", part: "spring", at: [-6.4, 0, -65] },
    ],
    focus: [],
    spread: 0,
    dir: [-1, 0.06, 0.08],
    view: 216,
    tilt: -1.32,
    cut: 1,
    dim: 0.8,
  },
  {
    id: "valve-parts",
    kicker: "Inside the valve",
    title: "What powder metal can make.",
    body: "The bright parts are the ones to press. The dark parts stay machined, wound or bought.",
    spots: [
      { name: "Armature", feature: "The part that moves", benefit: "Soft magnetic iron with its oil slots pressed in.", part: "armature", at: [-8, 0, 50], to: "armature" },
      { name: "Pole piece", feature: "The part it pulls to", benefit: "Working face and steps formed in the tool.", part: "pole", at: [-8.1, 0, 28], to: "pole" },
      { name: "Flux washers", feature: "The ends of the magnetic loop", benefit: "Profile, keys and holes in one stroke.", part: "washerB", at: [-19.4, 0, 66.5], to: "washers" },
      { name: "Spring seat", feature: "Flow through, spring on", benefit: "Windows and pilot in one part.", part: "seat", at: [-8.2, 1.6, -73.5], to: "hardware" },
      { name: "Coil nut", feature: "Holds the coil down", benefit: "Grip and drive slots without milling.", part: "nut", at: [-12, 0, 71.5], to: "hardware" },
    ],
    focus: [],
    spread: 1,
    dir: [-0.93, 0.1, 0.36],
    view: 326,
    tilt: -0.84,
    cut: 1,
    dim: 0.66,
  },
  {
    id: "armature",
    kicker: "Armature",
    title: "Slots without the slotting.",
    body: "An armature has to move oil out of its own way. Those slots run straight along the press direction, so the die makes them.",
    spots: [
      { name: "Oil slots", feature: "Pressed full length", benefit: "Oil passes the armature as it moves. No broach or slotting saw on every part.", part: "armature", at: [-4.3, 4.3, 50] },
      { name: "Soft magnetic iron", feature: "Powder picked for the field", benefit: "Iron and iron-phosphorus powders are made for DC magnetic parts like this one.", part: "armature", at: [-5, -2.4, 62] },
      { name: "Outside diameter", feature: "Finished where it slides", benefit: "The diameter that runs in the tube is sized or ground after sintering.", part: "armature", at: [-8, 0, 47] },
    ],
    focus: ["armature"],
    spread: 1,
    dir: [-0.66, 0.3, 0.7],
    view: 46,
    tilt: -0.45,
    cut: 1,
    dim: 0,
  },
  {
    id: "pole",
    kicker: "Pole piece",
    title: "The face that does the pulling.",
    body: "The shape of this face sets how the force builds as the gap closes. In a press, that shape lives in the punch.",
    spots: [
      { name: "Dished face", feature: "Formed by the punch", benefit: "Every part carries the same face, so the pull repeats from valve to valve.", part: "pole", at: [-4.2, 0, 30.6] },
      { name: "Stepped flange", feature: "Two diameters, one stroke", benefit: "The shoulder that locates the tube is pressed, not turned from larger bar.", part: "pole", at: [-9.3, 0, 13.8] },
      { name: "Weld band", feature: "Machined where it joins", benefit: "Grooves across the press direction are cut in house after sintering.", part: "pole", at: [-6.6, -4.8, 22.5] },
    ],
    focus: ["pole"],
    spread: 1,
    dir: [-0.6, 0.3, 0.76],
    view: 44,
    tilt: -0.4,
    cut: 1,
    dim: 0,
  },
  {
    id: "washers",
    kicker: "Flux washers",
    title: "Made for the press.",
    body: "Flat, magnetic and needed twice in every coil. This is the easiest place in the valve to start.",
    spots: [
      { name: "Bore", feature: "Close to the tube", benefit: "A small gap here keeps more of the field in the armature.", part: "washerB", at: [-9.9, 0, 67.8] },
      { name: "Key notches", feature: "Stops the coil turning", benefit: "Notches are part of the die, so they add no operation.", part: "washerB", at: [-17.4, 0, 67.8] },
      { name: "Face", feature: "Flat against the shell", benefit: "Air gaps cost force. Faces can be sized or ground flat when the coil calls for it.", part: "washerB", at: [-12.8, 7.4, 68] },
    ],
    focus: ["washerA", "washerB"],
    spread: 1,
    dir: [-0.62, 0.3, 0.72],
    view: 72,
    tilt: -0.35,
    cut: 1,
    dim: 0,
    place: { washerA: 100, washerB: 79 },
  },
  {
    id: "hardware",
    kicker: "Spring seat · Coil nut",
    title: "Small parts, a lot of features.",
    body: "Windows, notches, flutes and slots are slow to mill and quick to press.",
    spots: [
      { name: "Flow windows", feature: "Open area with no drilling", benefit: "Oil passes straight through the seat. The windows are formed by core rods.", part: "seat", at: [-3.4, 0, -69.5] },
      { name: "Pilot collar", feature: "Centers the spring", benefit: "The step that locates the spring comes out of the same stroke.", part: "seat", at: [-3.4, 3.4, -70.5] },
      { name: "Grip flutes", feature: "Pressed instead of knurled", benefit: "Straight flutes eject from the die. No knurling pass.", part: "nut", at: [-12, 0, 71.5] },
      { name: "Drive slots", feature: "Tool grip built in", benefit: "Slots are pressed. The thread is cut in house afterward.", part: "nut", at: [-8, 0, 76.5] },
    ],
    focus: ["seat", "nut"],
    spread: 1,
    dir: [-0.6, 0.32, 0.74],
    view: 66,
    tilt: -0.35,
    cut: 1,
    dim: 0,
    place: { seat: -44, nut: -148 },
  },
  {
    id: "valve-built",
    kicker: "Back together",
    title: "Your valve. Our parts inside.",
    body: "Send a model or a drawing. We will tell you which parts should be pressed and which should not.",
    spots: [],
    focus: [],
    spread: 0,
    dir: [-0.8, 0.34, 0.5],
    view: 200,
    tilt: -0.8,
    cut: 0,
    dim: 1,
  },
];

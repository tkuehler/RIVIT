/** /valves: a concept solenoid cartridge valve that opens, shifts and comes apart with the scroll. */
import { clamp, fadeMix, initScrollScene, mix, smooth, type Rig } from "./scroll-scene";
import { VALVE_STEPS, type ValveStep } from "./valve-steps";
import type { ValveKey } from "../lib/three/valve";

/** Axial offsets when fully exploded, mm. */
export const VALVE_EXPLODED: Record<ValveKey, number> = { seat: -36, spring: -25, body: 0, spool: 0, pole: 34, armature: 42, washerA: 93, coil: 108, washerB: 133, nut: 144 };
/** Middle of each part along the axis when assembled, mm. */
const MID: Record<ValveKey, number> = { seat: -72.5, spring: -65, body: -30, spool: -30, pole: 23, armature: 49, washerA: 19.7, coil: 43, washerB: 66.5, nut: 73 };
const ORDER = Object.keys(MID) as ValveKey[];

const depth = (k: ValveKey, s: ValveStep) => {
  const out = s.place?.[k] ?? VALVE_EXPLODED[k];
  if (!s.focus.length) return out * s.spread;
  if (s.focus.includes(k)) return out;
  // Neighbours clear out along the axis so nothing covers the part in focus.
  return out + (ORDER.indexOf(k) > ORDER.indexOf(s.focus[0]) ? 150 : -150);
};

export function initValves3d(): void {
  initScrollScene(VALVE_STEPS, async (): Promise<Rig<ValveStep>> => {
    const { buildValve, VALVE_KEYS, VALVE_POWDER } = await import("../lib/three/valve");
    const unit = buildValve();
    const level = (k: ValveKey, s: ValveStep) => (s.focus.length ? (s.focus.includes(k) ? 1 : 0) : VALVE_POWDER.includes(k) ? 1 : s.dim);
    const shift = VALVE_STEPS.findIndex((s) => s.id === "shift");
    const spots = VALVE_STEPS[shift].spots.length;
    let angle = 0;
    let clock = 0;

    return {
      root: unit.root,
      host: (spot) => unit.parts[spot.part],
      pose({ t, a, b, f, dt, walk, open, still }) {
        clock += dt;
        const cut = mix(a.cut, b.cut, f);
        for (const k of VALVE_KEYS) {
          unit.parts[k].position.z = mix(depth(k, a), depth(k, b), f);
          unit.light(k, fadeMix(level(k, a), level(k, b), f), smooth(cut));
        }

        // The whole valve turns while it is closed, and faces the reader once it is cut open.
        const closed = cut < 0.02;
        if (closed) angle += still || open ? 0 : dt * 0.32;
        else angle += (Math.round(angle / (Math.PI * 2)) * Math.PI * 2 - angle) * (still ? 1 : 1 - Math.exp(-dt * 5));
        unit.root.rotation.z = angle;
        // A part on its own rocks gently, so its dots stay in view.
        const solo = a.focus.length || b.focus.length ? (a.focus.length && b.focus.length ? 1 : a.focus.length ? 1 - f : f) : 0;
        for (const k of VALVE_POWDER) unit.parts[k].rotation.z = still ? 0 : Math.sin(clock * 0.6) * 0.3 * solo;

        // Current on through the first spots, off again for the spring.
        const near = clamp(1 - Math.abs(t - shift) * 4);
        const beat = walk * spots;
        const live = near * smooth(clamp(beat * 4)) * (1 - smooth(clamp((beat - (spots - 1)) * 4)));
        unit.flux(live, still ? 0 : clock * 0.7);
        unit.shift(near * smooth(clamp((beat - 2.1) * 1.6)) * (1 - smooth(clamp((beat - (spots - 1) - 0.15) * 2.4))));
      },
      centre(s) {
        const keys = s.focus.length ? s.focus : (["seat", "nut"] as ValveKey[]);
        const mid = keys.reduce((sum, k) => sum + MID[k] + depth(k, s), 0) / keys.length;
        // The coil end is nearer the camera, so aim a little past the middle of the exploded stack.
        return s.focus.length ? mid : mid + 12 * s.spread;
      },
      // Phones: the exploded stack stands up, and the cutaway lies down to clear the callout above it.
      tilt: (s, narrow) => (!narrow || s.focus.length ? s.tilt : s.spread ? -1 : s.cut ? -0.36 : s.tilt),
      fit(s, narrow, aspect) {
        if (!narrow) return s.view * Math.max(1, 1.45 / aspect);
        return s.focus.length ? s.view * Math.max(1.5, 0.86 / aspect) : s.view * (s.cut ? 1.8 : 1.7);
      },
    };
  });
}

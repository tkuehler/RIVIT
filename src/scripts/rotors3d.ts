/** /rotors: a concept actuator that comes apart and goes back together with the scroll. */
import { STEPS } from "./rotor-steps";
import { fadeMix, initScrollScene, mix, type Rig, type Step } from "./scroll-scene";
import type { PartKey } from "../lib/three/actuator";

/** Axial offsets when fully exploded, mm. Planets and sun stay inside the ring until the gear step. */
const EXPLODED: Record<PartKey, number> = { cover: 190, ring: 118, planets: 118, sun: 118, stator: 38, rotor: -34, disc: -92, plate: -136, housing: -196 };
/** Middle of each part along the axis when assembled, mm. */
const MID: Record<PartKey, number> = { cover: 34, ring: 21, planets: 21, sun: 19, stator: 4, rotor: -10, disc: -18, plate: -24, housing: -24 };

type RotorStep = Step<PartKey>;
const depth = (k: PartKey, step: RotorStep) => {
  if (!step.focus.length) return EXPLODED[k] * step.spread;
  if (step.focus.includes(k)) return EXPLODED[k];
  // Neighbours clear out along the axis so nothing covers the part in focus.
  return EXPLODED[k] + (EXPLODED[k] > EXPLODED[step.focus[0]] || (k === "ring" && step.id === "gears") ? 150 : -150);
};

export function initRotors3d(): void {
  initScrollScene(STEPS, async (): Promise<Rig<RotorStep>> => {
    const [THREE, { buildActuator, PART_KEYS, POWDER_PARTS }] = await Promise.all([import("three"), import("../lib/three/actuator")]);
    const unit = buildActuator();
    // Rotor dots sit on a still twin of the rotor: it is parked at a symmetric angle for that step.
    const stillRotor = new THREE.Group();
    unit.root.add(stillRotor);
    const level = (k: PartKey, s: RotorStep) => (s.focus.length ? (s.focus.includes(k) ? 1 : 0) : s.spread && !POWDER_PARTS.includes(k) ? 0.6 : 1);
    let angle = 0;
    let speed = 0;

    return {
      root: unit.root,
      host: (spot) => (spot.part === "rotor" ? stillRotor : ((spot.child && unit.parts[spot.part].getObjectByName(spot.child)) || unit.parts[spot.part])),
      pose({ t, a, b, f, dt, open, still }) {
        for (const k of PART_KEYS) {
          unit.parts[k].position.z = mix(depth(k, a), depth(k, b), f);
          unit.light(k, fadeMix(level(k, a), level(k, b), f));
        }
        stillRotor.position.copy(unit.parts.rotor.position);

        // Turn slowly, except under the reader's pointer and on the rotor step, where it parks.
        const parked = t > 3.5 && t < 4.5;
        speed += ((still || open || parked ? 0 : 0.32) - speed) * (1 - Math.exp(-dt * 4));
        angle += speed * dt;
        if (parked) {
          const nearest = Math.round(angle / (Math.PI / 4)) * (Math.PI / 4);
          angle += (nearest - angle) * (still ? 1 : 1 - Math.exp(-dt * 6));
        }
        unit.spin(angle);
      },
      centre(s) {
        const keys = s.focus.length ? s.focus : (["cover", "housing"] as PartKey[]);
        return keys.reduce((sum, k) => sum + MID[k] + depth(k, s), 0) / keys.length;
      },
      // Long stacks stand on end when the screen is taller than it is wide.
      tilt: (s, narrow) => (narrow && s.spread && !s.focus.length ? -1.05 : 0),
      fit(s, narrow, aspect) {
        if (!narrow) return s.view * Math.max(1, 1.45 / aspect);
        return s.spread && !s.focus.length ? s.view * 1.8 : s.view * Math.max(1.5, 0.86 / aspect);
      },
    };
  });
}

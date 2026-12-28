/**
 * Concept solenoid cartridge valve for the valves page: an original RIVIT model, not any maker's product.
 * Axis runs along Z, nose at -Z, coil at +Z. Units are millimetres for proportion only; nothing here is a spec.
 *
 * It works as drawn: a three-way, two-position spool. At rest the spool groove joins the middle and upper ports.
 * Energised, the armature closes on the pole piece, the pin pushes the spool down by STROKE, and the groove joins
 * the middle and lower ports instead. The spring at the nose returns it.
 */
import * as THREE from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { mergeGeometries, toCreasedNormals } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { bolts, circle, disc, extrude, grainTexture, partKit, polar, sectorPath, TAU, turned } from "./parts";

export type ValveKey = "seat" | "spring" | "body" | "spool" | "pole" | "armature" | "washerA" | "coil" | "washerB" | "nut";
/** Stack order, nose first. */
export const VALVE_KEYS: ValveKey[] = ["seat", "spring", "body", "spool", "pole", "armature", "washerA", "coil", "washerB", "nut"];
/** Realistic press-and-sinter parts. The rest is context (machined, wound or bought) and stays dark. */
export const VALVE_POWDER: ValveKey[] = ["seat", "pole", "armature", "washerA", "washerB", "nut"];
/** Spool travel, mm. Port and land positions below are set from it. */
export const STROKE = 4.6;

type P2 = [number, number];
type Finish = "sintered" | "machined" | "steel" | "shell" | "bobbin" | "copper" | "rubber" | "spring";

function finishes(): Record<Finish, THREE.MeshStandardMaterialParameters> {
  const grain = grainTexture();
  return {
    sintered: { color: 0xb4b6b7, metalness: 1, roughness: 0.58, roughnessMap: grain, bumpMap: grain, bumpScale: 0.35 },
    machined: { color: 0xd9dbdd, metalness: 1, roughness: 0.2 },
    steel: { color: 0x989ea2, metalness: 1, roughness: 0.3 },
    shell: { color: 0x5a6065, metalness: 0.9, roughness: 0.38 },
    bobbin: { color: 0x34383b, metalness: 0, roughness: 0.6 },
    copper: { color: 0xa8714f, metalness: 1, roughness: 0.34 },
    rubber: { color: 0x141516, metalness: 0, roughness: 0.55 },
    spring: { color: 0xa9adb0, metalness: 1, roughness: 0.26 },
  };
}

/* ---------- cutaway geometry: a 120 degree wedge lifts out of the body and the coil ---------- */

/** Wedge from 120 to 240 degrees, so it faces -X. */
const CUT0 = TAU / 3;
const CUT1 = (TAU * 2) / 3;
const HOLES = 6; // ports per row; the wedge edges fall between holes

const outline = (p: P2[]) => new THREE.Shape(p.map(([r, z]) => new THREE.Vector2(r, z)));

/** Flat (radius, z) shape in the half-plane at angle a, `lift` mm proud of it. `end` faces +theta, otherwise -theta. */
function face(shape: THREE.Shape, a: number, end: boolean, lift = 0): THREE.BufferGeometry {
  const g = new THREE.ShapeGeometry(shape, 8).toNonIndexed();
  const p = g.getAttribute("position");
  const n = g.getAttribute("normal");
  const s = end ? -1 : 1;
  for (let i = 0; i < p.count; i++) {
    const nx = s * Math.sin(a);
    const ny = -s * Math.cos(a);
    p.setXYZ(i, Math.cos(a) * p.getX(i) + nx * lift, Math.sin(a) * p.getX(i) + ny * lift, p.getY(i));
    n.setXYZ(i, nx, ny, 0);
  }
  if (end) for (let i = 0; i < p.count; i += 3) swap(p, i + 1, i + 2);
  return g;
}
const cap = (profile: P2[], a: number, end: boolean) => face(outline(profile), a, end);
function swap(p: THREE.BufferAttribute | THREE.InterleavedBufferAttribute, i: number, j: number): void {
  const a = new THREE.Vector3().fromBufferAttribute(p, i);
  const b = new THREE.Vector3().fromBufferAttribute(p, j);
  p.setXYZ(i, b.x, b.y, b.z);
  p.setXYZ(j, a.x, a.y, a.z);
}

/** Closed (radius, z) profile turned from angle a to b, with both cut faces filled. */
function sweep(profile: P2[], a: number, b: number): THREE.BufferGeometry {
  const area = profile.reduce((s, [r, z], i) => {
    const [r2, z2] = profile[(i + 1) % profile.length];
    return s + r * z2 - r2 * z;
  }, 0);
  const pts = area < 0 ? [...profile].reverse() : profile;
  // Lathe angle 0 sits at -Y once the axis is turned to Z.
  const g = new THREE.LatheGeometry([...pts, pts[0]].map(([r, z]) => new THREE.Vector2(r, z)), Math.ceil(((b - a) / TAU) * 120), a + Math.PI / 2, b - a);
  g.rotateX(Math.PI / 2);
  return mergeGeometries([toCreasedNormals(g, 0.5), cap(profile, a, false), cap(profile, b, true)])!;
}

/** One row of cross-drilled ports: a tube wall from z0 to z1 with a real hole in each cell. */
function portRow(r0: number, r1: number, z0: number, z1: number, hole: number, a: number, b: number): THREE.BufferGeometry {
  const pos: number[] = [];
  const nor: number[] = [];
  const A = new THREE.Vector3();
  const B = new THREE.Vector3();
  const tri = (p: THREE.Vector3[], n: THREE.Vector3[]) => {
    const flip = A.subVectors(p[1], p[0]).cross(B.subVectors(p[2], p[0])).dot(n[0]) < 0;
    for (const i of flip ? [0, 2, 1] : [0, 1, 2]) {
      pos.push(p[i].x, p[i].y, p[i].z);
      nor.push(n[i].x, n[i].y, n[i].z);
    }
  };
  const quad = (p: THREE.Vector3[], n: THREE.Vector3[]) => {
    tri([p[0], p[1], p[2]], [n[0], n[1], n[2]]);
    tri([p[0], p[2], p[3]], [n[0], n[2], n[3]]);
  };
  const cell = TAU / HOLES;
  const mid = (z0 + z1) / 2;
  const h = (z1 - z0) / 2;
  const SIDE = 14;
  const edge: P2[] = []; // cell outline as (-1..1, -1..1), counter-clockwise
  for (let i = 0; i < SIDE; i++) edge.push([1, -1 + (2 * i) / SIDE]);
  for (let i = 0; i < SIDE; i++) edge.push([1 - (2 * i) / SIDE, 1]);
  for (let i = 0; i < SIDE; i++) edge.push([-1, 1 - (2 * i) / SIDE]);
  for (let i = 0; i < SIDE; i++) edge.push([-1 + (2 * i) / SIDE, -1]);
  const RINGS = 6;
  for (let c = a + cell / 2; c < b; c += cell) {
    const at = (r: number, i: number, k: number) => {
      const [u, v] = edge[i % edge.length];
      const t = Math.atan2(v * h, (u * cell * r1) / 2);
      const th = c + THREE.MathUtils.lerp(Math.asin((Math.cos(t) * hole) / r), (u * cell) / 2, k);
      const z = mid + THREE.MathUtils.lerp(Math.sin(t) * hole, v * h, k);
      return { p: new THREE.Vector3(Math.cos(th) * r, Math.sin(th) * r, z), n: new THREE.Vector3(Math.cos(th), Math.sin(th), 0), t };
    };
    for (let i = 0; i < edge.length; i++) {
      for (const [r, s] of [[r0, -1], [r1, 1]]) {
        for (let k = 0; k < RINGS; k++) {
          const q = [at(r, i, k / RINGS), at(r, i, (k + 1) / RINGS), at(r, i + 1, (k + 1) / RINGS), at(r, i + 1, k / RINGS)];
          quad(q.map((x) => x.p), q.map((x) => x.n.multiplyScalar(s)));
        }
      }
      const w = [at(r0, i, 0), at(r1, i, 0), at(r1, i + 1, 0), at(r0, i + 1, 0)];
      quad(w.map((x) => x.p), w.map(({ t }) => new THREE.Vector3(Math.sin(c) * Math.cos(t), -Math.cos(c) * Math.cos(t), -Math.sin(t))));
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute(new Float32Array((pos.length / 3) * 2), 2));
  const wall: P2[] = [[r0, z0], [r1, z0], [r1, z1], [r0, z1]];
  return mergeGeometries([g, cap(wall, a, false), cap(wall, b, true)])!;
}

/** Hex flats from angle a to b around a round bore. */
function hexSector(flats: number, bore: number, a: number, b: number): THREE.Shape {
  const pts: THREE.Vector2[] = [];
  const N = Math.round(((b - a) / TAU) * 72);
  const sixth = TAU / 6;
  for (let i = 0; i <= N; i++) {
    const t = a + ((b - a) * i) / N;
    pts.push(polar(flats / 2 / Math.cos((((t % sixth) + sixth) % sixth) - sixth / 2), t));
  }
  for (let i = N; i >= 0; i--) pts.push(polar(bore, a + ((b - a) * i) / N));
  return new THREE.Shape(pts);
}

/** Round outline with n rectangular notches, `wide` mm across and cut in to radius `floor`. */
function notched(r: number, floor: number, n: number, wide: number, phase = 0): THREE.Vector2[] {
  const pts: THREE.Vector2[] = [];
  const half = Math.asin(wide / 2 / r);
  const inner = Math.asin(wide / 2 / floor);
  for (let i = 0; i < n; i++) {
    const c = phase + (i / n) * TAU;
    pts.push(polar(r, c - half), polar(floor, c - inner), polar(floor, c + inner));
    for (let k = 0; k <= 24; k++) pts.push(polar(r, c + half + ((TAU / n - 2 * half) * k) / 25));
  }
  return pts;
}

/** Thread crests between z0 and z1 as profile points. */
function thread(r: number, z0: number, z1: number, pitch: number): P2[] {
  const out: P2[] = [];
  for (let z = z0; z + pitch <= z1 + 1e-6; z += pitch) out.push([r - pitch * 0.55, z], [r, z + pitch * 0.42], [r, z + pitch * 0.58], [r - pitch * 0.55, z + pitch]);
  return out;
}

/* ---------- assembly ---------- */

export interface Valve {
  root: THREE.Group;
  parts: Record<ValveKey, THREE.Group>;
  /** Brightness of a part, and how far its cutaway wedge has left (0 = closed, 1 = gone). */
  light(key: ValveKey, k: number, cut: number): void;
  /** 0 = at rest, 1 = energised. Call after the parts have been placed. */
  shift(k: number): void;
  /** Brightness of the flux path drawn on the cut faces, and its phase. */
  flux(k: number, phase: number): void;
}

export function buildValve(): Valve {
  const kit = partKit([...VALVE_KEYS, "bodyWedge", "coilWedge"] as const, finishes());
  const { root, parts, add } = kit;
  /** A shell that splits into a main piece and a lift-out wedge. */
  const split = (k: "body" | "coil", f: Finish, make: (a: number, b: number) => THREE.BufferGeometry) => {
    add(k, f, make(CUT1, CUT0 + TAU));
    add(`${k}Wedge`, f, make(CUT0, CUT1));
  };
  const ring = (r: number, tube: number, z: number, a: number, b: number) => {
    const p: P2[] = Array.from({ length: 20 }, (_, i) => [r + Math.cos((i / 20) * TAU) * tube, z + Math.sin((i / 20) * TAU) * tube]);
    return sweep(p, a, b);
  };

  // Cartridge body: cage with three port rows, seal grooves, thread and hex. Machined.
  const PORTS = [-48, -36, -24];
  const groove = (z: number): P2[] => [[10.7, z - 2.1], [9, z - 2.1], [9, z + 2.1], [10.7, z + 2.1]];
  const wall = (z0: number, z1: number): P2[] => [[7, z0], [11, z0], ...groove((z0 + z1) / 2), [11, z1], [7, z1]];
  split("body", "steel", (a, b) =>
    mergeGeometries([
      sweep([[8.5, -77], [9.8, -77], [10.6, -75.6], [10.6, -66], ...groove(-61), [11, -57], [11, -51], [7, -51], [7, -69.4], [8.5, -69.4]], a, b),
      ...PORTS.map((z) => portRow(7, 11, z - 3, z + 3, 2.2, a, b)),
      sweep(wall(-45, -39), a, b),
      sweep(wall(-33, -27), a, b),
      sweep([[7, -21], [11, -21], ...groove(-17), [11, -12.5], [11.6, -12], [11.6, -10], ...thread(12.6, -10, 2, 1.5), [11.4, 2], [11.4, 5.4], [14.8, 5.4], [14.8, 6.2], [7, 6.2]], a, b),
      extrude(hexSector(30, 9.7, a, b), 6, 12, 0.5, 8),
      sweep([[7, 6], [9.8, 6], [9.8, 12], [7, 12]], a, b),
    ])!,
  );
  for (const z of [-61, -42, -30, -17]) {
    split("body", "rubber", (a, b) => ring(10.15, 1.25, z - 0.7, a, b));
    split("body", "bobbin", (a, b) => sweep([[9.1, z + 0.8], [10.95, z + 0.8], [10.95, z + 1.9], [9.1, z + 1.9]], a, b));
  }
  split("body", "rubber", (a, b) => ring(12.7, 1.25, 4, a, b));

  // Spool: lands meter flow, the long groove joins two ports at a time. Ground, with the push pin above it.
  const land = (z0: number, z1: number): P2[] => {
    const out: P2[] = [[6.6, z0], [6.95, z0 + 0.35]];
    for (let z = z0 + 2.4; z < z1 - 2; z += 2.6) out.push([6.95, z], [6.55, z + 0.05], [6.55, z + 0.55], [6.95, z + 0.6]);
    out.push([6.95, z1 - 0.35], [6.6, z1]);
    return out;
  };
  add("spool", "machined", turned([[0, -58.6], [4.6, -58.6], [4.8, -58], ...land(-58, -45.7), [4, -45.2], [3.6, -44.6], [3.6, -22.8], [4, -22.2], ...land(-21.7, -9), [2.6, -9], [1.9, -8.4], [1.9, 36], [1.5, 36.5], [0, 36.5]], 72));

  // Return spring, built from z = 0 so it can be squeezed.
  const LEN = 14;
  const coils = 5.5;
  const helix = new THREE.CatmullRomCurve3(
    Array.from({ length: 221 }, (_, i) => {
      const t = i / 220;
      const p = polar(5.8, t * coils * TAU);
      const lead = THREE.MathUtils.clamp((t * coils - 0.75) / (coils - 1.5), 0, 1); // closed ends
      return new THREE.Vector3(p.x, p.y, 0.7 + lead * (LEN - 2.8) + Math.min(t * coils, 0.75) * 0.93 + Math.max(0, t * coils - coils + 0.75) * 0.93);
    }),
  );
  const coil = add("spring", "spring", new THREE.TubeGeometry(helix, 420, 0.68, 10));
  coil.position.z = -72;

  // Spring seat: flow windows, pilot collar and staking notches in one pressed part.
  const windows = () => Array.from({ length: 4 }, (_, i) => sectorPath(2.5, 4.3, ((i + 0.5) / 4) * TAU, TAU / 4, 0.55, 0.4));
  const seat = new THREE.Shape(notched(8.35, 7.1, 3, 2.6, Math.PI));
  seat.holes.push(circle(1.4), ...windows());
  add("seat", "sintered", extrude(seat, -75, 3, 0.25, 48));
  add("seat", "sintered", extrude(disc(4.95, [circle(1.4), ...windows()]), -72.2, 2.6, 0.3, 48));

  // Pole piece: stepped, with a dished working face that the armature nose enters.
  add("pole", "sintered", turned([[2.2, 12.3], [2.5, 12], [9.2, 12], [9.5, 12.3], [9.5, 15.2], [9.2, 15.5], [8.15, 15.5], [8.15, 33.6], [7.8, 34], [6.5, 34], [6.1, 33.7], [5.95, 30.5], [2.6, 30.5], [2.2, 30.1], [2.2, 12.3]], 96));
  add("pole", "machined", turned([[8.17, 21], [8.17, 24], [7.4, 24], [7.4, 21], [8.17, 21]], 96));

  // Armature: four oil slots down the outside, stepped nose, pin socket.
  const slug = new THREE.Shape(notched(8, 5.9, 4, 2.4, Math.PI / 4));
  slug.holes.push(circle(2.3));
  add("armature", "sintered", extrude(slug, 38.8, 23.2, 0.5, 32));
  add("armature", "sintered", turned([[2.3, 39.5], [2.3, 37], [2.6, 36.7], [5.2, 36.7], [5.6, 37.1], [5.6, 39.5]], 72));

  // Flux washers: one at each end of the coil, keyed so they cannot turn.
  const washer = new THREE.Shape(notched(19.6, 17.4, 3, 5, Math.PI));
  washer.holes.push(circle(9.85), ...bolts(3, 14.8, 1.5, 0));
  add("washerA", "sintered", extrude(washer, 18.2, 3, 0.35, 96));
  add("washerB", "sintered", extrude(washer, 65, 3, 0.35, 96));

  // Coil assembly: shell, bobbin, winding, connector, and the tube the armature runs in.
  split("coil", "shell", (a, b) => sweep([[17.8, 21.3], [19.3, 21.3], [19.6, 21.6], [19.6, 64.6], [19.3, 64.9], [17.8, 64.9]], a, b));
  split("coil", "bobbin", (a, b) => sweep([[9.9, 21.4], [17.7, 21.4], [17.7, 23], [11, 23], [11, 63.2], [17.7, 63.2], [17.7, 64.8], [9.9, 64.8]], a, b));
  const WIRE = 1.25;
  const rows = Math.floor(40 / WIRE);
  const z0 = 43.1 - (rows * WIRE) / 2;
  const wound: P2[] = [[11.05, z0], [16.6, z0]];
  for (let i = 0; i < rows; i++) for (let k = 0; k <= 4; k++) wound.push([16.6 + Math.sin((k / 4) * Math.PI) * 0.5, z0 + (i + 0.04 + 0.92 * (k / 4)) * WIRE]);
  wound.push([16.6, z0 + rows * WIRE], [11.05, z0 + rows * WIRE]);
  split("coil", "copper", (a, b) => sweep(wound, a, b));
  // Gaps between turns, printed on the cut faces of the winding.
  const layers = Math.floor(5.6 / WIRE);
  const mask = outline([[11.05, z0], [17, z0], [17, z0 + rows * WIRE], [11.05, z0 + rows * WIRE]]);
  for (let i = 0; i < rows; i++) for (let j = 0; j < layers; j++) mask.holes.push(circle(WIRE * 0.45, 11.05 + ((j + 0.5) * 5.95) / layers, z0 + (i + 0.5) * WIRE));
  add("coil", "bobbin", mergeGeometries([face(mask, CUT0, true, 0.03), face(mask, CUT1, false, 0.03)])!);
  split("coil", "machined", (a, b) => sweep([[8.2, 15.7], [9.6, 15.7], [9.6, 67.2], [9.2, 67.6], [5, 67.6], [5, 67.9], ...thread(5, 68, 82, 1), [4.4, 82.4], [0.01, 82.4], [0.01, 66.4], [8.2, 66.4]], a, b));
  // Two-pin connector, on the side away from the cut.
  const plug = new THREE.Group();
  plug.rotation.z = 1.25;
  parts.coil.add(plug);
  const box = (f: Finish, w: number, d: number, l: number, x: number, z: number, r: number, y = 0) => add("coil", f, new RoundedBoxGeometry(l, w, d, 4, r).translate(x, y, z), plug);
  box("bobbin", 15, 24, 8, 21.5, 43, 1.2);
  for (const [w, d, y, z] of [[15, 1.6, 0, 33.8], [15, 1.6, 0, 52.2], [1.6, 20, 6.7, 43], [1.6, 20, -6.7, 43]]) box("bobbin", w, d, 12, 30, z, 0.7, y);
  box("bobbin", 5, 1.4, 6, 30, 53.4, 0.5); // latch
  for (const z of [39, 47]) box("copper", 1.1, 2.6, 9, 28.5, z, 0.4);

  // Coil nut: grip flutes and drive slots pressed, thread cut after.
  const flutes: THREE.Vector2[] = Array.from({ length: 480 }, (_, i) => {
    const a = (i / 480) * TAU;
    return polar(12.2 - 0.95 * Math.pow(Math.abs(Math.cos(a * 10)), 6), a);
  });
  const grip = new THREE.Shape(flutes);
  grip.holes.push(circle(5.3));
  add("nut", "sintered", extrude(grip, 68.2, 7, 0.4, 48));
  const crown = new THREE.Shape(notched(9.6, 6.9, 6, 3));
  crown.holes.push(circle(5.3));
  add("nut", "sintered", extrude(crown, 74.8, 3.4, 0.3, 48));
  add("nut", "machined", turned([[5.35, 68.3], ...thread(5.6, 68.4, 78, 1).map(([r, z]): P2 => [r - 0.25, z]), [5.35, 78]], 60));

  // Flux path: shell, washer, armature, pole piece and back, drawn on both cut faces.
  const dash = document.createElement("canvas");
  dash.width = 64;
  dash.height = 1;
  const g2 = dash.getContext("2d")!;
  const fade = g2.createLinearGradient(0, 0, 64, 0);
  fade.addColorStop(0, "#1b2429");
  fade.addColorStop(0.65, "#a9c6d8");
  fade.addColorStop(0.72, "#1b2429");
  g2.fillStyle = fade;
  g2.fillRect(0, 0, 64, 1);
  const flow = new THREE.CanvasTexture(dash);
  flow.wrapS = THREE.RepeatWrapping;
  flow.repeat.x = 9;
  const glow = new THREE.MeshBasicMaterial({ map: flow, transparent: true, opacity: 0, depthTest: false, depthWrite: false, blending: THREE.AdditiveBlending });
  const loop = new THREE.Group();
  const [ri, ro, za, zb, c] = [4.4, 18.7, 19.7, 66.4, 2.2];
  const path = new THREE.CurvePath<THREE.Vector3>();
  const at = (r: number, z: number) => new THREE.Vector3(r, 0, z);
  const corner = (p: THREE.Vector3, q: THREE.Vector3, r: THREE.Vector3) => path.add(new THREE.QuadraticBezierCurve3(p, q, r));
  path.add(new THREE.LineCurve3(at(ro, za + c), at(ro, zb - c)));
  corner(at(ro, zb - c), at(ro, zb), at(ro - c, zb));
  path.add(new THREE.LineCurve3(at(ro - c, zb), at(ri + c, zb)));
  corner(at(ri + c, zb), at(ri, zb), at(ri, zb - c));
  path.add(new THREE.LineCurve3(at(ri, zb - c), at(ri, za + c)));
  corner(at(ri, za + c), at(ri, za), at(ri + c, za));
  path.add(new THREE.LineCurve3(at(ri + c, za), at(ro - c, za)));
  corner(at(ro - c, za), at(ro, za), at(ro, za + c));
  const tube = new THREE.TubeGeometry(path, 260, 0.42, 8, true);
  for (const a of [CUT0, CUT1]) {
    const m = new THREE.Mesh(tube, glow);
    m.rotation.z = a;
    m.renderOrder = 5;
    loop.add(m);
  }
  parts.coil.add(loop);

  return {
    root,
    parts,
    light(key, k, cut) {
      kit.light(key, k);
      if (key !== "body" && key !== "coil") return;
      const wedge = parts[`${key}Wedge`];
      kit.light(`${key}Wedge`, k * (1 - cut));
      wedge.position.copy(parts[key].position).x -= cut * 26;
      wedge.rotation.copy(parts[key].rotation);
    },
    shift(k) {
      parts.armature.position.z -= STROKE * k;
      parts.spool.position.z -= STROKE * k;
      coil.scale.z = (LEN - STROKE * k) / LEN;
    },
    flux(k, phase) {
      loop.visible = k > 0.01;
      glow.opacity = k;
      flow.offset.x = -phase;
    },
  };
}

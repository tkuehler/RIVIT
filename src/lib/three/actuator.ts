/**
 * Concept robot-joint actuator for the rotors page: an original RIVIT model, not a customer's product.
 * Axis runs along Z, output side toward +Z. Units are millimetres for proportion only; nothing here is a spec.
 *
 * Gear train is real: sun 18, planets 27, ring 72, module 1, 20 degree involutes. With the ring fixed the
 * carrier turns at 1/5 of sun speed, and spin() keeps every mesh in phase.
 */
import * as THREE from "three";
import { mergeGeometries, toCreasedNormals } from "three/examples/jsm/utils/BufferGeometryUtils.js";

export type PartKey = "cover" | "ring" | "planets" | "sun" | "stator" | "rotor" | "disc" | "plate" | "housing";
/** Stack order, output side first. */
export const PART_KEYS: PartKey[] = ["cover", "ring", "planets", "sun", "stator", "rotor", "disc", "plate", "housing"];
/** The parts RIVIT presses. Everything else is context and stays dark. */
export const POWDER_PARTS: PartKey[] = ["ring", "planets", "sun", "rotor", "disc", "plate"];

const SUN = 18;
const PLANET = 27;
const RING = 72;
const CARRIER_R = (SUN + PLANET) / 2;
const TAU = Math.PI * 2;

/* ---------- materials ---------- */

/** Fine sintered grain: soft speckle, no direction. */
function grainTexture(): THREE.CanvasTexture {
  const n = 256;
  const c = document.createElement("canvas");
  c.width = c.height = n;
  const g = c.getContext("2d")!;
  const img = g.createImageData(n, n);
  for (let i = 0; i < n * n; i++) {
    const pore = Math.random() > 0.985 ? -80 : 0;
    const v = 150 + (Math.random() - 0.5) * 60 + pore;
    img.data.set([v, v, v, 255], i * 4);
  }
  g.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(1 / 22, 1 / 22); // extruded faces carry millimetre UVs
  t.anisotropy = 8;
  return t;
}

type Finish = "sintered" | "machined" | "friction" | "anodised" | "winding" | "magnet" | "bolt" | "core";

function finishes(): Record<Finish, THREE.MeshStandardMaterialParameters> {
  const grain = grainTexture();
  return {
    sintered: { color: 0xa6a8a9, metalness: 1, roughness: 0.6, roughnessMap: grain, bumpMap: grain, bumpScale: 0.35 },
    machined: { color: 0xd9dbdd, metalness: 1, roughness: 0.2 },
    friction: { color: 0x55585b, metalness: 0.75, roughness: 0.78, bumpMap: grain, bumpScale: 0.9 },
    anodised: { color: 0x4b4f54, metalness: 0.9, roughness: 0.4 },
    winding: { color: 0x85888b, metalness: 0.9, roughness: 0.36 },
    magnet: { color: 0x565b60, metalness: 1, roughness: 0.2 },
    bolt: { color: 0x8b8e91, metalness: 1, roughness: 0.3 },
    core: { color: 0x3c3f42, metalness: 0.8, roughness: 0.6 },
  };
}

/* ---------- geometry ---------- */

const polar = (r: number, a: number) => new THREE.Vector2(Math.cos(a) * r, Math.sin(a) * r);

/** Involute gear outline (module 1), tooth centred on angle 0. */
export function gearOutline(teeth: number, root: number, tip: number): THREE.Vector2[] {
  const pa = (20 * Math.PI) / 180;
  const rp = teeth / 2;
  const rb = rp * Math.cos(pa);
  const inv = (a: number) => Math.tan(a) - a;
  // Half tooth angle at the pitch circle, less a little backlash.
  const half = Math.PI / (2 * teeth) - 0.025 / rp;
  const at = (r: number) => half + inv(pa) - (r > rb ? inv(Math.acos(rb / r)) : 0);
  const from = Math.max(root, rb);
  const pts: THREE.Vector2[] = [];
  const N = 6;
  for (let t = 0; t < teeth; t++) {
    const c = (t / teeth) * TAU;
    if (root < from) pts.push(polar(root, c - at(from) - 0.01));
    for (let i = 0; i <= N; i++) {
      const r = from + ((tip - from) * i) / N;
      pts.push(polar(r, c - at(r)));
    }
    for (let i = N; i >= 0; i--) {
      const r = from + ((tip - from) * i) / N;
      pts.push(polar(r, c + at(r)));
    }
    if (root < from) pts.push(polar(root, c + at(from) + 0.01));
  }
  return pts;
}

const circle = (r: number, x = 0, y = 0) => new THREE.Path().absarc(x, y, r, 0, TAU, true);

function disc(r: number, holes: THREE.Path[] = []): THREE.Shape {
  const s = new THREE.Shape().absarc(0, 0, r, 0, TAU, false) as THREE.Shape;
  s.holes.push(...holes);
  return s;
}

/** n round holes on a bolt circle. */
const bolts = (n: number, pcd: number, r: number, phase = 0) =>
  Array.from({ length: n }, (_, i) => {
    const p = polar(pcd, (i / n) * TAU + phase);
    return circle(r, p.x, p.y);
  });

/** Annular sector with rounded corners, centred on angle a. `gap` is a constant flank margin in mm. */
function sectorPoints(r0: number, r1: number, a: number, span: number, gap: number, round: number): THREE.Vector2[] {
  const raw: THREE.Vector2[] = [];
  const h0 = span / 2 - gap / r0;
  const h1 = span / 2 - gap / r1;
  const N = 8;
  for (let i = 0; i <= N; i++) raw.push(polar(r1, a - h1 + (2 * h1 * i) / N));
  for (let i = 0; i <= N; i++) raw.push(polar(r0, a + h0 - (2 * h0 * i) / N));
  const corners = new Set([0, N, N + 1, 2 * N + 1]);
  const out: THREE.Vector2[] = [];
  raw.forEach((p, i) => {
    if (!corners.has(i)) return void out.push(p);
    const prev = raw[(i + raw.length - 1) % raw.length];
    const next = raw[(i + 1) % raw.length];
    const cut = (q: THREE.Vector2) => p.clone().lerp(q, Math.min(0.45, round / p.distanceTo(q)));
    const curve = new THREE.QuadraticBezierCurve(cut(prev), p, cut(next));
    out.push(...curve.getPoints(5));
  });
  return out;
}
const sectorPath = (...a: Parameters<typeof sectorPoints>) => new THREE.Path(sectorPoints(...a));

/** Extrude from z0 with a small edge break, smooth-shaded except at real edges. */
function extrude(shape: THREE.Shape | THREE.Shape[], z0: number, len: number, edge = 0.3, seg = 72): THREE.BufferGeometry {
  const g = new THREE.ExtrudeGeometry(shape, {
    depth: len - 2 * edge,
    bevelEnabled: edge > 0,
    bevelThickness: edge,
    bevelSize: edge,
    bevelOffset: -edge,
    bevelSegments: 1,
    curveSegments: seg,
  });
  g.translate(0, 0, z0 + edge);
  return toCreasedNormals(g, 0.5);
}

/** Turned part from (radius, z) points, in either order: the profile is wound so faces point out of the metal. */
function turned(profile: Array<[number, number]>, seg = 120): THREE.BufferGeometry {
  const area = profile.reduce((s, [r, z], i) => {
    const [r2, z2] = profile[(i + 1) % profile.length];
    return s + r * z2 - r2 * z;
  }, 0);
  if (area < 0) profile = [...profile].reverse();
  const g = new THREE.LatheGeometry(profile.map(([r, z]) => new THREE.Vector2(r, z)), seg);
  g.rotateX(Math.PI / 2);
  return toCreasedNormals(g, 0.5);
}

/* ---------- assembly ---------- */

export interface Actuator {
  root: THREE.Group;
  parts: Record<PartKey, THREE.Group>;
  /** Turn the input (rotor, sun, brake disc) to this angle; planets and output follow the gear ratio. */
  spin(angle: number): void;
  /** 1 = lit normally, 0 = black and hidden. */
  light(key: PartKey, k: number): void;
}

export function buildActuator(): Actuator {
  const fin = finishes();
  const root = new THREE.Group();
  const parts = {} as Record<PartKey, THREE.Group>;
  const mats = {} as Record<PartKey, Array<{ m: THREE.MeshStandardMaterial; base: THREE.Color }>>;
  for (const k of PART_KEYS) {
    parts[k] = new THREE.Group();
    parts[k].name = k;
    mats[k] = [];
    root.add(parts[k]);
  }
  const own = new Map<string, THREE.MeshStandardMaterial>();
  const mat = (k: PartKey, f: Finish) => {
    const id = `${k}/${f}`;
    let m = own.get(id);
    if (!m) {
      m = new THREE.MeshStandardMaterial(fin[f]);
      own.set(id, m);
      mats[k].push({ m, base: m.color.clone() });
    }
    return m;
  };
  const shade = <T extends THREE.Mesh>(m: T): T => {
    m.castShadow = m.receiveShadow = true;
    return m;
  };
  const add = (k: PartKey, f: Finish, g: THREE.BufferGeometry, to: THREE.Object3D = parts[k]) => {
    const m = shade(new THREE.Mesh(g, mat(k, f)));
    to.add(m);
    return m;
  };
  /** n copies of a geometry around the axis. */
  const around = (k: PartKey, f: Finish, g: THREE.BufferGeometry, n: number, pcd: number, phase = 0, to: THREE.Object3D = parts[k]) => {
    const im = shade(new THREE.InstancedMesh(g, mat(k, f), n));
    const o = new THREE.Object3D();
    for (let i = 0; i < n; i++) {
      const a = (i / n) * TAU + phase;
      o.position.set(Math.cos(a) * pcd, Math.sin(a) * pcd, 0);
      o.rotation.z = a;
      o.updateMatrix();
      im.setMatrixAt(i, o.matrix);
    }
    im.computeBoundingSphere();
    to.add(im);
  };
  const capScrew = (z: number) =>
    turned([[1.9, z], [1.9, z + 1.7], [1.7, z + 1.9], [0.95, z + 1.9], [0.95, z + 0.9], [0, z + 0.9]], 24);

  // Output cover: fixed flange, bearing ring, and the output hub that turns with the carrier.
  const hub = new THREE.Group();
  parts.cover.add(hub);
  add("cover", "anodised", extrude(disc(46, [circle(33)]), 28, 9, 0.6, 120));
  around("cover", "bolt", capScrew(37), 12, 42, Math.PI / 12);
  add("cover", "machined", turned([[32.8, 28.5], [32.8, 37.8], [32.3, 38.2], [31, 38.2], [30.7, 37.8], [30.7, 28.5]]));
  add("cover", "anodised", extrude(disc(30.4, [circle(8.5), ...bolts(12, 25, 1.9), ...bolts(6, 13.5, 1.2)]), 29, 10.5, 0.5, 96), hub);
  add("cover", "machined", turned([[8.5, 29], [8.5, 41.5], [9, 42], [10.4, 42], [10.9, 41.5], [10.9, 39]]), hub);
  around("cover", "machined", turned([[0, 13], [2.7, 13], [3, 13.4], [3, 29.5]], 32), 3, CARRIER_R, 0, hub);

  // Ring gear: a 72-tooth space pattern cut through the ring.
  const ringHole = new THREE.Path(gearOutline(RING, RING / 2 - 1, RING / 2 + 1.25).reverse());
  add("ring", "sintered", extrude(disc(46, [ringHole, ...bolts(12, 42, 1.7, Math.PI / 12)]), 14, 14, 0.25, 120));

  // Planets, each on its own spinner so it can orbit and turn.
  const planetShape = new THREE.Shape(gearOutline(PLANET, PLANET / 2 - 1.25, PLANET / 2 + 1));
  planetShape.holes.push(circle(4.1), ...bolts(6, 8.2, 1.75));
  const planetGeo = extrude(planetShape, 15, 12, 0.25, 40);
  const bushGeo = turned([[3.05, 14.4], [3.05, 27.6], [3.3, 27.8], [4, 27.8], [4.9, 27.6], [4.9, 26.6], [4.1, 26.6], [4.1, 14.6], [3.3, 14.4]], 40);
  const spinners = [0, 1, 2].map((i) => {
    const g = new THREE.Group();
    g.name = `planet${i}`;
    parts.planets.add(g);
    add("planets", "sintered", planetGeo, g);
    add("planets", "machined", bushGeo, g);
    return g;
  });

  // Sun gear with its drive shaft, pressed as one part.
  const sunShape = new THREE.Shape(gearOutline(SUN, SUN / 2 - 1.25, SUN / 2 + 1));
  sunShape.holes.push(circle(3.4));
  add("sun", "sintered", extrude(sunShape, 13, 15, 0.25, 40));
  add("sun", "machined", turned([[3.4, 4], [3.4, 13.4], [6.6, 13.4], [6.6, 5], [6.1, 4], [3.4, 4]], 48));

  // Stator (context only): wound axial-flux teeth in an outer ring.
  const TEETH = 18;
  add("stator", "anodised", extrude(disc(46, [circle(41.6), ...bolts(12, 43.8, 1.1, Math.PI / 12)]), -4, 16, 0.5, 120));
  add("stator", "core", extrude(disc(41.6, [circle(17)]), 2.5, 3, 0.2, 120));
  add("stator", "anodised", turned([[17, -2], [17, 10], [17.5, 10.5], [19.4, 10.5], [19.9, 10], [19.9, -2], [17, -2]]));
  const tooth = extrude(new THREE.Shape(sectorPoints(24, 38.5, 0, TAU / TEETH, 1.9, 1)), -3, 14, 0.3, 8);
  around("stator", "core", tooth, TEETH, 0);
  const loops: THREE.BufferGeometry[] = [];
  for (let layer = 0; layer < 2; layer++) {
    const grow = 0.55 + layer * 0.75;
    const pts = sectorPoints(24 - grow, 38.5 + grow, 0, TAU / TEETH, 1.9 - grow, 1.6).map((p) => new THREE.Vector3(p.x, p.y, 0));
    const curve = new THREE.CatmullRomCurve3(pts, true, "centripetal");
    for (let row = 0; row < 14; row++) {
      if (row > 6 && row < 10) continue; // the core web passes here
      const g = new THREE.TubeGeometry(curve, 64, 0.4, 6, true);
      g.translate(0, 0, -2.2 + row * 0.86);
      loops.push(g);
    }
  }
  around("stator", "winding", mergeGeometries(loops)!, TEETH, 0);

  // Rotor: back iron, magnet pockets, lightening slots and hub in one pressed part.
  const POLES = 16;
  const slots = (n: number, r0: number, r1: number, gap: number) =>
    Array.from({ length: n }, (_, i) => sectorPath(r0, r1, ((i + 0.5) / n) * TAU, TAU / n, gap, 1.4));
  add("rotor", "sintered", extrude(disc(39, [circle(4.5), ...slots(8, 13.6, 20.4, 1.7)]), -13, 4, 0.35, 120));
  const pockets = Array.from({ length: POLES }, (_, i) => sectorPath(24, 37, (i / POLES) * TAU, TAU / POLES, 0.8, 0.8));
  add("rotor", "sintered", extrude(disc(39, [circle(22.4), ...pockets]), -9.1, 2.6, 0.25, 120));
  add("rotor", "magnet", (() => {
    const g = extrude(new THREE.Shape(sectorPoints(24.3, 36.7, 0, TAU / POLES, 1.1, 0.8)), -9, 3, 0.35, 8);
    return mergeGeometries(Array.from({ length: POLES }, (_, i) => g.clone().rotateZ((i / POLES) * TAU)))!;
  })());
  add("rotor", "sintered", turned([[11.2, -9.2], [10.8, -4.6], [10.3, -4.2], [6.9, -4.2]], 72));
  add("rotor", "machined", turned([[6.9, -4.2], [6.6, -4.4], [6.6, -8], [4.5, -8], [4.5, -13]], 72));
  const lugged = (r: number, lug: number, n = 6) => {
    const pts: THREE.Vector2[] = [];
    for (let i = 0; i < n * 24; i++) {
      const f = (i % 24) / 24;
      pts.push(polar(f > 0.32 && f < 0.68 ? lug : r, (i / (n * 24)) * TAU));
    }
    return pts;
  };
  const drive = new THREE.Shape(lugged(8, 10));
  drive.holes.push(circle(4.5));
  add("rotor", "sintered", extrude(drive, -23, 10.4, 0.25, 48));

  // Brake friction disc: drive slots and wear grooves pressed in.
  const discBore = () => new THREE.Path(lugged(8.3, 10.3).reverse());
  add("disc", "sintered", extrude(disc(27, [discBore()]), -20, 3, 0.25, 96));
  const pad = extrude(new THREE.Shape(sectorPoints(14.5, 26.4, 0, TAU / 12, 0.75, 0.9)), -17.2, 1.2, 0.2, 8);
  around("disc", "friction", pad, 12, 0);
  const padBack = pad.clone().translate(0, 0, -3.8);
  around("disc", "friction", padBack, 12, 0);

  // Brake armature plate: three anti-rotation lugs, spring seats.
  const platePts: THREE.Vector2[] = [];
  for (let i = 0; i < 360; i++) {
    const a = (i / 360) * TAU;
    const w = Math.abs((((a / TAU) * 3 + 0.5) % 1) - 0.5) * 2; // 0 at a lug, 1 between
    platePts.push(polar(w < 0.16 ? 33 : w < 0.24 ? 33 - ((w - 0.16) / 0.08) * 4 : 29, a));
  }
  const plateShape = new THREE.Shape(platePts);
  plateShape.holes.push(circle(12.5), ...bolts(6, 21, 2.3, Math.PI / 6), ...bolts(3, 30, 1.4));
  add("plate", "sintered", extrude(plateShape, -26, 3.4, 0.3, 48));

  // Rear housing (context only): finned cup.
  const wall: Array<[number, number]> = [[9, -44], [9, -30], [18, -30], [18, -33], [36, -33], [41.5, -30], [41.5, -4.6], [42, -4.1], [45.6, -4.1], [46, -4.5], [46, -9]];
  for (let z = -10; z > -37; z -= 3.6) wall.push([42.6, z], [42.6, z - 1.7], [46, z - 1.8], [46, z - 3.5]);
  wall.push([44.5, -42.5], [42, -44], [9, -44]);
  add("housing", "anodised", turned(wall));
  around("housing", "bolt", turned([[0, -5.2], [1.1, -5.2], [1.1, -4], [0, -4]], 16), 12, 43.8, Math.PI / 12);
  add("housing", "machined", turned([[9, -36], [9, -29], [9.4, -28.6], [11.6, -28.6], [12, -29], [12, -30]], 72));

  const api: Actuator = {
    root,
    parts,
    spin(angle) {
      const carrier = (angle * SUN) / (SUN + RING);
      parts.sun.rotation.z = parts.rotor.rotation.z = parts.disc.rotation.z = angle;
      hub.rotation.z = carrier;
      spinners.forEach((g, i) => {
        const orbit = carrier + (i / 3) * TAU;
        g.position.set(Math.cos(orbit) * CARRIER_R, Math.sin(orbit) * CARRIER_R, 0);
        // Tooth space faces the sun (local angle pi) when the sun has a tooth there; 27 is odd, so that is phase 0.
        g.rotation.z = (i / 3) * TAU + carrier - ((angle - carrier) * SUN) / PLANET;
      });
    },
    light(key, k) {
      parts[key].visible = k > 0.015;
      for (const { m, base } of mats[key]) m.color.copy(base).multiplyScalar(k);
    },
  };
  api.spin(0);
  return api;
}

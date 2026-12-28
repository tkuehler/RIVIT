/** Shared kit for the scroll-page models (actuator, cartridge valve): sintered grain, turned and pressed shapes, per-part lighting. */
import * as THREE from "three";
import { toCreasedNormals } from "three/examples/jsm/utils/BufferGeometryUtils.js";

export const TAU = Math.PI * 2;

/** Fine sintered grain: soft speckle, no direction. */
export function grainTexture(): THREE.CanvasTexture {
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

export const polar = (r: number, a: number) => new THREE.Vector2(Math.cos(a) * r, Math.sin(a) * r);

export const circle = (r: number, x = 0, y = 0) => new THREE.Path().absarc(x, y, r, 0, TAU, true);

export function disc(r: number, holes: THREE.Path[] = []): THREE.Shape {
  const s = new THREE.Shape().absarc(0, 0, r, 0, TAU, false) as THREE.Shape;
  s.holes.push(...holes);
  return s;
}

/** n round holes on a bolt circle. */
export const bolts = (n: number, pcd: number, r: number, phase = 0) =>
  Array.from({ length: n }, (_, i) => {
    const p = polar(pcd, (i / n) * TAU + phase);
    return circle(r, p.x, p.y);
  });

/** Annular sector with rounded corners, centred on angle a. `gap` is a constant flank margin in mm. */
export function sectorPoints(r0: number, r1: number, a: number, span: number, gap: number, round: number): THREE.Vector2[] {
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
export const sectorPath = (...a: Parameters<typeof sectorPoints>) => new THREE.Path(sectorPoints(...a));

/** Extrude from z0 with a small edge break, smooth-shaded except at real edges. */
export function extrude(shape: THREE.Shape | THREE.Shape[], z0: number, len: number, edge = 0.3, seg = 72): THREE.BufferGeometry {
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
export function turned(profile: Array<[number, number]>, seg = 120): THREE.BufferGeometry {
  const area = profile.reduce((s, [r, z], i) => {
    const [r2, z2] = profile[(i + 1) % profile.length];
    return s + r * z2 - r2 * z;
  }, 0);
  if (area < 0) profile = [...profile].reverse();
  const g = new THREE.LatheGeometry(profile.map(([r, z]) => new THREE.Vector2(r, z)), seg);
  g.rotateX(Math.PI / 2);
  return toCreasedNormals(g, 0.5);
}

/** A root with one group per part, and materials owned per part so each can be dimmed on its own. */
export function partKit<K extends string, F extends string>(keys: readonly K[], fin: Record<F, THREE.MeshStandardMaterialParameters>) {
  const root = new THREE.Group();
  const parts = {} as Record<K, THREE.Group>;
  const mats = {} as Record<K, Array<{ m: THREE.MeshStandardMaterial; base: THREE.Color }>>;
  for (const k of keys) {
    parts[k] = new THREE.Group();
    parts[k].name = k;
    mats[k] = [];
    root.add(parts[k]);
  }
  const own = new Map<string, THREE.MeshStandardMaterial>();
  const mat = (k: K, f: F) => {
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
  const add = (k: K, f: F, g: THREE.BufferGeometry, to: THREE.Object3D = parts[k]) => {
    const m = shade(new THREE.Mesh(g, mat(k, f)));
    to.add(m);
    return m;
  };
  /** n copies of a geometry around the axis. */
  const around = (k: K, f: F, g: THREE.BufferGeometry, n: number, pcd: number, phase = 0, to: THREE.Object3D = parts[k]) => {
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
  /** 1 = lit normally, 0 = black and hidden. */
  const light = (key: K, k: number) => {
    parts[key].visible = k > 0.015;
    for (const { m, base } of mats[key]) m.color.copy(base).multiplyScalar(k);
  };
  return { root, parts, mat, add, around, light };
}

/**
 * "How powder metal works" line drawing: powder, press, sinter, finish, inspect.
 * Simple solids filled with the page black, outlined by their creases and silhouettes, so hidden lines drop out.
 */
import * as THREE from "three";
import { LineSegments2 } from "three/examples/jsm/lines/LineSegments2.js";
import { LineSegmentsGeometry } from "three/examples/jsm/lines/LineSegmentsGeometry.js";
import { LineMaterial } from "three/examples/jsm/lines/LineMaterial.js";
import { mergeVertices } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { gearOutline } from "../../src/lib/three/actuator";

const VIEW = new THREE.Vector3(0.5, 0.62, 1).normalize();
const W = 2400;
const H = 1080;

/** Outline segments of a solid already placed in world space: sharp edges plus the silhouette from VIEW. */
function outline(geo: THREE.BufferGeometry): number[] {
  const g = geo.clone();
  for (const k of Object.keys(g.attributes)) if (k !== "position") g.deleteAttribute(k);
  const m = mergeVertices(g, 0.001);
  const pos = m.attributes.position;
  const ix = m.index!;
  const v = (i: number) => new THREE.Vector3().fromBufferAttribute(pos, i);
  const edges = new Map<string, { a: number; b: number; n: THREE.Vector3[] }>();
  for (let t = 0; t < ix.count; t += 3) {
    const id = [ix.getX(t), ix.getX(t + 1), ix.getX(t + 2)];
    const n = v(id[1]).sub(v(id[0])).cross(v(id[2]).sub(v(id[0])));
    if (n.lengthSq() < 1e-9) continue;
    n.normalize();
    for (let e = 0; e < 3; e++) {
      const a = Math.min(id[e], id[(e + 1) % 3]);
      const b = Math.max(id[e], id[(e + 1) % 3]);
      const key = `${a}_${b}`;
      const hit = edges.get(key) ?? { a, b, n: [] };
      hit.n.push(n);
      edges.set(key, hit);
    }
  }
  const out: number[] = [];
  for (const { a, b, n } of edges.values()) {
    const sharp = n.length < 2 || n[0].dot(n[1]) < 0.8;
    const rim = n.length > 1 && n[0].dot(VIEW) > 0 !== n[1].dot(VIEW) > 0;
    if (sharp || rim) out.push(...v(a).toArray(), ...v(b).toArray());
  }
  return out;
}

export function processDrawing(renderer: THREE.WebGLRenderer): string {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x0a0a0a);
  const fill = new THREE.MeshBasicMaterial({ color: 0x0a0a0a, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: 1.5, polygonOffsetUnits: 3 });
  const lit = new THREE.MeshBasicMaterial({ color: 0x6f8798, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: 1.5, polygonOffsetUnits: 3 });
  const thick: number[] = [];
  const thin: number[] = [];
  const gears: number[] = [];
  const solid = (g: THREE.BufferGeometry, x: number, y: number, z: number, accent = false, into = thick) => {
    g.translate(x, y, z);
    scene.add(new THREE.Mesh(g, accent ? lit : fill));
    for (const n of outline(g)) into.push(n); // spread would overflow the stack on big solids
  };
  /** Box from its base centre. */
  const box = (x: number, y: number, z: number, w: number, h: number, d: number, accent = false) => solid(new THREE.BoxGeometry(w, h, d), x, y + h / 2, z, accent);
  const cyl = (x: number, y: number, z: number, r: number, h: number, r2 = r, accent = false) => solid(new THREE.CylinderGeometry(r2, r, h, 48), x, y + h / 2, z, accent);
  const line = (...p: number[]) => thin.push(...p);
  const pipe = (pts: number[][], r: number) =>
    solid(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p))), 40, r, 12), 0, 0, 0);
  /** Louvres on the front (z) face. */
  const vents = (x: number, y: number, z: number, w: number, n: number, gap = 2) => {
    for (let i = 0; i < n; i++) line(x, y + i * gap, z + 0.1, x + w, y + i * gap, z + 0.1);
  };
  const frame = (x: number, y: number, z: number, w: number, h: number) =>
    line(x, y, z, x + w, y, z, x + w, y, z, x + w, y + h, z, x + w, y + h, z, x, y + h, z, x, y + h, z, x, y, z);
  const gear = (x: number, y: number, z: number, s = 1, accent = false, h = 4) => {
    const shape = new THREE.Shape(gearOutline(16, 6.6, 9).map((p) => p.multiplyScalar(s)));
    shape.holes.push(new THREE.Path().absarc(0, 0, 2.6 * s, 0, Math.PI * 2, true));
    solid(new THREE.ExtrudeGeometry(shape, { depth: h, bevelEnabled: false, curveSegments: 24 }).rotateX(-Math.PI / 2), x, y, z, accent, gears);
  };
  /** Roller conveyor along X, top at y = 40. */
  const belt = (x0: number, x1: number, z = 0, w = 30) => {
    const c = (x0 + x1) / 2;
    box(c, 34, z, x1 - x0, 5, w);
    for (let x = x0 + 4; x < x1 - 1; x += 4) line(x, 39.1, z - w / 2 + 2, x, 39.1, z + w / 2 - 2);
    line(x0, 36, z + w / 2 + 0.1, x1, 36, z + w / 2 + 0.1);
    for (let x = x0 + 6; x <= x1 - 5; x += Math.max(20, (x1 - x0 - 12) / Math.round((x1 - x0) / 50))) {
      box(x, 0, z + w / 2 - 3, 3, 34, 3);
      box(x, 0, z - w / 2 + 3, 3, 34, 3);
    }
  };

  // 1 Powder: cone blender on a stand, drums, feed pipe to the press.
  const px = -262;
  for (const [dx, dz] of [[-24, 20], [24, 20], [-24, -20], [24, -20]]) box(px + dx, 0, dz, 4, 78, 4);
  box(px, 78, 0, 54, 4, 46);
  cyl(px, 44, 0, 4, 34, 20);
  cyl(px, 38, 0, 4, 6);
  cyl(px, 82, 0, 21, 28);
  cyl(px, 110, 0, 23, 4);
  cyl(px, 114, 0, 6, 8);
  for (const [dx, dz] of [[-44, 34], [-14, 46], [-62, 4]]) {
    cyl(px + dx, 0, dz, 12, 30);
    cyl(px + dx, 30, dz, 12.8, 2);
  }
  pipe([[px, 118, 0], [px + 30, 142, 0], [px + 78, 136, 0], [px + 104, 112, 0]], 3);

  // 2 Press: four-post frame, ram and punch over the die table, part on the die.
  const qx = -142;
  box(qx, 0, 0, 68, 36, 52);
  vents(qx - 28, 8, 26, 22, 7);
  frame(qx + 4, 6, 26.1, 24, 22);
  box(qx, 36, 0, 74, 6, 58);
  cyl(qx, 42, 0, 19, 5);
  gear(qx, 47, 0, 1.15, true, 5);
  for (const [dx, dz] of [[-29, 21], [29, 21], [-29, -21], [29, -21]]) cyl(qx + dx, 42, dz, 3.6, 76);
  cyl(qx, 66, 0, 11.5, 16);
  box(qx, 82, 0, 66, 9, 50);
  cyl(qx, 91, 0, 9, 27);
  box(qx, 118, 0, 78, 22, 60);
  vents(qx - 30, 124, 30, 26, 6);
  cyl(qx, 140, 0, 15, 12);
  cyl(qx, 152, 0, 17, 3);
  box(qx + 48, 0, 38, 5, 46, 5);
  box(qx + 48, 46, 38, 20, 24, 8);
  frame(qx + 41, 56, 42.1, 14, 10);
  for (let i = 0; i < 4; i++) frame(qx + 41 + i * 3.8, 50, 42.1, 2, 2);

  // 3 Sinter: belt furnace. Green parts in, solid parts out.
  belt(-96, 128);
  gear(-86, 39, 0);
  gear(-62, 39, 0);
  const fx = 16;
  box(fx, 26, 0, 116, 56, 54);
  box(fx, 82, 0, 122, 5, 60);
  for (let i = -1; i <= 1; i++) {
    cyl(fx + i * 36, 87, 0, 8, 6);
    cyl(fx + i * 36, 93, 0, 5, 30);
    cyl(fx + i * 36, 123, 0, 7, 3);
    frame(fx + i * 37 - 15, 34, 27.1, 30, 40);
    vents(fx + i * 37 - 10, 40, 27, 20, 6, 2.4);
    frame(fx + i * 37 - 6, 60, 27.1, 12, 8);
  }
  box(fx - 62, 34, 0, 10, 30, 38);
  box(fx + 62, 34, 0, 10, 30, 38);
  gear(88, 39, 0);
  gear(112, 39, 0);

  // 4 Finish: CNC cell with a spindle over a fixtured part.
  const cx = 180;
  box(cx, 0, -8, 84, 116, 58);
  box(cx, 116, -8, 88, 5, 62);
  frame(cx - 36, 42, 21.1, 50, 62);
  frame(cx - 32, 46, 21.1, 42, 54);
  box(cx - 11, 82, 21, 14, 18, 4);
  cyl(cx - 11, 70, 24, 3.4, 12);
  box(cx - 11, 46, 25, 40, 4, 10);
  gear(cx - 11, 50, 25, 0.8, true, 5);
  frame(cx + 20, 62, 21.1, 16, 36);
  frame(cx + 22.5, 80, 21.1, 11, 14);
  for (let r = 0; r < 3; r++) for (let i = 0; i < 3; i++) frame(cx + 23 + i * 3.6, 66 + r * 4, 21.1, 2.2, 2.2);
  vents(cx - 34, 10, 21, 30, 10);
  vents(cx + 6, 10, 21, 30, 10);
  cyl(cx + 32, 121, -26, 2.4, 14, 2.4, true);

  // 5 Inspect: granite table, height gauge, trays of matched parts.
  const ix = 290;
  for (const dx of [-38, 38]) for (const dz of [-16, 22]) box(ix + dx, 0, dz, 5, 34, 5);
  box(ix, 34, 3, 92, 8, 52);
  box(ix - 30, 42, -8, 16, 4, 16);
  cyl(ix - 30, 46, -12, 2.2, 54);
  box(ix - 26, 72, -9, 16, 9, 9);
  cyl(ix - 21, 61, -6, 1.2, 11);
  gear(ix - 21, 42, 14, 0.9, true, 5);
  box(ix + 18, 42, 3, 50, 3, 42);
  for (let i = 0; i < 3; i++) for (let j = 0; j < 2; j++) gear(ix + 2 + i * 16, 45, -7 + j * 19, 0.8);

  const add = (pts: number[], width: number, color: number) => {
    const m = new LineMaterial({ color, linewidth: width });
    m.resolution.set(W, H);
    scene.add(new LineSegments2(new LineSegmentsGeometry().setPositions(pts), m));
  };
  add(thick, 2.4, 0xf1efe9);
  add(gears, 1.5, 0xf1efe9);
  add(thin, 1.5, 0x9b9a95);

  const half = 372;
  const cam = new THREE.OrthographicCamera(-half, half, (half * H) / W, (-half * H) / W, 1, 4000);
  const at = new THREE.Vector3(12, 58, 0);
  cam.position.copy(at).addScaledVector(VIEW, 1500);
  cam.lookAt(at);
  renderer.toneMapping = THREE.NoToneMapping;
  renderer.setPixelRatio(1);
  renderer.setSize(W, H);
  renderer.render(scene, cam);

  // Station numbers, matching the list under the picture.
  const c = document.createElement("canvas");
  c.width = W;
  c.height = H;
  const g = c.getContext("2d")!;
  g.drawImage(renderer.domElement, 0, 0);
  g.fillStyle = "#86847e";
  g.font = "500 30px 'IBM Plex Mono', monospace";
  g.textAlign = "center";
  ([[px, 150], [qx, 178], [fx, 150], [cx, 152], [ix, 118]] as const).forEach(([x, y], i) => {
    const p = new THREE.Vector3(x, y, 0).project(cam);
    g.fillText(`0${i + 1}`, (p.x * 0.5 + 0.5) * W, (-p.y * 0.5 + 0.5) * H);
  });
  return c.toDataURL("image/jpeg", 0.88);
}

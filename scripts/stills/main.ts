/** Renders the still images on /rotors and /valves from the same models as the live pages. Run with scripts/stills/render.mjs. */
import * as THREE from "three";
import { toCreasedNormals } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { studioScene } from "../../src/lib/three/scene";
import { buildActuator, gearOutline, PART_KEYS, type PartKey } from "../../src/lib/three/actuator";
import { buildValve, VALVE_KEYS, VALVE_POWDER, type ValveKey } from "../../src/lib/three/valve";
import { VALVE_EXPLODED } from "../../src/scripts/valves3d";
import { processDrawing } from "./process";

const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
renderer.toneMapping = THREE.NeutralToneMapping;
renderer.toneMappingExposure = 1.15;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
document.body.append(renderer.domElement);
const scene = new THREE.Scene();
scene.environment = new THREE.PMREMGenerator(renderer).fromScene(studioScene(), 0.02).texture;
scene.environmentIntensity = 0.8;
const key = new THREE.DirectionalLight(0xffffff, 1.5);
key.position.set(-120, 260, 300);
key.castShadow = true;
key.shadow.mapSize.setScalar(4096);
Object.assign(key.shadow.camera, { left: -260, right: 260, top: 200, bottom: -200, near: 10, far: 800 });
key.shadow.normalBias = 0.35;
scene.add(key);

/** Dark studio sweep: a soft pool of light behind the part. */
function backdrop(): THREE.CanvasTexture {
  const c = document.createElement("canvas");
  c.width = c.height = 512;
  const g = c.getContext("2d")!;
  const r = g.createRadialGradient(256, 270, 20, 256, 270, 330);
  r.addColorStop(0, "#1d2124");
  r.addColorStop(1, "#060709");
  g.fillStyle = r;
  g.fillRect(0, 0, 512, 512);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

const camera = new THREE.PerspectiveCamera(24, 1, 10, 5000);
function shoot(w: number, h: number, dir: number[], view: number, target: number[], shift = 0): string {
  renderer.setPixelRatio(1);
  renderer.setSize(w, h);
  camera.aspect = w / h;
  const t = new THREE.Vector3().fromArray(target);
  camera.position.copy(t).addScaledVector(new THREE.Vector3().fromArray(dir).normalize(), view / 2 / Math.tan((12 * Math.PI) / 180));
  camera.lookAt(t);
  camera.setViewOffset(w, h, -shift * w, 0, w, h);
  renderer.render(scene, camera);
  return renderer.domElement.toDataURL("image/jpeg", 0.9);
}

function pressTool(): THREE.Group {
  const g = new THREE.Group();
  const steel = new THREE.MeshStandardMaterial({ color: 0x9a9fa3, metalness: 1, roughness: 0.32, side: THREE.DoubleSide });
  const dark = new THREE.MeshStandardMaterial({ color: 0x5b6065, metalness: 0.9, roughness: 0.42, side: THREE.DoubleSide });
  const part = new THREE.MeshStandardMaterial({ color: 0xc4c6c7, metalness: 1, roughness: 0.5 });
  const put = (geo: THREE.BufferGeometry, m: THREE.Material, y = 0) => {
    const o = new THREE.Mesh(toCreasedNormals(geo, 0.5), m);
    o.castShadow = o.receiveShadow = true;
    o.position.y = y;
    g.add(o);
  };
  const up = (s: THREE.Shape, y0: number, len: number) => {
    const e = new THREE.ExtrudeGeometry(s, { depth: len, bevelEnabled: true, bevelSize: 0.3, bevelOffset: -0.3, bevelThickness: 0.3, bevelSegments: 1, curveSegments: 64 });
    return e.rotateX(-Math.PI / 2).translate(0, y0, 0);
  };
  const gear = () => gearOutline(27, 12.25, 14.5);
  // Die and shrink ring, front half cut away on z = 0; the cavity keeps the tooth form.
  const half = (r: number, inner: THREE.Vector2[]) => {
    const s = new THREE.Shape();
    s.absarc(0, 0, r, 0, Math.PI, false);
    inner.forEach((p) => s.lineTo(p.x, p.y));
    return s;
  };
  const cavity = gear().filter((p) => p.y >= 0).sort((a, b) => Math.atan2(b.y, b.x) - Math.atan2(a.y, a.x));
  // Sorting by angle scrambles radial steps on undercut roots only; these teeth have none.
  put(up(half(27, cavity), -22, 22), steel);
  const arc = Array.from({ length: 65 }, (_, i) => new THREE.Vector2(Math.cos(Math.PI - (i / 64) * Math.PI) * 27.2, Math.sin((i / 64) * Math.PI) * 27.2));
  put(up(half(46, arc), -22, 22), dark);
  const solid = (bore: number) => {
    const s = new THREE.Shape(gear());
    s.holes.push(new THREE.Path().absarc(0, 0, bore, 0, Math.PI * 2, true));
    return s;
  };
  put(up(solid(4.1), 1.5, 9), part);
  put(up(solid(4.2), -40, 41), steel);
  put(up(solid(4.2), 30, 30), steel);
  put(new THREE.CylinderGeometry(20, 20, 9, 96), dark, 64);
  put(new THREE.CylinderGeometry(20, 20, 7, 96), dark, -43);
  put(new THREE.CylinderGeometry(4, 4, 58, 64), steel, -10.5);
  return g;
}

function rotorStills(): Record<string, string> {
  const unit = buildActuator();
  scene.add(unit.root);
  const only = (keys: PartKey[]) => PART_KEYS.forEach((k) => unit.light(k, keys.includes(k) ? 1 : 0));
  const out: Record<string, string> = {};
  scene.background = backdrop();
  only(["rotor"]);
  out.rotor = shoot(1200, 1200, [0.5, 0.35, 0.8], 104, [0, 0, -10]);
  only(["sun", "planets"]);
  out.gears = shoot(1200, 1200, [-0.45, 0.4, 0.8], 92, [0, 0, 20]);
  only(["ring"]);
  out.ring = shoot(1200, 1200, [-0.55, 0.3, 0.78], 114, [0, 0, 21]);
  only(["disc", "plate"]);
  unit.parts.disc.position.set(-9, -9, 24);
  unit.parts.plate.position.set(9, 9, 0);
  out.brake = shoot(1200, 1200, [0.4, 0.34, 0.85], 108, [0, 0, -10]);
  unit.parts.disc.position.set(0, 0, 0);
  unit.parts.plate.position.set(0, 0, 0);
  // Poster behind the live canvas: the overview shot, exploded.
  scene.background = new THREE.Color(0x040507);
  const z: Record<PartKey, number> = { cover: 118, ring: 73, planets: 73, sun: 73, stator: 24, rotor: -21, disc: -57, plate: -84, housing: -122 };
  for (const k of PART_KEYS) {
    unit.light(k, ["cover", "stator", "housing"].includes(k) ? 0.6 : 1);
    unit.parts[k].position.z = z[k];
  }
  out.exploded = shoot(1600, 1000, [0.7, 0.36, 0.78], 300, [0, 0, 3], 0.2);
  scene.remove(unit.root);
  const press = pressTool();
  scene.add(press);
  scene.background = backdrop();
  out.press = shoot(1200, 1400, [0.32, 0.42, 0.85], 142, [0, 9, 0]);
  out.process = processDrawing(renderer);
  return out;
}
/** One lit part at a time, then the exploded poster. `lean` tips the axis back from the camera. */
function valveStills(): Record<string, string> {
  const unit = buildValve();
  const holder = new THREE.Group();
  holder.add(unit.root);
  scene.add(holder);
  unit.flux(0, 0);
  const one = (key: ValveKey, dir: number[], view: number, z: number, lean: number) => {
    for (const k of VALVE_KEYS) unit.light(k, k === key ? 1 : 0, 1);
    holder.rotation.x = lean;
    return shoot(1200, 1200, dir, view, new THREE.Vector3(0, 0, z).applyEuler(holder.rotation).toArray());
  };
  const out: Record<string, string> = {};
  scene.background = backdrop();
  out.armature = one("armature", [-0.7, 0.3, 0.62], 40, 49, -0.7);
  out.pole = one("pole", [-0.6, 0.35, 0.7], 36, 23, -0.5);
  out.washer = one("washerB", [-0.5, 0.35, 0.78], 48, 66.5, -0.35);
  out.seat = one("seat", [-0.5, 0.4, 0.76], 22, -72.5, -0.4);
  out.nut = one("nut", [-0.5, 0.45, 0.74], 32, 73, -0.4);
  scene.background = new THREE.Color(0x040507);
  for (const k of VALVE_KEYS) {
    unit.parts[k].position.z = VALVE_EXPLODED[k];
    unit.light(k, VALVE_POWDER.includes(k) ? 1 : 0.66, 1);
  }
  holder.rotation.x = -0.84;
  out.exploded = shoot(1600, 1000, [-0.93, 0.1, 0.36], 326, new THREE.Vector3(0, 0, 54).applyEuler(holder.rotation).toArray(), 0.19);
  scene.remove(holder);
  return out;
}

function stills(set?: string): Record<string, string> {
  const named = (dir: string, images: Record<string, string>) => Object.fromEntries(Object.entries(images).map(([k, v]) => [`${dir}/${k}`, v]));
  return { ...(set === "valves" ? {} : named("rotors", rotorStills())), ...(set === "rotors" ? {} : named("valves", valveStills())) };
}
(window as unknown as { stills: typeof stills }).stills = stills;

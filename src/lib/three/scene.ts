/**
 * three.js viewer for the parametric manifold.
 *
 * Look is based on published in-rack manifolds (Vertiv CoolChip, nVent
 * RackChiller, CoolIT): brushed square stainless headers, one hand-mate
 * coupling per U on the front face with a thin supply/return indicator
 * collar, isolation ball valve + hose barb at the feed end, air bleeder at the
 * high end, drain at the low end, PDU-style mounting buttons on the back.
 */
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { EffectComposer } from "three/examples/jsm/postprocessing/EffectComposer.js";
import { RenderPass } from "three/examples/jsm/postprocessing/RenderPass.js";
import { GTAOPass } from "three/examples/jsm/postprocessing/GTAOPass.js";
import { OutputPass } from "three/examples/jsm/postprocessing/OutputPass.js";
import type { ManifoldModel } from "./model";

export type ViewMode = "render" | "lines";

export interface ViewerOptions {
  /** Backdrop / fog colour. */
  background?: number;
  /** Studio floor colour. */
  floor?: number;
  /** Lay the set horizontally (headers along X, couplings toward the camera). */
  horizontal?: boolean;
  /** Cheaper settings for phones: no AO pass, smaller shadow map, 1.5x pixel ratio cap. */
  lite?: boolean;
  /** Called after every frame (hotspot overlays project here). */
  onFrame?: () => void;
}
export type CameraPreset = "hero" | "iso" | "front" | "side" | "detail";

/* ---------- materials ---------- */

function brushedTexture(): THREE.CanvasTexture {
  const c = document.createElement("canvas");
  c.width = 64;
  c.height = 1024;
  const g = c.getContext("2d")!;
  g.fillStyle = "#808080";
  g.fillRect(0, 0, c.width, c.height);
  // Long streaks along the tube axis (texture V).
  for (let i = 0; i < 900; i++) {
    const x = Math.random() * c.width;
    const v = 110 + Math.random() * 60;
    g.strokeStyle = `rgba(${v},${v},${v},${0.25 + Math.random() * 0.35})`;
    g.lineWidth = Math.random() * 1.2;
    const y = Math.random() * c.height;
    g.beginPath();
    g.moveTo(x, y);
    g.lineTo(x + (Math.random() - 0.5) * 0.6, y + 80 + Math.random() * 500);
    g.stroke();
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

function textTexture(lines: string[], w = 512, h = 128, color = "#2b2d2e"): THREE.CanvasTexture {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const g = c.getContext("2d")!;
  g.clearRect(0, 0, w, h);
  g.fillStyle = color;
  g.textAlign = "center";
  g.textBaseline = "middle";
  const fs = Math.floor(h / (lines.length + 0.6));
  lines.forEach((l, i) => {
    g.font = `${i === 0 ? 700 : 500} ${i === 0 ? fs : fs * 0.62}px "Helvetica Neue", Arial, sans-serif`;
    g.fillText(l, w / 2, (h / (lines.length + 1)) * (i + 1));
  });
  const t = new THREE.CanvasTexture(c);
  t.anisotropy = 8;
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

interface Mats {
  steel: THREE.MeshPhysicalMaterial;
  steelDark: THREE.MeshPhysicalMaterial;
  machined: THREE.MeshPhysicalMaterial;
  knurl: THREE.MeshPhysicalMaterial;
  cast: THREE.MeshPhysicalMaterial;
  weld: THREE.MeshPhysicalMaterial;
  rubber: THREE.MeshPhysicalMaterial;
  supply: THREE.MeshPhysicalMaterial;
  ret: THREE.MeshPhysicalMaterial;
  bore: THREE.MeshStandardMaterial;
  grip: THREE.MeshPhysicalMaterial;
  white: THREE.MeshBasicMaterial;
}

/** Fine noise used for bump on rubber and weld ripples. */
function noiseTexture(size = 256, ripple = false): THREE.CanvasTexture {
  const c = document.createElement("canvas");
  c.width = c.height = size;
  const g = c.getContext("2d")!;
  const img = g.createImageData(size, size);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      let v = 128 + (Math.random() - 0.5) * 70;
      // TIG weld: overlapping crescents ("stacked dimes") along U.
      if (ripple) v = 128 + 90 * Math.sin(((x + 0.5 * Math.sin(y / 9) * 8) / size) * Math.PI * 2 * 22) + (Math.random() - 0.5) * 30;
      const i = (y * size + x) * 4;
      img.data[i] = img.data[i + 1] = img.data[i + 2] = v;
      img.data[i + 3] = 255;
    }
  }
  g.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

/** Diamond knurl as a bump map. */
function knurlTexture(): THREE.CanvasTexture {
  const c = document.createElement("canvas");
  c.width = c.height = 128;
  const g = c.getContext("2d")!;
  g.fillStyle = "#fff";
  g.fillRect(0, 0, 128, 128);
  g.strokeStyle = "#000";
  g.lineWidth = 3;
  for (let i = -128; i <= 256; i += 16) {
    g.beginPath();
    g.moveTo(i, 0);
    g.lineTo(i + 128, 128);
    g.moveTo(i, 128);
    g.lineTo(i + 128, 0);
    g.stroke();
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(10, 1.5);
  return t;
}

function makeMats(): Mats {
  const brushed = brushedTexture();
  brushed.repeat.set(1, 6);
  const phys = (o: THREE.MeshPhysicalMaterialParameters) => new THREE.MeshPhysicalMaterial(o);
  const rubberBump = noiseTexture(256);
  rubberBump.repeat.set(4, 40);
  const weldBump = noiseTexture(256, true);
  weldBump.repeat.set(4, 1);
  return {
    // 2B/#4 brushed 304/316: strongly anisotropic, grain along the tube axis.
    steel: phys({
      color: 0xc8cbce,
      metalness: 1,
      roughness: 0.34,
      roughnessMap: brushed,
      bumpMap: brushed,
      bumpScale: 0.25,
      anisotropy: 0.85,
      anisotropyRotation: Math.PI / 2,
      envMapIntensity: 1.1,
    }),
    steelDark: phys({ color: 0xaeb2b5, metalness: 1, roughness: 0.3, envMapIntensity: 1 }),
    // Turned/machined stainless: brighter, tighter highlights.
    machined: phys({ color: 0xdfe1e3, metalness: 1, roughness: 0.14, anisotropy: 0.5, envMapIntensity: 1.15 }),
    // Investment-cast 316 valve body: satin, no grain.
    cast: phys({ color: 0xbfc2c4, metalness: 1, roughness: 0.48, bumpMap: rubberBump, bumpScale: 0.3 }),
    knurl: phys({ color: 0xc9ccce, metalness: 1, roughness: 0.3, bumpMap: knurlTexture(), bumpScale: 1.2 }),
    // Passivated TIG weld: slightly duller, faint straw tint, rippled.
    weld: phys({ color: 0xb9b4aa, metalness: 1, roughness: 0.42, bumpMap: weldBump, bumpScale: 1.5 }),
    rubber: phys({ color: 0x18191a, metalness: 0, roughness: 0.62, bumpMap: rubberBump, bumpScale: 0.6, sheen: 0.3, sheenRoughness: 0.8, sheenColor: 0x444444 }),
    // Indicator collars: muted, like anodised rings on real couplings.
    supply: phys({ color: 0x3f5f78, metalness: 0.7, roughness: 0.32, clearcoat: 0.6 }),
    ret: phys({ color: 0x7a3c36, metalness: 0.7, roughness: 0.32, clearcoat: 0.6 }),
    bore: new THREE.MeshStandardMaterial({ color: 0x1d1e1f, metalness: 0.6, roughness: 0.55 }),
    grip: phys({ color: 0x202224, metalness: 0, roughness: 0.55, clearcoat: 0.2 }),
    white: new THREE.MeshBasicMaterial({ color: 0xffffff }),
  };
}

/* ---------- geometry helpers ---------- */

const cyl = (r: number, len: number, seg = 32, r2 = r) => new THREE.CylinderGeometry(r2, r, len, seg);
/** Hex with chamfered corners (like a real nut/flat), axis along Y, centred. */
function hex(af: number, len: number): THREE.BufferGeometry {
  const r = af / Math.sqrt(3);
  const shape = new THREE.Shape();
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + Math.PI / 6;
    const x = Math.cos(a) * r;
    const y = Math.sin(a) * r;
    if (i === 0) shape.moveTo(x, y);
    else shape.lineTo(x, y);
  }
  shape.closePath();
  const bev = Math.min(0.9, len * 0.12, af * 0.04);
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: Math.max(0.1, len - 2 * bev),
    bevelEnabled: true,
    bevelThickness: bev,
    bevelSize: bev,
    bevelSegments: 2,
    curveSegments: 1,
  });
  geo.translate(0, 0, -(len - 2 * bev) / 2);
  geo.rotateX(-Math.PI / 2);
  geo.computeVertexNormals();
  return geo;
}

/** Turned part from a (radius, axial) profile, axis along Y starting at y = 0. */
function lathe(profile: Array<[number, number]>, seg = 56): THREE.BufferGeometry {
  return new THREE.LatheGeometry(
    profile.map(([r, y]) => new THREE.Vector2(r, y)),
    seg,
  );
}

function mesh(geo: THREE.BufferGeometry, mat: THREE.Material): THREE.Mesh {
  const m = new THREE.Mesh(geo, mat);
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
}

/** Cylinder whose axis points along +Z starting at z0. */
function zCyl(geo: THREE.BufferGeometry, mat: THREE.Material, z0: number, len: number): THREE.Mesh {
  const m = mesh(geo, mat);
  m.rotation.x = Math.PI / 2;
  m.position.z = z0 + len / 2;
  return m;
}

/** Hand-mate coupling socket, pointing +Z from the tube front face. */
function coupling(model: ManifoldModel, mats: Mats, side: "S" | "R", geo: CouplingGeo): THREE.Group {
  const q = model.qdc;
  const g = new THREE.Group();
  const add = (gg: THREE.BufferGeometry, m: THREE.Material) => {
    const x = mesh(gg, m);
    x.rotation.x = Math.PI / 2;
    g.add(x);
  };
  add(geo.weld, mats.weld);
  add(geo.boss, mats.machined);
  add(geo.hex, mats.steelDark);
  if (q.plug) return g;
  add(geo.body, mats.machined);
  add(geo.sleeve, mats.knurl);
  add(geo.collar, side === "S" ? mats.supply : mats.ret);
  add(geo.nose, mats.machined);
  add(geo.bore, mats.bore);
  return g;
}

interface CouplingGeo {
  weld: THREE.BufferGeometry;
  boss: THREE.BufferGeometry;
  hex: THREE.BufferGeometry;
  body: THREE.BufferGeometry;
  sleeve: THREE.BufferGeometry;
  collar: THREE.BufferGeometry;
  nose: THREE.BufferGeometry;
  bore: THREE.BufferGeometry;
}

/** Shared geometry for every coupling in the assembly (one set per build). */
function couplingGeo(model: ManifoldModel): CouplingGeo {
  const q = model.qdc;
  const rs = model.ports.spotfaceDia.value / 2;
  // Fillet weld ring where the boss meets the tube face.
  const weld = new THREE.TorusGeometry(rs - 0.6, 1.5, 10, 48);
  weld.rotateX(Math.PI / 2);
  weld.translate(0, 0.4, 0);
  const boss = lathe([
    [0, 0],
    [rs, 0],
    [rs, 2.2],
    [rs - 0.6, 2.8],
    [0, 2.8],
  ]);
  const hx = hex(q.hexAF, q.hexLen);
  hx.translate(0, 2.8 + q.hexLen / 2, 0);
  const z0 = 2.8 + q.hexLen;
  const r = q.bodyDia / 2;
  const L = Math.max(10, q.length - q.hexLen - 2.8);
  // Body neck with chamfers up to the sleeve.
  const body = lathe([
    [0, z0],
    [r * 0.78, z0],
    [r * 0.78, z0 + L * 0.16],
    [r * 0.9, z0 + L * 0.2],
    [r * 0.9, z0 + L * 0.24],
    [0, z0 + L * 0.24],
  ]);
  const s0 = z0 + L * 0.24;
  const s1 = s0 + L * 0.44;
  const sleeve = lathe([
    [r * 0.9, s0],
    [r, s0 + 1],
    [r, s1 - 1],
    [r * 0.94, s1],
  ]);
  const collar = lathe([
    [r * 0.94, s1],
    [r * 0.97, s1 + 0.4],
    [r * 0.97, s1 + 2.6],
    [r * 0.92, s1 + 3],
  ]);
  const n0 = s1 + 3;
  const tipZ = z0 + L;
  const nose = lathe([
    [r * 0.92, n0],
    [r * 0.88, n0 + 0.6],
    [r * 0.88, tipZ - 2.4],
    [r * 0.8, tipZ - 0.6],
    [r * 0.72, tipZ],
    [r * 0.46, tipZ],
    [r * 0.44, tipZ - 1],
  ]);
  const bore = new THREE.CircleGeometry(r * 0.45, 40);
  bore.rotateX(-Math.PI / 2);
  bore.translate(0, tipZ - 1, 0);
  // Poppet face inside the bore.
  return { weld, boss, hex: hx, body, sleeve, collar, nose, bore };
}

function hoseCurve(from: THREE.Vector3, len: number, dir: 1 | -1): THREE.CatmullRomCurve3 {
  // Out of the coupling, sag downward and toward the server side.
  const p0 = from.clone();
  const p1 = from.clone().add(new THREE.Vector3(0, 0, 90));
  const p2 = from.clone().add(new THREE.Vector3(dir * 40, -len * 0.22, len * 0.42));
  const p3 = from.clone().add(new THREE.Vector3(dir * 70, -len * 0.28, len * 0.72));
  return new THREE.CatmullRomCurve3([p0, p1, p2, p3]);
}

/* ---------- assembly ---------- */

export function buildAssembly(model: ManifoldModel, mats: Mats): THREE.Group {
  const root = new THREE.Group();
  const L = model.length.value;
  const T = model.tube.size.value;
  const front = T / 2;
  const gap = model.headerGap.value;

  const cgeo = couplingGeo(model);
  (["S", "R"] as const).forEach((side, idx) => {
    const h = new THREE.Group();
    h.position.x = idx * gap;
    root.add(h);

    const tube = mesh(new RoundedBoxGeometry(T, L - 8, T, 6, 3.5), mats.steel);
    tube.position.y = L / 2;
    h.add(tube);

    // End caps: plate, perimeter TIG bead.
    for (const end of [0, 1]) {
      const cap = mesh(new RoundedBoxGeometry(T - 1, 6, T - 1, 3, 1.2), mats.steelDark);
      cap.position.y = end ? L - 3 : 3;
      const bead = mesh(new RoundedBoxGeometry(T + 2.2, 3.4, T + 2.2, 3, 1.7), mats.weld);
      bead.position.y = end ? L - 5.5 : 5.5;
      h.add(cap, bead);
    }

    // Couplings, one per port.
    for (const y of model.ports.positions) {
      const c = coupling(model, mats, side, cgeo);
      c.position.set(0, y, front);
      h.add(c);
    }

    // Laser-etched marking on the front face, between end and first port.
    const label = new THREE.Mesh(
      new THREE.PlaneGeometry(T * 0.9, T * 0.9 * 0.5),
      new THREE.MeshBasicMaterial({
        map: textTexture([side === "S" ? "SUPPLY" : "RETURN", model.partNo], 512, 256, "#3b3e41"),
        opacity: 0.8,
        transparent: true,
        depthWrite: false,
      }),
    );
    label.rotation.z = Math.PI / 2;
    label.position.set(0, model.ports.positions[model.ports.positions.length - 1] + 70, front + 0.2);
    h.add(label);
    const brand = new THREE.Mesh(
      new THREE.PlaneGeometry(T * 0.85, T * 0.85 * 0.25),
      new THREE.MeshBasicMaterial({ map: textTexture(["RIVIT"], 512, 128, "#3b3e41"), transparent: true, opacity: 0.8, depthWrite: false }),
    );
    brand.rotation.z = Math.PI / 2;
    brand.position.set(0, model.ports.positions[0] - 60, front + 0.2);
    h.add(brand);

    // Mounting buttons on the back face.
    for (const y of model.brackets.positions) {
      const stem = zCyl(cyl(5, 8), mats.steelDark, -front - 8, 8);
      const head = zCyl(cyl(model.brackets.width.value / 2, 4, 32), mats.machined, -front - 12, 4);
      stem.position.y = head.position.y = y;
      h.add(stem, head);
    }

    // Feed end: stub -> ball valve -> hose barb -> hose.
    const feedTop = model.inlet.end === "TOP";
    const sgn = feedTop ? 1 : -1;
    const yEnd = feedTop ? L : 0;
    const feed = new THREE.Group();
    feed.position.y = yEnd;
    feed.scale.y = sgn;
    h.add(feed);
    const od = model.inlet.od.value;
    let y = 0;
    const stub = mesh(cyl(od / 2, model.inlet.stubLen.value), mats.steel);
    stub.position.y = y + model.inlet.stubLen.value / 2;
    feed.add(stub);
    y += model.inlet.stubLen.value;
    const vLen = model.inlet.valveLen.value;
    // Three-piece ball valve: hex end caps, round centre body with four
    // through-bolts, stem and flat lever (parallel to flow = open).
    const nutA = mesh(hex(46, 18), mats.steelDark);
    nutA.position.y = y + 9;
    const bodyV = mesh(cyl(27, vLen - 36, 40), mats.cast);
    bodyV.position.y = y + vLen / 2;
    const nutB = mesh(hex(46, 18), mats.steelDark);
    nutB.position.y = y + vLen - 9;
    feed.add(nutA, bodyV, nutB);
    for (const [bx, bz] of [
      [21, 21],
      [-21, 21],
      [21, -21],
      [-21, -21],
    ]) {
      const bolt = mesh(cyl(3.2, vLen - 4, 12), mats.steelDark);
      bolt.position.set(bx, y + vLen / 2, bz);
      feed.add(bolt);
    }
    const pad = mesh(new RoundedBoxGeometry(22, 22, 10, 2, 1.5), mats.cast);
    pad.position.set(0, y + vLen / 2, 30);
    const stemV = mesh(cyl(5, 16), mats.steelDark);
    stemV.rotation.x = Math.PI / 2;
    stemV.position.set(0, y + vLen / 2, 42);
    const stemNut = mesh(hex(13, 6), mats.steelDark);
    stemNut.rotation.x = Math.PI / 2;
    stemNut.position.set(0, y + vLen / 2, 51);
    const lever = mesh(new THREE.BoxGeometry(16, 150, 3), mats.steel);
    lever.position.set(0, y + vLen / 2 + 62, 49);
    const grip = mesh(new RoundedBoxGeometry(20, 80, 9, 2, 3), mats.grip);
    grip.position.set(0, y + vLen / 2 + 98, 49);
    feed.add(pad, stemV, stemNut, lever, grip);
    y += vLen;
    const barbLen = model.inlet.barbLen.value;
    for (let i = 0; i < 4; i++) {
      const b = mesh(cyl(15, barbLen / 4, 32, 12), mats.machined);
      b.position.y = y + (i + 0.5) * (barbLen / 4);
      feed.add(b);
    }
    y += barbLen;
    const hosePath = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, y - 30, 0),
      new THREE.Vector3(0, y + 120, 0),
      new THREE.Vector3(0, y + 240, -60),
      new THREE.Vector3(0, y + 300, -220),
    ]);
    const hose = mesh(new THREE.TubeGeometry(hosePath, 48, 19, 20), mats.rubber);
    feed.add(hose);
    // Crimped hose ferrule.
    const ferrule = mesh(
      lathe([
        [19, y - 26],
        [22.5, y - 25],
        [22.5, y - 20],
        [21.6, y - 19],
        [22.5, y - 18],
        [22.5, y - 13],
        [21.6, y - 12],
        [22.5, y - 11],
        [22.5, y - 6],
        [19.5, y - 4],
      ]),
      mats.machined,
    );
    feed.add(ferrule);
    // Fillet weld where the stub meets the end cap.
    const stubWeld = mesh(new THREE.TorusGeometry(od / 2 + 0.4, 2, 10, 48), mats.weld);
    stubWeld.rotation.x = Math.PI / 2;
    stubWeld.position.y = 1;
    feed.add(stubWeld);

    // Air bleeder at the high end, drain at the low end.
    const fittings: Array<{ top: boolean; m: { bossDia: { value: number }; bossLen: { value: number } }; vent: boolean }> = [
      { top: true, m: model.vent, vent: true },
      { top: false, m: model.drain, vent: false },
    ];
    for (const f of fittings) {
      const atFeedEnd = f.top === feedTop;
      const grp = new THREE.Group();
      const r = f.m.bossDia.value / 2;
      const len = f.m.bossLen.value;
      const boss = mesh(cyl(r, len * 0.5), mats.machined);
      boss.position.y = len * 0.25;
      const hx = mesh(hex(r * 1.6, len * 0.25), mats.steelDark);
      hx.position.y = len * 0.5 + len * 0.125;
      const cap = mesh(cyl(r * 0.8, len * 0.25), f.vent ? mats.machined : mats.grip);
      cap.position.y = len * 0.875;
      grp.add(boss, hx, cap);
      if (atFeedEnd) {
        // Side face, close to the end.
        grp.rotation.z = -Math.PI / 2;
        grp.position.set(T / 2, f.top ? L - 30 : 30, 0);
      } else {
        grp.position.set(0, f.top ? L : 0, 0);
        if (!f.top) grp.rotation.z = Math.PI;
      }
      h.add(grp);
    }

    // Hose whips.
    if (model.whips) {
      const wl = model.whips.length.value;
      const wr = model.whips.od.value / 2;
      for (const py of model.ports.positions) {
        const tipZ = front + model.qdc.length;
        const curve = hoseCurve(new THREE.Vector3(0, py, tipZ - 4), wl, idx === 0 ? -1 : 1);
        h.add(mesh(new THREE.TubeGeometry(curve, 24, wr, 12), mats.rubber));
        const end = curve.getPoint(1);
        const plug = mesh(cyl(wr * 1.25, 34), mats.machined);
        plug.position.copy(end);
        plug.lookAt(end.clone().add(curve.getTangent(1)));
        plug.rotateX(Math.PI / 2);
        h.add(plug);
      }
    }
  });

  // Rack is "Y-up": centre the pair on X.
  root.position.x = -gap / 2;
  return root;
}

/* ---------- studio ---------- */

/**
 * Photo-studio light rig baked into an environment map: a big overhead
 * softbox, two tall strip boxes (they draw the long specular streaks down a
 * brushed tube), a low fill card and a dim grey cyclorama.
 */
export function studioScene(): THREE.Scene {
  const sc = new THREE.Scene();
  const room = new THREE.Mesh(
    new THREE.SphereGeometry(50, 32, 16),
    new THREE.MeshBasicMaterial({ color: 0x5d5f61, side: THREE.BackSide }),
  );
  sc.add(room);
  const panel = (w: number, h: number, i: number, pos: [number, number, number], look: [number, number, number]) => {
    const m = new THREE.Mesh(
      new THREE.PlaneGeometry(w, h),
      new THREE.MeshBasicMaterial({ color: new THREE.Color(i, i, i), side: THREE.DoubleSide }),
    );
    m.position.set(...pos);
    m.lookAt(...look);
    sc.add(m);
  };
  panel(30, 18, 3.2, [0, 30, 6], [0, 0, 0]); // overhead softbox
  panel(5, 40, 6.0, [-26, 4, 16], [0, 4, 0]); // left strip
  panel(5, 40, 4.5, [24, 4, 20], [0, 4, 0]); // right strip
  panel(26, 8, 1.4, [0, -12, 28], [0, 0, 0]); // low front fill card
  panel(16, 30, 1.8, [10, 6, -30], [0, 4, 0]); // rim from behind
  // Floor bounce.
  const floor = new THREE.Mesh(new THREE.CircleGeometry(40, 32), new THREE.MeshBasicMaterial({ color: 0x8e8f8f }));
  floor.rotation.x = -Math.PI / 2;
  floor.position.y = -20;
  sc.add(floor);
  return sc;
}

const STUDIO = 0xc9cac9;
const PAPER = 0xf4f3ef;

/* ---------- viewer ---------- */

export class Viewer {
  readonly renderer: THREE.WebGLRenderer;
  readonly scene = new THREE.Scene();
  readonly camera: THREE.PerspectiveCamera;
  readonly controls: OrbitControls;
  private mats = makeMats();
  private assembly: THREE.Group | null = null;
  private inner: THREE.Group | null = null;
  private edges: THREE.Group | null = null;
  private model: ManifoldModel | null = null;
  private mode: ViewMode = "render";
  private ground: THREE.Mesh;
  private composer!: EffectComposer;
  private ao!: GTAOPass;
  private key: THREE.DirectionalLight;
  private bg: number;
  private fly: { t0: number; ms: number; fromT: THREE.Vector3; fromP: THREE.Vector3; toT: THREE.Vector3; toP: THREE.Vector3 } | null = null;
  private paused = false;

  constructor(
    private host: HTMLElement,
    private opts: ViewerOptions = {},
  ) {
    this.bg = opts.background ?? STUDIO;
    this.renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: !opts.lite });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, opts.lite ? 1.5 : 2));
    this.renderer.toneMapping = THREE.NeutralToneMapping;
    this.renderer.toneMappingExposure = 1.05;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    host.appendChild(this.renderer.domElement);

    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(studioScene(), 0.02).texture;
    this.scene.environmentIntensity = 1;
    this.scene.background = new THREE.Color(this.bg);
    this.scene.fog = new THREE.Fog(this.bg, 3500, 14000);

    this.camera = new THREE.PerspectiveCamera(28, 1, 5, 40000);
    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.08;

    this.key = new THREE.DirectionalLight(0xffffff, 0.9);
    this.key.position.set(1500, 3200, 2400);
    this.key.castShadow = true;
    this.key.shadow.mapSize.set(opts.lite ? 2048 : 4096, opts.lite ? 2048 : 4096);
    this.key.shadow.radius = 6;
    const sc = this.key.shadow.camera;
    sc.left = -1600;
    sc.right = 1600;
    sc.top = 1600;
    sc.bottom = -1600;
    sc.near = 100;
    sc.far = 9000;
    this.key.shadow.bias = -0.0002;
    this.key.shadow.normalBias = 2;
    this.scene.add(this.key, this.key.target);
    this.scene.add(new THREE.HemisphereLight(0xffffff, 0x9a9896, 0.25));

    // Infinite studio floor: a real matte surface that fades into the
    // backdrop colour with distance, so there is no visible horizon.
    this.ground = new THREE.Mesh(
      new THREE.PlaneGeometry(60000, 60000),
      new THREE.MeshStandardMaterial({ color: opts.floor ?? 0xd4d5d4, roughness: 0.92, metalness: 0, envMapIntensity: 0.6 }),
    );
    this.ground.rotation.x = -Math.PI / 2;
    this.ground.receiveShadow = true;
    this.scene.add(this.ground);

    // Post: multisampled render -> ground-truth AO (contact darkening in the
    // crevices between couplings, under fittings) -> tone map / sRGB.
    const rt = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: 4 });
    this.composer = new EffectComposer(this.renderer, rt);
    this.composer.addPass(new RenderPass(this.scene, this.camera));
    this.ao = new GTAOPass(this.scene, this.camera, 1, 1);
    this.ao.updateGtaoMaterial({ radius: 0.6, distanceExponent: 1, thickness: 1, scale: 1.1, samples: 16 });
    this.ao.blendIntensity = 0.9;
    if (!opts.lite) this.composer.addPass(this.ao);
    this.composer.addPass(new OutputPass());

    const ro = new ResizeObserver(() => this.resize());
    ro.observe(host);
    this.resize();
    const loop = () => {
      requestAnimationFrame(loop);
      if (this.paused) return;
      this.stepFly();
      this.controls.update();
      this.draw();
      this.opts.onFrame?.();
    };
    loop();
  }

  private draw(): void {
    if (this.mode === "lines") this.renderer.render(this.scene, this.camera);
    else this.composer.render();
  }

  resize(): void {
    const w = this.host.clientWidth || 1;
    const h = this.host.clientHeight || 1;
    this.renderer.setSize(w, h, false);
    this.composer?.setSize(w, h);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }

  setModel(model: ManifoldModel, keepCamera = true): void {
    const first = !this.model;
    this.model = model;
    if (this.assembly) {
      this.scene.remove(this.assembly);
      this.assembly.traverse((o) => {
        if (o instanceof THREE.Mesh) o.geometry.dispose();
      });
    }
    if (this.edges) this.scene.remove(this.edges);
    this.assembly = buildAssembly(model, this.mats);
    this.inner = this.assembly;
    if (this.opts.horizontal) {
      // Wall-mount product shot: headers run along X, supply above return,
      // couplings face the camera. Centre the part on the origin in X.
      const holder = new THREE.Group();
      holder.rotation.z = -Math.PI / 2;
      holder.add(this.assembly);
      holder.updateMatrixWorld(true);
      const b = new THREE.Box3().setFromObject(holder);
      holder.position.x = -(b.min.x + b.max.x) / 2;
      holder.position.y = -b.min.y;
      this.assembly = holder;
    }
    this.scene.add(this.assembly);
    this.edges = null;
    // Ground sits under the lowest point (drain / feed hose).
    const box = new THREE.Box3().setFromObject(this.assembly);
    this.ground.position.y = box.min.y - 1;
    // Fit the key light's shadow frustum to the part so nothing outside it
    // is darkened and texel density stays high.
    const c = box.getCenter(new THREE.Vector3());
    const r = box.getSize(new THREE.Vector3()).length() / 2 + 300;
    this.key.target.position.copy(c);
    this.key.position.copy(c).add(new THREE.Vector3(0.45, 0.75, 0.5).normalize().multiplyScalar(r * 2));
    const sc = this.key.shadow.camera;
    sc.left = sc.bottom = -r;
    sc.right = sc.top = r;
    sc.near = 1;
    sc.far = r * 4;
    sc.updateProjectionMatrix();
    // Keep AO on the part only, not the floor or horizon.
    const aoBox = box.clone().expandByScalar(120);
    aoBox.min.y = box.min.y + 4; // floor itself stays out of the AO pass
    this.ao.setSceneClipBox(aoBox);
    this.applyMode();
    if (first || !keepCamera) this.preset("iso");
  }

  setMode(mode: ViewMode): void {
    this.mode = mode;
    this.applyMode();
  }

  private applyMode(): void {
    if (!this.assembly) return;
    const lines = this.mode === "lines";
    if (lines && !this.edges) {
      this.edges = new THREE.Group();
      const lineMat = new THREE.LineBasicMaterial({ color: 0x1c1d1e });
      this.assembly.updateMatrixWorld(true);
      this.assembly.traverse((o) => {
        if (o instanceof THREE.Mesh && !(o.material instanceof THREE.MeshBasicMaterial)) {
          const e = new THREE.LineSegments(new THREE.EdgesGeometry(o.geometry, 20), lineMat);
          e.applyMatrix4(o.matrixWorld);
          this.edges!.add(e);
        }
      });
      this.scene.add(this.edges);
    }
    if (this.edges) this.edges.visible = lines;
    this.assembly.traverse((o) => {
      if (o instanceof THREE.Mesh) {
        if (!o.userData.mat) o.userData.mat = o.material;
        const isDecal = o.userData.mat instanceof THREE.MeshBasicMaterial;
        o.material = lines && !isDecal ? this.whiteMat() : o.userData.mat;
        o.castShadow = !lines;
      }
    });
    this.scene.background = new THREE.Color(lines ? PAPER : this.bg);
    (this.scene.fog as THREE.Fog).color.set(lines ? PAPER : this.bg);
    this.ground.visible = !lines;
  }

  private _white?: THREE.MeshBasicMaterial;
  private whiteMat(): THREE.MeshBasicMaterial {
    if (!this._white) {
      this._white = new THREE.MeshBasicMaterial({
        color: 0xf7f6f2,
        polygonOffset: true,
        polygonOffsetFactor: 1,
        polygonOffsetUnits: 1,
      });
    }
    return this._white;
  }

  preset(p: CameraPreset): void {
    if (!this.model || !this.assembly) return;
    const L = this.model.length.value;
    const midY = L / 2;
    const fov = (this.camera.fov * Math.PI) / 180;
    const fit = (size: number) => size / 2 / Math.tan(fov / 2);
    let target = new THREE.Vector3(0, midY, 0);
    let pos: THREE.Vector3;
    switch (p) {
      case "front":
        pos = new THREE.Vector3(0, midY, fit(L * 1.25));
        break;
      case "side":
        pos = new THREE.Vector3(fit(L * 1.25), midY, 0);
        break;
      case "detail": {
        const feedTop = this.model.inlet.end === "TOP";
        const y = feedTop ? L + 40 : -40;
        target = new THREE.Vector3(0, y, 20);
        pos = new THREE.Vector3(520, y + (feedTop ? 260 : 200), 760);
        break;
      }
      case "hero": {
        // 3/4 product shot: feed end in the foreground, header running up and away.
        const feedTop = this.model.inlet.end === "TOP";
        target = new THREE.Vector3(0, feedTop ? L * 0.8 : L * 0.2, 0);
        pos = target.clone().add(new THREE.Vector3(1250, feedTop ? 700 : 450, 1750));
        break;
      }
      default: {
        const box = new THREE.Box3().setFromObject(this.assembly);
        const c = box.getCenter(new THREE.Vector3());
        const h = box.max.y - box.min.y;
        target = c;
        const dir = new THREE.Vector3(0.95, 0.2, 0.8).normalize();
        pos = c.clone().add(dir.multiplyScalar(fit(h * 1.08)));
      }
    }
    this.camera.position.copy(pos);
    this.controls.target.copy(target);
    this.controls.update();
  }

  snapshot(): string {
    this.draw();
    return this.renderer.domElement.toDataURL("image/png");
  }

  /** The built assembly (inside its holder), for hotspot anchors. */
  get part(): THREE.Group | null {
    return this.assembly;
  }

  /** The assembly root in model coordinates (Y up the header, supply header at x = 0). */
  get root(): THREE.Group | null {
    return this.inner;
  }

  /** Smoothly move the camera to look at `target` from `pos`. */
  flyTo(target: THREE.Vector3, pos: THREE.Vector3, ms = 900): void {
    this.fly = {
      t0: performance.now(),
      ms,
      fromT: this.controls.target.clone(),
      fromP: this.camera.position.clone(),
      toT: target.clone(),
      toP: pos.clone(),
    };
  }

  private stepFly(): void {
    if (!this.fly) return;
    const f = this.fly;
    const k = Math.min(1, (performance.now() - f.t0) / f.ms);
    const e = k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2;
    this.controls.target.lerpVectors(f.fromT, f.toT, e);
    this.camera.position.lerpVectors(f.fromP, f.toP, e);
    if (k >= 1) this.fly = null;
  }

  /** Stop drawing while off screen. */
  setPaused(p: boolean): void {
    this.paused = p;
  }
}

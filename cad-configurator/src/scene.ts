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
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { GLTFExporter } from "three/examples/jsm/exporters/GLTFExporter.js";
import type { ManifoldModel } from "./model";

export type ViewMode = "render" | "lines";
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
  steel: THREE.MeshStandardMaterial;
  steelDark: THREE.MeshStandardMaterial;
  machined: THREE.MeshStandardMaterial;
  rubber: THREE.MeshStandardMaterial;
  supply: THREE.MeshStandardMaterial;
  ret: THREE.MeshStandardMaterial;
  bore: THREE.MeshStandardMaterial;
  grip: THREE.MeshStandardMaterial;
  white: THREE.MeshBasicMaterial;
}

function makeMats(): Mats {
  const brushed = brushedTexture();
  brushed.repeat.set(1, 6);
  return {
    steel: new THREE.MeshStandardMaterial({
      color: 0xc9ccce,
      metalness: 1,
      roughness: 0.32,
      roughnessMap: brushed,
      bumpMap: brushed,
      bumpScale: 0.15,
    }),
    steelDark: new THREE.MeshStandardMaterial({ color: 0x9fa4a7, metalness: 1, roughness: 0.38 }),
    machined: new THREE.MeshStandardMaterial({ color: 0xd8dadb, metalness: 1, roughness: 0.18 }),
    rubber: new THREE.MeshStandardMaterial({ color: 0x1b1c1d, metalness: 0, roughness: 0.72 }),
    // Indicator collars: muted, like anodised rings on real couplings.
    supply: new THREE.MeshStandardMaterial({ color: 0x4e6a80, metalness: 0.6, roughness: 0.4 }),
    ret: new THREE.MeshStandardMaterial({ color: 0x7d4a45, metalness: 0.6, roughness: 0.4 }),
    bore: new THREE.MeshStandardMaterial({ color: 0x2a2c2d, metalness: 0.8, roughness: 0.5 }),
    grip: new THREE.MeshStandardMaterial({ color: 0x26282a, metalness: 0.1, roughness: 0.6 }),
    white: new THREE.MeshBasicMaterial({ color: 0xffffff }),
  };
}

/* ---------- geometry helpers ---------- */

const cyl = (r: number, len: number, seg = 32, r2 = r) => new THREE.CylinderGeometry(r2, r, len, seg);
const hex = (af: number, len: number) => new THREE.CylinderGeometry(af / Math.sqrt(3), af / Math.sqrt(3), len, 6);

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
function coupling(model: ManifoldModel, mats: Mats, side: "S" | "R"): THREE.Group {
  const q = model.qdc;
  const g = new THREE.Group();
  g.add(zCyl(cyl(model.ports.spotfaceDia.value / 2, 1.2, 40), mats.machined, 0, 1.2));
  if (q.plug) {
    g.add(zCyl(hex(q.hexAF, q.hexLen), mats.steelDark, 1.2, q.hexLen));
    return g;
  }
  let z = 1.2;
  g.add(zCyl(hex(q.hexAF, q.hexLen), mats.steelDark, z, q.hexLen));
  z += q.hexLen;
  const bodyLen = q.length - q.hexLen - 1.2;
  const r = q.bodyDia / 2;
  g.add(zCyl(cyl(r * 0.92, bodyLen * 0.25), mats.machined, z, bodyLen * 0.25));
  z += bodyLen * 0.25;
  // Knurled sleeve: a slightly larger ring with fine flats.
  g.add(zCyl(cyl(r, bodyLen * 0.45, 48), mats.steel, z, bodyLen * 0.45));
  z += bodyLen * 0.45;
  g.add(zCyl(cyl(r * 1.01, 3), side === "S" ? mats.supply : mats.ret, z, 3));
  z += 3;
  const tip = bodyLen - bodyLen * 0.7 - 3;
  g.add(zCyl(cyl(r * 0.86, tip, 40, r * 0.95), mats.machined, z, tip));
  z += tip;
  g.add(zCyl(cyl(r * 0.42, 0.6), mats.bore, z - 0.3, 0.6));
  return g;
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

  (["S", "R"] as const).forEach((side, idx) => {
    const h = new THREE.Group();
    h.position.x = idx * gap;
    root.add(h);

    const tube = mesh(new RoundedBoxGeometry(T, L, T, 4, 3), mats.steel);
    tube.position.y = L / 2;
    h.add(tube);

    // Weld seams at each end cap.
    for (const y of [6, L - 6]) {
      const seam = mesh(new THREE.BoxGeometry(T + 0.6, 1.6, T + 0.6), mats.steelDark);
      seam.position.y = y;
      h.add(seam);
    }

    // Couplings, one per port.
    for (const y of model.ports.positions) {
      const c = coupling(model, mats, side);
      c.position.set(0, y, front);
      h.add(c);
    }

    // Laser-etched marking on the front face, between end and first port.
    const label = new THREE.Mesh(
      new THREE.PlaneGeometry(T * 0.9, T * 0.9 * 0.5),
      new THREE.MeshBasicMaterial({
        map: textTexture([side === "S" ? "SUPPLY" : "RETURN", model.partNo], 512, 256),
        transparent: true,
        depthWrite: false,
      }),
    );
    label.rotation.z = Math.PI / 2;
    label.position.set(0, model.ports.positions[model.ports.positions.length - 1] + 70, front + 0.2);
    h.add(label);
    const brand = new THREE.Mesh(
      new THREE.PlaneGeometry(T * 0.85, T * 0.85 * 0.25),
      new THREE.MeshBasicMaterial({ map: textTexture(["RIVIT"], 512, 128), transparent: true, depthWrite: false }),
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
    const bodyV = mesh(cyl(27, vLen - 36, 40), mats.machined);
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
    const pad = mesh(new THREE.BoxGeometry(22, 22, 10), mats.machined);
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
    const clamp = mesh(cyl(20.5, 12), mats.steelDark);
    clamp.position.y = y - 10;
    feed.add(clamp);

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

/* ---------- viewer ---------- */

export class Viewer {
  readonly renderer: THREE.WebGLRenderer;
  readonly scene = new THREE.Scene();
  readonly camera: THREE.PerspectiveCamera;
  readonly controls: OrbitControls;
  private mats = makeMats();
  private assembly: THREE.Group | null = null;
  private edges: THREE.Group | null = null;
  private model: ManifoldModel | null = null;
  private mode: ViewMode = "render";
  private ground: THREE.Mesh;
  private key: THREE.DirectionalLight;

  constructor(private host: HTMLElement) {
    this.renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.0;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.VSMShadowMap;
    host.appendChild(this.renderer.domElement);

    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    this.scene.background = new THREE.Color(0xe8e7e3);

    this.camera = new THREE.PerspectiveCamera(30, 1, 5, 40000);
    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.08;

    this.key = new THREE.DirectionalLight(0xffffff, 1.4);
    this.key.position.set(1500, 3200, 2400);
    this.key.castShadow = true;
    this.key.shadow.mapSize.set(2048, 2048);
    this.key.shadow.radius = 10;
    this.key.shadow.blurSamples = 16;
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
    this.scene.add(new THREE.HemisphereLight(0xffffff, 0xb8b6b0, 0.5));

    this.ground = new THREE.Mesh(new THREE.PlaneGeometry(12000, 12000), new THREE.ShadowMaterial({ opacity: 0.12 }));
    this.ground.rotation.x = -Math.PI / 2;
    this.ground.receiveShadow = true;
    this.scene.add(this.ground);

    const ro = new ResizeObserver(() => this.resize());
    ro.observe(host);
    this.resize();
    const loop = () => {
      this.controls.update();
      this.renderer.render(this.scene, this.camera);
      requestAnimationFrame(loop);
    };
    loop();
  }

  resize(): void {
    const w = this.host.clientWidth || 1;
    const h = this.host.clientHeight || 1;
    this.renderer.setSize(w, h, false);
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
    this.scene.add(this.assembly);
    this.edges = null;
    // Ground sits under the lowest point (drain / feed hose).
    const box = new THREE.Box3().setFromObject(this.assembly);
    this.ground.position.y = box.min.y - 1;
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
    this.scene.background = new THREE.Color(lines ? 0xf4f3ef : 0xe8e7e3);
    this.scene.environment && (this.renderer.toneMappingExposure = lines ? 1.0 : 1.0);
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
        const dir = new THREE.Vector3(0.75, 0.22, 1).normalize();
        pos = c.clone().add(dir.multiplyScalar(fit(h * 1.08)));
      }
    }
    this.camera.position.copy(pos);
    this.controls.target.copy(target);
    this.controls.update();
  }

  snapshot(): string {
    this.renderer.render(this.scene, this.camera);
    return this.renderer.domElement.toDataURL("image/png");
  }

  async exportGlb(): Promise<Blob> {
    const exporter = new GLTFExporter();
    const res = await exporter.parseAsync(this.assembly!, { binary: true });
    return new Blob([res as ArrayBuffer], { type: "model/gltf-binary" });
  }
}

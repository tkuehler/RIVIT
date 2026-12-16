/**
 * Home hero: lazy-loads the three.js viewer with an upright supply/return set,
 * projects feature hotspots over it and draws leader lines from the callout
 * list (desktop) to each part.
 */
import { HOTSPOTS } from "./hotspots";
import { DEFAULT_STATE } from "../lib/configurator";

const pad = (i: number) => String(i + 1).padStart(2, "0");

export function initHero3d(): void {
  const section = document.getElementById("hero3d");
  const stage = document.getElementById("h3Stage");
  const dots = document.getElementById("h3Dots");
  const pop = document.getElementById("h3Pop");
  const rail = document.getElementById("h3Rail");
  const leaders = document.getElementById("h3Leaders") as unknown as SVGSVGElement | null;
  if (!section || !stage || !dots || !pop || !rail || !leaders) return;

  const canWebGL = (() => {
    try {
      const c = document.createElement("canvas");
      return !!(c.getContext("webgl2") || c.getContext("webgl"));
    } catch {
      return false;
    }
  })();
  if (!canWebGL) return; // the static render stays as the stage background

  let viewerRef: { setPaused(p: boolean): void } | null = null;
  let started = false;
  new IntersectionObserver((entries) => {
    const vis = entries.some((e) => e.isIntersecting);
    if (vis && !started) {
      started = true;
      void start();
    }
    viewerRef?.setPaused(!vis);
  }).observe(stage);

  async function start() {
    const [THREE, { Viewer }, { buildModel }] = await Promise.all([
      import("three"),
      import("../lib/three/scene"),
      import("../lib/three/model"),
    ]);
    const lite = matchMedia("(max-width: 760px), (pointer: coarse)").matches;
    const model = buildModel({ ...DEFAULT_STATE });
    const anchors: InstanceType<typeof THREE.Object3D>[] = [];
    let live = false; // the viewer draws from its constructor on; project only once dots exist
    let frame = 0;
    const v = new Viewer(stage!, { background: 0x101112, floor: 0x1b1c1d, lite, onFrame: () => live && project() });
    viewerRef = v;
    v.setModel(model);
    v.renderer.toneMappingExposure = 1.45;
    v.scene.environmentIntensity = 1.35;
    v.controls.enableZoom = false;
    v.controls.enablePan = false;
    v.controls.minPolarAngle = 0.7;
    v.controls.maxPolarAngle = 1.75;
    if (lite) v.controls.enabled = false; // let the page scroll on touch; taps still open hotspots

    const root = v.root!;
    for (const h of HOTSPOTS) {
      const o = new THREE.Object3D();
      o.position.set(...h.at(model));
      root.add(o);
      anchors.push(o);
    }

    // Home shot: the whole upright pair, 3/4 from the front-right, slightly above.
    const box = new THREE.Box3().setFromObject(v.part!);
    const c = box.getCenter(new THREE.Vector3());
    const height = box.max.y - box.min.y;
    const fov = (v.camera.fov * Math.PI) / 180;
    const aspect = () => stage!.clientWidth / Math.max(1, stage!.clientHeight);
    const homeTarget = () => c.clone();
    const homeDist = () => (height * 0.6) / Math.tan(fov / 2) / Math.min(1, aspect() * 1.6);
    const homePos = () => homeTarget().add(new THREE.Vector3(1, 0.12, 0.8).normalize().multiplyScalar(homeDist()));
    v.camera.position.copy(homePos());
    v.controls.target.copy(homeTarget());
    v.controls.update();

    dots!.innerHTML = HOTSPOTS.map(
      (h, i) => `<button type="button" class="h3-dot" data-i="${i}" aria-label="${h.name}"></button>`,
    ).join("");
    leaders!.innerHTML = HOTSPOTS.map(() => "<line/>").join("");
    const dotEls = Array.from(dots!.querySelectorAll<HTMLButtonElement>(".h3-dot"));
    const lineEls = Array.from(leaders!.querySelectorAll<SVGLineElement>("line"));
    const railEls = Array.from(rail!.querySelectorAll<HTMLButtonElement>("button"));

    let active = -1;
    let pinned = false;
    const tmp = new THREE.Vector3();
    const ray = new THREE.Raycaster();
    const hidden = HOTSPOTS.map(() => false);

    // Occlusion: is the part between the camera and the anchor? (checked every few frames)
    function occlusion() {
      const cam = v.camera.position;
      anchors.forEach((a, i) => {
        a.getWorldPosition(tmp);
        const d = tmp.distanceTo(cam);
        ray.set(cam, tmp.clone().sub(cam).normalize());
        ray.far = d;
        const hit = ray.intersectObject(v.part!, true)[0];
        hidden[i] = !!hit && hit.distance < d - 25;
      });
    }

    function project() {
      if (frame++ % 6 === 0) occlusion();
      const sr = stage!.getBoundingClientRect();
      const hr = section!.getBoundingClientRect();
      const w = sr.width;
      const h = sr.height;
      const showLines = getComputedStyle(leaders!).display !== "none";
      anchors.forEach((a, i) => {
        a.getWorldPosition(tmp);
        tmp.project(v.camera);
        const x = (tmp.x * 0.5 + 0.5) * w;
        const y = (-tmp.y * 0.5 + 0.5) * h;
        const el = dotEls[i];
        const off = tmp.z > 1 || x < 4 || x > w - 4 || y < 4 || y > h - 4;
        el.style.transform = `translate(${x}px, ${y}px)`;
        el.classList.toggle("off", off);
        el.classList.toggle("hid", hidden[i] && i !== active);
        if (showLines) {
          const rb = railEls[i].getBoundingClientRect();
          const ln = lineEls[i];
          const x1 = rb.left - hr.left + (railEls[i].querySelector(".nm") as HTMLElement).offsetWidth + 48;
          const y1 = rb.top - hr.top + rb.height / 2;
          ln.setAttribute("x1", String(x1));
          ln.setAttribute("y1", String(y1));
          ln.setAttribute("x2", String(sr.left - hr.left + x));
          ln.setAttribute("y2", String(sr.top - hr.top + y));
          // Only the active callout draws its leader: clean, no crossing lines.
          ln.classList.toggle("on", i === active && !off);
        }
        if (i === active) placePop(x, y, w, h);
      });
    }

    function placePop(x: number, y: number, w: number, h: number) {
      const pw = pop!.offsetWidth || 300;
      const ph = pop!.offsetHeight || 120;
      const left = x + 24 + pw > w - 12 ? x - 24 - pw : x + 24;
      pop!.style.transform = `translate(${Math.max(12, left)}px, ${Math.max(8, Math.min(h - ph - 8, y - 30))}px)`;
    }

    function show(i: number, pin = false) {
      active = i;
      pinned = pin;
      const h = HOTSPOTS[i];
      pop!.innerHTML = `<span class="no">${pad(i)} · ${h.name}</span><b>${h.feature}</b><p>${h.benefit}</p>`;
      pop!.hidden = false;
      dotEls.forEach((d, k) => d.classList.toggle("on", k === i));
      railEls.forEach((d, k) => d.setAttribute("aria-pressed", k === i ? "true" : "false"));
    }
    function hide() {
      if (pinned) return;
      active = -1;
      pop!.hidden = true;
      dotEls.forEach((d) => d.classList.remove("on"));
      railEls.forEach((d) => d.setAttribute("aria-pressed", "false"));
    }

    function focusPart(i: number) {
      const p = anchors[i].getWorldPosition(new THREE.Vector3());
      const dist = height * 0.62;
      const dir = new THREE.Vector3(1, 0.2, 0.8).normalize();
      if (i === 6) dir.set(0.9, 0.25, -0.7).normalize(); // mounting buttons are on the back face
      v.flyTo(p, p.clone().add(dir.multiplyScalar(dist)));
      show(i, true);
    }
    function goHome() {
      v.flyTo(homeTarget(), homePos());
      pinned = false;
      hide();
    }

    dotEls.forEach((d, i) => {
      d.addEventListener("mouseenter", () => !pinned && show(i));
      d.addEventListener("mouseleave", hide);
      d.addEventListener("click", () => (pinned && active === i ? goHome() : focusPart(i)));
    });
    railEls.forEach((b, i) => {
      b.addEventListener("mouseenter", () => !pinned && show(i));
      b.addEventListener("mouseleave", hide);
      b.addEventListener("focus", () => !pinned && show(i));
      b.addEventListener("blur", hide);
      b.addEventListener("click", () => (pinned && active === i ? goHome() : focusPart(i)));
    });
    stage!.addEventListener("dblclick", goHome);
    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape" && pinned) goHome();
    });
    stage!.classList.add("ready");
    live = true;
    const hint = document.getElementById("h3Hint");
    if (hint) hint.textContent = lite ? "Tap a part to zoom" : "Hover a part · click to zoom · drag to rotate";
  }
}

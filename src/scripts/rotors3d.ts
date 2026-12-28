/**
 * /rotors: a concept actuator that comes apart and goes back together with the scroll.
 * The page is ordinary scrolling content over a sticky canvas; this script only reads the scroll position.
 * Without WebGL or JavaScript the static render stays behind the same copy.
 */
import type * as T from "three";
import { STEPS, type Spot } from "./rotor-steps";
import type { PartKey } from "../lib/three/actuator";

/** Axial offsets when fully exploded, mm. Planets and sun stay inside the ring until the gear step. */
const EXPLODED: Record<PartKey, number> = { cover: 190, ring: 118, planets: 118, sun: 118, stator: 38, rotor: -34, disc: -92, plate: -136, housing: -196 };

const pad = (i: number) => String(i + 1).padStart(2, "0");
const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const smooth = (v: number) => v * v * (3 - 2 * v);
const mix = (a: number, b: number, t: number) => a + (b - a) * t;

export function initRotors3d(): void {
  const section = document.getElementById("rx");
  const stage = document.getElementById("rxStage");
  const dots = document.getElementById("rxDots");
  const pop = document.getElementById("rxPop");
  const leader = document.getElementById("rxLeader");
  if (!section || !stage || !dots || !pop || !leader) return;
  const probe = document.createElement("canvas");
  if (!probe.getContext("webgl2")) return;

  let started = false;
  new IntersectionObserver((e) => {
    if (started || !e.some((x) => x.isIntersecting)) return;
    started = true;
    void start(section, stage, dots, pop, leader);
  }).observe(stage);
}

async function start(section: HTMLElement, stage: HTMLElement, dots: HTMLElement, pop: HTMLElement, leader: HTMLElement): Promise<void> {
  const [THREE, { studioScene }, { buildActuator, PART_KEYS, POWDER_PARTS }] = await Promise.all([
    import("three"),
    import("../lib/three/scene"),
    import("../lib/three/actuator"),
  ]);
  const lite = matchMedia("(max-width: 760px), (pointer: coarse)").matches;
  const still = matchMedia("(prefers-reduced-motion: reduce)");
  const steps = Array.from(section.querySelectorAll<HTMLElement>(".rx-step"));

  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, lite ? 1.5 : 2));
  renderer.toneMapping = THREE.NeutralToneMapping;
  renderer.toneMappingExposure = 1.15;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  stage.prepend(renderer.domElement);

  const scene = new THREE.Scene();
  scene.environment = new THREE.PMREMGenerator(renderer).fromScene(studioScene(), 0.02).texture;
  scene.environmentIntensity = 0.8;
  const key = new THREE.DirectionalLight(0xffffff, 1.5);
  key.position.set(-120, 260, 300);
  key.castShadow = true;
  key.shadow.mapSize.setScalar(lite ? 1024 : 2048);
  Object.assign(key.shadow.camera, { left: -260, right: 260, top: 160, bottom: -160, near: 10, far: 800 });
  key.shadow.normalBias = 0.35;
  scene.add(key);

  const unit = buildActuator();
  const holder = new THREE.Group(); // tilts the stack upright on narrow screens
  holder.add(unit.root);
  scene.add(holder);
  const camera = new THREE.PerspectiveCamera(24, 1, 10, 5000);

  // Dots. Rotor spots sit on a still twin of the rotor: it is parked at a symmetric angle for that step.
  const stillRotor = new THREE.Group();
  unit.root.add(stillRotor);
  interface Dot { step: number; i: number; spot: Spot; anchor: T.Object3D; el: HTMLButtonElement }
  const all: Dot[] = [];
  STEPS.forEach((s, step) =>
    s.spots.forEach((spot, i) => {
      const anchor = new THREE.Object3D();
      anchor.position.set(...spot.at);
      const part = unit.parts[spot.part];
      const host = spot.part === "rotor" ? stillRotor : ((spot.child && part.getObjectByName(spot.child)) || part);
      host.add(anchor);
      const el = document.createElement("button");
      el.type = "button";
      el.className = "h3-dot off";
      el.setAttribute("aria-label", spot.name);
      dots.append(el);
      all.push({ step, i, spot, anchor, el });
    }),
  );

  let hover: Dot | null = null;
  let pinned: Dot | null = null;
  let shown: Dot | null = null;
  const railButton = (d: Dot) => steps[d.step].querySelector<HTMLButtonElement>(`button[data-i="${d.i}"]`);
  const scrollMode = (): ScrollBehavior => (still.matches ? "auto" : "smooth");
  const press = (d: Dot) => {
    if (d.spot.to) document.getElementById(d.spot.to)?.scrollIntoView({ behavior: scrollMode() });
    else pinned = pinned === d ? null : d;
  };
  for (const d of all) {
    for (const el of [d.el, railButton(d)]) {
      if (!el) continue;
      el.addEventListener("pointerenter", (e) => e.pointerType === "mouse" && (hover = d));
      el.addEventListener("pointerleave", () => hover === d && (hover = null));
      el.addEventListener("focus", () => el.matches(":focus-visible") && (hover = d));
      el.addEventListener("blur", () => hover === d && (hover = null));
      el.addEventListener("click", () => press(d));
    }
  }
  document.addEventListener("keydown", (e) => e.key === "Escape" && (pinned = null));

  function show(d: Dot | null) {
    if (d === shown) return;
    for (const x of [shown, d]) {
      const on = x === d && !!x;
      x?.el.classList.toggle("on", on);
      if (x) railButton(x)?.setAttribute("aria-pressed", String(on));
    }
    shown = d;
    pop.hidden = !d; // narrow screens only; wide ones open the list item instead
    leader.classList.toggle("on", !!d);
    if (!d) return;
    const no = document.createElement("span");
    no.className = "no";
    no.textContent = `${pad(d.i)} · ${d.spot.name}`;
    const b = document.createElement("b");
    b.textContent = d.spot.feature;
    const p = document.createElement("p");
    p.textContent = d.spot.benefit;
    pop.replaceChildren(no, b, p);
  }

  let w = 1;
  let h = 1;
  let narrow = false;
  let spans: Array<{ top: number; len: number }> = [];
  function measure() {
    w = stage.clientWidth || 1;
    h = stage.clientHeight || 1;
    narrow = w <= 900;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    const top = section.getBoundingClientRect().top;
    spans = steps.map((s) => {
      const r = s.getBoundingClientRect();
      return { top: r.top - top, len: Math.max(0, r.height - h) };
    });
  }
  new ResizeObserver(measure).observe(section);
  measure();

  /** Scroll position as a step index; whole numbers are held while a step's copy is on screen. */
  function readScroll(): { at: number; walk: number } {
    const y = -section.getBoundingClientRect().top;
    let i = 0;
    while (i < spans.length - 1 && y >= spans[i + 1].top) i++;
    const s = spans[i];
    const past = clamp((y - s.top - s.len) / h);
    return { at: Math.min(steps.length - 1, i + smooth(clamp((past - 0.12) / 0.76))), walk: s.len ? clamp((y - s.top) / s.len) : 0 };
  }

  const lit = Object.fromEntries(PART_KEYS.map((k) => [k, 1])) as Record<PartKey, number>;
  const dir = new THREE.Vector3();
  const dirB = new THREE.Vector3();
  const target = new THREE.Vector3();
  const tmp = new THREE.Vector3();
  const depth = (k: PartKey, step: (typeof STEPS)[number]) => {
    if (!step.focus.length) return EXPLODED[k] * step.spread;
    if (step.focus.includes(k)) return EXPLODED[k];
    // Neighbours clear out along the axis so nothing covers the part in focus.
    return EXPLODED[k] + (EXPLODED[k] > EXPLODED[step.focus[0]] || (k === "ring" && step.id === "gears") ? 150 : -150);
  };
  /** Middle of what the shot is about, along the axis. */
  const centre = (s: (typeof STEPS)[number]) => {
    const mid: Record<PartKey, number> = { cover: 34, ring: 21, planets: 21, sun: 19, stator: 4, rotor: -10, disc: -18, plate: -24, housing: -24 };
    const keys = s.focus.length ? s.focus : (["cover", "housing"] as PartKey[]);
    return keys.reduce((a, k) => a + mid[k] + depth(k, s), 0) / keys.length;
  };

  let at = readScroll().at;
  let angle = 0;
  let speed = 0;

  function pose(t: number, dt: number) {
    const i = Math.min(STEPS.length - 1, Math.floor(t));
    const a = STEPS[i];
    const b = STEPS[Math.min(STEPS.length - 1, i + 1)];
    const f = t - i;
    for (const k of PART_KEYS) {
      unit.parts[k].position.z = mix(depth(k, a), depth(k, b), f);
      const level = (s: typeof a) => (s.focus.length ? (s.focus.includes(k) ? 1 : 0) : s.spread && !POWDER_PARTS.includes(k) ? 0.6 : 1);
      // Leaving parts go dark early and arriving parts light late, so they never cross the focus part lit.
      const la = level(a);
      const lb = level(b);
      lit[k] = mix(la, lb, lb < la ? smooth(clamp(f * 1.8)) : smooth(clamp(f * 1.8 - 0.8)));
      unit.light(k, lit[k]);
    }
    stillRotor.position.copy(unit.parts.rotor.position);

    // Long stacks stand on end when the screen is taller than it is wide.
    const upright = (s: typeof a) => (narrow && s.spread && !s.focus.length ? -1.05 : 0);
    holder.rotation.x = mix(upright(a), upright(b), f);

    dir.set(...a.dir).normalize().lerp(dirB.set(...b.dir).normalize(), f).normalize();
    target.set(0, 0, mix(centre(a), centre(b), f)).applyEuler(holder.rotation);
    const fit = (s: typeof a) => {
      if (!narrow) return s.view * Math.max(1, 1.45 / camera.aspect);
      return s.spread && !s.focus.length ? s.view * 1.8 : s.view * Math.max(1.5, 0.86 / camera.aspect);
    };
    const dist = mix(fit(a), fit(b), f) / 2 / Math.tan((camera.fov * Math.PI) / 360);
    camera.position.copy(target).addScaledVector(dir, dist);
    camera.lookAt(target);
    // Slide the picture off the copy: right on wide screens, up on narrow ones.
    camera.setViewOffset(w, h, narrow ? 0 : -0.19 * w, narrow ? 0.14 * h : 0, w, h);
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();

    // Turn slowly, except under the reader's pointer and on the rotor step, where it parks.
    const parked = t > 3.5 && t < 4.5;
    speed += ((still.matches || shown || parked ? 0 : 0.32) - speed) * (1 - Math.exp(-dt * 4));
    angle += speed * dt;
    if (parked) {
      const nearest = Math.round(angle / (Math.PI / 4)) * (Math.PI / 4);
      angle += (nearest - angle) * (still.matches ? 1 : 1 - Math.exp(-dt * 6));
    }
    unit.spin(angle);
  }

  function overlay(t: number, walk: number) {
    const step = Math.round(t);
    const settled = Math.abs(t - step) < 0.06;
    const here = (d: Dot | null) => (d && d.step === step && settled ? d : null);
    if (pinned && !here(pinned)) pinned = null;
    const s = STEPS[step];
    const auto = s.walk && settled ? all.find((d) => d.step === step && d.i === Math.min(s.spots.length - 1, Math.floor(walk * s.spots.length))) : null;
    show(here(hover) ?? here(pinned) ?? auto ?? null);
    for (const d of all) {
      const on = d.step === step && settled;
      d.el.classList.toggle("off", !on);
      if (!on) continue;
      d.anchor.getWorldPosition(tmp).project(camera);
      const x = (tmp.x * 0.5 + 0.5) * w;
      const y = (-tmp.y * 0.5 + 0.5) * h;
      d.el.style.transform = `translate(${x}px, ${y}px)`;
      const row = d === shown && !narrow ? railButton(d)?.getBoundingClientRect() : null;
      if (!row) continue;
      const top = stage.getBoundingClientRect().top;
      const ends = { x1: row.right + 8, y1: row.top + row.height / 2 - top, x2: x, y2: y };
      for (const [k, v] of Object.entries(ends)) leader.setAttribute(k, v.toFixed(1));
    }
  }

  let last = 0;
  let running = false;
  function frame(now: number) {
    if (!running) return;
    requestAnimationFrame(frame);
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    const s = readScroll();
    at = still.matches || Math.abs(s.at - at) < 0.0005 ? s.at : at + (s.at - at) * (1 - Math.exp(-dt * 9));
    pose(at, dt);
    overlay(at, s.walk);
    renderer.render(scene, camera);
  }
  new IntersectionObserver((e) => {
    const vis = e[e.length - 1].isIntersecting;
    if (vis === running) return;
    running = vis;
    if (!vis) return;
    last = performance.now();
    requestAnimationFrame(frame);
  }).observe(stage);

  stage.classList.add("ready");
}

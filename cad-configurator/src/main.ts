import { FEEDS, HEIGHTS, MATERIALS, PORTS, QDCS, QDC_LABEL, QTY, TESTS, TEST_LABEL, WHIPS } from "../../src/data/catalog";
import { DEFAULT_STATE, clampQty, specLines, type ConfigState } from "../../src/lib/configurator";
import { buildModel, type ManifoldModel } from "./model";
import { EMPTY_APPROVAL, renderDrawing, type Approval } from "./drawing";
import { Viewer, type CameraPreset, type ViewMode } from "./scene";

const $ = <T extends HTMLElement = HTMLElement>(sel: string) => document.querySelector(sel) as T;

let state: ConfigState = { ...DEFAULT_STATE };
let approval: Approval = { ...EMPTY_APPROVAL };
let model: ManifoldModel = buildModel(state);
const viewer = new Viewer($("#view3d"));

/* ---------- options rail ---------- */

type Choice = { v: string; label: string };
interface Group {
  key: keyof ConfigState;
  title: string;
  choices?: Choice[];
  range?: { min: number; max: number; step: number };
}

const groups: Group[] = [
  { key: "height", title: "RACK HEIGHT", choices: HEIGHTS.map((v) => ({ v, label: v })) },
  { key: "ports", title: "PORTS / HEADER", range: PORTS },
  { key: "material", title: "MATERIAL", choices: MATERIALS.map((v) => ({ v, label: v })) },
  { key: "qdc", title: "QUICK DISCONNECT", choices: QDCS.map((v) => ({ v, label: QDC_LABEL[v].replace(" — ORB ports, capped", "") })) },
  { key: "feed", title: "FEED", choices: FEEDS.map((v) => ({ v, label: v === "BOT" ? "BOTTOM" : "TOP" })) },
  { key: "whips", title: "HOSE WHIPS", choices: WHIPS.map((v) => ({ v, label: v === "yes" ? "INCLUDED" : "NONE" })) },
  { key: "test", title: "TEST LEVEL", choices: TESTS.map((v) => ({ v, label: TEST_LABEL[v] })) },
  { key: "qty", title: "QUANTITY (SETS)", range: { min: QTY.min, max: QTY.max, step: 1 } },
];

function renderOptions(): void {
  const host = $("#options");
  host.innerHTML = groups
    .map((g, i) => {
      const n = String(i + 1).padStart(2, "0");
      const val = String(state[g.key]);
      const head = `<div class="lbl"><span>${n} &nbsp;${g.title}</span><b>${g.range ? val : ""}</b></div>`;
      if (g.range) {
        return `<div class="opt">${head}<input type="range" data-k="${g.key}" min="${g.range.min}" max="${g.range.max}" step="${g.range.step}" value="${val}"/></div>`;
      }
      const col = g.choices!.length > 3 || g.key === "test";
      return `<div class="opt">${head}<div class="seg ${col ? "col" : ""}">${g
        .choices!.map((c) => `<button data-k="${g.key}" data-v="${c.v}" class="${c.v === val ? "on" : ""}">${c.label}</button>`)
        .join("")}</div></div>`;
    })
    .join("");
}

$("#options").addEventListener("click", (e) => {
  const b = (e.target as HTMLElement).closest("button[data-k]") as HTMLButtonElement | null;
  if (!b) return;
  update({ [b.dataset.k!]: b.dataset.v } as Partial<ConfigState>);
});
$("#options").addEventListener("input", (e) => {
  const r = e.target as HTMLInputElement;
  if (r.dataset.k) {
    const v = Number(r.value);
    const lbl = r.parentElement!.querySelector(".lbl b");
    if (lbl) lbl.textContent = String(v);
    scheduleUpdate({ [r.dataset.k]: r.dataset.k === "qty" ? clampQty(v) : v } as Partial<ConfigState>);
  }
});

let pending: Partial<ConfigState> | null = null;
let timer = 0;
function scheduleUpdate(p: Partial<ConfigState>) {
  pending = { ...(pending ?? {}), ...p };
  clearTimeout(timer);
  timer = window.setTimeout(() => {
    const q = pending!;
    pending = null;
    update(q, false);
  }, 120);
}

function update(p: Partial<ConfigState>, rerenderOptions = true): void {
  const geomChanged = Object.keys(p).some((k) => k !== "qty" && k !== "test" && k !== "material");
  state = { ...state, ...p };
  model = buildModel(state);
  // Any change to the configuration voids a signature on the old revision.
  if (approval.signature) approval = { ...EMPTY_APPROVAL };
  if (rerenderOptions) renderOptions();
  if (geomChanged) viewer.setModel(model);
  refresh();
}

/* ---------- right rail + drawing ---------- */

function refresh(): void {
  $("#pn").textContent = model.partNo;
  $("#spec").innerHTML =
    specLines(state)
      .map(([k, v]) => `<dt>${k.toUpperCase()}</dt><dd>${v}</dd>`)
      .join("") +
    `<dt>PORT PITCH</dt><dd>${model.ports.pitch.value} mm${model.ports.pitch.src === "TBC" ? " *" : " (1U)"}</dd>` +
    `<dt>QTY</dt><dd>${state.qty} set${state.qty > 1 ? "s" : ""}</dd>`;
  $("#warn").innerHTML = model.warnings.map((w) => `<p>${w}</p>`).join("");
  const tbc: Array<[string, string]> = [
    ["Tube wall", `${model.tube.wall.value} mm`],
    ["Header spacing", `${model.headerGap.value} mm`],
    ["First port from end", `${model.ports.first.value} mm`],
    ["Inlet", '1" valve + barb'],
    ["Vent / drain", "1/4"],
    ["QDC geometry", "envelope only"],
    ["Test pressure", "customer spec"],
  ];
  if (model.whips) tbc.push(["Whip length", `${model.whips.length.value} mm`]);
  $("#tbc").innerHTML = tbc.map(([k, v]) => `<li><span>${k}</span><span>${v}</span></li>`).join("");
  $("#sheet").innerHTML = renderDrawing(model, approval);
  $("#caption").textContent = `${model.title} · ${model.ports.count * 2} COUPLINGS · ${model.length.value} MM HEADERS · DRAG TO ORBIT`;
  document.querySelectorAll<HTMLButtonElement>("#decision button").forEach((b) => {
    b.classList.toggle("on", b.dataset.v === approval.decision);
  });
}

/* ---------- tabs + tools ---------- */

document.querySelectorAll<HTMLButtonElement>(".tabs > button[data-tab]").forEach((b) =>
  b.addEventListener("click", () => {
    const dwg = b.dataset.tab === "dwg";
    document.querySelectorAll(".tabs > button[data-tab]").forEach((x) => x.classList.toggle("on", x === b));
    $("#view3d").classList.toggle("hidden", dwg);
    $("#viewDwg").classList.toggle("hidden", !dwg);
    $("#tools3d").classList.toggle("hidden", dwg);
    $("#toolsDwg").classList.toggle("hidden", !dwg);
    if (!dwg) viewer.resize();
  }),
);

$("#mode").addEventListener("click", (e) => {
  const b = (e.target as HTMLElement).closest("button");
  if (!b) return;
  $("#mode").querySelectorAll("button").forEach((x) => x.classList.toggle("on", x === b));
  viewer.setMode(b.dataset.v as ViewMode);
});
$("#cams").addEventListener("click", (e) => {
  const b = (e.target as HTMLElement).closest("button");
  if (b) viewer.preset(b.dataset.v as CameraPreset);
});

function download(blob: Blob, name: string) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}
$("#glb").addEventListener("click", async () => download(await viewer.exportGlb(), `${model.partNo}.glb`));
$("#svgdl").addEventListener("click", () =>
  download(new Blob([renderDrawing(model, approval)], { type: "image/svg+xml" }), `${model.partNo}_REV-A.svg`),
);
$("#print").addEventListener("click", () => window.print());

/* ---------- approval ---------- */

$("#decision").addEventListener("click", (e) => {
  const b = (e.target as HTMLElement).closest("button");
  if (!b) return;
  approval = { ...approval, decision: b.dataset.v as Approval["decision"] };
  refresh();
});
$("#approve").addEventListener("submit", (e) => {
  e.preventDefault();
  const fd = new FormData(e.target as HTMLFormElement);
  const get = (k: string) => String(fd.get(k) ?? "").trim();
  if (!approval.decision) approval.decision = "APPROVED";
  approval = {
    ...approval,
    name: get("name"),
    company: get("company"),
    signature: get("signature"),
    notes: get("notes"),
    date: new Date().toISOString().slice(0, 10),
  };
  refresh();
  ($(".tabs > button[data-tab=dwg]") as HTMLButtonElement).click();
});

/* ---------- boot ---------- */

renderOptions();
viewer.setModel(model);
refresh();

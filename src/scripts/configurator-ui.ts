/**
 * DOM wiring for the configurator and quote packet. All calculations live in
 * ../lib/configurator.ts; this file only reads controls and paints results.
 */
import {
  DEFAULT_STATE,
  clampQty,
  copySpecText,
  drawingSheet,
  drawingSvg,
  estimate,
  leadWindow,
  money,
  packetText,
  partCode,
  specLines,
  type ConfigState,
  type Requester,
} from "../lib/configurator";
import { specSheet } from "../lib/specsheet";
import { submitLead } from "./submit-lead";

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T | null;

function escHtml(t: string): string {
  return t.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

const LEAD_KEY = "rivit.lead";
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export function initConfigurator(): void {
  const state: ConfigState = { ...DEFAULT_STATE };
  let unlocked = false;

  const requester = (): Requester => ({
    name: $<HTMLInputElement>("qName")?.value,
    company: $<HTMLInputElement>("qCompany")?.value,
    email: $<HTMLInputElement>("qEmail")?.value,
    notes: $<HTMLTextAreaElement>("qNotes")?.value,
  });

  /** Saves who is asking and the exact configuration on screen. */
  function saveLead(): Promise<boolean> {
    const r = requester();
    return submitLead({
      source: "configurator",
      email: (r.email ?? "").trim(),
      name: r.name,
      company: r.company,
      product: "Rack manifolds",
      partNo: partCode(state),
      spec: copySpecText(state),
      notes: r.notes,
    });
  }

  function setText(id: string, text: string) {
    const el = $(id);
    if (el) el.textContent = text;
  }

  function render() {
    const est = estimate(state);
    const lead = leadWindow(state);
    const code = partCode(state);
    setText("partCode", code);
    setText("drawingTitle", `${code} · Supply / Return`);
    setText("portsOut", `${state.ports} ports`);
    setText("portsTotal", String(state.ports * 2));
    setText("qtyOut", String(state.qty));
    setText("leadOut", lead.text);

    const pill = $("stockPill");
    if (pill) {
      pill.textContent = lead.standard ? "Standard configuration" : "Built to order";
      pill.className = "pill" + (lead.standard ? "" : " warn");
    }

    const svg = $("configSvg");
    if (svg && unlocked) svg.innerHTML = drawingSvg(state);

    const lines = $("specLines");
    if (lines) {
      lines.innerHTML = specLines(state)
        .map(([k, v]) => `<li><span>${escHtml(k)}</span><b>${escHtml(v)}</b></li>`)
        .join("");
    }

    const price = $("priceOut");
    if (price) {
      price.innerHTML =
        `${money(est.perSet)} <small>prototype est. per set` +
        (state.qty > 1 ? ` · ${money(est.total)} total` : "") +
        "</small>";
    }

    const breakdown = $("breakdown");
    if (breakdown) {
      const max = Math.max(...est.rows.map((r) => r.amount));
      breakdown.innerHTML = est.rows
        .map(
          (r) =>
            `<div class="row"><span>${escHtml(r.label)}</span><div class="bar ${r.kind}"><i style="width:${Math.max(
              4,
              Math.round((r.amount / max) * 100),
            )}%"></i></div><b>${money(r.amount)}</b></div>`,
        )
        .join("");
    }

    setText("packetPreview", packetText(state, requester()));

    const sheet = $("specSheet");
    if (sheet && unlocked) {
      const sp = specSheet(state);
      const star = (t?: boolean) => (t ? '<sup title="To be confirmed">*</sup>' : "");
      sheet.innerHTML = `
        <div class="ss-head"><span class="eyebrow">Spec sheet · ${escHtml(code)}</span></div>
        <div class="ss-figs">
          <div><b>${sp.setDryKg}</b><span>kg dry, set of 2<br/>weldments only</span></div>
          <div><b>${sp.setFilledKg}</b><span>kg filled</span></div>
          <div><b>${sp.setVolumeL}</b><span>L internal volume</span></div>
          <div><b>${state.ports * 2}</b><span>ports total</span></div>
        </div>
        <div class="ss-grid">
          <table class="ss-table"><thead><tr><th>Component</th><th>Detail</th><th>Material</th></tr></thead><tbody>
          ${sp.materials
            .map((r) => `<tr><td data-k="Component">${escHtml(r.component)}${star(r.tbc)}</td><td data-k="Detail">${escHtml(r.detail)}</td><td data-k="Material">${escHtml(r.material)}</td></tr>`)
            .join("")}
          </tbody></table>
          <div>
            <table class="ss-table"><thead><tr><th>Rating</th><th>Value</th></tr></thead><tbody>
            ${sp.ratings.map(([k, v, t]) => `<tr><td data-k="Rating">${escHtml(k)}${star(t)}</td><td data-k="Value">${escHtml(v)}</td></tr>`).join("")}
            </tbody></table>
            <p class="ss-wet"><span class="eyebrow">Wetted materials</span>${sp.wetted.map(escHtml).join(" · ")}</p>
            <p class="fineprint">* To be confirmed on your quote. Weights are calculated for the header weldments (tube and end caps) and exclude fittings, disconnects and hoses.</p>
          </div>
        </div>`;
    }
  }

  // Segmented buttons: data-group on the container names the state key.
  document.querySelectorAll<HTMLElement>(".seg[data-group]").forEach((seg) => {
    seg.addEventListener("click", (e) => {
      const btn = (e.target as HTMLElement).closest("button");
      if (!btn) return;
      seg.querySelectorAll("button").forEach((b) => b.setAttribute("aria-pressed", b === btn ? "true" : "false"));
      const key = seg.dataset.group as keyof ConfigState;
      (state as unknown as Record<string, string>)[key] = btn.dataset.value ?? "";
      render();
    });
  });

  $<HTMLInputElement>("ports")?.addEventListener("input", (e) => {
    state.ports = Number((e.target as HTMLInputElement).value);
    render();
  });
  $("qtyMinus")?.addEventListener("click", () => {
    state.qty = clampQty(state.qty - 1);
    render();
  });
  $("qtyPlus")?.addEventListener("click", () => {
    state.qty = clampQty(state.qty + 1);
    render();
  });
  ["qName", "qCompany", "qEmail", "qNotes"].forEach((id) => $(id)?.addEventListener("input", render));

  async function downloadPacket(statusId: string) {
    const blob = new Blob([drawingSheet(state, requester())], { type: "image/svg+xml;charset=utf-8" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `${partCode(state)}-drawing-quote-packet.svg`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 4000);
    const code = partCode(state);
    const saved = await saveLead();
    setText(
      statusId,
      saved
        ? `Drawing + quote packet downloaded — ${code}. We have this spec and your notes.`
        : `Drawing + quote packet downloaded — ${code}. We couldn't save your request, so please try again in a few minutes.`,
    );
  }

  async function copyText(text: string, statusId: string, msg: string) {
    try {
      await navigator.clipboard.writeText(text);
      setText(statusId, msg);
    } catch {
      const ta = document.createElement("textarea");
      ta.value = text;
      ta.style.position = "fixed";
      ta.style.opacity = "0";
      document.body.appendChild(ta);
      ta.select();
      try {
        document.execCommand("copy");
        setText(statusId, msg);
      } catch {
        setText(statusId, "Copy blocked by the browser — use Download packet instead.");
      }
      ta.remove();
    }
  }

  $("downloadPacket")?.addEventListener("click", () => downloadPacket("configStatus"));
  $("downloadPacket2")?.addEventListener("click", () => downloadPacket("quoteStatus"));
  $("copyPacket")?.addEventListener("click", () =>
    copyText(packetText(state, requester()), "quoteStatus", "Packet copied — paste it into an email to the quote desk."),
  );
  $("copySpec")?.addEventListener("click", () => copyText(copySpecText(state), "configStatus", "Spec copied to clipboard."));

  /* ---------- email step ---------- */
  const gateOpen = $<HTMLButtonElement>("gateOpen");
  const gateForm = $<HTMLFormElement>("gateForm");
  const results = $("results");

  function unlock(scroll: boolean) {
    unlocked = true;
    if (gateOpen) gateOpen.hidden = true;
    if (gateForm) gateForm.hidden = true;
    const gate = $("gate");
    if (gate) {
      const email = $<HTMLInputElement>("qEmail")?.value ?? "";
      gate.insertAdjacentHTML(
        "beforeend",
        `<p class="gate-done">Drawing + quote open below<span>${escHtml(email)}</span></p>`,
      );
    }
    if (results) results.hidden = false;
    render();
    if (scroll) results?.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  gateOpen?.addEventListener("click", () => {
    gateOpen.hidden = true;
    if (gateForm) gateForm.hidden = false;
    $<HTMLInputElement>("qEmail")?.focus();
  });

  gateForm?.addEventListener("submit", async (e) => {
    e.preventDefault();
    const email = ($<HTMLInputElement>("qEmail")?.value ?? "").trim();
    if (!EMAIL_RE.test(email)) {
      setText("gateStatus", "Enter a valid email address.");
      $<HTMLInputElement>("qEmail")?.focus();
      return;
    }
    const r = requester();
    try {
      localStorage.setItem(LEAD_KEY, JSON.stringify({ email, name: r.name ?? "", company: r.company ?? "" }));
    } catch {
      /* private mode: fine, just no memory */
    }
    void saveLead().then((saved) => {
      if (!saved) setText("configStatus", "We couldn't save your details. Download the drawing to try again.");
    });
    unlock(true);
  });

  // Returning visitor: skip the email step.
  try {
    const saved = JSON.parse(localStorage.getItem(LEAD_KEY) ?? "null") as { email?: string; name?: string; company?: string } | null;
    if (saved?.email) {
      const set = (id: string, v?: string) => {
        const el = $<HTMLInputElement>(id);
        if (el && v) el.value = v;
      };
      set("qEmail", saved.email);
      set("qName", saved.name);
      set("qCompany", saved.company);
      unlock(false);
    }
  } catch {
    /* ignore */
  }

  render();
}

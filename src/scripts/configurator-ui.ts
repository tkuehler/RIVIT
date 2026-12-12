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

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T | null;

function escHtml(t: string): string {
  return t.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

export function initConfigurator(): void {
  const state: ConfigState = { ...DEFAULT_STATE };

  const requester = (): Requester => ({
    name: $<HTMLInputElement>("qName")?.value,
    company: $<HTMLInputElement>("qCompany")?.value,
    email: $<HTMLInputElement>("qEmail")?.value,
    notes: $<HTMLTextAreaElement>("qNotes")?.value,
  });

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
    setText("qtyOut", String(state.qty));
    setText("leadOut", lead.text);

    const pill = $("stockPill");
    if (pill) {
      pill.textContent = lead.standard ? "● Standard configuration" : "● Built to order";
      pill.className = "pill" + (lead.standard ? "" : " warn");
    }

    const svg = $("configSvg");
    if (svg) svg.innerHTML = drawingSvg(state);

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

  function downloadPacket(statusId: string) {
    const blob = new Blob([drawingSheet(state, requester())], { type: "image/svg+xml;charset=utf-8" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `${partCode(state)}-drawing-quote-packet.svg`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 4000);
    setText(
      statusId,
      `Drawing + quote packet downloaded — ${partCode(state)}. Send it to us and we quote from exactly this spec.`,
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

  render();
}

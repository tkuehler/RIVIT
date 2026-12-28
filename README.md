# RIVIT website

Production rebuild of the v1 single-file prototype (`reference-site/rivet-site.html` in the Dec 11, 2026 handoff zip). Same look, same sections, same configurator behaviour — now split into components with the configurator logic in typed, tested code.

## Run it

```bash
npm install
npm run dev       # http://localhost:4321
npm test          # configurator logic tests (vitest)
npm run build     # type-check + static build into dist/
```

Static output: `dist/` deploys to any static host. On Railway, `railway.json` runs `npm run build` then `npm start` (serves `dist/` on `$PORT`).

## Layout

| Path | What |
|---|---|
| `src/pages/index.astro` | The one page; just stacks the sections |
| `src/components/*.astro` | One file per section (Hero, Manifesto, ProvenAssembly, Configurator, HowItWorks, Engineering, Testing, WhoItsFor, Faq, QuotePacket, Footer, Nav) |
| `src/styles/global.css` | Ported prototype CSS; palette tokens in `:root` |
| `src/data/catalog.ts` | **Every configurator option and estimate number.** Untraced numbers are marked `UNTRACED` |
| `src/lib/configurator.ts` | Pure logic: part number, estimate, ship window, drawing SVG, quote packet |
| `src/lib/configurator.test.ts` | Tests pinning the logic to the prototype's numbers |
| `src/scripts/configurator-ui.ts` | DOM wiring only |
| `public/images/` | The five graded background images, extracted from the prototype |

## What changed vs. the prototype

- Images are real files instead of 1.5 MB of inlined base64.
- The configurator's default state, drawing and spec lines are rendered at build time, so the section is complete before JavaScript loads.
- Fixed: on **Top feed** the SUPPLY/RETURN and CDU IN/OUT labels overlapped the feed lines.
- v0.9 (Dec 28): `/valves` page. A concept solenoid cartridge valve cuts open, shifts and comes apart with the scroll. See "Valves page" below.
- v0.8 (Dec 28): `/rotors` page. A concept actuator explodes and rebuilds with the scroll, with callout dots on each part RIVIT can press. Rotors join the nav; `/roadmap` is gone and redirects to `/rotors`. See "Rotors page" below.
- v0.7: site focuses on manifolds. Home hero is an interactive 3D manifold set (three.js, `src/lib/three/`, from the CAD configurator branch) with a callout list, leader line, hover popups and click-to-zoom; static render `public/images/manifold-hero.jpg` shows until WebGL loads. Cold plates and rotors moved to `/roadmap` (old URLs redirect). `/manifolds` opens with How it works, then a clean configurator; drawing and estimate open on screen after the visitor enters an email.
- v0.7c (Dec 28): /cold-plates is a real page again (nav + footer): high-run powder metal with in-house secondary machining, waste/machining-time/alloy-blend benefits, three photos Travis supplied (machining crop keeps the vise maker's logo out of frame).
- v0.7b: configured spec sheet after the email step (`src/lib/specsheet.ts`: calculated weldment weight and internal volume, materials table, wetted materials, ratings; `*` = TBC). Draft `/warranty` page (no lock-in positioning; every proposed term wrapped in `.tbc` and a draft banner; needs Travis's OK and legal review before launch).
- v0.6: top bleed-valve and shutoff-valve options; whole-set port layout on the drawing; 0.120 in wall.
- v0.5: configurator drawing is now a full fabrication sheet (B-size border, front view with break, section A-A, weld symbols, balloons, parts list, notes, rev + title block). 1U pitch; values marked * are TBC.
- v0.4: split into pages (/, /manifolds, /testing, /cold-plates, /rotors, /contact), copy cut to the bone, lean powder-metal cold plate and rotor pages (no specs until the design guide).
- v0.3 retune: monochrome reindustrialize-style feel, full-bleed poster hero, hairline rules instead of boxes, nav icon removed, configurator drawing redrawn as a single-weight engineering line drawing with dimensions, notes and a title block.
- Price label now reads "prototype est. per set"; the packet says "prototype — not a quote".
- The "Prototype handoff — for the build team" section was removed from the public page (its contents are in this README).
- Copy softened where it overreached the handoff guardrails (marked with `COPY CHANGE` comments):
  - Hero note and footer: "DRAWING + QUOTE IN MINUTES" → "DRAWING + QUOTE, FAST"
  - How it works step 2: "SAME DAY" → "FAST TURNAROUND"
  - Route table: "Online, minutes" → "Online estimate; quote fast"

## Open questions for Travis

1. ~~Brand spelling~~ — decided: RIVIT. Part numbers keep the RVT- prefix.
2. ~~Accent color~~ — decided: blue-gray accent, red only for return lines.
3. **Estimate numbers:** base cost, fab rate per port, non-Parker QDC costs, hose whips, test costs ($420 / $780 / $1,150), 316L premium, quantity breaks and the 3–5 / 4–6 week windows aren't traced to research. They stay labelled as a prototype estimate until real numbers arrive.
4. **Hosting + domain.**

## Rotors page

| Path | What |
|---|---|
| `src/scripts/rotor-steps.ts` | Copy, dots and camera shot for every scroll step |
| `src/scripts/rotors3d.ts` | Poses the model for each scroll position |
| `src/scripts/scroll-scene.ts` | Shared with `/valves`: scroll position, camera, dots, callouts |
| `src/lib/three/parts.ts` | Shared with `/valves`: sintered finish, turned and pressed shapes |
| `src/lib/three/actuator.ts` | The model: original design, real involute teeth (18/27/72), proportions only |
| `scripts/stills/` | Re-renders the still images and the process drawing: `node scripts/stills/render.mjs` (needs Playwright) |

- The actuator is a concept, not a customer's product. Dark parts are context that RIVIT does not claim to make.
- Positioning is Travis's (Dec 28): volume production, not prototypes, because every part needs a custom die. He gave no minimum volumes, die prices or lead times, so the page has none.
- General process claims (near-net shape, high material use, oil-holding porosity, lower tooth toughness than wrought steel) follow [Machine Design](https://machinedesign.com/mechanical-drives/powder-metallurgy-gears-gain-strength-and-viability). Soft magnetic and friction material claims are general powder-metal practice; have an engineer confirm them for RIVIT's own grades.
- `pm-shop` (behind "Who we are") and `pm-gears` are from RIVIT's own shop (Travis, Dec 28). The gear photo arrived small (268 px wide); replace with the original when available.

## Valves page

| Path | What |
|---|---|
| `src/scripts/valve-steps.ts` | Copy, dots and camera shot for every scroll step |
| `src/scripts/valves3d.ts` | Poses the model for each scroll position |
| `src/lib/three/valve.ts` | The model: original design, proportions only. Port, land and stroke positions agree, so the three-way spool really opens and closes its ports |

- The valve is a concept, not any maker's product, and the page names no valve brand.
- **Travis to confirm the parts list.** Shown as pressed: armature, pole piece, flux washers, spring seat, coil nut. Shown as not pressed: spool and cartridge body (long, cross-grooved or cross-drilled, close fit, pressure), coil, springs, seals. This is a general press-and-sinter judgment, not RIVIT's own capability list.
- Soft magnetic grades: [ASCO Sintering](https://ascosintering.com/soft-magnetics/) lists pure iron for DC parts such as pole pieces, and iron-phosphorus for AC and DC. A pressed hydraulic valve spring seat is an existing industry [case study](https://pickpm.com/CaseStudies/IndustrialMotorsControlsHydraulics.aspx). The other part choices are engineering judgment; have an engineer confirm them.
- Re-render the stills: `node scripts/stills/render.mjs valves`.

## Header wall

Default wall is **0.120 in (11 ga, 3.05 mm)** on 1.5 in square 304L/316L tube (`WALL_MM` in `src/lib/configurator.ts`).

Quick check of a flat side as a long plate with fixed edges, stress ≈ 0.5 · p · (b/t)², with b the inside flat and 304L yield about 170 MPa:

| Wall | At 150 psig (catalog rating) | At 450 psig (3× burst check) |
|---|---|---|
| 0.065 in / 1.65 mm | about 230 MPa, over yield | fails |
| 0.083 in / 2.11 mm | about 130 MPa, about 80% of yield | about 400 MPa, near UTS |
| 0.120 in / 3.05 mm | about 57 MPa | about 170 MPa, at yield and well under UTS |

0.083 in only works if the rating stays at the 50 psig OCP basis. 0.120 in also gives the 36–48 welded bosses more heat sink, so there's less burn-through and less bow. This is a hand estimate. Confirm it with hydro and burst tests on the first article. Supplier range for this product is 1.5–4 mm wall (Fushun listing in research/).

## Lead capture

The configurator's email step is front-end only. The drawing and estimate open on screen right away, and the email is remembered in the visitor's browser so they skip the step next time. It is **not sent anywhere** until a backend exists: set `PUBLIC_LEAD_ENDPOINT` at build time (Railway variable) to a URL that accepts a JSON POST `{ email, name, company, partNo, config, source }`. Nothing on the site promises an emailed copy.

## Not built yet

- Lead/quote backend: store the configurator email + config and email the drawing PDF (see Lead capture).
- Real pricing engine (QDC price list, fab rates, test costs).
- Analytics, SEO pass (sitemap, canonical, OG image), legal/terms pages.
- Cold plate and rotor specs (waiting on Travis's design guide; no invented specs).

## Before public launch

The background photos are web-found and **prototype-only** (see the handoff's `images/SOURCES.md`). Replace them with licensed or original photography.

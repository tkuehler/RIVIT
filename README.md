# RIVIT website

Production rebuild of the v1 single-file prototype (`reference-site/rivet-site.html` in the Dec 11, 2026 handoff zip). Same look, same sections, same configurator behaviour — now split into components with the configurator logic in typed, tested code.

## Run it

```bash
npm install
npm run dev       # http://localhost:4321
npm test          # configurator logic tests (vitest)
npm run build     # type-check + build into dist/
npm start         # run the built server
```

Pages are prerendered; `/admin` and `/api/*` run on a small Node server (`@astrojs/node`), so the site needs a Node host. On Railway, `railway.json` runs `npm run build` then `npm start` (listens on `$PORT`).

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
- v0.7: site focuses on manifolds. Home hero is an interactive 3D manifold set (three.js, `src/lib/three/`, from the CAD configurator branch) with a callout list, leader line, hover popups and click-to-zoom; static render `public/images/manifold-hero.jpg` shows until WebGL loads. Cold plates and rotors moved to `/roadmap` (old URLs redirect). `/manifolds` opens with How it works, then a clean configurator; drawing and estimate open on screen after the visitor enters an email.
- v0.7c (Dec 28): /cold-plates is a real page again (nav + footer): high-run powder metal with in-house secondary machining, waste/machining-time/alloy-blend benefits, three photos Travis supplied (machining crop keeps the vise maker's logo out of frame). /rotors still redirects to /roadmap.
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

The configurator's email step, its "Download drawing + quote" button and the contact form all POST to `/api/leads`. Leads go into one SQLite file (`src/server/leads.ts`) and show as a table at **`/admin`**, with a CSV download that opens in Excel or Google Sheets. Sending the same part again in one visit updates that row.

`/admin` isn't linked from the site and needs a password. Set up on the Railway service, once:

1. **Volume:** attach one, mount path `/data`. Without it every deploy erases the leads, and `/admin` shows a warning. Railway sets `RAILWAY_VOLUME_MOUNT_PATH`, which the app reads.
2. **Variable:** `ADMIN_PASSWORD`, at least 12 characters. Until it is set nobody can sign in. Changing it signs everyone out.

Locally, leads go to `.data/` (or `LEADS_DIR`). Run with `ADMIN_PASSWORD=... npm run dev`. No email is sent when a lead arrives.

## Not built yet

- Email: notify RIVIT of a new lead, and email the visitor their drawing PDF.
- Real pricing engine (QDC price list, fab rates, test costs).
- Analytics, SEO pass (sitemap, canonical, OG image), legal/terms pages.
- Cold plate and rotor specs (waiting on Travis's design guide; no invented specs).

## Before public launch

The background photos are web-found and **prototype-only** (see the handoff's `images/SOURCES.md`). Replace them with licensed or original photography.

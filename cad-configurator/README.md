# RIVIT CAD configurator (prototype)

Parametric 3D manifold + engineering approval drawing, driven by the same
options and part-number logic as the site configurator
(`../src/data/catalog.ts`, `../src/lib/configurator.ts`; imported, not copied).

```
npm ci            # in repo root first (the shared files resolve Astro's tsconfig)
cd cad-configurator && npm ci
npm run dev       # local preview
npm test          # model + drawing tests
npm run build     # dist/index.html, single self-contained file
```

## How it fits together

- `src/model.ts`: configuration -> dimensioned model (lengths, port positions,
  pitch, fittings, BOM, notes). Every dimension carries a source:
  `OCP` (OCP ORv3 manifold reference), `VENDOR` (published vendor data),
  `CATALOG` (site catalog), `TBC` (placeholder, shown with `*` on the drawing).
- `src/scene.ts`: three.js viewer. Brushed square stainless headers, one
  hand-mate coupling per U, isolation ball valve + hose barb at the feed end,
  air bleeder high, drain low, PDU-style mounting buttons. Render and line
  modes, GLB export.
- `src/drawing.ts`: ANSI B approval sheet as SVG: top view, front view,
  section A-A, dimensions, notes, BOM, revision block, title block, customer
  approval block. Print to PDF from the browser.

## Not done yet / open

- Coupling geometry is an envelope, not vendor CAD.
- No STEP output. Plan: a CadQuery/build123d service that takes the same
  model JSON and returns STEP + PDF for the order record.
- Sign-off is local to the page only; nothing is stored or sent.
- All `TBC` values need RIVIT engineering sign-off.

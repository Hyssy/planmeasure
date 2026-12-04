# CycloMeasure — Project Brief for Claude Code

The app is called **CycloMeasure** (renamed from PlanMeasure by Jordan). The header shows the Cyclo wordmark followed by "Measure"; elsewhere it's "CycloMeasure". Internal names stay `planmeasure` (repo, Worker, browser database `planmeasure`, project file format id `planmeasure-project`, local-storage keys) — **don't rename those**: changing the database name would make saved projects disappear.

## Who I am
I'm Jordan, not a developer. I build this app with Claude Code. When you work on this project:
- Explain what you're about to do in plain English before larger changes.
- Work in small steps. Finish one phase, get it working, then stop and tell me how to test it.
- Tell me the exact commands to run (e.g. `npm run dev`) and what I should see.
- Commit to git after each working step with a clear message.
- If something is ambiguous, ask me. Don't guess on measurement maths.

## What the app does
A browser-based PDF takeoff and markup tool for construction plans (architectural, structural, fit-out). Users:
1. Load a plan set (one multi-page PDF or several PDFs).
2. The app reads each sheet, **detects the drawing scale** if one is printed, and **labels each sheet** (sheet number and title from the title block).
3. Users do **takeoffs**: linear, area, perimeter, count, grouped by trade/item.
4. Users add **markups**: clouds, arrows, text, rectangles, highlights.
5. Users export quantities (CSV/Excel) and a marked-up PDF.

## Core principle: everything runs in the browser
- PDFs are **never uploaded to a server**. They're processed locally with pdf.js.
- Projects are saved in the browser (IndexedDB), with export/import as a `.json` project file so work can be shared or backed up. **Exported project files always include the PDFs** (decided by Jordan), base64-encoded and checked with SHA-256 on import, so one file holds everything.
- No backend, no database, no accounts. The site is static files.

## Tech stack (keep it to this unless we agree to change)
- **Vite + React + TypeScript**
- **pdfjs-dist** — render pages and extract text (for scale and sheet detection)
- **react-konva** (Konva) — drawing layer on top of the PDF for measurements and markups
- **Zustand** — app state
- **Dexie** (IndexedDB) — local project storage
- **pdf-lib** — export marked-up PDF
- **SheetJS (xlsx)** — export quantities to Excel
- **Tailwind CSS** — styling
- **tesseract.js** — OCR for flattened/scanned sheets with no text layer (brought forward by Jordan; reads title-block areas only; engine and English model are served with the app, nothing fetched at runtime)

## Measurement rules (important — accuracy matters)
- PDF units are points: 1 pt = 1/72 inch = 0.352778 mm.
- Store all geometry in **PDF page coordinates** (points), not screen pixels, so zoom never affects measurements.
- Each page has a scale: `realMmPerPdfPt`. For a drawing at 1:100 printed at its intended sheet size: `0.352778 × 100`.
- **Scale detection** reads the text layer for patterns like `1:100`, `SCALE 1:50`, `1:100 @ A1`, `1:200 @ A3`.
  - If the scale says `@ A1` but the PDF page is A3 (the sheet has been resized), **don't adjust or guess**: show no suggested scale, flag "Sheet has been resized", and prompt the user to calibrate from a dimension line on the plan. (Decided by Jordan.) Manually set scales always mean "as printed on this page". **Scales are typed, not picked from a list** (decided by Jordan): "Set scale…" and the scale-area box take any ratio — `150`, `1:150`, `1 : 150` or `1/150` (one decimal allowed); anything else is refused with a hint (`parseRatioInput` in `src/lib/scale.ts`, tested). 1:150 is also in the standard scales used for detecting an unlabelled ratio.
  - If multiple scales appear on one sheet (several viewports), flag it and let the user choose, or set a scale per region.
  - **Scale areas** (an advanced feature switched on in Settings → "Different scales on one page"): the user boxes part of a sheet ("+ Scale area" in the scale bar) and gives it a ratio or calibrates inside it. Shapes inside a box use its scale (the smallest box wins where boxes overlap); everything else uses the sheet's. **A shape crossing a box edge is refused** with an explanation (decided by Jordan); an existing shape that ends up crossing a box has no scale and is left out of totals. Calibrating inside an existing box recalibrates that box. Scale areas are saved with the project.
  - Detected scale is a **suggestion**. Show it clearly as "Detected — please verify".
- **Calibrate tool**: user clicks two points on a known dimension and types the real length. This always overrides detection.
- Show a warning badge on any sheet with no confirmed scale.
- **Takeoffs on unscaled sheets are allowed but marked clearly** (decided by Jordan): shapes can be drawn, show "No scale", and are **left out of totals** until the sheet has a scale. Quantities always recompute from the sheet's current scale.
- **Unverified (detected) scales**: takeoffs count in totals but are flagged "unverified scale" until the sheet is confirmed or calibrated (decided by Jordan).
- Display units: mm, m, m² (Australian metric). Round sensibly (lengths 2 dp in m, areas 2 dp in m²).
- Write unit tests for the scale maths and the area/length calculations.

## Sheet labelling
- Extract the sheet number (e.g. `A-101`, `DA02`, `S-200`) and title from text, focusing on the bottom-right title block area first.
- Show a sheet list in a sidebar with thumbnails, number, title, and scale status.
- Users can edit any label. Edits are saved.
- **Rotate pages** (added by Jordan): ↺ ↻ on each sheet card and beside the zoom controls turn a sheet a quarter turn. Everything drawn on it (takeoffs, cut-outs, markups, scale areas, undo history) turns with it — quarter turns are exact, so quantities don't change; text markups stay upright. Stored as `rotation` on the sheet (added to the PDF's own rotation in every pdf.js view, so rendering, text, snap and export follow), saved with the project; the exported PDF page is turned too. Logic in `src/lib/rotate.ts` (tested).
- **Sheet list grouped by PDF** (added by Jordan): each opened PDF is a set with a header (name, page count) that collapses/expands; "Collapse all / Expand all"; a drawing with versions sits in the set of its latest version; opening a sheet opens its set; collapsed sets are remembered in this browser (`planmeasure.collapsedSets`, not in the project).
- **Remove pages** (added by Jordan): "Remove page" in a sheet's Edit box, × on a set header (whole PDF), or **Select** → tick pages (or a whole set) → "Remove…". Always asks first and says how many takeoff shapes and markups go with them; not undoable. Removes the sheets' takeoffs, markups, scale areas, labels, scales and per-sheet items (shared items stay); versions re-link round a removed middle version; a PDF with no pages left is dropped from the project and browser storage. Logic in `src/lib/removeSheets.ts` (tested).
- **Title-block areas** (added by Jordan): when names aren't found, the user boxes the sheet number, title and scale on one sheet; the app reads the same spot (as a fraction of the page) on every sheet — text layer if present, otherwise OCR of just that box. Never overwrites hand-edited labels or confirmed scales; scales read this way are still "Detected — please verify" and the resize rule applies. Areas are saved with the project and applied to PDFs added later.

## Takeoff features
- Tools: **Linear** (polyline), **Area** (polygon, with optional cut-outs/deductions), **Perimeter**, **Count** (click markers).
- Drawing styles (added by Jordan): Area and Perimeter can be drawn as **Polygon, Rectangle or Freehand**; Linear as **Lines or Freehand**. Freehand strokes are simplified with a tight tolerance so quantities stay within 0.5%.
- Quantities are grouped by **Item** (e.g. "Internal wall – plasterboard", "Floor tiles"), with a name, colour, unit, and optional trade/category.
- **One item per sheet** (added by Jordan): drawing an item on another sheet starts that sheet's own item (same name, colour, type, trade) in the same **group**; the panel shows each sheet's quantity and the group total, with "Combine into one item". A project setting "New item for each sheet" (default on) turns this off. Name/colour/trade edits apply to the whole group.
- **Opening PDFs into a project that already has plans asks first**: "Add to this project" or "Start a new project".
- **Snap** (added by Jordan): while calibrating, measuring, drawing takeoffs (not freehand), cut-outs and shape markups, clicks snap to the drawing's line ends, intersections, midpoints or the nearest line, and to existing shapes' edges. Vector PDFs use the real linework read from the PDF (exact); flattened (image) PDFs snap to horizontal/vertical line junctions found in rendered image tiles, shown as **approximate** (orange dashed marker). On by default; **S** or the header button toggles it; **Alt** or **Shift** draws without snapping. A personal preference saved in the browser.
- **Dimensions** (added by Jordan): segment lengths for the Measure tool, Linear runs and area/perimeter edges, either **on the line** (bold figure in a solid box) or **beside the line** Revit-style (parallel dimension line, extension lines, 45° ticks, figure outside; rooms dimension on the outside; per-shape "Flip dimension side"). Settings (header → Settings, saved per browser): show on selected shape / all shapes / off; m or mm; normal or large text. Vertical figures read bottom to top. Segments too short to read aren't labelled. Exported PDFs include dimensions at paper sizes (option in the Export dialog).
- Running totals per item, per sheet, and for the whole project.
- Select, move, edit vertices, delete, undo/redo.
- Export: CSV and Excel (item, sheet, quantity, unit).

## Markup features
- Revision cloud, rectangle, ellipse, arrow, line, freehand, text box, highlight.
- Colour and line weight picker.
- Layers: Takeoff and Markup can be shown or hidden separately.
- Export a flattened marked-up PDF with pdf-lib (built with Phase 6). Options: **This page / Marked-up pages only / Whole document** (decided by Jordan). The export shows the visible layers — markups and/or takeoff shapes, optionally with item names and quantities; a "marked-up page" is any page with something drawn on it. Pages from several PDFs combine into one file; original drawings are copied unchanged (vector), shapes are drawn into the page.

## Compare revisions
- (Added by Jordan; an advanced feature switched on in Settings → "Compare revisions", which adds **Compare** to the header.) The user says whether this project is the new or old version, then opens the other version's PDF(s) — opened only for comparing, never added to the project or uploaded.
- Sheets pair up by sheet number (then page order), with dropdowns to fix any pairing.
- Each pair is rendered to the same size (2000 px on the long side), lined up automatically if one version sits slightly differently on its page, and compared ink-for-ink with a 1 px tolerance. Changed ink is grouped into numbered boxes: **blue = added** in the new version, **orange = removed** from the old one.
- Views: **Slider** (drag between old and new), **Flicker** (added by Jordan: swaps old/new automatically every 0.5, 1 or 2 s with a large OLD/NEW label; Pause/Play; **Space** flicks by hand and pauses) and **Overlay** (unchanged grey, added blue, removed orange); "Highlight changes" boxes on either; click a change in the list to zoom to it; wheel zoom and drag pan.
- **Add changes as clouds** puts a red revision cloud round each change on this project's sheet (normal markups, undoable).
- **Sheet versions** (added by Jordan): after "Add to this project", once the new sheets' numbers are read, any whose drawing number matches exactly one current sheet (and appears once in the new set) are offered as **new versions**. The box lists each added sheet with a "replaces" dropdown (automatic matches pre-filled; change any, or "Show the other N sheets" to match more **by hand**, since sheet names get mixed up), then "Keep as separate sheets", "Mark as new versions" or "Mark and compare changes". The new version takes the old one's place in the sheet list with a **"v2 · New version"** badge ("N new versions" in the panel header); earlier versions fold underneath ("superseded"), with "Compare with v1" and "Not a new version? Separate them". Any sheet without an earlier version can also be linked by hand later: sheet list → **Edit** → "New version of another sheet?". One new version per sheet (linking another re-points it) and loops are refused. Viewing an old version shows a banner with "Open v2". **Takeoffs and markups stay on the version they were drawn on** and still count; the items panel labels them "(v1, old version)". Nothing is moved or re-scaled automatically. Stored as `supersedes` (new sheet id → old), saved in the project as `versions`. Logic in `src/lib/versions.ts` (tested).
- **Old-version takeoffs keep counting** in totals (decided by Jordan).
- **Move takeoffs to the new version** (added by Jordan): "Move takeoffs to v2" on the old-version banner, or "Move takeoffs here" on the new version's card in the sheet list; a tick-box does every sheet with a new version at once. Before moving, the two drawings are lined up like Compare (whole-pixel search, then sub-pixel refinement — within about 0.01 mm on the test plans) and the dialog shows the shift ("2.0 mm right and 1.5 mm down"). Every point (and cut-out) moves by `newPt = oldPt × k + shift`; k = 1 for the same paper size, so shapes keep their exact paper size; different paper sizes scale with the page and are flagged. Quantities then use the new version's scale (existing rules: no scale → left out of totals). If the new version has no confirmed scale and the paper size matches, a tick-box offers **"Use the old version's scale on the new version"** — never automatic. Markups move too unless unticked. Scale areas are **copied** (not moved) so an undo leaves the old version intact. Per-sheet items move to the new sheet, or join its item in the same group. Ctrl+Z undoes the move (a copied scale stays). Logic in `src/lib/moveVersion.ts` and `refineSubpixel` in `src/lib/compare.ts` (tested).
- Test files: `scripts/make-revision-test-plans.py` → `test-plans/revision-A.pdf` / `revision-B.pdf` (expected: A-101 four changes, A-102 one).

## UI layout
- Left: sheet list (thumbnails + labels + scale status).
- Centre: plan viewer with smooth zoom and pan (mouse wheel and trackpad).
- Top: tool bar (Select, Pan, Calibrate, Linear, Area, Count, Markup tools).
- Right: Items/quantities panel.
- Keyboard shortcuts: tools by letter (V H C M L A P N K), 1/2/3 drawing style, 1–8 markup type (in Markup), Esc cancels, Enter finishes a shape, Backspace removes a point, Delete deletes, Ctrl+Z / Ctrl+Y undo/redo, Space+drag pans, + / − / 0 zoom and fit, R / Shift+R rotate, Page Down / Page Up next/previous sheet, S snap, F focus, **?** lists them all. Tools and shortcuts are defined once in `src/shortcuts.ts` (toolbar, menu, key handler and the "?" list read from it).
- **Right-click menu** (added by Jordan, `ContextMenu.tsx`, built in `PlanViewer.tsx`): on a shape — draw more of its item, add a cut-out, flip dimension side, delete; on a markup — edit text, delete; while drawing — finish, remove last point, cancel. Always: Tool, Drawing style, Draw into item (or a new one), Markup type, Snap, Show layers, zoom/fit/actual size, rotate, focus, undo/redo, keyboard shortcuts. Shortcut keys are shown beside each entry.
- **Collapsible panels** (added by Jordan): the sheet list, items panel and scale bar each collapse (‹ › ˄), leaving a thin labelled strip to reopen them. **Focus** (button top-right of the plan, or **F**) hides all three and slims the header to one row; pressing again restores the previous layout. **Full screen** uses the browser's full-screen mode. The plan stays centred as panels change; the scale shows in the bottom info bar while the scale bar is hidden. Panel choices are remembered in the browser (not in the project).

## Build plan (do one phase at a time)
1. **Setup + viewer**: scaffold the project, load PDFs, render pages, zoom/pan, sheet thumbnails.
2. **Scale**: calibrate tool first, then automatic scale detection from text, with "verify" status.
3. **Sheet labelling**: auto-detect sheet number/title, editable sheet list.
4. **Takeoff**: linear, area, count with items and a totals panel. Unit tests for the maths.
5. **Save/load**: IndexedDB autosave, project export/import (.json).
6. **Markup**: markup tools + markup layer, takeoff drawing styles, and the marked-up PDF export.
7. **Exports**: CSV/Excel quantities.
8. **Deploy**: Cloudflare Pages from the GitHub repo.
9. **Nice-to-haves**: print-ready quantity report, whole-page OCR. (Title-block OCR for flattened sets was done after Phase 3; compare revisions, sheet versions, snap, dimensions and scale areas went live together.)

## Branding (done — Cyclo design system)
- Branded to the **Cyclo design system** on claude.ai: https://claude.ai/artifact/G2hkn8FLdfLgG4M7tJ1n7s (read its `project/README.md` and `project/tokens.json`). Keep new UI consistent with it.
- **Where it lives:** colours are Tailwind theme tokens in `src/index.css` (`graphite`, `chalk`, `sandstone`, `signal-orange`, `steel-blue` and tints; semantic `accent`, `accent-hover`, `accent-text`). The `neutral-*` palette is remapped to Cyclo's warm neutrals, so use `neutral-*` for greys. Logos are in `src/assets/brand/` (copied unchanged — never redraw or recolour); the browser tab icon is a tape measure drawn inline in `index.html` (Graphite tile, off-white line, one Signal Orange square as the tape's hook — the same family as the other Cyclo apps' tab icons); the installed app's icon is the same tape measure (`public/icons/icon.svg`, with 192 and 512 pixel PNGs rendered from it).
- **Rules in use:** Graphite header with the chalk wordmark; White/Chalk panels with Graphite text; Signal Orange only for the primary button, active tool and selection, always with **Graphite text on orange** (white on orange fails contrast); readable orange text uses `accent-text` (#832C15); warnings use the orange family, "confirmed" uses steel blue, real errors stay red; section labels are sentence case with the small orange square (`.section-label`); flat colour, no shadows; no emoji (no ⚠).
- **Derived (not in the guide):** neutral-400…700 are darker warm greys made from Foundation Grey so small text passes 4.5:1. Foundation Grey itself fails as small text on white — don't use it for body or small text on light grounds.
- **Cyclo tools standard** (decided by Jordan, Dec 2026): every Cyclo app should feel like CycloMeasure (full-window app, slim header, docked panels) and like a professional estimating tool (Cubit/CostX), not a marketing site. Reference page: https://claude.ai/artifact/UcLSTvZcxCjv7EXq52n9rB. Controls have **2px corners** (`--radius-*` and `.rounded` overridden in `src/index.css`); no pills, no shadows.
- **Dark mode** (added by Jordan): moon/sun button at the right end of the header (`ThemeToggle` in `Toolbar.tsx`). `public/theme.js` applies the theme before the page draws; `src/theme.ts` switches it and remembers it — on `*.cyclogroup.space` in the `cyclo_theme` cookie shared by every Cyclo app, otherwise in this browser; with no choice it follows the computer. Dark mode swaps shared shades under `:root[data-theme='dark']` in `src/index.css` (header #141414, panels Graphite, text Chalk, Foundation Grey secondary text). Use `neutral-*`/`white` for surfaces and text so they flip; `graphite`/`chalk` stay fixed (header, text on orange). Plans stay white paper.
- **Font:** **ABC Diatype** (licence covers internal apps, confirmed by Jordan) for the interface — Regular and Bold woff2 in `src/assets/fonts/`, served with the app, `--font-sans` in `src/index.css`. Text drawn on the plans (dimensions, markup text, labels) stays **Arial**, so the screen matches the exported PDF (Helvetica).
- Takeoff item colours and markup colours are a separate, distinguishable set, not brand colours.

## Desktop app (installable, added by Jordan)
- Chosen over an Electron .exe (decided by Jordan): CycloMeasure is an **installable web app**. In Chrome/Edge, "Install app" (header button when the browser offers it, or Settings → Desktop app) gives its own window, a Start-menu/taskbar icon, offline use, automatic updates, and the **same projects as cyclomeasure.space** (same web address, same browser storage).
- Pieces: `public/manifest.webmanifest` (name, colours, icons in `public/icons/`: the tape measure `icon.svg` and the PNGs rendered from it); the offline helper `src/sw-template.js`, turned into `dist/sw.js` at build time by the `offlineHelper` plugin in `vite.config.ts` (lists the app's files and a version hash); `src/pwa.ts` (registers it in production builds only, install prompt, update detection); `src/components/AppInstall.tsx` (Install button, "new version ready → Reload" banner, Settings section).
- The offline helper stores **only the app's own files** (app, PDF engine; OCR files once used) — never plans or projects — and only talks to this site. The page loads online-first (so Cloudflare Access sign-in and new versions are seen), stored copy when offline. A new version **never reloads by itself**: the banner asks. The manifest link uses `crossorigin="use-credentials"` so it's fetched with the Access sign-in; `/sw.js` and the manifest are `no-cache` in `public/_headers`.
- If the browser doesn't offer to install on the live site, add a Cloudflare Access **Bypass** rule for `/manifest.webmanifest` and `/icons/*` (public, harmless files).

## Hosting
- Code lives in a **private GitHub repo**.
- **Live at https://cyclomeasure.space** (custom domain, bought through Cloudflare; also reachable at https://planmeasure.jordan-hyslop97.workers.dev). Deployed on Cloudflare as a Worker serving static assets, connected to the repo; every push to `main` redeploys (build command `npm run build`, output folder `dist`). Staff should use **cyclomeasure.space only** — projects are saved per web address, so work done at the workers.dev address won't appear there.
- Protected with **Cloudflare Access** (Zero Trust team `cyclo-group`): only `@cyclogroup.com.au` emails can open it, signing in with an emailed one-time PIN (no Cloudflare or GitHub account needed); 7-day sessions. Any new address must be added to the Access policy before staff use it.
- **Moving to https://measure.cyclogroup.space** (requested by Jordan): cyclogroup.space becomes the directory of Cyclo's AI tools with **one Microsoft sign-in** for all of them — the shared Cyclo sign-in (`cyclo-auth` Worker at auth.cyclogroup.space, the same one the DA register at daregister.cyclogroup.space uses; `cyclo_session` cookie on `.cyclogroup.space`, checked against the `cyclo-core` D1 database). `wrangler.jsonc` + `worker/index.js` (tested) put a gatekeeper in front of the static app: on measure.cyclogroup.space a page load does the full session check (and keeps the session alive), app files only need a validly signed cookie; signed out → `auth.cyclogroup.space/login?return_to=…`. Other addresses are served as before (Cloudflare Access). The Worker needs the secret `SESSION_SECRET` — **the same value as cyclo-auth** — set in Cloudflare, never in the repo. cyclomeasure.space stays up while staff move projects (browser storage is per web address: Project → Export at the old address, Import at the new one; the installed app must be reinstalled from the new address).
- **Who has opened the app** (requested by Jordan): on measure.cyclogroup.space each signed-in page load writes one line to the shared `activity_log` table in `cyclo-core` (app `cyclo-measure`, action `app_opened`, with name, email, time, IP and browser) — at most one per person per 30 minutes. Only who and when; nothing about plans or projects. A logging failure never stops the app opening. Not recorded: the old cyclomeasure.space address, and opening the installed app offline.
- Deploy settings are in the repo: `.node-version` (22), `public/_headers` (Content-Security-Policy: the site only loads its own files and sends data nowhere; caching). If a new feature needs to load anything from another site, the CSP must be updated — keep everything self-hosted instead where possible.
- Phase 7 (CSV/Excel quantities) was skipped by Jordan — not needed for now.

## Testing
- Keep a `test-plans/` folder (git-ignored) with real sample PDFs for manual testing.
- Before finishing any phase, check: a known dimension on a test plan measures correctly within 0.5%.

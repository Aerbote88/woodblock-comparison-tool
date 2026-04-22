# Woodblock Print Comparison Tool

A browser-based tool for visually comparing two PDF versions of woodblock prints (or any printed/scanned artwork) side-by-side. Load two PDFs, align them to a shared coordinate space, and inspect differences with a dual-magnifier lens. Capture annotated comparison snapshots and export a standalone analysis site you can share.

Built with vanilla JavaScript, [Vite](https://vitejs.dev/), and [pdf.js](https://mozilla.github.io/pdf.js/). Runs entirely client-side — your PDFs never leave your machine.

## Features

- **Dual PDF viewer** — load Version A and Version B and page through them in parallel.
- **Page layout handling** — auto-detects single vs. double-page spreads, with manual override and A↔B page-number sync.
- **Per-page point-based alignment** — pick at least 3 matching point pairs per page (auto-applies when the 3rd pair lands); each page gets its own transform, so aligning one page never "bleeds" into another.
- **Dual magnifier lens** — hover anywhere on Version A to see the same region on Version B at 1×–4× zoom.
- **Independent zoom controls** — separate page zoom (50%–200%) and lens zoom.
- **Captures with comment modal** — save comparison snapshots with side-by-side previews, comments, and error flagging (mark which version contains the error).
- **On-page capture markers** — every capture leaves a colored dot on the viewer at the captured spot, so you can tell at a glance where you've already looked. Toggle visibility from the toolbar.
- **Flag captures for later review** — mark captures you want to revisit; filter the capture panel to just the flagged ones and work through them.
- **Locate button** — jump from any capture in the side panel straight to its spot on the viewer (the marker pulses to show you where).
- **Full-fidelity capture editing** — edit an existing capture's comment, error flag, and review flag in one modal with side-by-side previews.
- **Version nicknames** — assign display names to each version for use in the UI, captures, and reports.
- **Named projects** — save and switch between multiple projects (with full PDF data, alignment, captures, zoom settings, and nicknames) via a toolbar dropdown. Auto-save writes to both the current-session slot and the active named project, and projects auto-restore on page load.
- **Error tracking & statistics** — flag errors per version in captures; analysis view and exported reports include error summaries with page-level breakdowns.
- **Analysis view** — review all captures grouped by page with error badges and statistics.
- **Export report** — generate a self-contained HTML report with nicknames, error summaries, and all captures.
- **Settings dropdown** — load PDFs, configure layouts, page sync, and project management from a single dropdown to keep the toolbar clean.
- **Hotkey legend** — on-screen reference for keyboard shortcuts.

## Quick start

Requires [Node.js](https://nodejs.org/) 18+.

```bash
git clone https://github.com/Aerbote88/woodblock-comparison-tool.git
cd woodblock-comparison-tool
npm install
npm run dev
```

Open the URL Vite prints (usually http://localhost:5173).

### Build for production

```bash
npm run build
npm run preview
```

The static build lands in `dist/` and can be hosted on any static host (GitHub Pages, Netlify, Vercel, etc.).

## How to use

1. **Load PDFs** — open *Settings* and click *Load Version A* / *Load Version B*. Optionally set nicknames for each version.
2. **Set page layout** — in *Settings*, leave on *Auto* or force *Single* / *Double* per version. Use the page sync if the two versions start on different pages.
3. **Align** — press `A` or click *Align*, then place at least 3 matching point pairs on the page you want to align (click the same feature on A, then B). The editor auto-closes when the page has 3 pairs. Re-open it on another page to align that one separately. *Cancel* reverts any new points placed in the current editor session; it never destroys previously-saved alignment.
4. **Compare** — back in *View* mode, move the mouse over Version A to drive the dual lens over Version B. Adjust page zoom and lens zoom independently.
5. **Capture** — press `C` to save the current comparison. A modal opens with side-by-side previews where you can add a comment, mark which version has an error, and/or flag the capture for later review. *Cancel* or *Delete* discards the brand-new capture; *Save* keeps it. A colored marker appears on the viewer at the captured spot.
6. **Review captures** — open the side panel. Each capture has buttons to *Locate* (jump the viewer to its spot on the page), *Flag*, *Edit* (full modal), or *Delete*. Filter by *All* / *Flagged* to work through items you've marked for follow-up. Use the *Markers* toolbar toggle to hide/show all dots.
7. **Save project** — press `S` to save your work to a named project. Work on an active named project auto-saves to it, so reloading the tab or switching projects preserves everything. Switch between projects via the dropdown.
8. **Analyze / export** — open *Analysis* to review captures with error statistics, or *Export Site* to produce a shareable HTML report.

### Keyboard shortcuts

- `C` — capture current comparison
- `A` — enter alignment mode
- `S` — save project
- `←` / `→` — navigate pages

## Project structure

```
src/
  main.js             entry point
  pdf-manager.js      pdf.js loading and page rendering
  viewer.js           side-by-side page viewer
  page-layout.js      single/double spread detection
  alignment.js        point-based transform solving
  lens.js             dual magnifier lens
  capture.js          capture snapshots
  export.js           export standalone analysis site
  ui/                 toolbar, panels, modals, analysis view
  utils/              canvas, matrix math, project + storage helpers
styles/main.css
index.html
vite.config.js
```

## Contributing

Issues and PRs welcome. Please open an issue first for larger changes so we can discuss the approach.

## License

MIT — see [LICENSE](LICENSE).

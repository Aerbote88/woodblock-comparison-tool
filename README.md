# Woodblock Print Comparison Tool

A browser-based tool for visually comparing two PDF versions of woodblock prints (or any printed/scanned artwork) side-by-side. Load two PDFs, align them to a shared coordinate space, and inspect differences with a dual-magnifier lens. Capture annotated comparison snapshots and export a standalone analysis site you can share.

Built with vanilla JavaScript, [Vite](https://vitejs.dev/), and [pdf.js](https://mozilla.github.io/pdf.js/). Runs entirely client-side — your PDFs never leave your machine.

## Features

- **Dual PDF viewer** — load Version A and Version B and page through them in parallel.
- **Page layout handling** — auto-detects single vs. double-page spreads, with manual override and A↔B page-number sync.
- **Point-based alignment** — pick matching points on both versions (auto-applies after 3 pairs); the tool computes a transform so the prints register pixel-to-pixel.
- **Dual magnifier lens** — hover anywhere on one version to see the same region on the other at 1×–4× zoom.
- **Independent zoom controls** — separate page zoom (50%–200%) and lens zoom for fine-grained control.
- **Captures with comment modal** — save comparison snapshots with side-by-side previews, comments, and error flagging (mark which version contains the error).
- **Version nicknames** — assign display names to each version for use in the UI, captures, and reports.
- **Named projects** — save and switch between multiple projects (with full PDF data, alignment, captures, zoom settings, and nicknames) via a toolbar dropdown. Projects auto-restore on page load.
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
3. **Align** — press `A` or click *Align*, place at least 3 matching points on each version. Alignment auto-applies after the 3rd pair.
4. **Compare** — back in *View* mode, move the mouse over either version to drive the dual lens. Adjust page zoom and lens zoom independently.
5. **Capture** — press `C` to save the current comparison. A modal opens with side-by-side previews where you can add a comment, flag which version has an error, or delete the capture.
6. **Save project** — press `S` to save your work to a named project. Switch between projects via the dropdown.
7. **Analyze / export** — open *Analysis* to review captures with error statistics, or *Export Site* to produce a shareable HTML report.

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

# Woodblock Print Comparison Tool

A browser-based tool for visually comparing two PDF versions of woodblock prints (or any printed/scanned artwork) side-by-side. Load two PDFs, align them to a shared coordinate space, and inspect differences with a dual-magnifier lens. Capture annotated comparison snapshots and export a standalone analysis site you can share.

Built with vanilla JavaScript, [Vite](https://vitejs.dev/), and [pdf.js](https://mozilla.github.io/pdf.js/). Runs entirely client-side — your PDFs never leave your machine.

## Features

- **Dual PDF viewer** — load Version A and Version B and page through them in parallel.
- **Page layout handling** — auto-detects single vs. double-page spreads, with manual override and A↔B page-number sync.
- **Point-based alignment** — pick matching points on both versions; the tool computes a transform so the prints register pixel-to-pixel.
- **Dual magnifier lens** — hover anywhere on one version to see the same region on the other at 1×–3× zoom.
- **Captures** — save annotated comparison snapshots to a capture panel as you work.
- **Analysis view** — review all captures in a dedicated layout with notes.
- **Save / load projects** — persist alignment, page sync, and captures to a JSON project file.
- **Export site** — generate a self-contained static site of your analysis to publish or share.

## Quick start

Requires [Node.js](https://nodejs.org/) 18+.

```bash
git clone https://github.com/<your-username>/woodblock-comparison-tool.git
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

1. **Load PDFs** — click *Load Version A* and *Load Version B* in the toolbar.
2. **Set page layout** — leave on *Auto* or force *Single* / *Double* per version. Use the *A p. = B p.* sync if the two versions start on different pages.
3. **Align** — click *Align*, place at least 3 matching points on each version, then *Apply*. RMS error is shown in the toolbar.
4. **Compare** — back in *View* mode, move the mouse over either version to drive the dual lens. Change zoom in the toolbar.
5. **Capture** — press *Capture* (or `C`) to save the current comparison to the capture panel.
6. **Analyze / export** — open *Analysis* to review captures, or *Export Site* to produce a shareable static site.

### Keyboard shortcuts

- `C` — capture current comparison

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

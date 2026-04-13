import { captureManager } from './capture.js';
import { downloadBlob } from './utils/storage.js';

/**
 * Generate and download a self-contained static HTML file
 * with all captures and comments.
 */
export function exportStaticSite() {
  const captures = captureManager.captures;

  if (captures.length === 0) {
    alert('No captures to export. Use the Capture button to save comparisons first.');
    return;
  }

  const captureCards = captures.map((cap, i) => `
    <div class="card">
      <img src="${cap.imageDataUrl}" alt="Comparison ${i + 1}">
      <div class="card-meta">
        <span class="card-num">#${i + 1}</span>
        <span>${cap.labelA || 'A'} \u2194 ${cap.labelB || 'B'}</span>
        <span class="card-date">${new Date(cap.timestamp).toLocaleString()}</span>
      </div>
      ${cap.comment ? `<div class="card-comment">${escapeHtml(cap.comment)}</div>` : ''}
    </div>
  `).join('\n');

  const html = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Woodblock Print Comparison Report</title>
  <style>
    * { margin: 0; padding: 0; box-sizing: border-box; }
    body {
      font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
      background: #f5f5f5;
      color: #333;
      padding: 24px;
      max-width: 1200px;
      margin: 0 auto;
    }
    h1 {
      font-size: 24px;
      margin-bottom: 8px;
    }
    .subtitle {
      color: #666;
      margin-bottom: 24px;
      font-size: 14px;
    }
    .grid {
      display: grid;
      grid-template-columns: repeat(auto-fill, minmax(500px, 1fr));
      gap: 20px;
    }
    .card {
      background: white;
      border-radius: 8px;
      box-shadow: 0 2px 8px rgba(0,0,0,0.1);
      overflow: hidden;
    }
    .card img {
      width: 100%;
      display: block;
    }
    .card-meta {
      padding: 12px 16px;
      display: flex;
      gap: 12px;
      font-size: 13px;
      color: #666;
      border-bottom: 1px solid #eee;
    }
    .card-num {
      font-weight: 700;
      color: #e94560;
    }
    .card-date {
      margin-left: auto;
    }
    .card-comment {
      padding: 12px 16px;
      font-size: 14px;
      line-height: 1.5;
      white-space: pre-wrap;
    }
    @media (max-width: 600px) {
      .grid { grid-template-columns: 1fr; }
      body { padding: 12px; }
    }
  </style>
</head>
<body>
  <h1>Woodblock Print Comparison Report</h1>
  <p class="subtitle">Generated on ${new Date().toLocaleString()} &mdash; ${captures.length} comparison(s)</p>
  <div class="grid">
    ${captureCards}
  </div>
</body>
</html>`;

  const blob = new Blob([html], { type: 'text/html' });
  downloadBlob(blob, 'comparison-report.html');
}

function escapeHtml(text) {
  const el = document.createElement('div');
  el.textContent = text;
  return el.innerHTML;
}

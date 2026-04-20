import { captureManager } from './capture.js';
import { downloadBlob } from './utils/storage.js';

/**
 * Generate and download a self-contained static HTML file
 * with all captures and comments.
 */
export function exportStaticSite(nicknameA = '', nicknameB = '') {
  const captures = captureManager.captures;

  if (captures.length === 0) {
    alert('No captures to export. Use the Capture button to save comparisons first.');
    return;
  }

  const displayLabel = (label, nickname) => nickname ? `${nickname} (${label})` : label;

  const errorLabel = (errorIn) => {
    if (!errorIn) return '';
    const name = errorIn === 'A' ? (nicknameA || 'A')
      : errorIn === 'B' ? (nicknameB || 'B')
      : 'both';
    const text = errorIn === 'both' ? `Error in both` : `Error in ${name}`;
    return `<span class="card-error">${text}</span>`;
  };

  const captureCards = captures.map((cap, i) => `
    <div class="card${cap.errorIn ? ' has-error' : ''}">
      <img src="${cap.imageDataUrl}" alt="Comparison ${i + 1}">
      <div class="card-meta">
        <span class="card-num">#${i + 1}</span>
        <span>${displayLabel(cap.labelA || 'A', nicknameA)} \u2194 ${displayLabel(cap.labelB || 'B', nicknameB)}</span>
        ${errorLabel(cap.errorIn)}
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
    .card-error {
      background: #e94560;
      color: white;
      font-size: 11px;
      font-weight: 600;
      padding: 2px 8px;
      border-radius: 3px;
    }
    .card.has-error {
      border-left: 3px solid #e94560;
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
  ${buildErrorStats(captures, nicknameA, nicknameB)}
  <div class="grid">
    ${captureCards}
  </div>
</body>
</html>`;

  const blob = new Blob([html], { type: 'text/html' });
  downloadBlob(blob, 'comparison-report.html');
}

function buildErrorStats(captures, nicknameA = '', nicknameB = '') {
  const errorsA = captures.filter(c => c.errorIn === 'A' || c.errorIn === 'both');
  const errorsB = captures.filter(c => c.errorIn === 'B' || c.errorIn === 'both');
  const totalErrors = captures.filter(c => c.errorIn);
  if (totalErrors.length === 0) return '';

  const pagesA = [...new Set(errorsA.map(c => c.labelA))];
  const pagesB = [...new Set(errorsB.map(c => c.labelB))];

  return `
    <div style="background:#fff3f3;border:1px solid #e94560;border-radius:8px;padding:16px 20px;margin-bottom:20px;">
      <h2 style="margin:0 0 8px;font-size:16px;color:#e94560;">Error Summary</h2>
      <p style="margin:4px 0;font-size:14px;"><strong>Total errors:</strong> ${totalErrors.length}</p>
      <p style="margin:4px 0;font-size:14px;"><strong>${nicknameA || 'Version A'}:</strong> ${errorsA.length} error${errorsA.length !== 1 ? 's' : ''} on ${pagesA.length} page${pagesA.length !== 1 ? 's' : ''}${pagesA.length ? ' (' + pagesA.join(', ') + ')' : ''}</p>
      <p style="margin:4px 0;font-size:14px;"><strong>${nicknameB || 'Version B'}:</strong> ${errorsB.length} error${errorsB.length !== 1 ? 's' : ''} on ${pagesB.length} page${pagesB.length !== 1 ? 's' : ''}${pagesB.length ? ' (' + pagesB.join(', ') + ')' : ''}</p>
    </div>
  `;
}

function escapeHtml(text) {
  const el = document.createElement('div');
  el.textContent = text;
  return el.innerHTML;
}

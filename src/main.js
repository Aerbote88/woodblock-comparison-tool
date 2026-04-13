// Import all modules to initialize them
import { toolbar } from './ui/toolbar.js';
import { capturePanel } from './ui/capture-panel.js';

// Show empty state in the pages div (will be cleared by viewer.buildPages)
const viewerPages = document.getElementById('viewer-pages');
const empty = document.createElement('div');
empty.className = 'empty-state';
empty.innerHTML = `
  <div class="icon">&#x2727;</div>
  <div>Load two PDF versions to begin comparing</div>
  <div style="font-size:13px;color:var(--text-muted);">Use the toolbar buttons above to load Version A and Version B</div>
`;
viewerPages.appendChild(empty);

console.log('Woodblock Print Comparison Tool initialized');

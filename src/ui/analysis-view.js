import { captureManager } from '../capture.js';
import { exportStaticSite } from '../export.js';

/**
 * Full-screen analysis view that displays captures grouped by page.
 * Opens as an overlay on top of the comparison workspace.
 */
class AnalysisView {
  constructor() {
    this.el = document.getElementById('analysis-view');
    this._built = false;
  }

  open() {
    this._build();
    this.el.classList.remove('hidden');
  }

  close() {
    this.el.classList.add('hidden');
  }

  _build() {
    const captures = captureManager.captures;

    // Group captures by A page label
    const groups = new Map();
    for (const cap of captures) {
      const key = cap.labelA || 'Unknown';
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key).push(cap);
    }

    // Sort group keys naturally (by page number)
    const sortedKeys = [...groups.keys()].sort((a, b) => {
      const numA = parseInt(a.replace(/\D/g, ''), 10) || 0;
      const numB = parseInt(b.replace(/\D/g, ''), 10) || 0;
      return numA - numB;
    });

    this.el.innerHTML = '';

    // ─── Top bar ────────────────────────────────────────────
    const topBar = document.createElement('div');
    topBar.className = 'analysis-topbar';

    const backBtn = document.createElement('button');
    backBtn.textContent = '\u2190 Back to Compare';
    backBtn.addEventListener('click', () => this.close());

    const title = document.createElement('span');
    title.className = 'analysis-title';
    title.textContent = `Analysis \u2014 ${captures.length} capture${captures.length !== 1 ? 's' : ''} across ${sortedKeys.length} page${sortedKeys.length !== 1 ? 's' : ''}`;

    const exportBtn = document.createElement('button');
    exportBtn.textContent = 'Export HTML';
    exportBtn.addEventListener('click', () => {
      const nickA = document.getElementById('nickname-a')?.value || '';
      const nickB = document.getElementById('nickname-b')?.value || '';
      exportStaticSite(nickA, nickB);
    });

    topBar.append(backBtn, title, exportBtn);
    this.el.appendChild(topBar);

    if (captures.length === 0) {
      const empty = document.createElement('div');
      empty.className = 'analysis-empty';
      empty.textContent = 'No captures yet. Use the comparison view to capture areas of interest.';
      this.el.appendChild(empty);
      return;
    }

    // ─── Error statistics ───────────────────────────────────
    const errorsA = captures.filter(c => c.errorIn === 'A' || c.errorIn === 'both');
    const errorsB = captures.filter(c => c.errorIn === 'B' || c.errorIn === 'both');
    const totalErrors = captures.filter(c => c.errorIn);

    if (totalErrors.length > 0) {
      const stats = document.createElement('div');
      stats.className = 'analysis-stats';

      const pagesWithErrorA = [...new Set(errorsA.map(c => c.labelA))];
      const pagesWithErrorB = [...new Set(errorsB.map(c => c.labelB))];

      stats.innerHTML = `
        <div class="analysis-stats-title">Error Summary</div>
        <div class="analysis-stats-row">
          <span class="stats-label">Total errors found:</span>
          <span class="stats-value">${totalErrors.length}</span>
        </div>
        <div class="analysis-stats-row">
          <span class="stats-label">Version A errors:</span>
          <span class="stats-value">${errorsA.length} on ${pagesWithErrorA.length} page${pagesWithErrorA.length !== 1 ? 's' : ''}${pagesWithErrorA.length ? ' (' + pagesWithErrorA.join(', ') + ')' : ''}</span>
        </div>
        <div class="analysis-stats-row">
          <span class="stats-label">Version B errors:</span>
          <span class="stats-value">${errorsB.length} on ${pagesWithErrorB.length} page${pagesWithErrorB.length !== 1 ? 's' : ''}${pagesWithErrorB.length ? ' (' + pagesWithErrorB.join(', ') + ')' : ''}</span>
        </div>
      `;
      this.el.appendChild(stats);
    }

    // ─── Body: sidebar + main ───────────────────────────────
    const body = document.createElement('div');
    body.className = 'analysis-body';

    // Sidebar (page TOC)
    const sidebar = document.createElement('nav');
    sidebar.className = 'analysis-sidebar';

    const sidebarTitle = document.createElement('div');
    sidebarTitle.className = 'analysis-sidebar-title';
    sidebarTitle.textContent = 'Pages';
    sidebar.appendChild(sidebarTitle);

    // Main content area
    const main = document.createElement('div');
    main.className = 'analysis-main';

    for (const key of sortedKeys) {
      const caps = groups.get(key);
      const sectionId = 'analysis-section-' + key.replace(/\W/g, '-');

      // Sidebar link
      const link = document.createElement('a');
      link.className = 'analysis-sidebar-link';
      link.textContent = `${key} (${caps.length})`;
      link.href = '#';
      link.addEventListener('click', (e) => {
        e.preventDefault();
        document.getElementById(sectionId)?.scrollIntoView({ behavior: 'smooth' });
        // Highlight active
        sidebar.querySelectorAll('.analysis-sidebar-link').forEach(l => l.classList.remove('active'));
        link.classList.add('active');
      });
      sidebar.appendChild(link);

      // Section in main
      const section = document.createElement('div');
      section.className = 'analysis-section';
      section.id = sectionId;

      const heading = document.createElement('h2');
      heading.className = 'analysis-section-heading';
      heading.textContent = key;

      const count = document.createElement('span');
      count.className = 'analysis-section-count';
      count.textContent = ` \u2014 ${caps.length} capture${caps.length !== 1 ? 's' : ''}`;
      heading.appendChild(count);
      section.appendChild(heading);

      const grid = document.createElement('div');
      grid.className = 'analysis-grid';

      for (const cap of caps) {
        const card = document.createElement('div');
        card.className = 'analysis-card' + (cap.errorIn ? ' has-error' : '');

        const img = document.createElement('img');
        img.src = cap.imageDataUrl;
        img.alt = `${cap.labelA} vs ${cap.labelB}`;
        img.loading = 'lazy';
        img.addEventListener('click', () => window.open(cap.imageDataUrl, '_blank'));

        const meta = document.createElement('div');
        meta.className = 'analysis-card-meta';

        const labels = document.createElement('span');
        labels.innerHTML = `<strong>${escapeHtml(cap.labelA)}</strong> \u2194 <strong>${escapeHtml(cap.labelB)}</strong>`;

        if (cap.errorIn) {
          const errBadge = document.createElement('span');
          errBadge.className = 'analysis-error-badge';
          errBadge.textContent = cap.errorIn === 'both' ? 'Error: both' : `Error: ${cap.errorIn}`;
          labels.appendChild(errBadge);
        }

        const time = document.createElement('span');
        time.className = 'analysis-card-time';
        time.textContent = new Date(cap.timestamp).toLocaleString();

        meta.append(labels, time);
        card.appendChild(img);
        card.appendChild(meta);

        if (cap.comment) {
          const comment = document.createElement('div');
          comment.className = 'analysis-card-comment';
          comment.textContent = cap.comment;
          card.appendChild(comment);
        }

        grid.appendChild(card);
      }

      section.appendChild(grid);
      main.appendChild(section);
    }

    body.append(sidebar, main);
    this.el.appendChild(body);

    // Activate first sidebar link
    const firstLink = sidebar.querySelector('.analysis-sidebar-link');
    if (firstLink) firstLink.classList.add('active');

    // Observe scroll to update active sidebar link
    this._setupScrollSpy(main, sidebar, sortedKeys);
  }

  _setupScrollSpy(main, sidebar, keys) {
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            const id = entry.target.id;
            sidebar.querySelectorAll('.analysis-sidebar-link').forEach(l => l.classList.remove('active'));
            const idx = keys.findIndex(k => 'analysis-section-' + k.replace(/\W/g, '-') === id);
            const links = sidebar.querySelectorAll('.analysis-sidebar-link');
            if (links[idx]) links[idx].classList.add('active');
          }
        }
      },
      { root: main, rootMargin: '-20% 0px -70% 0px' }
    );

    for (const key of keys) {
      const el = document.getElementById('analysis-section-' + key.replace(/\W/g, '-'));
      if (el) observer.observe(el);
    }
  }
}

function escapeHtml(text) {
  const el = document.createElement('div');
  el.textContent = text;
  return el.innerHTML;
}

export const analysisView = new AnalysisView();

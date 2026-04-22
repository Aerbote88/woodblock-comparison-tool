import { pdfManager } from '../pdf-manager.js';
import { viewer } from '../viewer.js';
import { lens } from '../lens.js';
import { captureManager } from '../capture.js';
import { capturePanel } from './capture-panel.js';
import { alignmentEditor } from './alignment-editor.js';
import { alignment } from '../alignment.js';
import { pageLayout } from '../page-layout.js';
import { exportStaticSite } from '../export.js';
import { exportProjectFile, importProjectFile } from '../utils/storage.js';
import { saveProject, loadProject, saveNamedProject, loadNamedProject, deleteNamedProject, listNamedProjects, getActiveProjectName } from '../utils/project-store.js';
import { analysisView } from './analysis-view.js';
import { showCaptureModal } from './modal.js';

class Toolbar {
  constructor() {
    this._physDimsA = null;
    this._physDimsB = null;
    this._fileNameA = '';
    this._fileNameB = '';
    this._nicknameA = '';
    this._nicknameB = '';
    this._activeProjectName = null;
    this._markersVisible = true;
    this._restoring = false;

    this._setupFileInputs();
    this._setupModeButtons();
    this._setupLensControls();
    this._setupActionButtons();
    this._setupKeyboardShortcuts();
    this._setupLayoutControls();
    this._setupClearAlign();
    this._setupProjectControls();
    this._setupNicknames();

    captureManager.addListener(() => this._autoSave());

    viewer.onMarkerClick = (id) => capturePanel.focusCapture(id);

    this._autoRestore();
  }

  // ─── File loading ─────────────────────────────────────────

  _setupFileInputs() {
    const fileA = document.getElementById('file-a');
    const fileB = document.getElementById('file-b');

    fileA.addEventListener('change', async (e) => {
      const file = e.target.files[0];
      if (!file) return;
      await this._loadFileA(file);
    });

    fileB.addEventListener('change', async (e) => {
      const file = e.target.files[0];
      if (!file) return;
      await this._loadFileB(file);
    });
  }

  async _loadFileA(file) {
    const nameA = document.getElementById('file-a-name');
    this._fileNameA = file.name;
    nameA.textContent = file.name;
    try {
      const numPages = await pdfManager.loadPdf(file, 'A');
      nameA.textContent = `${file.name} (${numPages}p)`;
      this._physDimsA = await pdfManager.getAllPageDimensions('A');
      await this._rebuildViewer();
      this._autoSave();
    } catch (err) {
      nameA.textContent = 'Error loading PDF';
      console.error('Failed to load PDF A:', err);
    }
  }

  async _loadFileB(file) {
    const nameB = document.getElementById('file-b-name');
    this._fileNameB = file.name;
    nameB.textContent = file.name;
    try {
      const numPages = await pdfManager.loadPdf(file, 'B');
      nameB.textContent = `${file.name} (${numPages}p)`;
      this._physDimsB = await pdfManager.getAllPageDimensions('B');
      pageLayout.buildVirtualPages('B', this._physDimsB);
      if (pdfManager.docs.A) lens.show();
      this._updateLayoutInfo();
      this._autoSave();
    } catch (err) {
      nameB.textContent = 'Error loading PDF';
      console.error('Failed to load PDF B:', err);
    }
  }

  /**
   * Load PDF A from a raw ArrayBuffer (for restoring saved projects).
   */
  async _loadBufferA(buffer, fileName) {
    const nameA = document.getElementById('file-a-name');
    this._fileNameA = fileName;
    nameA.textContent = fileName;
    try {
      const numPages = await pdfManager.loadPdfFromBuffer(buffer, 'A');
      nameA.textContent = `${fileName} (${numPages}p)`;
      this._physDimsA = await pdfManager.getAllPageDimensions('A');
    } catch (err) {
      nameA.textContent = 'Error loading PDF';
      console.error('Failed to restore PDF A:', err);
    }
  }

  async _loadBufferB(buffer, fileName) {
    const nameB = document.getElementById('file-b-name');
    this._fileNameB = fileName;
    nameB.textContent = fileName;
    try {
      const numPages = await pdfManager.loadPdfFromBuffer(buffer, 'B');
      nameB.textContent = `${fileName} (${numPages}p)`;
      this._physDimsB = await pdfManager.getAllPageDimensions('B');
      pageLayout.buildVirtualPages('B', this._physDimsB);
    } catch (err) {
      nameB.textContent = 'Error loading PDF';
      console.error('Failed to restore PDF B:', err);
    }
  }

  // ─── Viewer rebuild ───────────────────────────────────────

  async _rebuildViewer() {
    if (!this._physDimsA) return;
    pageLayout.buildVirtualPages('A', this._physDimsA);
    if (this._physDimsB) {
      pageLayout.buildVirtualPages('B', this._physDimsB);
    }
    viewer.buildPages(this._physDimsA);

    viewer.onMouseMove = (virtualIndex, vx, vy, screenX, screenY) => {
      lens.update(virtualIndex, vx, vy, screenX, screenY);
      const vpB = pageLayout.getVirtualPage('B', pageLayout.mapVirtualPage(virtualIndex));
      if (vpB) pdfManager.getPageCanvas('B', vpB.physicalPage);
    };
    viewer.onMouseLeave = () => lens.hide();
    viewer.onClick = () => this._doCapture();

    if (pdfManager.docs.B) lens.show();
    this._updateLayoutInfo();
  }

  // ─── Layout controls ──────────────────────────────────────

  _setupLayoutControls() {
    const settingsBtn = document.getElementById('btn-settings');
    const dropdown = document.getElementById('settings-dropdown');
    if (settingsBtn && dropdown) {
      settingsBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        const isOpen = dropdown.classList.toggle('open');
        if (isOpen) {
          const rect = settingsBtn.getBoundingClientRect();
          dropdown.style.top = (rect.bottom + 4) + 'px';
          dropdown.style.left = rect.left + 'px';
        }
      });
      document.addEventListener('click', (e) => {
        if (!dropdown.contains(e.target) && e.target !== settingsBtn) {
          dropdown.classList.remove('open');
        }
      });
      dropdown.addEventListener('click', (e) => e.stopPropagation());
    }

    const layoutA = document.getElementById('layout-a');
    const layoutB = document.getElementById('layout-b');
    const syncA = document.getElementById('sync-a');
    const syncB = document.getElementById('sync-b');
    const syncApply = document.getElementById('sync-apply');

    if (layoutA) {
      layoutA.addEventListener('change', async () => {
        pageLayout.setMode('A', layoutA.value);
        await this._rebuildViewer();
        this._autoSave();
      });
    }
    if (layoutB) {
      layoutB.addEventListener('change', async () => {
        pageLayout.setMode('B', layoutB.value);
        if (this._physDimsB) pageLayout.buildVirtualPages('B', this._physDimsB);
        this._updateLayoutInfo();
        this._autoSave();
      });
    }

    const applySync = () => {
      const a = parseInt(syncA.value, 10) || 1;
      const b = parseInt(syncB.value, 10) || 1;
      pageLayout.pageOffset = (b - 1) - (a - 1);
      this._updateLayoutInfo();
      this._autoSave();
    };
    if (syncApply) syncApply.addEventListener('click', applySync);
    if (syncA) syncA.addEventListener('keydown', (e) => { if (e.key === 'Enter') applySync(); });
    if (syncB) syncB.addEventListener('keydown', (e) => { if (e.key === 'Enter') applySync(); });
  }

  _setupNicknames() {
    const nickA = document.getElementById('nickname-a');
    const nickB = document.getElementById('nickname-b');
    if (nickA) {
      nickA.addEventListener('change', () => {
        this._nicknameA = nickA.value.trim();
        this._updateFileNameDisplay();
        this._autoSave();
      });
    }
    if (nickB) {
      nickB.addEventListener('change', () => {
        this._nicknameB = nickB.value.trim();
        this._updateFileNameDisplay();
        this._autoSave();
      });
    }
  }

  getDisplayName(slot) {
    if (slot === 'A') return this._nicknameA || this._fileNameA || 'Version A';
    return this._nicknameB || this._fileNameB || 'Version B';
  }

  _updateFileNameDisplay() {
    const nameAEl = document.getElementById('file-a-name');
    const nameBEl = document.getElementById('file-b-name');
    if (nameAEl) nameAEl.textContent = this.getDisplayName('A');
    if (nameBEl) nameBEl.textContent = this.getDisplayName('B');
  }

  _setupClearAlign() {
    const btn = document.getElementById('btn-clear-align');
    if (btn) {
      btn.addEventListener('click', () => {
        alignment.clearPoints();
        this._autoSave();
      });
    }
  }

  _updateLayoutInfo() {
    const infoEl = document.getElementById('layout-info');
    if (!infoEl) return;
    const vA = pageLayout.virtualPageCount('A');
    const vB = pageLayout.virtualPageCount('B');
    const off = pageLayout.pageOffset;
    const offStr = off === 0 ? '' : ` | offset ${off > 0 ? '+' : ''}${off}`;
    infoEl.textContent = `A: ${vA} vp | B: ${vB} vp${offStr}`;
  }

  // ─── Mode buttons ─────────────────────────────────────────

  _setupModeButtons() {
    const viewBtn = document.getElementById('mode-view');
    const alignBtn = document.getElementById('mode-align');

    viewBtn.addEventListener('click', () => {
      viewBtn.classList.add('active');
      alignBtn.classList.remove('active');
    });
    alignBtn.addEventListener('click', () => {
      alignBtn.classList.add('active');
      viewBtn.classList.remove('active');
      alignmentEditor.open(viewer.currentVirtualPage);
      alignmentEditor.onClose = (applied) => {
        viewBtn.classList.add('active');
        alignBtn.classList.remove('active');
        if (applied) this._autoSave();
      };
    });
  }

  _setupLensControls() {
    const lensZoom = document.getElementById('lens-zoom');
    if (lensZoom) {
      lensZoom.addEventListener('change', () => {
        lens.setZoom(parseFloat(lensZoom.value));
      });
    }

    const pageZoom = document.getElementById('page-zoom');
    if (pageZoom) {
      pageZoom.addEventListener('change', async () => {
        viewer.pageZoom = parseFloat(pageZoom.value);
        if (this._physDimsA) await this._rebuildViewer();
      });
    }
  }

  // ─── Action buttons ───────────────────────────────────────

  _setupActionButtons() {
    document.getElementById('btn-capture').addEventListener('click', () => this._doCapture());
    document.getElementById('btn-analysis').addEventListener('click', () => analysisView.open());

    const markersBtn = document.getElementById('btn-markers');
    if (markersBtn) {
      const syncMarkersBtn = () => {
        markersBtn.classList.toggle('active', this._markersVisible);
      };
      syncMarkersBtn();
      markersBtn.addEventListener('click', () => {
        this._markersVisible = !this._markersVisible;
        viewer.setMarkersVisible(this._markersVisible);
        syncMarkersBtn();
        this._autoSave();
      });
    }

    document.getElementById('btn-save-project').addEventListener('click', () => {
      // Export as JSON file (without PDFs, for portability)
      const data = {
        captures: captureManager.serialize(),
        alignment: alignment.serialize(),
        pageLayout: pageLayout.serialize(),
      };
      exportProjectFile(data);
      // Also save to IndexedDB (with PDFs)
      this._autoSave();
    });

    const loadProjectBtn = document.getElementById('btn-load-project');
    const fileProject = document.getElementById('file-project');
    loadProjectBtn.addEventListener('click', () => fileProject.click());
    fileProject.addEventListener('change', async (e) => {
      const file = e.target.files[0];
      if (!file) return;
      try {
        const data = await importProjectFile(file);
        this._restoring = true;
        try {
          // Alignment before captures so the captures-change listener can't fire auto-save with empty alignment.
          if (data.alignment) alignment.deserialize(data.alignment);
          if (data.captures) captureManager.deserialize(data.captures);
          if (data.pageLayout) {
            pageLayout.deserialize(data.pageLayout);
            await this._rebuildViewer();
          }
        } finally {
          this._restoring = false;
        }
        capturePanel.expand();
        this._autoSave();
      } catch (err) {
        alert('Failed to load project: ' + err.message);
      }
    });

    document.getElementById('btn-export').addEventListener('click', () => exportStaticSite(this._nicknameA, this._nicknameB));
  }

  async _doCapture() {
    const state = lens.getCurrentState();
    if (!state) return;

    const container = document.getElementById('viewer-container');
    const scrollTop = container.scrollTop;
    const currentPage = viewer.currentVirtualPage;

    const record = await captureManager.capture(
      state.virtualIndexA, state.vx, state.vy, lens.regionSize, lens.zoom
    );
    if (record) {
      lens.hide();
      const displayA = this._nicknameA ? `${this._nicknameA} (${record.labelA})` : record.labelA;
      const displayB = this._nicknameB ? `${this._nicknameB} (${record.labelB})` : record.labelB;
      const result = await showCaptureModal(
        'Capture Comment',
        `${displayA} \u2194 ${displayB}`,
        { imageA: record.imageA, imageB: record.imageB, labelA: displayA, labelB: displayB }
      );
      if (result.action === 'delete' || result.action === 'cancel') {
        // Cancel discards a brand-new capture — same as Delete.
        captureManager.deleteCapture(record.id);
      } else if (result.action === 'save') {
        captureManager.updateFields(record.id, {
          comment: result.comment,
          errorIn: result.errorIn,
          flagged: result.flagged,
        });
      }
    }

    // Restore scroll position after layout settles
    requestAnimationFrame(() => {
      container.scrollTop = scrollTop;
      // If scroll restoration fails (due to layout shift), fall back to page navigation
      if (Math.abs(container.scrollTop - scrollTop) > 50) {
        viewer.goToPage(currentPage);
      }
    });
  }

  _showCaptureToast(record) {
    // Remove existing toast if any
    const existing = document.getElementById('capture-toast');
    if (existing) existing.remove();

    const toast = document.createElement('div');
    toast.id = 'capture-toast';
    toast.style.cssText = `
      position: fixed; bottom: 24px; left: 50%; transform: translateX(-50%);
      background: #16213e; color: #e0e0e0; border: 1px solid #2a2a4a;
      padding: 10px 20px; border-radius: 8px; z-index: 500;
      display: flex; align-items: center; gap: 12px;
      box-shadow: 0 4px 20px rgba(0,0,0,0.4);
      font-size: 13px; font-family: sans-serif;
      animation: toast-in 0.2s ease-out;
    `;

    const label = document.createElement('span');
    label.textContent = `Captured ${record.labelA} \u2194 ${record.labelB}`;

    const undoBtn = document.createElement('button');
    undoBtn.textContent = 'Undo';
    undoBtn.style.cssText = `
      background: #e94560; color: white; border: none; padding: 4px 12px;
      border-radius: 4px; cursor: pointer; font-size: 12px;
    `;
    undoBtn.addEventListener('click', () => {
      captureManager.deleteCapture(record.id);
      this._autoSave();
      toast.remove();
    });

    toast.append(label, undoBtn);
    document.body.appendChild(toast);

    // Auto-dismiss after 4 seconds
    setTimeout(() => {
      if (toast.parentNode) {
        toast.style.opacity = '0';
        toast.style.transition = 'opacity 0.3s';
        setTimeout(() => toast.remove(), 300);
      }
    }, 4000);
  }

  // ─── Project management ────────────────────────────────────

  _setupProjectControls() {
    const select = document.getElementById('project-select');
    const saveBtn = document.getElementById('btn-project-save');
    const saveAsBtn = document.getElementById('btn-project-save-as');
    const deleteBtn = document.getElementById('btn-project-delete');

    select.addEventListener('change', async () => {
      const name = select.value;
      if (!name) return;
      await this._loadNamedProject(name);
    });

    saveBtn.addEventListener('click', () => {
      if (this._activeProjectName) {
        this._saveCurrentToProject(this._activeProjectName);
      } else {
        this._promptSaveAs();
      }
    });

    saveAsBtn.addEventListener('click', () => this._promptSaveAs());

    deleteBtn.addEventListener('click', async () => {
      const name = this._activeProjectName || document.getElementById('project-select').value;
      if (!name) return;
      if (!confirm(`Delete project "${name}"?`)) return;
      await deleteNamedProject(name);
      if (this._activeProjectName === name) this._activeProjectName = null;
      this._refreshProjectSelect();
    });
  }

  _promptSaveAs() {
    const name = prompt('Project name:', this._activeProjectName || '');
    if (!name || !name.trim()) return;
    this._saveCurrentToProject(name.trim());
  }

  async _saveCurrentToProject(name) {
    const data = {
      pdfA: pdfManager.pdfBuffers.A,
      pdfB: pdfManager.pdfBuffers.B,
      nameA: this._fileNameA,
      nameB: this._fileNameB,
      nicknameA: this._nicknameA,
      nicknameB: this._nicknameB,
      pageZoom: viewer.pageZoom,
      lensZoom: lens.zoom,
      captures: captureManager.serialize(),
      alignment: alignment.serialize(),
      pageLayout: pageLayout.serialize(),
    };
    await saveNamedProject(name, data);
    this._activeProjectName = name;
    await this._refreshProjectSelect();
    this._showSaveNotification(name);
  }

  _showSaveNotification(name) {
    const existing = document.getElementById('save-notification');
    if (existing) existing.remove();

    const el = document.createElement('div');
    el.id = 'save-notification';
    el.textContent = `Project "${name}" saved`;
    el.style.cssText = `
      position: fixed; top: 60px; right: 16px; z-index: 1000;
      background: var(--bg-surface, #16213e); color: #4ecdc4;
      border: 1px solid #4ecdc4; border-radius: 6px;
      padding: 8px 16px; font-size: 13px; font-family: sans-serif;
      box-shadow: 0 4px 12px rgba(0,0,0,0.4);
      animation: fade-in 0.2s ease-out;
    `;
    document.body.appendChild(el);

    setTimeout(() => {
      el.style.opacity = '0';
      el.style.transition = 'opacity 0.3s';
      setTimeout(() => el.remove(), 300);
    }, 2000);
  }

  async _loadNamedProject(name) {
    const data = await loadNamedProject(name);
    if (!data) return;

    this._restoring = true;
    try {
      if (data.alignment) alignment.deserialize(data.alignment);
      if (data.captures) captureManager.deserialize(data.captures);
      if (data.pageLayout) {
        pageLayout.deserialize(data.pageLayout);
        this._restoreUIState();
      }
      this._restoreMarkersVisible(data);

      this._nicknameA = data.nicknameA || '';
      this._nicknameB = data.nicknameB || '';
      const nickAEl = document.getElementById('nickname-a');
      const nickBEl = document.getElementById('nickname-b');
      if (nickAEl) nickAEl.value = this._nicknameA;
      if (nickBEl) nickBEl.value = this._nicknameB;

      this._restoreZoom(data);

      if (data.pdfA) {
        await this._loadBufferA(data.pdfA, data.nameA || 'Version A');
      }
      if (data.pdfB) {
        await this._loadBufferB(data.pdfB, data.nameB || 'Version B');
      }

      this._updateFileNameDisplay();
      if (this._physDimsA) await this._rebuildViewer();
    } finally {
      this._restoring = false;
    }

    capturePanel.expand();
    this._activeProjectName = name;
    this._refreshProjectSelect();
    this._autoSave();
  }

  async _refreshProjectSelect() {
    const select = document.getElementById('project-select');
    const projects = await listNamedProjects();
    select.innerHTML = '<option value="">— No project —</option>';
    for (const p of projects) {
      const opt = document.createElement('option');
      opt.value = p.name;
      opt.textContent = p.name;
      if (p.name === this._activeProjectName) opt.selected = true;
      select.appendChild(opt);
    }
  }

  // ─── Keyboard shortcuts ───────────────────────────────────

  _setupKeyboardShortcuts() {
    document.addEventListener('keydown', (e) => {
      if (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA' || e.target.tagName === 'SELECT') return;
      if (e.key === 'c' || e.key === 'C') { e.preventDefault(); this._doCapture(); }
      if (e.key === 'a' || e.key === 'A') { e.preventDefault(); document.getElementById('mode-align').click(); }
      if (e.key === 's' || e.key === 'S') { e.preventDefault(); document.getElementById('btn-project-save').click(); }
      if (e.key === 'ArrowLeft' || e.key === 'PageUp') {
        e.preventDefault();
        if (viewer.currentVirtualPage > 0) viewer.goToPage(viewer.currentVirtualPage - 1);
      }
      if (e.key === 'ArrowRight' || e.key === 'PageDown') {
        e.preventDefault();
        if (viewer.currentVirtualPage < viewer.pageSlots.length - 1) viewer.goToPage(viewer.currentVirtualPage + 1);
      }
    });
  }

  // ─── Project persistence (IndexedDB) ──────────────────────

  /**
   * Save full project state to IndexedDB, including PDF file data.
   * Called automatically on every state change.
   */
  async _autoSave() {
    // Suppressed during restore so half-deserialized state can't overwrite the DB.
    if (this._restoring) return;
    const data = {
      pdfA: pdfManager.pdfBuffers.A,
      pdfB: pdfManager.pdfBuffers.B,
      nameA: this._fileNameA,
      nameB: this._fileNameB,
      nicknameA: this._nicknameA,
      nicknameB: this._nicknameB,
      pageZoom: viewer.pageZoom,
      lensZoom: lens.zoom,
      captures: captureManager.serialize(),
      alignment: alignment.serialize(),
      pageLayout: pageLayout.serialize(),
      markersVisible: this._markersVisible,
    };
    await saveProject(data);
    // If a named project is active, keep it in sync so work persists across reloads.
    if (this._activeProjectName) {
      await saveNamedProject(this._activeProjectName, data);
    }
  }

  /**
   * Restore a saved project from IndexedDB on startup.
   * Loads PDFs from stored ArrayBuffers so the user sees their last session.
   */
  async _autoRestore() {
    // Populate project dropdown and restore active name
    this._activeProjectName = await getActiveProjectName();
    await this._refreshProjectSelect();

    // If a named project is selected, load it directly
    if (this._activeProjectName) {
      await this._loadNamedProject(this._activeProjectName);
      return;
    }

    const data = await loadProject();
    if (!data) return;

    console.log('Restoring saved project...');

    this._restoring = true;
    try {
      if (data.alignment) alignment.deserialize(data.alignment);
      if (data.captures) captureManager.deserialize(data.captures);
      if (data.pageLayout) {
        pageLayout.deserialize(data.pageLayout);
        this._restoreUIState();
      }
      this._restoreMarkersVisible(data);

      this._nicknameA = data.nicknameA || '';
      this._nicknameB = data.nicknameB || '';
      const nickAEl = document.getElementById('nickname-a');
      const nickBEl = document.getElementById('nickname-b');
      if (nickAEl) nickAEl.value = this._nicknameA;
      if (nickBEl) nickBEl.value = this._nicknameB;

      this._restoreZoom(data);

      if (data.pdfA) {
        await this._loadBufferA(data.pdfA, data.nameA || 'Version A');
      }
      if (data.pdfB) {
        await this._loadBufferB(data.pdfB, data.nameB || 'Version B');
      }

      this._updateFileNameDisplay();
      if (this._physDimsA) {
        await this._rebuildViewer();
      }
    } finally {
      this._restoring = false;
    }

    console.log('Project restored');
  }

  /**
   * Restore UI controls (dropdowns, sync inputs) from saved state.
   */
  _restoreUIState() {
    const layoutA = document.getElementById('layout-a');
    const layoutB = document.getElementById('layout-b');
    const syncA = document.getElementById('sync-a');
    const syncB = document.getElementById('sync-b');

    if (layoutA) layoutA.value = pageLayout.modeA;
    if (layoutB) layoutB.value = pageLayout.modeB;
    if (syncA && syncB && pageLayout.pageOffset !== 0) {
      syncA.value = '1';
      syncB.value = String(1 + pageLayout.pageOffset);
    }
  }

  _restoreZoom(data) {
    if (data.pageZoom) {
      viewer.pageZoom = data.pageZoom;
      const pageZoomEl = document.getElementById('page-zoom');
      if (pageZoomEl) pageZoomEl.value = String(data.pageZoom);
    }
    if (data.lensZoom) {
      lens.setZoom(data.lensZoom);
      const lensZoomEl = document.getElementById('lens-zoom');
      if (lensZoomEl) lensZoomEl.value = String(data.lensZoom);
    }
  }

  _restoreMarkersVisible(data) {
    if (data.markersVisible === undefined) return;
    this._markersVisible = !!data.markersVisible;
    viewer.setMarkersVisible(this._markersVisible);
    const markersBtn = document.getElementById('btn-markers');
    if (markersBtn) markersBtn.classList.toggle('active', this._markersVisible);
  }
}

export const toolbar = new Toolbar();

/**
 * IndexedDB-backed project store.
 * Supports multiple named projects (lightweight: no PDF binaries).
 * Also maintains a 'current' auto-save with full PDF data for session restore.
 */

const DB_NAME = 'woodblock-comparison';
const DB_VERSION = 2;
const STORE_NAME = 'projects';
const CURRENT_KEY = 'current';
const META_KEY = '__meta__';

function openDB() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

function dbGet(db, key) {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readonly');
    const store = tx.objectStore(STORE_NAME);
    const req = store.get(key);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

function dbPut(db, key, value) {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    const store = tx.objectStore(STORE_NAME);
    const req = store.put(value, key);
    req.onsuccess = () => resolve();
    req.onerror = () => reject(req.error);
  });
}

function dbDelete(db, key) {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    const store = tx.objectStore(STORE_NAME);
    const req = store.delete(key);
    req.onsuccess = () => resolve();
    req.onerror = () => reject(req.error);
  });
}

function dbGetAllKeys(db) {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readonly');
    const store = tx.objectStore(STORE_NAME);
    const req = store.getAllKeys();
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

// ─── Current session (full save with PDFs) ────────────────────

export async function saveProject(project) {
  try {
    const db = await openDB();
    await dbPut(db, CURRENT_KEY, {
      ...project,
      savedAt: new Date().toISOString(),
    });
    db.close();
    return true;
  } catch (e) {
    console.error('Failed to save project:', e);
    return false;
  }
}

export async function loadProject() {
  try {
    const db = await openDB();
    const data = await dbGet(db, CURRENT_KEY);
    db.close();
    return data || null;
  } catch (e) {
    console.error('Failed to load project:', e);
    return null;
  }
}

export async function deleteProject() {
  try {
    const db = await openDB();
    await dbDelete(db, CURRENT_KEY);
    db.close();
  } catch (e) {
    console.error('Failed to delete project:', e);
  }
}

// ─── Named projects (lightweight, no PDF binaries) ────────────

export async function saveNamedProject(name, data) {
  try {
    const db = await openDB();
    const key = `project:${name}`;
    await dbPut(db, key, {
      ...data,
      name,
      savedAt: new Date().toISOString(),
    });
    // Update active project name in meta
    const meta = (await dbGet(db, META_KEY)) || {};
    meta.activeProject = name;
    await dbPut(db, META_KEY, meta);
    db.close();
    return true;
  } catch (e) {
    console.error('Failed to save named project:', e);
    return false;
  }
}

export async function loadNamedProject(name) {
  try {
    const db = await openDB();
    const data = await dbGet(db, `project:${name}`);
    if (data) {
      const meta = (await dbGet(db, META_KEY)) || {};
      meta.activeProject = name;
      await dbPut(db, META_KEY, meta);
    }
    db.close();
    return data || null;
  } catch (e) {
    console.error('Failed to load named project:', e);
    return null;
  }
}

export async function deleteNamedProject(name) {
  try {
    const db = await openDB();
    await dbDelete(db, `project:${name}`);
    const meta = (await dbGet(db, META_KEY)) || {};
    if (meta.activeProject === name) {
      meta.activeProject = null;
      await dbPut(db, META_KEY, meta);
    }
    db.close();
    return true;
  } catch (e) {
    console.error('Failed to delete named project:', e);
    return false;
  }
}

export async function listNamedProjects() {
  try {
    const db = await openDB();
    const allKeys = await dbGetAllKeys(db);
    const projects = [];
    for (const key of allKeys) {
      if (typeof key === 'string' && key.startsWith('project:')) {
        const data = await dbGet(db, key);
        projects.push({
          name: key.slice('project:'.length),
          savedAt: data?.savedAt || null,
          nameA: data?.nameA || '',
          nameB: data?.nameB || '',
        });
      }
    }
    db.close();
    projects.sort((a, b) => (b.savedAt || '').localeCompare(a.savedAt || ''));
    return projects;
  } catch (e) {
    console.error('Failed to list projects:', e);
    return [];
  }
}

export async function getActiveProjectName() {
  try {
    const db = await openDB();
    const meta = await dbGet(db, META_KEY);
    db.close();
    return meta?.activeProject || null;
  } catch (e) {
    return null;
  }
}

/**
 * IndexedDB-backed project store.
 * Persists PDF file data (ArrayBuffers), captures, alignment, and layout
 * so the full project auto-loads on next visit.
 */

const DB_NAME = 'woodblock-comparison';
const DB_VERSION = 1;
const STORE_NAME = 'projects';
const PROJECT_KEY = 'current'; // single-project for now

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

/**
 * Save full project state including PDF binary data.
 * @param {{ pdfA: ArrayBuffer|null, pdfB: ArrayBuffer|null, nameA: string, nameB: string, captures: Array, alignment: object, pageLayout: object }} project
 */
export async function saveProject(project) {
  try {
    const db = await openDB();
    await dbPut(db, PROJECT_KEY, {
      ...project,
      savedAt: new Date().toISOString(),
    });
    db.close();
    console.log('Project saved to IndexedDB');
    return true;
  } catch (e) {
    console.error('Failed to save project:', e);
    return false;
  }
}

/**
 * Load the saved project (or null if none).
 * @returns {Promise<object|null>}
 */
export async function loadProject() {
  try {
    const db = await openDB();
    const data = await dbGet(db, PROJECT_KEY);
    db.close();
    return data || null;
  } catch (e) {
    console.error('Failed to load project:', e);
    return null;
  }
}

/**
 * Delete the saved project.
 */
export async function deleteProject() {
  try {
    const db = await openDB();
    await dbDelete(db, PROJECT_KEY);
    db.close();
  } catch (e) {
    console.error('Failed to delete project:', e);
  }
}

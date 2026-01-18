export const DB_NAME = 'ICM_3D_DB';
export const DB_VERSION = 1;
export const STORE_NAME = 'models';

let db = null;

export function initDB() {
    return new Promise((resolve, reject) => {
        const request = indexedDB.open(DB_NAME, DB_VERSION);

        request.onerror = (event) => {
            console.error("DB Error", event);
            reject("DB Error");
        };

        request.onsuccess = (event) => {
            db = event.target.result;
            resolve(db);
        };

        request.onupgradeneeded = (event) => {
            const db = event.target.result;
            if (!db.objectStoreNames.contains(STORE_NAME)) {
                db.createObjectStore(STORE_NAME); // Key = project ID, Value = Blob
            }
        };
    });
}

export function saveModelBlob(id, blob) {
    return new Promise((resolve, reject) => {
        if (!db) { reject("DB not init"); return; }
        const tx = db.transaction([STORE_NAME], 'readwrite');
        const store = tx.objectStore(STORE_NAME);
        const req = store.put(blob, id);

        req.onsuccess = () => resolve();
        req.onerror = () => reject(req.error);
    });
}

export function getModelBlob(id) {
    return new Promise((resolve, reject) => {
        if (!db) { reject("DB not init"); return; }
        const tx = db.transaction([STORE_NAME], 'readonly');
        const store = tx.objectStore(STORE_NAME);
        const req = store.get(id);

        req.onsuccess = () => {
            if (req.result) resolve(req.result);
            else resolve(null);
        };
        req.onerror = () => reject(req.error);
    });
}

export function deleteModelBlob(id) {
    return new Promise((resolve, reject) => {
        if (!db) { reject("DB not init"); return; }
        const tx = db.transaction([STORE_NAME], 'readwrite');
        const store = tx.objectStore(STORE_NAME);
        const req = store.delete(id);

        req.onsuccess = () => resolve();
        req.onerror = () => reject(req.error);
    });
}
// Alias for generic file/image storage
export const saveFile = saveModelBlob;
export const getFile = getModelBlob;
export const deleteFile = deleteModelBlob;

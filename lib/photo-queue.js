const DB_NAME = "foodlog-photo-queue-v1";
const STORE_NAME = "items";

export function createMemoryPhotoStore(seed = []) {
  const items = new Map(seed.map((item) => [item.id, item]));
  return {
    async put(item) {
      items.set(item.id, item);
      return item;
    },
    async list(scope = {}) {
      return [...items.values()].filter((item) => matchesScope(item, scope));
    },
    async remove(id) {
      items.delete(id);
    },
    async clear(scope = {}) {
      for (const item of [...items.values()]) {
        if (matchesScope(item, scope)) items.delete(item.id);
      }
    }
  };
}

export function matchesPhotoQueueScope(item, scope) {
  if (!scope || Object.keys(scope).length === 0) return true;
  return Object.entries(scope).every(([key, value]) => {
    if (value == null) return true;
    return String(item[key] ?? "") === String(value);
  });
}

const matchesScope = matchesPhotoQueueScope;

function openDatabase(indexedDB = globalThis.indexedDB) {
  if (!indexedDB) throw new Error("This browser cannot keep photos on the device.");
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, 1);
    request.onupgradeneeded = () => {
      const database = request.result;
      if (!database.objectStoreNames.contains(STORE_NAME)) {
        database.createObjectStore(STORE_NAME, { keyPath: "id" });
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error || new Error("Could not open the photo queue."));
  });
}

export function createIndexedDbPhotoStore(indexedDB = globalThis.indexedDB) {
  return {
    async put(item) {
      const database = await openDatabase(indexedDB);
      try {
        // WebKit can abort a transaction while cloning a File/Blob into IndexedDB.
        // Store its bytes instead, then reconstruct the Blob on read. This also
        // makes a completed transaction a reliable indication that recovery works.
        const { file, ...metadata } = item;
        const stored = file instanceof Blob
          ? { ...metadata, fileBytes: await file.arrayBuffer(), type: file.type || item.type }
          : metadata;
        await new Promise((resolve, reject) => {
          const tx = database.transaction(STORE_NAME, "readwrite");
          const request = tx.objectStore(STORE_NAME).put(stored);
          tx.oncomplete = () => resolve();
          request.onerror = () => reject(request.error || tx.error || new Error("The device could not save this photo."));
          tx.onerror = () => reject(request.error || tx.error || new Error("The device could not save this photo."));
          tx.onabort = () => reject(request.error || tx.error || new Error("The device cancelled this photo save."));
        });
      } finally {
        database.close();
      }
      return item;
    },
    async list(scope = {}) {
      const database = await openDatabase(indexedDB);
      let items;
      try {
        items = await new Promise((resolve, reject) => {
          const tx = database.transaction(STORE_NAME, "readonly");
          const request = tx.objectStore(STORE_NAME).getAll();
          request.onsuccess = () => resolve(request.result ?? []);
          request.onerror = () => reject(request.error || new Error("The device could not read saved photos."));
          tx.onabort = () => reject(tx.error || new Error("The device cancelled this photo read."));
        });
      } finally {
        database.close();
      }
      return items.filter((item) => matchesScope(item, scope)).map((item) => {
        if (!item.fileBytes) return item;
        const { fileBytes, ...metadata } = item;
        return { ...metadata, file: new Blob([fileBytes], { type: item.type || "image/jpeg" }) };
      });
    },
    async remove(id) {
      const database = await openDatabase(indexedDB);
      try {
        await new Promise((resolve, reject) => {
          const tx = database.transaction(STORE_NAME, "readwrite");
          tx.objectStore(STORE_NAME).delete(id);
          tx.oncomplete = () => resolve();
          tx.onerror = () => reject(tx.error || new Error("The device could not clear this photo."));
          tx.onabort = () => reject(tx.error || new Error("The device cancelled this photo change."));
        });
      } finally {
        database.close();
      }
    },
    async clear(scope = {}) {
      const scopedIds = Object.keys(scope).length
        ? (await this.list(scope)).map((item) => item.id)
        : null;
      const database = await openDatabase(indexedDB);
      try {
        await new Promise((resolve, reject) => {
          const tx = database.transaction(STORE_NAME, "readwrite");
          const store = tx.objectStore(STORE_NAME);
          if (scopedIds) scopedIds.forEach((id) => store.delete(id));
          else store.clear();
          tx.oncomplete = () => resolve();
          tx.onerror = () => reject(tx.error || new Error("The device could not clear saved photos."));
          tx.onabort = () => reject(tx.error || new Error("The device cancelled this photo change."));
        });
      } finally {
        database.close();
      }
    }
  };
}

export function queuedPhotoRecord({
  id,
  file,
  kind,
  restaurantId = "",
  dishId = "",
  userId = "",
  path = "",
  thumbPath = "",
  stage = "queued",
  error = "",
  uploaded = false,
  ready = false,
  name = "",
  sourcePhotoId = "",
  queuedAt = Date.now()
}) {
  return {
    version: 2,
    id,
    file,
    kind,
    restaurantId,
    dishId,
    userId,
    path,
    thumbPath,
    stage,
    error,
    uploaded,
    ready,
    name: name || file?.name || "photo.jpg",
    type: file?.type ?? "image/jpeg",
    sourcePhotoId,
    queuedAt
  };
}

// File-picker handles may become unreadable after resetting the input (notably
// on mobile). Retain independent bytes once; subsequent saves use this Blob.
export async function retainPhotoFile(file) {
  if (!(file instanceof File)) return file;
  return new Blob([await file.arrayBuffer()], { type: file.type || 'image/jpeg' });
}

export function createPhotoWriteCoordinator() {
  const writes = new Map();
  return {
    run(id, task) {
      const work = (writes.get(id) ?? Promise.resolve()).catch(() => {}).then(task);
      writes.set(id, work);
      void work.finally(() => { if (writes.get(id) === work) writes.delete(id); }).catch(() => {});
      return work;
    }
  };
}

// Fast IndexedDB Storage for College Lecture Materials (PDF, DOCX, PPTX)
// Separates lightweight metadata from heavy binary blobs so library loads & meta updates are instant.
const DB_NAME = 'planner_materials_db';
const DB_VERSION = 2;
const STORE_NAME = 'materials';
const BLOB_STORE_NAME = 'material_blobs';
const SEEDED_KEY = 'planner_materials_seeded_flag_v1';

// Helper to detect file type from name or mime
export function detectFileType(fileName) {
  const lower = (fileName || '').toLowerCase();
  if (lower.endsWith('.docx')) return 'docx';
  if (lower.endsWith('.doc')) return 'doc';
  if (lower.endsWith('.pptx')) return 'pptx';
  if (lower.endsWith('.ppt')) return 'ppt';
  return 'pdf';
}

class MaterialsDatabase {
  constructor() {
    this.db = null;
    this.initPromise = null;
  }

  async getDB() {
    if (this.db) return this.db;
    if (this.initPromise) return this.initPromise;

    this.initPromise = new Promise((resolve, reject) => {
      if (typeof window === 'undefined' || !window.indexedDB) {
        reject(new Error('IndexedDB not supported in this environment'));
        return;
      }

      const request = window.indexedDB.open(DB_NAME, DB_VERSION);

      request.onupgradeneeded = (e) => {
        const db = e.target.result;
        const tx = e.target.transaction;

        let metaStore;
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          metaStore = db.createObjectStore(STORE_NAME, { keyPath: 'id' });
          metaStore.createIndex('courseId', 'courseId', { unique: false });
          metaStore.createIndex('fileType', 'fileType', { unique: false });
          metaStore.createIndex('uploadedAt', 'uploadedAt', { unique: false });
          metaStore.createIndex('lastOpenedAt', 'lastOpenedAt', { unique: false });
        } else {
          metaStore = tx.objectStore(STORE_NAME);
        }

        let blobStore;
        if (!db.objectStoreNames.contains(BLOB_STORE_NAME)) {
          blobStore = db.createObjectStore(BLOB_STORE_NAME, { keyPath: 'id' });
        } else {
          blobStore = tx.objectStore(BLOB_STORE_NAME);
        }

        // Migrate any v1 inline binary `data` out of `materials` into `material_blobs`
        if (e.oldVersion > 0 && e.oldVersion < 2) {
          const cursorReq = metaStore.openCursor();
          cursorReq.onsuccess = (ev) => {
            const cursor = ev.target.result;
            if (!cursor) return;
            const record = cursor.value;
            if (record && record.data) {
              blobStore.put({ id: record.id, data: record.data });
              const { data: _removed, ...metaOnly } = record;
              cursor.update(metaOnly);
            }
            cursor.continue();
          };
        }
      };

      request.onsuccess = (e) => {
        this.db = e.target.result;
        resolve(this.db);
      };

      request.onerror = (e) => {
        reject(new Error('IndexedDB error: ' + e.target.error));
      };
    });

    return this.initPromise;
  }

  async getAllMaterials() {
    const db = await this.getDB();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const store = tx.objectStore(STORE_NAME);
      const request = store.getAll();

      request.onsuccess = () => {
        const list = (request.result || []).map((item) => {
          // Ensure no heavy inline data leaks into list state
          if (item && item.data) {
            const { data: _ignored, ...rest } = item;
            return rest;
          }
          return item;
        });
        list.sort((a, b) => (b.lastOpenedAt || b.uploadedAt || 0) - (a.lastOpenedAt || a.uploadedAt || 0));
        resolve(list);
      };
      request.onerror = () => reject(request.error);
    });
  }

  async getMaterial(id) {
    const db = await this.getDB();
    return new Promise((resolve, reject) => {
      const tx = db.transaction([STORE_NAME, BLOB_STORE_NAME], 'readonly');
      const metaReq = tx.objectStore(STORE_NAME).get(id);
      const blobReq = tx.objectStore(BLOB_STORE_NAME).get(id);

      tx.oncomplete = () => {
        const meta = metaReq.result || null;
        if (!meta) {
          resolve(null);
          return;
        }
        const blobRec = blobReq.result;
        resolve({
          ...meta,
          data: blobRec?.data || meta.data || null
        });
      };
      tx.onerror = () => reject(tx.error);
    });
  }

  async getMaterialData(id) {
    const db = await this.getDB();
    return new Promise((resolve, reject) => {
      const tx = db.transaction([BLOB_STORE_NAME, STORE_NAME], 'readonly');
      const blobReq = tx.objectStore(BLOB_STORE_NAME).get(id);
      const metaReq = tx.objectStore(STORE_NAME).get(id);

      tx.oncomplete = () => {
        resolve(blobReq.result?.data || metaReq.result?.data || null);
      };
      tx.onerror = () => reject(tx.error);
    });
  }

  async saveMaterial(material) {
    const db = await this.getDB();
    const id = material.id || 'mat-' + Date.now() + '-' + Math.random().toString(36).slice(2, 7);
    const meta = {
      id,
      title: material.title || material.fileName || 'Untitled Material',
      fileName: material.fileName || 'document.pdf',
      fileType: material.fileType || detectFileType(material.fileName),
      fileSize: material.fileSize || 0,
      courseId: material.courseId || '',
      uploadedAt: material.uploadedAt || Date.now(),
      lastOpenedAt: material.lastOpenedAt || Date.now(),
      lastPage: material.lastPage || 1,
      totalPages: material.totalPages || 1,
      bookmarks: material.bookmarks || [],
      notes: material.notes || {},
      starred: material.starred || false
    };

    return new Promise((resolve, reject) => {
      const stores = material.data ? [STORE_NAME, BLOB_STORE_NAME] : [STORE_NAME];
      const tx = db.transaction(stores, 'readwrite');
      tx.objectStore(STORE_NAME).put(meta);
      if (material.data) {
        tx.objectStore(BLOB_STORE_NAME).put({ id, data: material.data });
      }
      tx.oncomplete = () => resolve(meta);
      tx.onerror = () => reject(tx.error);
    });
  }

  async updateMaterialMeta(id, updates) {
    const db = await this.getDB();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      const req = store.get(id);

      req.onsuccess = () => {
        const existing = req.result;
        if (!existing) {
          resolve(null);
          return;
        }
        const { data: _ignored, ...rest } = existing;
        const updated = { ...rest, ...updates, id };
        store.put(updated);
        tx.oncomplete = () => resolve(updated);
      };
      tx.onerror = () => reject(tx.error);
    });
  }

  async deleteMaterial(id) {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(SEEDED_KEY, 'true');
    }

    const db = await this.getDB();
    return new Promise((resolve, reject) => {
      const tx = db.transaction([STORE_NAME, BLOB_STORE_NAME], 'readwrite');
      tx.objectStore(STORE_NAME).delete(id);
      tx.objectStore(BLOB_STORE_NAME).delete(id);

      tx.oncomplete = () => resolve(true);
      tx.onerror = () => reject(tx.error);
    });
  }

  // Pre-seed sample documents in parallel ONLY on initial first run
  async seedInitialMaterials() {
    if (typeof localStorage !== 'undefined') {
      if (localStorage.getItem(SEEDED_KEY) === 'true') {
        return await this.getAllMaterials();
      }
    }

    const existing = await this.getAllMaterials();
    if (existing.length > 0) {
      if (typeof localStorage !== 'undefined') {
        localStorage.setItem(SEEDED_KEY, 'true');
      }
      return existing;
    }

    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(SEEDED_KEY, 'true');
    }

    const samples = [
      {
        url: '/sample-lecture.pdf',
        id: 'sample-mat-pdf',
        title: 'CS 301 - Algorithms & Complexity',
        fileName: 'Lecture_1_Algorithms.pdf',
        fileType: 'pdf',
        uploadedAt: Date.now() - 3600000 * 24,
        lastOpenedAt: Date.now() - 3600000 * 2,
        lastPage: 1,
        totalPages: 3,
        bookmarks: [2],
        notes: { 1: 'Review Master Theorem formula for midterm' }
      },
      {
        url: '/sample-lecture.pptx',
        id: 'sample-mat-pptx',
        title: 'Data Structures - Binary Search Trees',
        fileName: 'Lecture_4_BST_Traversals.pptx',
        fileType: 'pptx',
        uploadedAt: Date.now() - 3600000 * 12,
        lastOpenedAt: Date.now() - 3600000,
        lastPage: 1,
        totalPages: 3,
        bookmarks: [1],
        notes: { 2: 'Inorder gives sorted elements in BST' }
      },
      {
        url: '/sample-syllabus.docx',
        id: 'sample-mat-docx',
        title: 'CS 301 - Course Syllabus & Schedule',
        fileName: 'CS301_Course_Syllabus.docx',
        fileType: 'docx',
        uploadedAt: Date.now() - 3600000 * 6,
        lastOpenedAt: Date.now() - 1800000,
        lastPage: 1,
        totalPages: 3,
        bookmarks: [1],
        notes: { 2: 'Midterm exam accounts for 25% of final grade' }
      }
    ];

    try {
      await Promise.all(
        samples.map(async (s) => {
          try {
            const res = await fetch(s.url);
            if (!res.ok) return;
            const buf = await res.arrayBuffer();
            await this.saveMaterial({
              ...s,
              fileSize: buf.byteLength,
              courseId: '',
              data: buf
            });
          } catch (err) {
            console.warn(`Could not seed ${s.fileName}:`, err);
          }
        })
      );
    } catch (e) {
      console.warn('Could not seed initial demo materials:', e);
    }

    return await this.getAllMaterials();
  }
}

export const materialsDb = new MaterialsDatabase();

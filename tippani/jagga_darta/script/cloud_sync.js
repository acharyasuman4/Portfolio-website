// File: jagga_darta/script/cloud_sync.js
const CloudSync = (function () {
  const FIREBASE_CONFIG = {
    apiKey: "AIzaSyB9IMZWznFBaZBdxcJoRFe4_62roaNYa-A",
    authDomain: "jaggadarta.firebaseapp.com",
    projectId: "jaggadarta",
    storageBucket: "jaggadarta.firebasestorage.app",
    messagingSenderId: "701456180925",
    appId: "1:701456180925:web:7d7335af812a64be55f9d4"
  };

  const IDB_NAME = "bhumi_jagga_darta_db";
  const IDB_STORE = "records";
  const LAST_SYNC_KEY = "bhumi_cloud_last_sync_ms";
  const LEGACY_LS_KEY = "bhumi_land_records_v1";

  let db = null;
  let auth = null;
  let idb = null;
  let currentUser = null;
  let unsubscribeRealtime = null;
  let _onAuthAndSync = null;
  let _onRealtimeUpdate = null;

  function openIDB() {
    if (idb) return Promise.resolve(idb);
    return new Promise((resolve, reject) => {
      const req = indexedDB.open(IDB_NAME, 1);
      req.onupgradeneeded = (e) => {
        const database = e.target.result;
        if (!database.objectStoreNames.contains(IDB_STORE)) {
          database.createObjectStore(IDB_STORE, { keyPath: "recordId" });
        }
      };
      req.onsuccess = (e) => { idb = e.target.result; resolve(idb); };
      req.onerror = (e) => reject(e.target.error);
    });
  }

  async function idbGetAll() {
    const database = await openIDB();
    return new Promise((resolve, reject) => {
      const tx = database.transaction(IDB_STORE, "readonly");
      const req = tx.objectStore(IDB_STORE).getAll();
      req.onsuccess = () => {
        const list = (req.result || []).filter(r => r && r.uniqueId && !r._deleted);
        list.sort((a, b) => (b.updatedAtMs || 0) - (a.updatedAtMs || 0));
        resolve(list);
      };
      req.onerror = () => reject(req.error);
    });
  }

  async function idbPutMany(records) {
    if (!records || records.length === 0) return;
    const database = await openIDB();
    return new Promise((resolve, reject) => {
      const tx = database.transaction(IDB_STORE, "readwrite");
      const store = tx.objectStore(IDB_STORE);
      records.forEach(r => {
        if (r && r.recordId) {
          if (r._deleted) store.delete(r.recordId);
          else store.put(r);
        }
      });
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  }

  async function idbDelete(recordId) {
    const database = await openIDB();
    return new Promise((resolve, reject) => {
      const tx = database.transaction(IDB_STORE, "readwrite");
      tx.objectStore(IDB_STORE).delete(recordId);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  }

  // Child tabs (सूचना, सर्जमिन, सिफारिस आदि) को लागि सक्रिय फाइल localStorage मा सुरक्षित राख्ने (५MB ननाघ्ने गरी)
  function syncChildTabCache(activeRec, allRecords) {
    try {
      if (activeRec && activeRec.recordId) {
        localStorage.setItem("bhumi_active_record_id", activeRec.recordId);
      }
      // यदि कुल आकार ३.५ MB भन्दा कम छ भने पूरा लिस्ट, नत्र पछिल्ला ५० + सक्रिय फाइल मात्र राख्ने
      let payload = JSON.stringify(allRecords || []);
      if (payload.length > 3500000) {
        const subset = (allRecords || []).slice(0, 50);
        if (activeRec && !subset.some(r => r.recordId === activeRec.recordId)) {
          subset.unshift(activeRec);
        }
        payload = JSON.stringify(subset);
      }
      localStorage.setItem(LEGACY_LS_KEY, payload);
    } catch (e) {
      if (activeRec) {
        try { localStorage.setItem(LEGACY_LS_KEY, JSON.stringify([activeRec])); } catch {}
      }
    }
  }

  function stopRealtimeListener() {
    if (unsubscribeRealtime) {
      unsubscribeRealtime();
      unsubscribeRealtime = null;
    }
  }

  function startRealtimeListener() {
    stopRealtimeListener();
    if (!db || !currentUser) return;
    const sinceMs = Number(localStorage.getItem(LAST_SYNC_KEY) || "0");
    unsubscribeRealtime = db.collection("records")
      .where("updatedAtMs", ">", sinceMs)
      .onSnapshot(async (snap) => {
        if (snap.empty) return;
        const changed = [];
        let maxMs = sinceMs;
        snap.docChanges().forEach(change => {
          const d = change.doc.data();
          changed.push(d);
          if ((d.updatedAtMs || 0) > maxMs) maxMs = d.updatedAtMs;
        });
        if (changed.length > 0) {
          await idbPutMany(changed);
          localStorage.setItem(LAST_SYNC_KEY, String(maxMs));
          if (typeof _onRealtimeUpdate === "function") _onRealtimeUpdate(changed);
        }
      }, (err) => {
        console.warn("Realtime sync warning:", err);
      });
  }

  async function deltaSyncFromCloud(forceFull = false) {
    if (!db || !currentUser) return 0;
    const lastMs = forceFull ? 0 : Number(localStorage.getItem(LAST_SYNC_KEY) || "0");
    let query = db.collection("records");
    if (lastMs > 0) query = query.where("updatedAtMs", ">", lastMs);
    const snap = await query.get();
    const fetched = [];
    let maxMs = lastMs;
    snap.forEach(doc => {
      const d = doc.data();
      fetched.push(d);
      if ((d.updatedAtMs || 0) > maxMs) maxMs = d.updatedAtMs;
    });
    if (fetched.length > 0) {
      await idbPutMany(fetched);
      localStorage.setItem(LAST_SYNC_KEY, String(maxMs));
    }
    return fetched.length;
  }

  async function init(onReadyCallback, onRealtimeCallback) {
    _onAuthAndSync = onReadyCallback;
    _onRealtimeUpdate = onRealtimeCallback;
    await openIDB();

    // पहिले localStorage मा भएका फाइलहरू IndexedDB मा सुरक्षित सार्ने
    try {
      const legacy = JSON.parse(localStorage.getItem(LEGACY_LS_KEY) || "[]");
      if (Array.isArray(legacy) && legacy.length > 0) {
        const existing = await idbGetAll();
        const existingIds = new Set(existing.map(x => x.recordId));
        const toAdd = legacy.filter(r => r && r.uniqueId && !existingIds.has(r.recordId)).map(r => ({
          ...r,
          updatedAtMs: r.updatedAtMs || Date.now()
        }));
        if (toAdd.length > 0) await idbPutMany(toAdd);
      }
    } catch {}

    if (typeof firebase === "undefined") {
      if (_onAuthAndSync) _onAuthAndSync({ mode: "offline", user: null });
      return;
    }

    if (!firebase.apps.length) {
      firebase.initializeApp(FIREBASE_CONFIG);
    }
    auth = firebase.auth();
    db = firebase.firestore();

    auth.onAuthStateChanged(async (user) => {
      currentUser = user;
      stopRealtimeListener();
      if (user) {
        try {
          await deltaSyncFromCloud(false);
          startRealtimeListener();
        } catch (err) {
          console.error("Sync error:", err);
        }
      }
      if (_onAuthAndSync) _onAuthAndSync({ mode: user ? "online" : "needs_login", user });
    });
  }

  async function login(email, password) {
    if (!auth) throw new Error("Firebase लोड भएको छैन।");
    return auth.signInWithEmailAndPassword(email, password);
  }

  async function logout() {
    stopRealtimeListener();
    if (auth) await auth.signOut();
  }

  async function saveRecord(rec) {
    const clean = JSON.parse(JSON.stringify(rec));
    clean.updatedAtMs = Date.now();
    clean.updatedAt = new Date().toLocaleString();
    clean.updatedBy = currentUser ? currentUser.email : "offline";
    clean._deleted = false;

    await idbPutMany([clean]);

    if (db && currentUser) {
      await db.collection("records").doc(clean.recordId).set(clean);
      localStorage.setItem(LAST_SYNC_KEY, String(clean.updatedAtMs));
    }
    return clean;
  }

  async function deleteRecord(recId) {
    await idbDelete(recId);
    if (db && currentUser) {
      await db.collection("records").doc(recId).set({
        recordId: recId,
        _deleted: true,
        updatedAtMs: Date.now(),
        deletedBy: currentUser.email
      }, { merge: true });
    }
  }

  async function uploadAllLocalToCloud(onProgress) {
    if (!db || !currentUser) throw new Error("पहिले लगइन गर्नुहोस्।");
    const all = await idbGetAll();
    const chunkSize = 400;
    for (let i = 0; i < all.length; i += chunkSize) {
      const batch = db.batch();
      const chunk = all.slice(i, i + chunkSize);
      chunk.forEach(rec => {
        const ref = db.collection("records").doc(rec.recordId);
        const item = {
          ...rec,
          updatedAtMs: rec.updatedAtMs || Date.now(),
          updatedBy: rec.updatedAtBy || currentUser.email,
          _deleted: false
        };
        batch.set(ref, item);
      });
      await batch.commit();
      if (onProgress) onProgress(Math.min(i + chunkSize, all.length), all.length);
    }
    localStorage.setItem(LAST_SYNC_KEY, String(Date.now()));
    return all.length;
  }

  return {
    init,
    login,
    logout,
    getAllLocal: idbGetAll,
    putLocalMany: idbPutMany,
    saveRecord,
    deleteRecord,
    deltaSyncFromCloud,
    uploadAllLocalToCloud,
    syncChildTabCache,
    getCurrentUser: () => currentUser
  };
})();
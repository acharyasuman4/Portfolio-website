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
  const IDB_VERSION = 2;
  const CLOUD_STORE = "cloud_records";
  const OFFLINE_STORE = "offline_records";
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
      const req = indexedDB.open(IDB_NAME, IDB_VERSION);
      req.onupgradeneeded = (e) => {
        const database = e.target.result;
        const tx = e.target.transaction;

        if (!database.objectStoreNames.contains(CLOUD_STORE)) {
          database.createObjectStore(CLOUD_STORE, { keyPath: "recordId" });
        }
        if (!database.objectStoreNames.contains(OFFLINE_STORE)) {
          database.createObjectStore(OFFLINE_STORE, { keyPath: "recordId" });
        }

        // पुरानो v1 'records' स्टोर भए डाटा सुरक्षित माइग्रेट गर्ने
        if (database.objectStoreNames.contains("records")) {
          const oldStore = tx.objectStore("records");
          const getAllReq = oldStore.getAll();
          getAllReq.onsuccess = () => {
            const oldList = getAllReq.result || [];
            const offStore = tx.objectStore(OFFLINE_STORE);
            const cldStore = tx.objectStore(CLOUD_STORE);
            oldList.forEach(r => {
              if (!r || !r.recordId || r._deleted) return;
              if (!r.updatedBy || r.updatedBy === "offline") {
                offStore.put(r);
              } else {
                cldStore.put(r);
              }
            });
          };
        }
      };
      req.onsuccess = (e) => { idb = e.target.result; resolve(idb); };
      req.onerror = (e) => reject(e.target.error);
    });
  }

  async function idbGetFromStore(storeName) {
    const database = await openIDB();
    return new Promise((resolve, reject) => {
      const tx = database.transaction(storeName, "readonly");
      const req = tx.objectStore(storeName).getAll();
      req.onsuccess = () => {
        const list = (req.result || []).filter(r => r && r.uniqueId && !r._deleted);
        list.sort((a, b) => (b.updatedAtMs || 0) - (a.updatedAtMs || 0));
        resolve(list);
      };
      req.onerror = () => reject(req.error);
    });
  }

  async function idbPutManyInStore(storeName, records) {
    if (!records || records.length === 0) return;
    const database = await openIDB();
    return new Promise((resolve, reject) => {
      const tx = database.transaction(storeName, "readwrite");
      const store = tx.objectStore(storeName);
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

  async function idbDeleteFromStore(storeName, recordId) {
    const database = await openIDB();
    return new Promise((resolve, reject) => {
      const tx = database.transaction(storeName, "readwrite");
      tx.objectStore(storeName).delete(recordId);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  }

  async function idbClearStore(storeName) {
    const database = await openIDB();
    return new Promise((resolve, reject) => {
      const tx = database.transaction(storeName, "readwrite");
      tx.objectStore(storeName).clear();
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  }

  // हाल लगइन छ भने cloud_records मात्र, नत्र offline_records मात्र दिने
  async function getActiveRecords() {
    if (currentUser) {
      return idbGetFromStore(CLOUD_STORE);
    }
    return idbGetFromStore(OFFLINE_STORE);
  }

  async function getOfflineRecords() {
    return idbGetFromStore(OFFLINE_STORE);
  }

  async function putOfflineMany(records) {
    return idbPutManyInStore(OFFLINE_STORE, records);
  }

  async function putCloudMany(records) {
    return idbPutManyInStore(CLOUD_STORE, records);
  }

  function syncChildTabCache(activeRec, allRecords) {
    try {
      if (activeRec && activeRec.recordId && activeRec.uniqueId) {
        localStorage.setItem("bhumi_active_record_id", activeRec.recordId);
      } else {
        localStorage.removeItem("bhumi_active_record_id");
      }

      let payload = JSON.stringify(allRecords || []);
      if (payload.length > 3500000) {
        const subset = (allRecords || []).slice(0, 50);
        if (activeRec && activeRec.uniqueId && !subset.some(r => r.recordId === activeRec.recordId)) {
          subset.unshift(activeRec);
        }
        payload = JSON.stringify(subset);
      }
      localStorage.setItem(LEGACY_LS_KEY, payload);
    } catch (e) {
      if (activeRec && activeRec.uniqueId) {
        try { localStorage.setItem(LEGACY_LS_KEY, JSON.stringify([activeRec])); } catch {}
      } else {
        try { localStorage.setItem(LEGACY_LS_KEY, "[]"); } catch {}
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
          await idbPutManyInStore(CLOUD_STORE, changed);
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
      await idbPutManyInStore(CLOUD_STORE, fetched);
      localStorage.setItem(LAST_SYNC_KEY, String(maxMs));
    }
    return fetched.length;
  }

  async function clearCloudSessionCache() {
    await idbClearStore(CLOUD_STORE);
    localStorage.removeItem(LAST_SYNC_KEY);
    localStorage.removeItem("bhumi_active_record_id");
    localStorage.setItem(LEGACY_LS_KEY, "[]");
  }

  async function init(onReadyCallback, onRealtimeCallback) {
    _onAuthAndSync = onReadyCallback;
    _onRealtimeUpdate = onRealtimeCallback;
    await openIDB();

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
      } else {
        // लगआउट अवस्थामा अनलाइन फाइलहरू लोकल क्यासबाट पूर्ण रूपमा लुकाउने/हटाउने
        await clearCloudSessionCache();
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
    currentUser = null;
    if (auth) await auth.signOut();
    await clearCloudSessionCache();
  }

  async function saveRecord(rec) {
    const clean = JSON.parse(JSON.stringify(rec));
    clean.updatedAtMs = Date.now();
    clean.updatedAt = new Date().toLocaleString();
    clean.updatedBy = currentUser ? currentUser.email : "offline";
    clean._deleted = false;

    if (db && currentUser) {
      await idbPutManyInStore(CLOUD_STORE, [clean]);
      await db.collection("records").doc(clean.recordId).set(clean);
      localStorage.setItem(LAST_SYNC_KEY, String(clean.updatedAtMs));
    } else {
      await idbPutManyInStore(OFFLINE_STORE, [clean]);
    }
    return clean;
  }

  async function deleteRecord(recId) {
    if (db && currentUser) {
      await idbDeleteFromStore(CLOUD_STORE, recId);
      await db.collection("records").doc(recId).set({
        recordId: recId,
        _deleted: true,
        updatedAtMs: Date.now(),
        deletedBy: currentUser.email
      }, { merge: true });
    } else {
      await idbDeleteFromStore(OFFLINE_STORE, recId);
    }
  }

  // छानिएका अफलाइन फाइलहरू अनलाइनमा अपलोड गर्ने:
  // यदि Unique ID अनलाइनमा पहिले नै भए सोही recordId मा अपडेट हुने, नभए नयाँ फाइल थपिने
  async function uploadSelectedOfflineToCloud(selectedIds, normalizeUidFn) {
    if (!db || !currentUser) throw new Error("पहिले अनलाइन लगइन गर्नुहोस्।");
    const offlineList = await getOfflineRecords();
    const cloudList = await idbGetFromStore(CLOUD_STORE);

    const normUid = typeof normalizeUidFn === "function"
      ? normalizeUidFn
      : (s => String(s || "").trim());

    const cloudByUid = {};
    cloudList.forEach(c => {
      if (c.uniqueId) cloudByUid[normUid(c.uniqueId)] = c;
    });

    const chosen = offlineList.filter(r => selectedIds.includes(r.recordId));
    if (chosen.length === 0) return { uploaded: 0, updated: 0, created: 0 };

    let updated = 0, created = 0;
    const chunkSize = 400;

    for (let i = 0; i < chosen.length; i += chunkSize) {
      const batch = db.batch();
      const chunk = chosen.slice(i, i + chunkSize);
      const uploadedForCloudStore = [];

      chunk.forEach(offRec => {
        const uidKey = normUid(offRec.uniqueId);
        const existingCloud = cloudByUid[uidKey];
        const targetRecordId = existingCloud ? existingCloud.recordId : offRec.recordId;

        if (existingCloud) updated++;
        else created++;

        const payload = {
          ...JSON.parse(JSON.stringify(offRec)),
          recordId: targetRecordId,
          updatedAtMs: Date.now(),
          updatedAt: new Date().toLocaleString(),
          updatedBy: currentUser.email,
          _deleted: false
        };

        const ref = db.collection("records").doc(targetRecordId);
        batch.set(ref, payload);
        uploadedForCloudStore.push(payload);
      });

      await batch.commit();
      await idbPutManyInStore(CLOUD_STORE, uploadedForCloudStore);
    }

    // अपलोड भइसकेका फाइलहरूलाई offline_records बाट हटाउने
    for (const offRec of chosen) {
      await idbDeleteFromStore(OFFLINE_STORE, offRec.recordId);
    }

    localStorage.setItem(LAST_SYNC_KEY, String(Date.now()));
    return { uploaded: chosen.length, updated, created };
  }

  return {
    init,
    login,
    logout,
    getAllLocal: getActiveRecords,
    getOfflineRecords,
    putLocalMany: async (recs) => currentUser ? putCloudMany(recs) : putOfflineMany(recs),
    putOfflineMany,
    saveRecord,
    deleteRecord,
    deltaSyncFromCloud,
    uploadSelectedOfflineToCloud,
    syncChildTabCache,
    getCurrentUser: () => currentUser
  };
})();
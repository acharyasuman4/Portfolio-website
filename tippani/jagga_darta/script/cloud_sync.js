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
  let currentProfile = null;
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
        if (database.objectStoreNames.contains("records")) {
          const oldStore = tx.objectStore("records");
          const getAllReq = oldStore.getAll();
          getAllReq.onsuccess = () => {
            const oldList = getAllReq.result || [];
            const offStore = tx.objectStore(OFFLINE_STORE);
            const cldStore = tx.objectStore(CLOUD_STORE);
            oldList.forEach(r => {
              if (!r || !r.recordId || r._deleted) return;
              if (!r.updatedBy || r.updatedBy === "offline") offStore.put(r);
              else cldStore.put(r);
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

  // Firestore को app_users बाट सिधै role (owner / admin / staff) पढ्ने
  async function loadUserProfile(user) {
    if (!user) { currentProfile = null; return null; }
    const email = (user.email || "").trim().toLowerCase();

    let docData = null;
    try {
      const snap = await db.collection("app_users").doc(email).get();
      if (snap.exists) docData = snap.data();
    } catch {}

    if (docData && docData.disabled === true) {
      alert("तपाईंको आईडी Owner/Admin द्वारा हटाइएको छ। कृपया कार्यालय प्रमुखसँग सम्पर्क गर्नुहोस्।");
      await auth.signOut();
      currentProfile = null;
      return null;
    }

    currentProfile = {
      email,
      name: docData?.name || email.split("@")[0],
      pad: docData?.pad || "",
      role: docData?.role || "staff",
      officeCode: docData?.officeCode || "",
          groupId: docData?.groupId || "",
    groupName: docData?.groupName || ""

    };
    return currentProfile;
  }

async function getActiveRecords() {
    if (currentUser) {
      const all = await idbGetFromStore(CLOUD_STORE);
      if (currentProfile && currentProfile.role === "group_viewer") {
        return all.filter(r => r.officeCode === currentProfile.officeCode && r.groupId === currentProfile.groupId);
      }
      if (currentProfile && currentProfile.role !== "owner") {
        const myCode = currentProfile.officeCode || "__NONE__";
        return all.filter(r => r.officeCode === myCode);
      }
      return all;
    }
    return idbGetFromStore(OFFLINE_STORE);
  }

  async function getOfflineRecords() { return idbGetFromStore(OFFLINE_STORE); }
  async function putOfflineMany(records) { return idbPutManyInStore(OFFLINE_STORE, records); }
  async function putCloudMany(records) { return idbPutManyInStore(CLOUD_STORE, records); }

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
    } catch {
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
    if (!db || !currentUser || !currentProfile) return;
    const isOwner = currentProfile.role === "owner";
    if (!isOwner && !currentProfile.officeCode) return;

    const sinceMs = Number(localStorage.getItem(LAST_SYNC_KEY) || "0");

      let query = isOwner
  ? db.collection("records").where("updatedAtMs", ">", sinceMs)
  : (currentProfile.role === "group_viewer"
      ? db.collection("records").where("groupId", "==", currentProfile.groupId)
      : db.collection("records").where("officeCode", "==", currentProfile.officeCode));

    unsubscribeRealtime = query.onSnapshot(async (snap) => {
      if (snap.empty) return;
      const changed = [];
      let maxMs = sinceMs;
snap.docChanges().forEach(change => {
        const d = change.doc.data();
        d.recordId = change.doc.id;
        if (!isOwner && (d.updatedAtMs || 0) <= sinceMs) return;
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
    if (!db || !currentUser || !currentProfile) return 0;
    const isOwner = currentProfile.role === "owner";
    if (!isOwner && !currentProfile.officeCode) return 0;

    const existingCloud = await idbGetFromStore(CLOUD_STORE);
    const shouldForce = forceFull || existingCloud.length === 0;
    const lastMs = shouldForce ? 0 : Number(localStorage.getItem(LAST_SYNC_KEY) || "0");
    let snap;

    if (isOwner) {
      let q = db.collection("records");
      if (lastMs > 0) q = q.where("updatedAtMs", ">", lastMs);
      snap = await q.get();
    }
    else if (currentProfile.role === "group_viewer") { snap = await db.collection("records").where("groupId", "==", currentProfile.groupId).get(); }
    else {
      if (lastMs > 0) {
        try {
          snap = await db.collection("records")
            .where("officeCode", "==", currentProfile.officeCode)
            .where("updatedAtMs", ">", lastMs)
            .get();
        } catch (e) {
          snap = await db.collection("records")
            .where("officeCode", "==", currentProfile.officeCode)
            .get();
        }
      } else {
        snap = await db.collection("records")
          .where("officeCode", "==", currentProfile.officeCode)
          .get();
      }
      
    }

    const fetched = [];
    let maxMs = lastMs;
    snap.forEach(doc => {
      const d = doc.data();
      d.recordId = doc.id; // (startRealtimeListener मा change.doc.id राख्नुहोस्)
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
    localStorage.removeItem("sarjamin_karmachari_list_v1");
    localStorage.setItem(LEGACY_LS_KEY, "[]");
  }
  async function init(onReadyCallback, onRealtimeCallback) {
    _onAuthAndSync = onReadyCallback;
    _onRealtimeUpdate = onRealtimeCallback;
    await openIDB();

    if (typeof firebase === "undefined") {
      if (_onAuthAndSync) _onAuthAndSync({ mode: "offline", user: null, profile: null });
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
          const prevEmail = localStorage.getItem("bhumi_last_logged_email");
          if (prevEmail && prevEmail !== (user.email || "").toLowerCase()) {
            await clearCloudSessionCache();
          }
          localStorage.setItem("bhumi_last_logged_email", (user.email || "").toLowerCase());
          await loadUserProfile(user);
          if (currentUser) {
            await deltaSyncFromCloud(false);
            startRealtimeListener();
          }
        } catch (err) {
          console.error("Sync error:", err);
        }
      } else {
        currentProfile = null;
        await clearCloudSessionCache();
      }
      if (_onAuthAndSync) {
        _onAuthAndSync({ mode: currentUser ? "online" : "needs_login", user: currentUser, profile: currentProfile });
      }
    });
  }

  async function login(email, password) {
    if (!auth) throw new Error("Firebase लोड भएको छैन।");
    return auth.signInWithEmailAndPassword(email, password);
  }

  async function logout() {
    stopRealtimeListener();
    currentUser = null;
    currentProfile = null;
    if (auth) await auth.signOut();
    await clearCloudSessionCache();
  }

async function archiveConflictCopy(oldRec, reasonText = "कन्फ्लिक्ट पुरानो भर्सन") {
    if (!oldRec) return;
    const copy = JSON.parse(JSON.stringify(oldRec));
    const trashId = "TRASH-" + Date.now() + "-" + Math.random().toString(36).slice(2, 6);
    copy.originalRecordId = copy.recordId;
    copy.recordId = trashId;
    copy._deleted = true;
    copy.deletedReason = reasonText;
    copy.deletedBy = currentUser ? currentUser.email : "offline";
    copy.deletedAt = new Date().toLocaleString();
    copy.updatedAtMs = Date.now();

    // Local Trash मा राख्ने
    try {
      const trash = JSON.parse(localStorage.getItem("bhumi_land_trash_v1") || "[]");
      trash.unshift(copy);
      localStorage.setItem("bhumi_land_trash_v1", JSON.stringify(trash.slice(0, 100)));
    } catch {}

    // Cloud Trash मा पनि पठाउने (ताकि सबै एडमिन/ओनरले रिकभर गर्न सकून्)
    if (db && currentUser) {
      await db.collection("records").doc(trashId).set(copy);
    }
  }

// साँच्चै डाटा हराउने वा फरक फाइल अपलोड हुने कन्फ्लिक्ट हो कि होइन जाँच गर्ने
  function isRealDataConflict(serverRec, localRec) {
    const sApps = (serverRec.applicants || []).map(a => (a.name || "").trim()).filter(Boolean);
    const lApps = (localRec.applicants || []).map(a => (a.name || "").trim()).filter(Boolean);
    if (sApps.length > lApps.length) return true;
    if (sApps.length > 0 && lApps.length > 0 && sApps.join("|") !== lApps.join("|")) return true;

    const sLands = (serverRec.lands || []).map(l => (l.kitta || "").trim()).filter(Boolean);
    const lLands = (localRec.lands || []).map(l => (l.kitta || "").trim()).filter(Boolean);
    if (sLands.length > lLands.length) return true;
    if (sLands.length > 0 && lLands.length > 0 && sLands.join("|") !== lLands.join("|")) return true;

    if (serverRec.lagat?.lagatNo && !localRec.lagat?.lagatNo) return true;
    if (serverRec.suchanaDate && !localRec.suchanaDate) return true;
    if (serverRec.sarjaminDate && !localRec.sarjaminDate) return true;
    if (serverRec.sarjaminPratibedanDate && !localRec.sarjaminPratibedanDate) return true;
    if (serverRec.dartaAadeshDate && !localRec.dartaAadeshDate) return true;

    return false;
  }

  async function saveRecord(rec, options = {}) {
    const forceOverwrite = !!options.forceOverwrite;
    const skipConflictCheck = !!options.skipConflictCheck;
    const loadedMs = rec._loadedServerMs || 0;

    const clean = JSON.parse(JSON.stringify(rec));
    delete clean._loadedServerMs;
    clean.updatedAtMs = Date.now();
    clean.updatedAt = new Date().toLocaleString();
    clean.updatedBy = currentUser ? currentUser.email : "offline";
    clean._deleted = false;

    if (currentProfile && currentProfile.role !== "owner" && currentProfile.officeCode) {
      clean.officeCode = currentProfile.officeCode;
    } else if (!clean.officeCode && typeof OfficeAdmin !== "undefined") {
      clean.officeCode = OfficeAdmin.getCurrentOfficeCode();
    }

    if (db && currentUser) {
      if (!forceOverwrite && !skipConflictCheck) {
        if (loadedMs > 0) {
          try {
            const srvSnap = await db.collection("records").doc(clean.recordId).get();
            if (srvSnap.exists) {
              const sData = srvSnap.data();
              sData.recordId = srvSnap.id;
              const isOtherUser = sData.updatedBy && sData.updatedBy !== currentUser.email;
              if (!sData._deleted && isOtherUser && (sData.updatedAtMs || 0) > loadedMs) {
                if (isRealDataConflict(sData, clean)) {
                  return { conflict: true, reason: "concurrent_edit", serverRecord: sData, localRecord: clean };
                }
                // यदि सानो/प्रिन्ट अपडेट मात्र हो भने कन्फ्लिक्ट नदेखाई सर्भरका गतिविधि/मिति सुरक्षित मर्ज गर्ने
                clean.docActivity = { ...(sData.docActivity || {}), ...(clean.docActivity || {}) };
                if (sData.tiroPrinted) { clean.tiroPrinted = true; clean.isLocked = true; }
              }
            }
          } catch (chkErr) {
            console.warn("Concurrent check skipped:", chkErr.message);
          }
        } else if (clean.uniqueId) {
          try {
            let dupQuery = db.collection("records").where("uniqueId", "==", clean.uniqueId);
            if (currentProfile && currentProfile.role !== "owner" && clean.officeCode) {
              dupQuery = db.collection("records")
                .where("officeCode", "==", clean.officeCode)
                .where("uniqueId", "==", clean.uniqueId);
            }
            const dupSnap = await dupQuery.get();
            let existingOther = null;
            dupSnap.forEach(d => {
              const x = d.data();
              x.recordId = d.id;
              if (!x._deleted && d.id !== clean.recordId && (!x.officeCode || !clean.officeCode || x.officeCode === clean.officeCode)) {
                existingOther = x;
              }
            });
            if (existingOther) {
              return { conflict: true, reason: "duplicate_uid", serverRecord: existingOther, localRecord: clean };
            }
          } catch (dupErr) {
            console.warn("Duplicate check skipped:", dupErr.message);
          }
        }
      }

      try {
        await db.collection("records").doc(clean.recordId).set(clean);
        await idbPutManyInStore(CLOUD_STORE, [clean]);
        localStorage.setItem(LAST_SYNC_KEY, String(clean.updatedAtMs));
      } catch (cloudErr) {
        console.error("Permission Debug -> User:", currentProfile, "Record officeCode:", clean.officeCode, "DocId:", clean.recordId);
        await idbPutManyInStore(OFFLINE_STORE, [clean]);
        throw cloudErr;
      }
    } else {
      await idbPutManyInStore(OFFLINE_STORE, [clean]);
    }
    return { conflict: false, saved: clean };
  }

  async function deleteRecord(recOrId) {
    const isObj = (typeof recOrId === "object" && recOrId !== null);
    const recId = isObj ? recOrId.recordId : recOrId;
    if (!recId) return;

    if (db && currentUser) {
      // पूरा विवरण सुरक्षित राख्दै _deleted: true गर्ने (ताकि Trash मा '-' नआओस् र Admin को officeCode म्याच होस्)
      let fullRec = isObj ? JSON.parse(JSON.stringify(recOrId)) : null;
      if (!fullRec) {
        const localAll = await idbGetFromStore(CLOUD_STORE);
        fullRec = localAll.find(x => x.recordId === recId) || { recordId: recId };
      }

      if (!fullRec.officeCode && currentProfile && currentProfile.officeCode) {
        fullRec.officeCode = currentProfile.officeCode;
      }

      fullRec.recordId = recId;
      fullRec._deleted = true;
      fullRec.updatedAtMs = Date.now();
      fullRec.deletedBy = currentUser.email;
      fullRec.deletedAt = new Date().toLocaleString();

      // पहिले Firestore मा अपडेट गर्ने (Error आए लोकलबाट नहट्ने)
      await db.collection("records").doc(recId).set(fullRec, { merge: true });
      await idbDeleteFromStore(CLOUD_STORE, recId);
      localStorage.setItem(LAST_SYNC_KEY, String(fullRec.updatedAtMs));
    } else {
      await idbDeleteFromStore(OFFLINE_STORE, recId);
    }
  }

  async function uploadSelectedOfflineToCloud(selectedIds, normalizeUidFn) {
    if (!db || !currentUser) throw new Error("पहिले अनलाइन लगइन गर्नुहोस्।");
    const offlineList = await getOfflineRecords();
    const cloudList = await getActiveRecords();

    const normUid = typeof normalizeUidFn === "function" ? normalizeUidFn : (s => String(s || "").trim());
const activeOfficeCode = (currentProfile && currentProfile.officeCode)
      ? currentProfile.officeCode
      : (typeof OfficeAdmin !== "undefined" ? OfficeAdmin.getCurrentOfficeCode() : "");

    const cloudByUid = {};
    cloudList.forEach(c => {
      if (c.uniqueId) {
        const key = `${normUid(c.uniqueId)}||${c.officeCode || activeOfficeCode}`;
        cloudByUid[key] = c;
      }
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
const targetOffice = offRec.officeCode || activeOfficeCode;
        const uidKey = `${normUid(offRec.uniqueId)}||${targetOffice}`;
        const existingCloud = cloudByUid[uidKey];
        const targetRecordId = existingCloud ? existingCloud.recordId : offRec.recordId;
        if (existingCloud) updated++; else created++;

        const payload = {
          ...JSON.parse(JSON.stringify(offRec)),
          recordId: targetRecordId,
          officeCode: existingCloud?.officeCode || offRec.officeCode || activeOfficeCode,
          updatedAtMs: Date.now(),
          updatedAt: new Date().toLocaleString(),
          updatedBy: currentUser.email,
          _deleted: false
        };

        batch.set(db.collection("records").doc(targetRecordId), payload);
        uploadedForCloudStore.push(payload);
      });

      await batch.commit();
      await idbPutManyInStore(CLOUD_STORE, uploadedForCloudStore);
    }

    for (const offRec of chosen) {
      await idbDeleteFromStore(OFFLINE_STORE, offRec.recordId);
    }

    localStorage.setItem(LAST_SYNC_KEY, String(Date.now()));
    return { uploaded: chosen.length, updated, created };
  }

  return {
    FIREBASE_CONFIG,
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
    getCurrentUser: () => currentUser,
    getUserProfile: () => currentProfile,
    getFirestore: () => db,
    getAuth: () => auth,
    archiveConflictCopy,
  };
})();
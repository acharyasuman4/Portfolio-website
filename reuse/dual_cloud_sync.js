// File: reuse/dual_cloud_sync.js
(function (global) {
  const OWNER_EMAIL = "acharyasuman874@gmail.com";

  const TIPPANI_CONFIG = {
    apiKey: "AIzaSyC-z6bwrO1WBc5Hw_hp2oft0t61Ad1lhAA",
    authDomain: "tippani-1ce85.firebaseapp.com",
    projectId: "tippani-1ce85",
    storageBucket: "tippani-1ce85.firebasestorage.app",
    messagingSenderId: "726601718679",
    appId: "1:726601718679:web:d547963860b89922c282d2"
  };

  const JAGGA_CONFIG = {
    apiKey: "AIzaSyB9IMZWznFBaZBdxcJoRFe4_62roaNYa-A",
    authDomain: "jaggadarta.firebaseapp.com",
    projectId: "jaggadarta",
    storageBucket: "jaggadarta.firebasestorage.app",
    messagingSenderId: "701456180925",
    appId: "1:701456180925:web:7d7335af812a64be55f9d4"
  };

  let tApp = null, tAuth = null, tDb = null;
  let jApp = null, jAuth = null, jDb = null;
  let currentUser = null, currentProfile = null;
  let unsubRecords = null, unsubCounters = null, unsubSubmissions = null;
  let _onAuthReady = null, _onDataSync = null;

  const ALLOWED_ROLES = ["owner", "admin", "staff", "group_viewer"];

  function ensureApps() {
    if (typeof firebase === "undefined") return false;
    tApp = firebase.apps.find(a => a.name === "[DEFAULT]") || firebase.initializeApp(TIPPANI_CONFIG);
    tAuth = tApp.auth();
    tDb = tApp.firestore();

    jApp = firebase.apps.find(a => a.name === "JaggaDartaBridge") || firebase.initializeApp(JAGGA_CONFIG, "JaggaDartaBridge");
    jAuth = jApp.auth();
    jDb = jApp.firestore();
    return true;
  }

  async function loadProfile(user) {
    if (!user) { currentProfile = null; return null; }
    const email = (user.email || "").trim().toLowerCase();
    let docData = null;

    try {
      const snap = await tDb.collection("app_users").doc(email).get();
      if (snap.exists) docData = snap.data();
    } catch {}

    if (!docData && jAuth?.currentUser) {
      try {
        const jSnap = await jDb.collection("app_users").doc(email).get();
        if (jSnap.exists) {
          const jd = jSnap.data();
          if (ALLOWED_ROLES.includes(jd?.role) && jd?.disabled !== true) {
            docData = jd;
            await tDb.collection("app_users").doc(email).set(docData, { merge: true });
          }
        }
      } catch {}
    }

    if (email !== OWNER_EMAIL) {
      if (!docData || docData.disabled === true || !ALLOWED_ROLES.includes(docData.role)) {
        alert("⛔ Access Denied: तपाईंलाई यो प्रणाली चलाउने अनुमति छैन।");
        await logout();
        return null;
      }
    }

    currentProfile = {
      email,
      name: docData?.name || email.split("@")[0],
      pad: docData?.pad || "",
      role: (email === OWNER_EMAIL) ? "owner" : docData.role,
      officeCode: docData?.officeCode || "",
      fantName: docData?.fantName || "",
      allowBulkEntry: !!docData?.allowBulkEntry
    };

    if (email === OWNER_EMAIL && (!docData || docData.role !== "owner")) {
      try {
        await tDb.collection("app_users").doc(email).set({ email, name: currentProfile.name, role: "owner", disabled: false }, { merge: true });
      } catch {}
    }
    return currentProfile;
  }

  function stopListeners() {
    if (unsubRecords) { unsubRecords(); unsubRecords = null; }
    if (unsubCounters) { unsubCounters(); unsubCounters = null; }
    if (unsubSubmissions) { unsubSubmissions(); unsubSubmissions = null; }
  }

  function startListeners() {
    stopListeners();
    if (!tDb || !currentUser || !currentProfile) return;
    if (currentProfile.role === "group_viewer") return;

    const isOwner = currentProfile.role === "owner";
    const offCode = currentProfile.officeCode;
    if (!isOwner && !offCode) return;

    const qRec = isOwner
      ? tDb.collection("namsari_records")
      : tDb.collection("namsari_records").where("officeCode", "==", offCode);

    unsubRecords = qRec.onSnapshot(snap => {
      const list = [];
      snap.forEach(doc => {
        const d = doc.data();
        if (d && !d._deleted && d.unique_id) list.push(d);
      });
      list.sort((a, b) => (b.updatedAtMs || 0) - (a.updatedAtMs || 0));
      localStorage.setItem("namsari_saved_cases_v1", JSON.stringify(list));
      if (_onDataSync) _onDataSync("records", list);
    }, err => console.warn("Records sync:", err));

    const qCnt = isOwner
      ? tDb.collection("misil_counters")
      : tDb.collection("misil_counters").where("officeCode", "==", offCode);

    unsubCounters = qCnt.onSnapshot(snap => {
      const map = JSON.parse(localStorage.getItem("namsari_misil_counters_v2") || "{}");
      snap.forEach(doc => {
        const c = doc.data();
        if (c && c.officeCode && c.aaba) {
          map[c.officeCode] = map[c.officeCode] || {};
          map[c.officeCode][c.aaba] = { nextNo: Number(c.nextNo || 1), initialized: !!c.initialized, updatedAt: c.updatedAt || "" };
        }
      });
      localStorage.setItem("namsari_misil_counters_v2", JSON.stringify(map));
      if (_onDataSync) _onDataSync("counters", map);
    }, err => console.warn("Counters sync:", err));

    const qSub = isOwner
      ? tDb.collection("public_submissions").where("status", "==", "pending")
      : tDb.collection("public_submissions").where("officeCode", "==", offCode).where("status", "==", "pending");

    unsubSubmissions = qSub.onSnapshot(snap => {
      const subs = [];
      snap.forEach(doc => subs.push({ subId: doc.id, ...doc.data() }));
      subs.sort((a, b) => (b.submittedAtMs || 0) - (a.submittedAtMs || 0));
      localStorage.setItem("namsari_public_submissions_v1", JSON.stringify(subs));
      if (_onDataSync) _onDataSync("submissions", subs);
    }, err => console.warn("Submissions sync:", err));
  }

  async function init(onAuthReady, onDataSync) {
    _onAuthReady = onAuthReady;
    _onDataSync = onDataSync;
    if (!ensureApps()) {
      if (_onAuthReady) _onAuthReady({ mode: "offline", user: null, profile: null });
      return;
    }

    tAuth.onAuthStateChanged(async (user) => {
      currentUser = user;
      stopListeners();
      if (user) {
        const prof = await loadProfile(user);
        if (!prof) return;
        if (typeof DualOfficeAdmin !== "undefined") {
          await DualOfficeAdmin.syncOfficeLetterheadOnLogin();
        }
        if (prof.role === "group_viewer") {
          clearInternalStaffCacheOnly();
        } else {
          startListeners();
          if (typeof RajaswoBridge !== "undefined") RajaswoBridge.startSync();
        }
      } else {
        currentProfile = null;
        clearCloudLocalCache();
        if (typeof CaseStore !== "undefined" && typeof CaseStore.resetActiveToBlank === "function") {
          CaseStore.resetActiveToBlank();
        }
      }
      if (_onAuthReady) {
        _onAuthReady({ mode: currentUser ? "online" : "needs_login", user: currentUser, profile: currentProfile });
      }
    });
  }

  async function login(email, password) {
    if (!ensureApps()) throw new Error("Firebase लोड भएको छैन।");
    const cleanEmail = email.trim().toLowerCase();

    try {
      await tAuth.signInWithEmailAndPassword(cleanEmail, password);
      try { await jAuth.signInWithEmailAndPassword(cleanEmail, password); } catch {}
    } catch (err) {
      if (err.code === "auth/user-not-found" || err.code === "auth/invalid-credential") {
        const jCred = await jAuth.signInWithEmailAndPassword(cleanEmail, password);
        const jSnap = await jDb.collection("app_users").doc(cleanEmail).get();

        const jData = jSnap.exists ? jSnap.data() : null;
        if (cleanEmail !== OWNER_EMAIL && (!jData || jData.disabled === true || !ALLOWED_ROLES.includes(jData.role))) {
          await jAuth.signOut();
          throw new Error("⛔ Access Denied: तपाईंलाई यो प्रणाली चलाउने अनुमति छैन।");
        }

        if (jSnap.exists && jSnap.data()?.disabled === true && cleanEmail !== OWNER_EMAIL) {
          await jAuth.signOut();
          throw new Error("तपाईंको आईडी निष्क्रिय गरिएको छ।");
        }
        try {
          await tAuth.createUserWithEmailAndPassword(cleanEmail, password);
        } catch (ce) {
          if (ce.code !== "auth/email-already-in-use") throw ce;
          await tAuth.signInWithEmailAndPassword(cleanEmail, password);
        }
        if (jSnap.exists) {
          await tDb.collection("app_users").doc(cleanEmail).set(jSnap.data(), { merge: true });
          const offCode = jSnap.data()?.officeCode;
          if (offCode) {
            const oSnap = await jDb.collection("offices").doc(offCode).get();
            if (oSnap.exists) await tDb.collection("offices").doc(offCode).set(oSnap.data(), { merge: true });
          }
        }
        return jCred;
      }
      throw err;
    }
  }

  async function logout() {
    stopListeners();
    currentUser = null;
    currentProfile = null;
    clearCloudLocalCache();
    if (tAuth) await tAuth.signOut();
    if (jAuth) try { await jAuth.signOut(); } catch {}
    if (typeof CaseStore !== "undefined" && typeof CaseStore.resetActiveToBlank === "function") {
      CaseStore.resetActiveToBlank();
    }
  }

  function clearInternalStaffCacheOnly() {
    localStorage.removeItem("namsari_saved_cases_v1");
    localStorage.removeItem("namsari_misil_counters_v2");
    localStorage.removeItem("namsari_public_submissions_v1");
    localStorage.removeItem("namsari_trashed_cases_v1");
    if (typeof RajaswoBridge !== "undefined") RajaswoBridge.clearCacheOnLogout();
  }

  function clearCloudLocalCache() {
    clearInternalStaffCacheOnly();
    localStorage.removeItem("global_office_settings");
    try { sessionStorage.removeItem("bhumi_active_session_case_v1"); } catch {}
  }

  async function saveNamsariRecord(record) {
    if (!tDb || !currentUser || !currentProfile) return;
    if (currentProfile.role === "group_viewer") return;
    const officeCode = currentProfile.officeCode || (typeof DualOfficeAdmin !== "undefined" ? DualOfficeAdmin.getCurrentOfficeCode() : "DEFAULT");
    const docId = `${officeCode}__${record.unique_id}`;
    const payload = {
      ...JSON.parse(JSON.stringify(record)),
      recordId: docId,
      officeCode,
      updatedAtMs: Date.now(),
      updatedBy: currentUser.email,
      _deleted: false
    };
    const prevLoadedMs = Number(record.updatedAtMs || 0);
    if (prevLoadedMs > 0) {
      try {
        const srv = await tDb.collection("namsari_records").doc(docId).get();
        if (srv.exists) {
          const sData = srv.data();
          if ((sData.updatedAtMs || 0) > prevLoadedMs && sData.updatedBy && sData.updatedBy !== currentUser.email) {
            const ok = confirm(`⚠️ सावधान! यो फाइल भर्खरै अर्को कर्मचारी (${sData.updatedBy}) द्वारा अपडेट भइसकेको छ।\n\nके तपाईं आफ्नो परिवर्तन सेभ गरी अघिल्लो अपडेट प्रतिस्थापन गर्न चाहनुहुन्छ?`);
            if (!ok) return sData;
          }
        }
      } catch {}
    }
    await tDb.collection("namsari_records").doc(docId).set(payload, { merge: true });
  }

  async function saveMisilCounter(officeCode, aaba, nextNo, initialized = true) {
    if (!tDb || !currentUser || currentProfile?.role === "group_viewer") return;
    const docId = `${officeCode}__${aaba}`;
    await tDb.collection("misil_counters").doc(docId).set({
      officeCode,
      aaba,
      nextNo: Number(nextNo),
      initialized: !!initialized,
      updatedAt: new Date().toISOString(),
      updatedBy: currentUser.email
    }, { merge: true });
  }

  async function allocateNextMisilTransaction(officeCode, aaba, preferredNo = null) {
    if (!tDb || !currentUser || currentProfile?.role === "group_viewer") return preferredNo || 1;
    const docId = `${officeCode}__${aaba}`;
    const ref = tDb.collection("misil_counters").doc(docId);
    const assigned = await tDb.runTransaction(async (tx) => {
      const snap = await tx.get(ref);
      const curNext = snap.exists ? Number(snap.data().nextNo || 1) : 1;
      const pref = Number(preferredNo || 0);
      const chosen = (pref > curNext) ? pref : curNext;
      tx.set(ref, {
        officeCode,
        aaba,
        nextNo: chosen + 1,
        initialized: true,
        updatedAt: new Date().toISOString(),
        updatedBy: currentUser.email
      }, { merge: true });
      return chosen;
    });
    return assigned;
  }

  async function fetchPublicOffices() {
    if (!ensureApps() || !tDb) return [];
    const snap = await tDb.collection("offices").get();
    const list = [];
    snap.forEach(d => {
      const v = d.data();
      if (v && v.officeCode) list.push({ officeCode: v.officeCode, office: v.office || "भूमि प्रशासन कार्यालय", addr: v.addr || v.officeCode });
    });
    return list;
  }

  async function submitPublicApplication(officeCode, senderName, senderPhone, uniqueId, casePayload) {
    if (!ensureApps() || !tDb) throw new Error("इन्टर्नेट / Firebase जडान छैन।");
    const subId = `SUB_${Date.now()}_${Math.floor(Math.random() * 900 + 100)}`;
    const docData = {
      subId,
      officeCode,
      senderName: (senderName || "").trim(),
      senderPhone: (senderPhone || "").trim(),
      submittedByEmail: currentUser ? currentUser.email : "",
      submittedByRole: currentProfile ? currentProfile.role : "public",
      unique_id: uniqueId || "",
      applicant_main: casePayload?.apps?.[0]?.name || "",
      landowner_main: casePayload?.landowners?.[0]?.name || "",
      status: "pending",
      submittedAtMs: Date.now(),
      submittedAt: new Date().toLocaleString(),
      payload: JSON.parse(JSON.stringify(casePayload))
    };
    await tDb.collection("public_submissions").doc(subId).set(docData);
    return subId;
  }

  async function updatePublicSubmissionStatus(subId, status) {
    if (!tDb || !currentUser || !subId || currentProfile?.role === "group_viewer") return;
    await tDb.collection("public_submissions").doc(subId).update({
      status,
      handledBy: currentUser.email,
      handledAtMs: Date.now()
    });
  }

  async function deleteNamsariRecord(recordObj) {
    if (!tDb || !currentUser || !currentProfile) return;
    const isOwner = currentProfile.role === "owner";
    const isAdmin = currentProfile.role === "admin";
    if (!isOwner && !isAdmin) throw new Error("फाइल मेटाउने अधिकार Admin वा Owner लाई मात्र छ।");

    const officeCode = recordObj.officeCode || currentProfile.officeCode || "DEFAULT";
    if (!isOwner && officeCode !== currentProfile.officeCode) {
      throw new Error("तपाईंले अन्य कार्यालयको फाइल मेटाउन पाउनुहुन्न।");
    }
    const docId = recordObj.recordId || `${officeCode}__${recordObj.unique_id}`;
    await tDb.collection("namsari_records").doc(docId).set({
      ...JSON.parse(JSON.stringify(recordObj)),
      recordId: docId,
      officeCode,
      _deleted: true,
      deletedAtMs: Date.now(),
      deletedAt: new Date().toLocaleString(),
      deletedBy: currentUser.email,
      updatedAtMs: Date.now()
    }, { merge: true });
  }

  async function fetchTrashedRecords() {
    if (!tDb || !currentUser || currentProfile?.role !== "owner") return [];
    const snap = await tDb.collection("namsari_records").where("_deleted", "==", true).get();
    const list = [];
    snap.forEach(d => list.push({ recordId: d.id, ...d.data() }));
    list.sort((a, b) => (b.deletedAtMs || 0) - (a.deletedAtMs || 0));
    return list;
  }

  async function recoverNamsariRecord(recordId) {
    if (!tDb || !currentUser || currentProfile?.role !== "owner") {
      throw new Error("फाइल रिकभर गर्ने अधिकार केवल Owner लाई मात्र छ।");
    }
    await tDb.collection("namsari_records").doc(recordId).set({
      _deleted: false,
      recoveredAtMs: Date.now(),
      recoveredAt: new Date().toLocaleString(),
      recoveredBy: currentUser.email,
      updatedAtMs: Date.now()
    }, { merge: true });
  }

  async function permanentDeleteNamsariRecord(recordId) {
    if (!tDb || !currentUser || currentProfile?.role !== "owner") {
      throw new Error("स्थायी रूपमा मेटाउने अधिकार केवल Owner लाई मात्र छ।");
    }
    await tDb.collection("namsari_records").doc(recordId).delete();
  }

  global.DualCloudSync = {
    OWNER_EMAIL,
    TIPPANI_CONFIG,
    JAGGA_CONFIG,
    init,
    login,
    logout,
    saveNamsariRecord,
    saveMisilCounter,
    fetchPublicOffices,
    submitPublicApplication,
    updatePublicSubmissionStatus,
    permanentDeleteNamsariRecord,
    deleteNamsariRecord,
    fetchTrashedRecords,
    allocateNextMisilTransaction,
    recoverNamsariRecord,
    isGroupViewer: () => currentProfile?.role === "group_viewer",
    getCurrentUser: () => currentUser,
    getUserProfile: () => currentProfile,
    getTippaniDb: () => tDb,
    getTippaniAuth: () => tAuth,
    getJaggaDb: () => jDb,
    getJaggaAuth: () => jAuth
  };
})(window);
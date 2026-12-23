// File: reuse/rajaswo_bridge.js
(function (global) {
  const LS_RECORDS_KEY = 'bhumi_rajaswo_records_v1';
  const LS_DEPOSITS_KEY = 'bhumi_rajaswo_deposits_v1';
  const LS_META_KEY = 'bhumi_rajaswo_meta_v1';
  const LS_NAMSARI_CHECK_KEY = 'namsari_saved_cases_v1';
  const LS_RAJ_TRASH_KEY = 'bhumi_rajaswo_trash_v1';

  const DEFAULT_HEADS = [
    { id: 'sewa', name: 'सेवा शुल्क', order: 1, active: true },
    { id: 'reg', name: 'रजिष्ट्रेशन दस्तुर', order: 2, active: true },
    { id: 'rokka', name: 'रोक्का दस्तुर', order: 3, active: true },
    { id: 'late', name: 'जरिवाना/विलम्ब', order: 4, active: true },
    { id: 'labh', name: 'पुँजिगत लाभकर', order: 5, active: true },
    { id: 'adalati', name: 'अदालती दस्तुर', order: 6, active: true },
    { id: 'dor', name: 'डोर दस्तुर', order: 7, active: true },
    { id: 'other', name: 'अन्य', order: 8, active: true }
  ];

  const DEFAULT_FANTS = ['मोठ १', 'मोठ २', 'मोठ ३', 'गुठी', 'रजिष्ट्रेशन', 'मुद्दा', 'प्रशासन फाँट'];

  const DEFAULT_TOPICS = [
    'रजिष्ट्रेशन', 'दृ.ब.', 'प्रतिलिपी पुर्जा', 'रोक्का', 'संशोधन', 'श्रेस्ता उतार',
    'घर कायम', 'घर पाताल', 'नामसारी', 'दाखिला खारेज', 'कित्ता एकिकरण', 'जग्गा दर्ता'
  ];

  let unsubRec = null, unsubDep = null, unsubMeta = null;
  const listeners = new Set();

  function getMyProfile() {
    return (global.DualCloudSync && DualCloudSync.getUserProfile) ? DualCloudSync.getUserProfile() : null;
  }

  function isGroupViewer() {
    return getMyProfile()?.role === 'group_viewer';
  }

  function getOfficeCode() {
    if (global.DualOfficeAdmin && typeof DualOfficeAdmin.getCurrentOfficeCode === 'function') {
      return DualOfficeAdmin.getCurrentOfficeCode();
    }
    try {
      const g = JSON.parse(localStorage.getItem('global_office_settings') || 'null');
      if (g && g.addr && global.NepaliUtils) return NepaliUtils.buildOfficeCodeFromAddress(g.addr);
    } catch {}
    return 'चौतारा_सिन्धुपाल्चोक';
  }

  function isCloud() {
    return !!(global.DualCloudSync && DualCloudSync.getCurrentUser() && DualCloudSync.getTippaniDb() && !isGroupViewer());
  }

  function getMetaMap() {
    try { return JSON.parse(localStorage.getItem(LS_META_KEY) || '{}'); } catch { return {}; }
  }

  function getOfficeConfig(officeCodeOpt) {
    const code = officeCodeOpt || getOfficeCode();
    const map = getMetaMap();
    const cfg = map[code] || {};
    return {
      officeCode: code,
      heads: (Array.isArray(cfg.heads) && cfg.heads.length) ? cfg.heads : JSON.parse(JSON.stringify(DEFAULT_HEADS)),
      fants: (Array.isArray(cfg.fants) && cfg.fants.length) ? cfg.fants : [...DEFAULT_FANTS],
      topics: (Array.isArray(cfg.topics) && cfg.topics.length) ? cfg.topics : [...DEFAULT_TOPICS],
      adminFant: cfg.adminFant !== undefined ? cfg.adminFant : 'प्रशासन फाँट',
      openingBalances: cfg.openingBalances || {},
      userFantMap: cfg.userFantMap || {},
      userBulkMap: cfg.userBulkMap || {},
      adminEmails: cfg.adminEmails || []
    };
  }

  async function saveOfficeConfig(cfg, officeCodeOpt) {
    if (isGroupViewer()) return;
    const code = officeCodeOpt || getOfficeCode();
    const adminFant = cfg.adminFant || '';
    const userFantMap = cfg.userFantMap || {};
    const adminEmails = adminFant
      ? Object.entries(userFantMap).filter(([, f]) => f === adminFant).map(([em]) => em.toLowerCase())
      : [];

    const payload = {
      officeCode: code,
      heads: cfg.heads || DEFAULT_HEADS,
      fants: cfg.fants || DEFAULT_FANTS,
      topics: cfg.topics || DEFAULT_TOPICS,
      adminFant,
      userFantMap,
      userBulkMap: cfg.userBulkMap || {},
      adminEmails,
      updatedAtMs: Date.now(),
      updatedBy: isCloud() ? DualCloudSync.getCurrentUser().email : 'offline',
      openingBalances: cfg.openingBalances || (getMetaMap()[code]?.openingBalances || {})
    };
    const map = getMetaMap();
    map[code] = payload;
    localStorage.setItem(LS_META_KEY, JSON.stringify(map));

    if (isCloud()) {
      await DualCloudSync.getTippaniDb().collection('rajaswo_meta').doc(code).set(payload, { merge: true });
    }
    notify();
  }

  function getMyFant(officeCodeOpt) {
    const p = getMyProfile();
    if (!p || !p.email || p.role === 'group_viewer') return '';
    const cfg = getOfficeConfig(officeCodeOpt || p.officeCode);
    return cfg.userFantMap[p.email.toLowerCase()] || '';
  }

  function isRajaswoAdmin(officeCodeOpt) {
    const p = getMyProfile();
    if (!p) return true;
    if (p.role === 'group_viewer') return false;
    if (p.role === 'owner' || p.role === 'admin') return true;
    const cfg = getOfficeConfig(officeCodeOpt || p.officeCode);
    const myFant = (getMyFant(officeCodeOpt || p.officeCode) || '').trim();
    const admFant = (cfg.adminFant || '').trim();
    if (!myFant) return false;
    if (admFant && myFant === admFant) return true;
    if (myFant.includes('प्रशासन')) return true;
    return false;
  }

  function canBulkEntry(officeCodeOpt) {
    if (isGroupViewer()) return false;
    if (isRajaswoAdmin(officeCodeOpt)) return true;
    const p = getMyProfile();
    if (!p || !p.email) return true;
    const cfg = getOfficeConfig(officeCodeOpt || p.officeCode);
    return !!cfg.userBulkMap[p.email.toLowerCase()];
  }

  async function fetchOfficeUsers(officeCodeOpt) {
    if (!isCloud()) return [];
    const db = DualCloudSync.getTippaniDb();
    const p = getMyProfile();
    const code = officeCodeOpt || getOfficeCode();
    const snap = (p && p.role === 'owner' && !officeCodeOpt)
      ? await db.collection('app_users').get()
      : await db.collection('app_users').where('officeCode', '==', code).get();
    const list = [];
    snap.forEach(d => {
      const u = d.data();
      if (u && !u.disabled && u.role !== 'group_viewer') list.push(u);
    });
    return list;
  }

  function listRecords(officeCodeOpt) {
    if (isGroupViewer()) return [];
    try {
      const all = JSON.parse(localStorage.getItem(LS_RECORDS_KEY) || '[]').filter(r => r && !r._deleted);
      if (officeCodeOpt === 'ALL') return all;
      const code = officeCodeOpt || getOfficeCode();
      return all.filter(r => !r.officeCode || r.officeCode === code);
    } catch { return []; }
  }

  function listDeposits(officeCodeOpt) {
    if (isGroupViewer()) return [];
    try {
      const all = JSON.parse(localStorage.getItem(LS_DEPOSITS_KEY) || '[]').filter(d => d && !d._deleted);
      if (officeCodeOpt === 'ALL') return all;
      const code = officeCodeOpt || getOfficeCode();
      return all.filter(d => !d.officeCode || d.officeCode === code);
    } catch { return []; }
  }

  function findRecordBySource(sourceType, sourceUid, officeCodeOpt) {
    if (isGroupViewer()) return null;
    const code = officeCodeOpt || getOfficeCode();
    return listRecords(code).find(r => r.sourceType === sourceType && r.sourceUid === sourceUid) || null;
  }

  function listMissingNamsariVouchers(officeCodeOpt) {
    if (isGroupViewer()) return [];
    const code = officeCodeOpt === 'ALL' ? 'ALL' : (officeCodeOpt || getOfficeCode());
    let namsariList = [];
    try { namsariList = JSON.parse(localStorage.getItem(LS_NAMSARI_CHECK_KEY) || '[]'); } catch {}
    const rajaswoList = listRecords(code);

    return namsariList.filter(nc => {
      if (!nc || nc._deleted) return false;
      if (code !== 'ALL' && nc.officeCode && nc.officeCode !== code) return false;
      const p = nc.payload || {};
      const isCompleted = !!(nc.misil_no || (p.meta?.misil_generated && p.meta?.misil_no));
      if (!isCompleted) return false;
      const alreadyEntered = rajaswoList.some(r =>
        r.sourceType === 'namsari' && r.sourceUid === nc.unique_id && (!nc.officeCode || r.officeCode === nc.officeCode)
      );
      return !alreadyEntered;
    });
  }

  async function saveRecord(rec) {
    if (isGroupViewer()) return null;
    const code = rec.officeCode || getOfficeCode();
    const docId = rec.recordId || (
      rec.sourceType && rec.sourceUid
        ? `${code}__${rec.sourceType}__${rec.sourceUid}`
        : `${code}__${rec.entryType || 'voucher'}__${Date.now()}_${Math.floor(Math.random() * 900 + 100)}`
    );

    const payload = {
      ...JSON.parse(JSON.stringify(rec)),
      recordId: docId,
      officeCode: code,
      updatedAtMs: Date.now(),
      updatedBy: isCloud() ? DualCloudSync.getCurrentUser().email : 'offline',
      _deleted: false
    };

    const all = JSON.parse(localStorage.getItem(LS_RECORDS_KEY) || '[]');
    const idx = all.findIndex(x => x.recordId === docId);
    if (idx >= 0) all[idx] = payload; else all.unshift(payload);
    localStorage.setItem(LS_RECORDS_KEY, JSON.stringify(all));

    if (isCloud()) {
      await DualCloudSync.getTippaniDb().collection('rajaswo_records').doc(docId).set(payload, { merge: true });
    }
    notify();
    return payload;
  }

  async function deleteRecord(recordId) {
    if (!recordId || isGroupViewer()) return;
    const all = JSON.parse(localStorage.getItem(LS_RECORDS_KEY) || '[]').filter(x => x.recordId !== recordId);
    localStorage.setItem(LS_RECORDS_KEY, JSON.stringify(all));
    if (isCloud()) {
      await DualCloudSync.getTippaniDb().collection('rajaswo_records').doc(recordId).set({
        _deleted: true, deletedAtMs: Date.now(), deletedBy: DualCloudSync.getCurrentUser().email
      }, { merge: true });
    }
    notify();
  }

  async function trashRecordObj(recObj, reason = 'deleted') {
    if (!recObj || !recObj.recordId || isGroupViewer()) return;
    const origId = recObj.recordId;
    const archivedId = reason === 're-import' ? `TRASH_${Date.now()}_${origId}` : origId;
    const trashed = {
      ...JSON.parse(JSON.stringify(recObj)),
      recordId: archivedId,
      originalRecordId: origId,
      _deleted: true,
      deleteReason: reason,
      deletedAtMs: Date.now(),
      deletedAt: new Date().toLocaleString(),
      deletedBy: isCloud() ? DualCloudSync.getCurrentUser().email : 'offline'
    };

    const activeAll = JSON.parse(localStorage.getItem(LS_RECORDS_KEY) || '[]').filter(x => x.recordId !== origId);
    localStorage.setItem(LS_RECORDS_KEY, JSON.stringify(activeAll));

    const trashAll = JSON.parse(localStorage.getItem(LS_RAJ_TRASH_KEY) || '[]');
    trashAll.unshift(trashed);
    localStorage.setItem(LS_RAJ_TRASH_KEY, JSON.stringify(trashAll));

    if (isCloud()) {
      const db = DualCloudSync.getTippaniDb();
      await db.collection('rajaswo_records').doc(archivedId).set(trashed, { merge: true });
      if (archivedId !== origId) {
        await db.collection('rajaswo_records').doc(origId).delete().catch(() => {});
      }
    }
    notify();
  }

  async function fetchTrashedRecords(officeCodeOpt) {
    if (isGroupViewer()) return [];
    const code = officeCodeOpt || getOfficeCode();
    if (isCloud()) {
      const db = DualCloudSync.getTippaniDb();
      const prof = getMyProfile();
      const q = (prof?.role === 'owner' && officeCodeOpt === 'ALL')
        ? db.collection('rajaswo_records').where('_deleted', '==', true)
        : db.collection('rajaswo_records').where('officeCode', '==', code).where('_deleted', '==', true);
      const snap = await q.get();
      const list = [];
      snap.forEach(d => list.push({ recordId: d.id, ...d.data() }));
      list.sort((a, b) => (b.deletedAtMs || 0) - (a.deletedAtMs || 0));
      return list;
    }
    return JSON.parse(localStorage.getItem(LS_RAJ_TRASH_KEY) || '[]').filter(x => !code || code === 'ALL' || x.officeCode === code);
  }

  async function recoverRajaswoRecord(recObj) {
    if (!recObj || !recObj.recordId || isGroupViewer()) return;
    const targetId = recObj.originalRecordId || recObj.recordId;
    const clean = {
      ...JSON.parse(JSON.stringify(recObj)),
      recordId: targetId,
      _deleted: false,
      recoveredAtMs: Date.now(),
      recoveredBy: isCloud() ? DualCloudSync.getCurrentUser().email : 'offline'
    };
    if (isCloud()) {
      const db = DualCloudSync.getTippaniDb();
      await db.collection('rajaswo_records').doc(targetId).set(clean, { merge: true });
      if (recObj.recordId !== targetId) await db.collection('rajaswo_records').doc(recObj.recordId).delete().catch(() => {});
    }
    const trashAll = JSON.parse(localStorage.getItem(LS_RAJ_TRASH_KEY) || '[]').filter(x => x.recordId !== recObj.recordId);
    localStorage.setItem(LS_RAJ_TRASH_KEY, JSON.stringify(trashAll));

    const activeAll = JSON.parse(localStorage.getItem(LS_RECORDS_KEY) || '[]');
    activeAll.unshift(clean);
    localStorage.setItem(LS_RECORDS_KEY, JSON.stringify(activeAll));
    notify();
  }

  async function saveDeposit(dep) {
    if (isGroupViewer()) return null;
    const code = dep.officeCode || getOfficeCode();
    const docId = dep.depositId || `${code}__DEP__${Date.now()}_${Math.floor(Math.random() * 900 + 100)}`;
    const payload = {
      ...JSON.parse(JSON.stringify(dep)),
      depositId: docId,
      officeCode: code,
      updatedAtMs: Date.now(),
      updatedBy: isCloud() ? DualCloudSync.getCurrentUser().email : 'offline',
      _deleted: false
    };

    const all = JSON.parse(localStorage.getItem(LS_DEPOSITS_KEY) || '[]');
    const idx = all.findIndex(x => x.depositId === docId);
    if (idx >= 0) all[idx] = payload; else all.unshift(payload);
    localStorage.setItem(LS_DEPOSITS_KEY, JSON.stringify(all));

    if (isCloud()) {
      await DualCloudSync.getTippaniDb().collection('rajaswo_deposits').doc(docId).set(payload, { merge: true });
    }
    notify();
    return payload;
  }

  async function deleteDeposit(depositId) {
    if (!depositId || isGroupViewer()) return;
    const all = JSON.parse(localStorage.getItem(LS_DEPOSITS_KEY) || '[]').filter(x => x.depositId !== depositId);
    localStorage.setItem(LS_DEPOSITS_KEY, JSON.stringify(all));
    if (isCloud()) {
      await DualCloudSync.getTippaniDb().collection('rajaswo_deposits').doc(depositId).set({
        _deleted: true, deletedAtMs: Date.now(), deletedBy: DualCloudSync.getCurrentUser().email
      }, { merge: true });
    }
    notify();
  }

  function computeMaxAreaLocalLevel(lands, areas, valuationDb) {
    if (!lands || !lands.length) return { bestLocal: '', breakdown: [] };
    const isWardIn = (iw, tw) => {
      if (!tw || !iw) return true;
      const wNum = parseInt(NepaliUtils.toEngStr(iw), 10);
      for (let p of NepaliUtils.toEngStr(tw).split(',')) {
        p = p.trim();
        if (p.includes('-')) { const r = p.split('-').map(Number); if (wNum >= r[0] && wNum <= r[1]) return true; }
        else if (parseInt(p, 10) === wNum) return true;
      }
      return false;
    };
    const mapLocal = (vdc, ward) => {
      if (!valuationDb?.districts) return '';
      for (const d of valuationDb.districts) {
        for (const l of (d.locals || [])) {
          for (const m of (l.mapping || [])) {
            for (const lk of (m.links || [])) {
              if (lk.vdc === vdc && isWardIn(ward, lk.oldW)) return l.name;
            }
          }
        }
      }
      return '';
    };

    const totals = {};
    lands.forEach(l => (l.ks || []).forEach(k => {
      const localName = mapLocal(l.vdc, l.ward) || l.vdc || 'अन्य';
      const a = (areas || {})[`${l.vdc}_${l.ward}_${k}`];
      let weightSqm = 0;
      if (a) {
        const sqm = NepaliUtils.n2e(a.sqm);
        if (sqm > 0) weightSqm = sqm;
        else {
          const rop = NepaliUtils.n2e(a.r) + NepaliUtils.n2e(a.a) / 16 + NepaliUtils.n2e(a.p) / 64 + NepaliUtils.n2e(a.d) / 256;
          weightSqm = rop * 508.72;
        }
      }
      if (weightSqm <= 0) weightSqm = 1;
      totals[localName] = (totals[localName] || 0) + weightSqm;
    }));

    const breakdown = Object.entries(totals).sort((a, b) => b[1] - a[1]);
    return { bestLocal: breakdown[0]?.[0] || '', breakdown };
  }

  function computeCashSummary(officeCodeOpt, fantOpt = 'ALL') {
    const recs = listRecords(officeCodeOpt);
    const deps = listDeposits(officeCodeOpt);
    const cfg = getOfficeConfig(officeCodeOpt === 'ALL' ? undefined : officeCodeOpt);

    const cashInByHead = {};
    const depositedByHead = {};
    cfg.heads.forEach(h => { cashInByHead[h.id] = 0; depositedByHead[h.id] = 0; });

    recs.forEach(r => {
      if (fantOpt !== 'ALL' && (r.fantName || '') !== fantOpt) return;
      (r.lines || []).forEach(ln => {
        if (ln.payMode === 'cash') {
          Object.entries(ln.amountsByHead || {}).forEach(([hid, amt]) => {
            cashInByHead[hid] = (cashInByHead[hid] || 0) + Number(amt || 0);
          });
        }
      });
    });

    deps.forEach(d => {
      if (fantOpt !== 'ALL' && (d.fantName || '') !== fantOpt) return;
      Object.entries(d.amountsByHead || {}).forEach(([hid, amt]) => {
        depositedByHead[hid] = (depositedByHead[hid] || 0) + Number(amt || 0);
      });
    });

    const remainingByHead = {};
    let totalCashIn = 0, totalDeposited = 0, totalRemaining = 0;
    const allHeadIds = new Set([...Object.keys(cashInByHead), ...Object.keys(depositedByHead)]);
    allHeadIds.forEach(hid => {
      const ci = cashInByHead[hid] || 0, dp = depositedByHead[hid] || 0;
      remainingByHead[hid] = ci - dp;
      totalCashIn += ci; totalDeposited += dp; totalRemaining += (ci - dp);
    });

    return { cashInByHead, depositedByHead, remainingByHead, totalCashIn, totalDeposited, totalRemaining };
  }

  function stopSync() {
    if (unsubRec) { unsubRec(); unsubRec = null; }
    if (unsubDep) { unsubDep(); unsubDep = null; }
    if (unsubMeta) { unsubMeta(); unsubMeta = null; }
  }

  function startSync() {
    stopSync();
    if (!isCloud()) { clearCacheOnLogout(); return; }
    const db = DualCloudSync.getTippaniDb();
    const prof = getMyProfile();
    if (!prof || prof.role === 'group_viewer') { clearCacheOnLogout(); return; }
    const isOwner = prof.role === 'owner';
    const offCode = prof.officeCode || getOfficeCode();

    const qRec = isOwner ? db.collection('rajaswo_records') : db.collection('rajaswo_records').where('officeCode', '==', offCode);
    unsubRec = qRec.onSnapshot(snap => {
      const list = [];
      snap.forEach(d => { const v = d.data(); if (v && !v._deleted) list.push(v); });
      list.sort((a, b) => (b.updatedAtMs || 0) - (a.updatedAtMs || 0));
      localStorage.setItem(LS_RECORDS_KEY, JSON.stringify(list));
      notify();
    }, err => console.warn('Rajaswo rec sync:', err));

    const qDep = isOwner ? db.collection('rajaswo_deposits') : db.collection('rajaswo_deposits').where('officeCode', '==', offCode);
    unsubDep = qDep.onSnapshot(snap => {
      const list = [];
      snap.forEach(d => { const v = d.data(); if (v && !v._deleted) list.push(v); });
      list.sort((a, b) => (b.updatedAtMs || 0) - (a.updatedAtMs || 0));
      localStorage.setItem(LS_DEPOSITS_KEY, JSON.stringify(list));
      notify();
    }, err => console.warn('Rajaswo dep sync:', err));

    const qMeta = isOwner ? db.collection('rajaswo_meta') : db.collection('rajaswo_meta').where('officeCode', '==', offCode);
    unsubMeta = qMeta.onSnapshot(snap => {
      const map = getMetaMap();
      snap.forEach(d => { map[d.id] = d.data(); });
      localStorage.setItem(LS_META_KEY, JSON.stringify(map));
      notify();
    }, err => console.warn('Rajaswo meta sync:', err));

    const qNam = isOwner ? db.collection('namsari_records') : db.collection('namsari_records').where('officeCode', '==', offCode);
    qNam.get().then(snap => {
      const nList = [];
      snap.forEach(d => { const v = d.data(); if (v && !v._deleted && v.unique_id) nList.push(v); });
      if (nList.length) localStorage.setItem(LS_NAMSARI_CHECK_KEY, JSON.stringify(nList));
      notify();
    }).catch(() => {});
  }

  function clearCacheOnLogout() {
    stopSync();
    localStorage.removeItem(LS_RECORDS_KEY);
    localStorage.removeItem(LS_DEPOSITS_KEY);
    localStorage.removeItem(LS_META_KEY);
    notify();
  }

  function notify() { listeners.forEach(fn => { try { fn(); } catch {} }); }

  global.RajaswoBridge = {
    DEFAULT_HEADS, DEFAULT_FANTS, DEFAULT_TOPICS,
    getOfficeCode, getOfficeConfig, saveOfficeConfig,
    getMyProfile, getMyFant, isGroupViewer, isRajaswoAdmin, canBulkEntry, fetchOfficeUsers,
    listRecords, listDeposits, findRecordBySource, listMissingNamsariVouchers,
    saveRecord, deleteRecord, saveDeposit, deleteDeposit,
    computeMaxAreaLocalLevel, computeCashSummary,
    startSync, stopSync, clearCacheOnLogout,
    trashRecordObj, fetchTrashedRecords, recoverRajaswoRecord,
    subscribe: fn => listeners.add(fn)
  };
})(window);
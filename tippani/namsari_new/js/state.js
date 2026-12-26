// File: tippani/namsari_tippani/js/state.js
(function (global) {
  const CASES_STORAGE_KEY = 'namsari_saved_cases_v1';
    const OFFICES_KEY = 'namsari_offices';

const MISIL_COUNTERS_V2_KEY = 'namsari_misil_counters_v2';

  function getCurrentOfficeCode() {
    const off = getOfficeSettings();
    return NepaliUtils.buildOfficeCodeFromAddress(off.addr) || 'DEFAULT_OFFICE';
  }

  function getCurrentFiscalAaba() {
    const todayBS = (global.NepaliDateTool && global.NepaliDateTool.getTodayBS())
      ? global.NepaliDateTool.getTodayBS().formatted : '';
    return NepaliUtils.computeAaba(todayBS) || '8384';
  }

  function getMisilCountersMap() {
    try { return JSON.parse(localStorage.getItem(getCountersKey()) || '{}'); }
    catch { return {}; }
  }

  function getNextMisilInfo() {
    const officeCode = getCurrentOfficeCode();
    const aaba = getCurrentFiscalAaba();
    const todayBS = (global.NepaliDateTool && global.NepaliDateTool.getTodayBS())
      ? global.NepaliDateTool.getTodayBS().formatted : '';
    const map = getMisilCountersMap();
    const entry = map?.[officeCode]?.[aaba];
    const nextNo = entry ? Number(entry.nextNo || 1) : 1; // प्रत्येक आ.व. मा १ बाट सुरु
    return {
      officeCode,
      aaba,
      nextNo,
      nextNoNep: NepaliUtils.toNepNum(nextNo),
      initialized: !!(entry && entry.initialized),
      todayBS
    };
  }

function setAdminStartingMisil(startNum) {
    const num = Math.max(1, parseInt(NepaliUtils.n2e(startNum), 10) || 1);
    const officeCode = getCurrentOfficeCode();
    const aaba = getCurrentFiscalAaba();
    const map = getMisilCountersMap();
    map[officeCode] = map[officeCode] || {};
    map[officeCode][aaba] = { nextNo: num, initialized: true, updatedAt: new Date().toISOString() };
    localStorage.setItem(getCountersKey(), JSON.stringify(map));
    return num;
  }

  async function commitMisilNumber(misilNoStr, misilDateStr) {
    const cleanNo = String(misilNoStr || '').trim();
    const cleanDt = String(misilDateStr || '').trim();
    if (!cleanNo) return false;

    const info = getNextMisilInfo();
    let finalNum = parseInt(NepaliUtils.n2e(cleanNo), 10) || info.nextNo;

    if (isInternalCloudStaff() && typeof DualCloudSync.allocateNextMisilTransaction === 'function') {
      try {
        const pref = currentCase.meta.misil_generated ? finalNum : (finalNum === info.nextNo ? null : finalNum);
        if (!currentCase.meta.misil_generated) {
          finalNum = await DualCloudSync.allocateNextMisilTransaction(info.officeCode, info.aaba, pref);
        }
      } catch (e) { console.warn('Misil Tx warn:', e); }
    }

    currentCase.meta.misil_no = NepaliUtils.toNepNum(finalNum);
    currentCase.meta.misil_date = cleanDt;
    currentCase.meta.misil_generated = true;

    if (finalNum >= info.nextNo) {
      const map = getMisilCountersMap();
      map[info.officeCode] = map[info.officeCode] || {};
      map[info.officeCode][info.aaba] = { nextNo: finalNum + 1, initialized: true, updatedAt: new Date().toISOString() };
      localStorage.setItem(getCountersKey(), JSON.stringify(map));
    }

    currentCase._isLoadedExisting = true;
    if (getUniqueInfo().uid) saveCurrentCase(true);
    refreshAll();
    return true;
  }
  
  
  let landRevenueMaster = null;
  let valuationDb = null;

  function getOfficeSettings() {
    return JSON.parse(localStorage.getItem('global_office_settings') || 'null') || {
      gov: "नेपाल सरकार",
      ministry: "भूमि व्यवस्था, सहकारी, सङ्घीय मामिला तथा सामान्य प्रशासन मन्त्रालय",
      dept: "भूमि व्यवस्थापन तथा अभिलेख विभाग",
      office: "भूमि प्रशासन कार्यालय",
      addr: "चौतारा, सिन्धुपाल्चोक",
      def_dist: "सिन्धुपाल्चोक"
    };
  }

  function getDefaultOffices() {
    const s = getOfficeSettings();
    return [
      { id: 1, sn: 1, type: 'main', name: 'श्री जिल्ला प्रशासन कार्यालय,', addr: s.addr, desc: 'सूचना टाँस गरी जानकारी पठाइदिनुहुन ।', checked: true },
      { id: 2, sn: 2, type: 'cc', name: 'श्री जिल्ला समन्वय समितीको कार्यालय,', addr: s.def_dist, desc: 'सूचना टाँस गरी जानकारी पठाइदिनुहुन ।', checked: true },
      { id: 3, sn: 3, type: 'cc', name: 'श्री नापी कार्यालय,', addr: s.def_dist, desc: 'सूचना टाँस गरी जानकारी पठाइदिनुहुन ।', checked: true },
      { id: 4, sn: 4, type: 'cc', name: 'श्री स्थानीय तह (पालिका),', addr: s.def_dist, desc: 'सूचना टाँस गरी जानकारी पठाइदिनुहुन ।', checked: true },
      { id: 5, sn: 5, type: 'cc', name: 'श्री वडा कार्यालय,', addr: s.def_dist, desc: 'सूचना टाँस गरी जानकारी पठाइदिनुहुन ।', checked: true },
      { id: 6, sn: 6, type: 'cc', name: 'राष्ट्रिय दैनिक पत्रिका', addr: '', desc: 'सेवा शुल्क पत्र बाहकसँग असुल गरी सूचना प्रकाशित गरी दुई थान पत्रिका पठाइदिनुहुन ।', checked: true }
    ];
  }

  function createEmptyCase() {
    const todayBS = (global.NepaliDateTool && global.NepaliDateTool.getTodayBS())
      ? global.NepaliDateTool.getTodayBS().formatted : '';
    const aaba = NepaliUtils.computeAaba(todayBS);
    return {
      isSelected: false,
      meta: {
        darta_no: '',
        darta_date: todayBS,
        misil_no: '',
        misil_date: '',
        misil_generated: false
      },
      show_table_manual_off: false,
      rec_house: localStorage.getItem('namsari_pref_rec_house') === 'true',
      issue_suchana: false,
issue_sarjamin: false,
      apps: [],
      haq_groups: [],
      mrtks: [],
      landowners: [],
      lands: [],
      areaSys: 'rapd',
      areas: {},
      show_table: true,
      manualRegMinVal: '',
      regFantSourceText: 'रजिष्ट्रेशन फाँटबाट भिडीआएको बमोजिम',
      namsari_recs: [{ loc: '', ward: '', sc: '', sd: '' }],
      name_diff_recs: [],
      hr_recs: [],
      purchasePrices: {},
      bulkPurchase: '',
      houseEntries: [],
      mohis: [],
      ownerKittaLinks: [],
      otherPrices: {},
      guthis: [],
      manualMoth: false,
      vargAutoTouched: false,
      _isLoadedExisting: false,
      tipot: { missingDocs: [], notes: '' },
      flags: {
        has_haq: false, rec_namsari: true, rec_name_diff: false, rec_house: false,
        modal_hissa: false, hissa: false, show_table: false, reg_fant: false,
        no_total: false, add_house: false, late: true, guthi: false,
        mohi: false, vargikaran: false, filter_kitta: false
      },
      extra: {
        province: 'बागमती प्रदेश', rel_type: 'inside', hold_type: 'old',
        fee_s: '३५००', fee_s_manual: false, fee_l: '१००', labhakar: 0,
        sanakhat_extra: '', moth_status: '', extra_decision: '',fee_l_unit: '१००', fee_l_manual: false,
varg_source: '',
        varg_kittas: null, namsari_kittas: null
      },
      suchanaMeta: {
        ps: aaba ? `${NepaliUtils.toNepNum(aaba.slice(0,2))}।${NepaliUtils.toNepNum(aaba.slice(2))}` : '०८३।८४',
        cn: '', dt: todayBS, officer: 'भूमि प्रशासन अधिकृत',
        paper: 'राष्ट्रिय दैनिक', upadafa: '१ख', frk: '', frk_manual: false,
        aadeshFinal: 'भूमि प्रशासन निर्देशिका, २०८१ को दफा १९९ को उपदफा १ख बमोजिम थप प्रमाण बुझ्नुपर्ने देखियो । अतः उल्लिखित कित्ता जग्गाको हकभोग कसले गरेको छ ? निवेदकको माग बमोजिम नामसारी गरिदिँदा कोही कसैको हकभोगमा प्रतिकूल असर पर्छ/पर्दैन? यस अघि कोही कसैले नामसारी सम्बन्धमा यस कार्यालयबाट कार्यवाही चलाएको छ/छैन? लगायतका उल्लिखित सम्पूर्ण व्यहोरा खुलाई हकदावी सम्बन्धमा ३५ दिने सार्वजानिक सूचना मुलुकी देवानी कार्यविधि संहिता, २०७४ को दफा २८२ बमोजिम राष्ट्रिय दैनिकमा समेत प्रकाशित गर्नू । सूचनाको म्यादभित्र दावि परे मिसिल सामेल गरि र नपरे म्याद भुक्तान भएपछि सूचना प्रकाशित भएको पत्रिका र सूचना टाँसको जानकारी समेत मिसिल सामेल गरी पेश गर्नू ।',
        suchanaFinal: 'यो सुचना प्रकाशित गरिएको छ । अतः मृतक ज.ध.को स्याहार सम्भार काजकिरिया गर्ने कोही व्यक्ति वा अरू कानूनी हकवाला भए यो सूचना प्रकाशित भएको मितिले ३५ दिनभित्र आफूसँग भएको सबुत प्रमाणहरू संलग्न राखी आफैं वा वारेस मार्फत दावी/उजुरी गर्न आउनुहोला/हकदावी गर्नुहोला । म्याद नाघी आएको दावी/उजुरी उपर कुनै कार्यवाही नहुने र नियमानुसार भई जाने व्यहोरा समेत यसै सूचनाद्वारा जानकारी गराइन्छ ।'
      },
      docOverrides: {
        tippani: { nivedak: null, moth: null, mulyankan: null, nirnaya: null },
        suchana_aadesh: { body: null },
        suchana: { body: null },
        suchana_chithi: { body: null }
      },
      tabMeta: {
        suchana_dt: '', suchana_cn: '',
        sarj_aadesh_dt: '', sarj_cn: '', sarj_dt: '', sarj_place: '', sarj_witness: ''
      }
    };
  }

  let currentCase = createEmptyCase();
  const listeners = new Set();

  function resetActiveToBlank() {
    currentCase = createEmptyCase();
    currentCase.isSelected = false;
    NepaliUtils.FloatingTipot.clearSessionCase();
    refreshAll();
  }

  function isWardInTarget(inputWard, targetWardStr) {
    if (!targetWardStr || !inputWard) return true;
    const wNum = parseInt(NepaliUtils.n2e(inputWard), 10);
    const norm = NepaliUtils.toEngStr(targetWardStr);
    for (let p of norm.split(',')) {
      p = p.trim();
      if (p.includes('-')) {
        const r = p.split('-').map(n => parseInt(n, 10));
        if (wNum >= r[0] && wNum <= r[1]) return true;
      } else if (parseInt(p, 10) === wNum) return true;
    }
    return false;
  }

  function findCurrentMapping(vdcName, oldWard) {
    if (!valuationDb || !valuationDb.districts) return null;
    for (const d of valuationDb.districts) {
      for (const l of d.locals) {
        for (const m of (l.mapping || [])) {
          for (const lk of (m.links || [])) {
            if (lk.vdc === vdcName && isWardInTarget(oldWard, lk.oldW)) {
              return { currentLocal: l.name, currentWard: NepaliUtils.toNepNum(m.wardNo) };
            }
          }
        }
      }
    }
    return null;
  }

  function findLocalInfo(vdcName, wardNum) {
    if (!valuationDb || !valuationDb.districts) return null;
    for (const d of valuationDb.districts) {
      for (const l of d.locals) {
        for (const m of (l.mapping || [])) {
          for (const lk of (m.links || [])) {
            if (lk.vdc === vdcName && (!wardNum || isWardInTarget(wardNum, lk.oldW))) return { lId: l.id, localName: l.name };
          }
        }
      }
    }
    return null;
  }

  function matchClassification(vc, ic) {
    vc = (vc || '').trim(); ic = (ic || '').trim();
    if (ic.includes('आवासीय')) return vc.includes('आवासीय');
    if (ic.includes('व्यवसायिक') || ic.includes('व्यापारिक')) return vc.includes('व्यवसायिक') || vc.includes('व्यापारिक');
    if (ic === '' || ic.includes('कृषि') || ic.includes('सबै')) return vc === 'सबै' || vc === '' || vc.includes('कृषि');
    return vc === ic;
  }

  function lookupValuationRate(vdc, ward, road, cat) {
    if (!valuationDb || !vdc || !road) return 0;
    const info = findLocalInfo(vdc, ward), localId = info ? info.lId : null;
    const roadVals = valuationDb.valuations.filter(v => (!localId || v.lId === localId) && v.road === road);
    if (!roadVals.length) return 0;
    const sp = roadVals.filter(v => v.scope === 'specific' && Array.isArray(v.targets) &&
      v.targets.some(t => t.vdc === vdc && (ward ? isWardInTarget(ward, t.oldWard || t.oldW || t.currentWard) : true)));
    const gn = roadVals.filter(v => v.scope === 'all' || typeof v.targets === 'string');
    const isSp = cat && (cat.includes('आवासीय') || cat.includes('व्यवसायिक') || cat.includes('व्यापारिक'));
    const m = isSp
      ? (sp.find(v => matchClassification(v.classification, cat)) || gn.find(v => matchClassification(v.classification, cat)) || sp[0] || gn[0])
      : (sp.find(v => matchClassification(v.classification, cat)) || sp.find(v => !v.classification || v.classification === 'सबै') || sp[0] || gn.find(v => matchClassification(v.classification, cat)) || gn[0]);
    return m ? NepaliUtils.n2e(m.price) : 0;
  }

  function updateRoadDatalist(vdcName, wardNum) {
    const dl = document.getElementById('road_list');
    if (!dl || !valuationDb || !vdcName) return;
    const roadPriceMap = {}, info = findLocalInfo(vdcName, wardNum), localId = info ? info.lId : null;
    valuationDb.valuations.forEach(v => {
      let m = false;
      if (Array.isArray(v.targets)) m = v.targets.some(t => t.vdc === vdcName && (wardNum ? isWardInTarget(wardNum, t.oldWard || t.currentWard) : true));
      if (!m && localId && v.lId === localId && v.scope === 'all') m = true;
      if (m) {
        const p = NepaliUtils.n2e(v.price);
        if (!roadPriceMap[v.road] || p > roadPriceMap[v.road]) roadPriceMap[v.road] = p;
      }
    });
    const sorted = Object.keys(roadPriceMap).sort((a, b) => roadPriceMap[b] - roadPriceMap[a]);
    dl.innerHTML = sorted.length ? sorted.map(r => `<option value="${r}">`).join('') : '<option value="गोरेटो बाटो"><option value="नभएको"><option value="कच्ची मोटर बाटो">';
  }

function syncRecsFromLands() {
    if (!currentCase.lands.length) return;
    const map = new Map();
    currentCase.lands.forEach(l => {
      const mp = findCurrentMapping(l.vdc, l.ward);
      if (mp) map.set(`${mp.currentLocal}_${mp.currentWard}`, mp);
    });
    map.forEach(val => {
      // जग्गाको ठेगानाबाट केवल घरबाटो सिफारिस (न्यूनतम मूल्याङ्कन) मा मात्र थपिने
      if (!currentCase.hr_recs.some(r => r.loc === val.currentLocal && r.ward === val.currentWard)) {
        currentCase.hr_recs.push({ loc: val.currentLocal, ward: val.currentWard, sc: '', sd: '' });
      }
    });
  }

  function calcRowMinVal(a) {
    if (!a) return 0;
    const dec = a.sqm
      ? (NepaliUtils.n2e(a.sqm) / 508.72)
      : (NepaliUtils.n2e(a.r) + NepaliUtils.n2e(a.a) / 16 + NepaliUtils.n2e(a.p) / 64 + NepaliUtils.n2e(a.d) / 256);
    let t = NepaliUtils.n2e(a.rate) * dec;
    if (currentCase.flags.modal_hissa) {
      const pc = NepaliUtils.n2e(a.percent || '१००');
      if (pc > 0 && pc < 100) t = (t * pc) / 100;
    }
    return Math.ceil(t);
  }

  function calcRowKayamThaili(l, k) {
    const id = `${l.vdc}_${l.ward}_${k}`;
    const a = currentCase.areas[id];
    if (!a) return 0;
    const rm = calcRowMinVal(a);
    const pc = currentCase.flags.modal_hissa ? NepaliUtils.n2e(a.percent || '१००') : 100;
    const hp = Math.ceil(NepaliUtils.n2e((currentCase.purchasePrices || {})[id] || 0) * (pc / 100));
    const op = Math.ceil(NepaliUtils.n2e((currentCase.otherPrices || {})[id] || 0));
    return Math.max(rm, hp, op);
  }
function calcHouseEntryValue(h) {
    if (!h) return { value: 0, pct: 100, pctNep: '१००' };
    const raw = NepaliUtils.n2e(h.price || 0);
    if (!currentCase.flags.modal_hissa || !(h.ks && h.ks.length)) {
      return { value: Math.ceil(raw), pct: 100, pctNep: '१००' };
    }
    const pcts = [];
    h.ks.forEach(k => {
      const kEng = NepaliUtils.toEngStr(k);
      for (const l of (currentCase.lands || [])) {
        let a = (currentCase.areas || {})[`${l.vdc}_${l.ward}_${k}`];
        if (!a) {
          const matchK = (l.ks || []).find(lk => NepaliUtils.toEngStr(lk) === kEng);
          if (matchK) a = (currentCase.areas || {})[`${l.vdc}_${l.ward}_${matchK}`];
        }
        if (a) { pcts.push(NepaliUtils.n2e(a.percent || '१००') || 100); break; }
      }
    });
    const avgPct = pcts.length ? (pcts.reduce((s, x) => s + x, 0) / pcts.length) : 100;
    const val = (avgPct > 0 && avgPct < 100) ? Math.ceil((raw * avgPct) / 100) : Math.ceil(raw);
    const cleanPct = Math.round(avgPct * 100) / 100;
    return { value: val, pct: cleanPct, pctNep: NepaliUtils.toNepNum(cleanPct) };
  }

function computeFinancials() {
    let minValTotal = 0, sumIndividualThaili = 0, highPurchaseKittas = [];
    (currentCase.lands || []).forEach(l => (l.ks || []).forEach(k => {
      const id = `${l.vdc}_${l.ward}_${k}`, a = currentCase.areas[id];
      if (!a) return;
      const rm = calcRowMinVal(a);
      minValTotal += rm;
      const rowThaili = calcRowKayamThaili(l, k);
      if (rowThaili > rm) highPurchaseKittas.push(k);
      sumIndividualThaili += rowThaili;
    }));

    const bulkManual = NepaliUtils.n2e(currentCase.bulkPurchase || 0);
    let houseValTotal = 0;
    if (currentCase.flags.add_house && currentCase.houseEntries) {
      currentCase.houseEntries.forEach(h => {
        houseValTotal += calcHouseEntryValue(h).value;
      });
    }

    let landFinalThaili = 0;
    if (currentCase.flags.reg_fant) {
      const regMin = Math.ceil(NepaliUtils.n2e(currentCase.manualRegMinVal || 0));
      minValTotal = regMin;
      landFinalThaili = Math.max(regMin, bulkManual);
    } else {
      landFinalThaili = Math.max(sumIndividualThaili, bulkManual);
    }
    const finalThaili = landFinalThaili + houseValTotal;

    let computedSewa = null, labhakarAmount = 0;
    if (landRevenueMaster && landRevenueMaster.rates && (currentCase.flags.rec_house || currentCase.flags.reg_fant || finalThaili > 0)) {
      const prov = currentCase.extra.province || 'बागमती प्रदेश';
      const relKey = (currentCase.extra.rel_type === 'outside') ? 'नामसारी (तीन पुस्ता बाहिर)' : 'नामसारी (तीन पुस्ता भित्र)';
      const td = landRevenueMaster.rates[prov]?.[relKey];
      if (td) {
        const sr = (td.sewa || []).find(r => finalThaili >= NepaliUtils.n2e(r.from) && finalThaili <= (r.to === '' ? Infinity : NepaliUtils.n2e(r.to)));
        if (sr) {
          const rv = NepaliUtils.n2e(sr.rural);
          computedSewa = Math.ceil(rv < 25 ? (finalThaili * rv / 100) : rv);
        }
        if (currentCase.extra.rel_type === 'outside' && td.labhakar) {
          const ht = currentCase.extra.hold_type || 'old';
          const lr = td.labhakar.find(r => finalThaili >= NepaliUtils.n2e(r.from) && finalThaili <= (r.to === '' ? Infinity : NepaliUtils.n2e(r.to)));
          if (lr) labhakarAmount = Math.ceil(finalThaili * NepaliUtils.n2e(lr[`rural_${ht}`]) / 100);
        }
      }
    }

    const perDeceased = [];
    const mrtkList = currentCase.mrtks || [];
    if (mrtkList.length > 1) {
      const toDays = s => {
        const p = NepaliUtils.toEngStr(s).split(/[।/.\-]/).map(Number);
        return p.length === 3 ? (p[0] * 365 + p[1] * 32 + p[2]) : 0;
      };
      const rdDays = toDays(currentCase.meta.darta_date);
      const baseLateAmt = NepaliUtils.n2e(currentCase.extra.fee_l_unit || '१००') || 100;
      const findGroupForKitta = (kk) => (currentCase.ownerKittaLinks || []).find(g => (g.kittaKeys || []).includes(kk));
      const matchesDeceased = (lo, mi) => {
        if (!lo) return false;
        if (typeof lo.fromMrtkIndex === 'number') return lo.fromMrtkIndex === mi;
        if (typeof lo.linkedMrtkIndex === 'number') return lo.linkedMrtkIndex === mi;
        return (lo.name || '').trim() === (mrtkList[mi]?.name || '').trim();
      };
      const prov = currentCase.extra.province || 'बागमती प्रदेश';
      const relKey = (currentCase.extra.rel_type === 'outside') ? 'नामसारी (तीन पुस्ता बाहिर)' : 'नामसारी (तीन पुस्ता भित्र)';
      const td = landRevenueMaster?.rates?.[prov]?.[relKey];
      const ht = currentCase.extra.hold_type || 'old';

      mrtkList.forEach((m, mi) => {
        let mLandThaili = 0, mHouseThaili = 0;
        if (currentCase.flags.reg_fant) {
          mLandThaili = Math.ceil(landFinalThaili / mrtkList.length);
        } else {
          (currentCase.lands || []).forEach(l => (l.ks || []).forEach(k => {
            const kk = `${l.vdc}_${l.ward}_${k}`;
            const rowVal = calcRowKayamThaili(l, k);
            if (!rowVal) return;
            const g = findGroupForKitta(kk);
            if (g && g.ownerIndices?.length) {
              const deceasedOwners = g.ownerIndices.filter(oi => isLandownerDeceased(currentCase.landowners[oi], currentCase));
              const myCnt = g.ownerIndices.filter(oi => matchesDeceased(currentCase.landowners[oi], mi)).length;
              if (deceasedOwners.length > 0 && myCnt > 0) mLandThaili += Math.ceil((rowVal * myCnt) / deceasedOwners.length);
            } else {
              mLandThaili += Math.ceil(rowVal / mrtkList.length);
            }
          }));
          if (bulkManual > sumIndividualThaili) {
            mLandThaili += Math.ceil((bulkManual - sumIndividualThaili) / mrtkList.length);
          }
        }
        if (currentCase.flags.add_house && currentCase.houseEntries?.length) {
          currentCase.houseEntries.forEach(h => {
            const hv = calcHouseEntryValue(h).value;
            const k0 = h.ks?.[0];
            let g = null;
            if (k0) {
              for (const l of (currentCase.lands || [])) {
                const candidate = findGroupForKitta(`${l.vdc}_${l.ward}_${k0}`);
                if (candidate) { g = candidate; break; }
              }
            }
            if (g && g.ownerIndices?.length) {
              const deceasedOwners = g.ownerIndices.filter(oi => isLandownerDeceased(currentCase.landowners[oi], currentCase));
              const myCnt = g.ownerIndices.filter(oi => matchesDeceased(currentCase.landowners[oi], mi)).length;
              if (deceasedOwners.length > 0 && myCnt > 0) mHouseThaili += Math.ceil((hv * myCnt) / deceasedOwners.length);
            } else {
              mHouseThaili += Math.ceil(hv / mrtkList.length);
            }
          });
        }
        const mThaili = mLandThaili + mHouseThaili;
        let mSewa = 0, mLabhakar = 0;
        if (td) {
          const sr = (td.sewa || []).find(r => mThaili >= NepaliUtils.n2e(r.from) && mThaili <= (r.to === '' ? Infinity : NepaliUtils.n2e(r.to)));
          if (sr) { const rv = NepaliUtils.n2e(sr.rural); mSewa = Math.ceil(rv < 25 ? (mThaili * rv / 100) : rv); }
          if (currentCase.extra.rel_type === 'outside' && td.labhakar) {
            const lr = td.labhakar.find(r => mThaili >= NepaliUtils.n2e(r.from) && mThaili <= (r.to === '' ? Infinity : NepaliUtils.n2e(r.to)));
            if (lr) mLabhakar = Math.ceil(mThaili * NepaliUtils.n2e(lr[`rural_${ht}`]) / 100);
          }
        }
        const mdDays = toDays(m.dt);
        let mLate = 0;
        if (currentCase.flags.late) mLate = (rdDays > 0 && mdDays > 0) ? ((rdDays - mdDays) >= 36 ? baseLateAmt : 0) : baseLateAmt;
        perDeceased.push({ name: m.name, rel: m.rel, dt: m.dt, thaili: mThaili, sewa: mSewa, lateFee: mLate, labhakar: mLabhakar });
      });
    }

    const totalMultiSewa = perDeceased.reduce((a, b) => a + b.sewa, 0);
    const totalMultiLate = perDeceased.reduce((a, b) => a + b.lateFee, 0);
    const totalMultiLabhakar = perDeceased.reduce((a, b) => a + b.labhakar, 0);

    return {
      minValTotal, sumIndividualThaili, bulkManual, landFinalThaili, houseValTotal, finalThaili,
      highPurchaseKittas,
      computedSewa: perDeceased.length ? totalMultiSewa : computedSewa,
      labhakarAmount: perDeceased.length ? totalMultiLabhakar : labhakarAmount,
      perDeceased, totalMultiSewa, totalMultiLate, totalMultiLabhakar
    };
  }



  function generateMothStatusText() {
    if (currentCase.flags.mohi && currentCase.mohis.length) {
      const mc = currentCase.mohis.map(m =>
        `कि.नं. ${NepaliUtils.nepJoin(m.kittas.map(k => NepaliUtils.toNepNum(k)))} मा मोही ${m.name.trim() === '' ? 'यथावत' : m.name} कायम रहेको`
      );
      return `माग दावी भएका जग्गाहरूको मोठ कायम रहेको, ${NepaliUtils.nepJoin(mc)} र रोक्का नरहेको भनी सम्बन्धित फाँटबाट भिडी आएको ।`;
    }
    return "माग दावी भएका जग्गाहरूको मोठ कायम रहेको र रोक्का नरहेको भनी सम्बन्धित फाँटबाट भिडी आएको ।";
  }

  function recomputeDerived() {
    recomputeOwnerKittaHissa();
    if (!currentCase.manualMoth) currentCase.extra.moth_status = generateMothStatusText();
    if (!currentCase.namsari_recs_manual && currentCase.apps[0]?.addr) {
      const m = matchAddressToRecommendation(currentCase.apps[0].addr);
      if (m && currentCase.namsari_recs[0]) {
        currentCase.namsari_recs[0].loc = m.loc;
        currentCase.namsari_recs[0].ward = m.ward;
      }
    }

    // वर्गीकरण भरिएको भए वर्गीकरण निर्णय थपमा स्वतः टिक लाग्ने
    const hasCat = Object.values(currentCase.areas || {}).some(a => (a?.cat || '').trim() !== '');
    if (hasCat && !currentCase.vargAutoTouched) {
      currentCase.flags.vargikaran = true;
      currentCase.vargAutoTouched = true;
    }

    // मृत्यु मिति र दर्ता मिति >= ३५ दिन भए विलम्ब शुल्क अटो टिक
    const toDays = s => {
      const p = NepaliUtils.toEngStr(s).split(/[।/.\-]/).map(Number);
      return p.length === 3 ? (p[0] * 365 + p[1] * 32 + p[2]) : 0;
    };
    const rd = toDays(currentCase.meta.darta_date);
    const md = currentCase.mrtks[0] ? toDays(currentCase.mrtks[0].dt) : 0;
    if (rd > 0 && md > 0) currentCase.flags.late = (rd - md) >= 36;

    // राजस्व गणना अटो सिङ्क
    const fin = computeFinancials();
    currentCase.extra.labhakar = fin.labhakarAmount;
    if (fin.computedSewa !== null && !currentCase.extra.fee_s_manual) {
      
      currentCase.extra.fee_s = NepaliUtils.toNepNum(fin.computedSewa);
    }
if (!currentCase.extra.fee_l_manual) {
      if (fin.perDeceased && fin.perDeceased.length > 1) {
        currentCase.extra.fee_l = NepaliUtils.toNepNum(fin.totalMultiLate);
      } else {
        currentCase.extra.fee_l = currentCase.flags.late ? (currentCase.extra.fee_l_unit || '१००') : '०';
      }
    }
    
    if (!currentCase.namsari_recs_manual && currentCase.apps?.length) {
      const matchedList = [];
      currentCase.apps.forEach(app => {
        if (!app?.addr) return;
        const m = matchAddressToRecommendation(app.addr);
        if (m && !matchedList.some(x => x.loc === m.loc && x.ward === m.ward)) {
          matchedList.push(m);
        }
      });
      if (matchedList.length) {
        matchedList.forEach((m, idx) => {
          if (!currentCase.namsari_recs[idx]) {
            currentCase.namsari_recs[idx] = { loc: m.loc, ward: m.ward, sc: '', sd: '' };
          } else {
            currentCase.namsari_recs[idx].loc = m.loc;
            currentCase.namsari_recs[idx].ward = m.ward;
          }
        });
      }
    }

    // नाम फरक परेकोमा सिफारिसबाट सूचनाको frk अटो भरिने (म्यानुअल एडिट नभएसम्म)
    if (!currentCase.suchanaMeta.frk_manual && currentCase.flags.rec_name_diff && currentCase.name_diff_recs.length) {
      const parts = currentCase.name_diff_recs
        .filter(r => r.diff_text || r.sc)
        .map(r => `${r.loc || ''} ${r.ward || ''} नं. वडा कार्यालयको च.नं. ${r.sc || '.......'} मिति ${r.sd || '.......'} को सिफारिसबाट ${r.diff_text || 'नाम फरक परेको'}`);
      if (parts.length) currentCase.suchanaMeta.frk = NepaliUtils.nepJoin(parts) + ' भनी लेखिआएको ।';
    }

    if (currentCase.meta.darta_no || currentCase.apps.length || currentCase.mrtks.length || currentCase.lands.length) {
      currentCase.isSelected = true;
    }
  }

  function isLandownerDeceased(lo, s) {
    if (!lo) return false;
    if (typeof lo.fromMrtkIndex === 'number' && s.mrtks[lo.fromMrtkIndex]) return true;
    if (typeof lo.linkedMrtkIndex === 'number' && s.mrtks[lo.linkedMrtkIndex]) return true;
    return (s.mrtks || []).some(m => (m.name || '').trim() === (lo.name || '').trim());
  }

  function recomputeOwnerKittaHissa() {
    const links = currentCase.ownerKittaLinks || [];
    if (!links.length) return;
    let hasPartial = false;

    links.forEach(g => {
      const owners = g.ownerIndices || [];
      const totalOwners = owners.length;
      const deceasedCnt = owners.filter(oi => isLandownerDeceased(currentCase.landowners[oi], currentCase)).length;
      const rawPc = (totalOwners > 0 && deceasedCnt > 0)
        ? Math.ceil((100 * deceasedCnt / totalOwners) * 100) / 100
        : 100;
      g.percent = rawPc;
      g.percentNep = NepaliUtils.toNepNum(rawPc);
      if (rawPc < 100) hasPartial = true;

      (g.kittaKeys || []).forEach(kk => {
        currentCase.areas[kk] = currentCase.areas[kk] || { r:'', a:'', p:'', d:'', sqm:'', rate:'', path:'', cat:'', percent:'१००' };
        currentCase.areas[kk].percent = g.percentNep;
      });
    });

    if (hasPartial) {
      currentCase.flags.modal_hissa = true;
      currentCase.flags.hissa = true;
    }
  }

function isCloudLoggedIn() {
    return !!(global.DualCloudSync && typeof DualCloudSync.getCurrentUser === 'function' && DualCloudSync.getCurrentUser());
  }
  function isGroupViewer() {
    return !!(global.DualCloudSync?.getUserProfile && DualCloudSync.getUserProfile()?.role === 'group_viewer');
  }
  function isInternalCloudStaff() {
    return isCloudLoggedIn() && !isGroupViewer();
  }
  function getCasesKey() {
    return isInternalCloudStaff() ? 'namsari_saved_cases_v1' : 'namsari_offline_cases_v1';
  }
  function getCountersKey() {
    return isInternalCloudStaff() ? 'namsari_misil_counters_v2' : 'namsari_offline_misil_counters_v1';
  }

  function getUniqueInfo() {
    return NepaliUtils.buildUniqueId(currentCase.meta.darta_no, currentCase.meta.darta_date);
  }
  function listSavedCases() {
    try { return JSON.parse(localStorage.getItem(getCasesKey()) || '[]'); } catch { return []; }
  }

function saveCurrentCase(silent = false) {
    let { uid } = getUniqueInfo();
    const internalStaff = isInternalCloudStaff();

    if (!uid) {
      if (!internalStaff && (currentCase.apps.length || currentCase.lands.length || currentCase.mrtks.length)) {
        if (!currentCase._localDraftId) currentCase._localDraftId = `DRAFT-${Date.now().toString().slice(-6)}`;
        uid = currentCase._localDraftId;
      } else {
        if (!silent) alert('फाइल सेभ गर्न द.नं. र दर्ता मिति अनिवार्य छ ।');
        return false;
      }
    } else if (currentCase._localDraftId && !internalStaff) {
      const oldDraftId = currentCase._localDraftId;
      const cleaned = listSavedCases().filter(x => x.unique_id !== oldDraftId);
      localStorage.setItem(getCasesKey(), JSON.stringify(cleaned));
      delete currentCase._localDraftId;
    }

    currentCase.isSelected = true;
    const finSnap = computeFinancials();
    const sewAmt = finSnap.perDeceased?.length > 1 ? finSnap.totalMultiSewa : NepaliUtils.n2e(currentCase.extra.fee_s || 0);
    const lateAmt = finSnap.perDeceased?.length > 1
      ? (currentCase.extra.fee_l_manual ? NepaliUtils.n2e(currentCase.extra.fee_l || 0) : finSnap.totalMultiLate)
      : (currentCase.flags.late ? NepaliUtils.n2e(currentCase.extra.fee_l || 0) : 0);
    const labhAmt = finSnap.labhakarAmount || 0;

    const list = listSavedCases();
    const officeCode = getCurrentOfficeCode();
    const record = {
      unique_id: uid,
      officeCode,
      darta_no: currentCase.meta.darta_no,
      darta_date: currentCase.meta.darta_date,
      misil_no: currentCase.meta.misil_no || '',
      applicant_main: currentCase.apps[0]?.name || '',
      landowner_main: currentCase.landowners[0]?.name || '',
      suchana_date: currentCase.suchanaMeta?.dt || '',
      total_thaili: finSnap.finalThaili || 0,
      total_revenue: sewAmt + lateAmt + labhAmt,
      updated_at: new Date().toISOString(),
      updatedAtMs: Date.now(),
      payload: JSON.parse(JSON.stringify(currentCase))
    };

    const idx = list.findIndex(x => x.unique_id === uid && (!x.officeCode || x.officeCode === officeCode));
    if (idx >= 0 && !currentCase._isLoadedExisting) {
      if (silent) return false;
      const ok = confirm(`⚠️ सावधान! द.नं. ${currentCase.meta.darta_no || uid} (Unique ID: ${NepaliUtils.toNepNum(uid)}) को फाइल पहिले नै दर्ता छ !\n\nOK थिचेमा पुरानो फाइल सुरक्षित Trash मा जानेछ र यो नयाँ फाइल सेभ हुनेछ ।`);
      if (!ok) return false;
      const oldRec = list[idx];
      const archivedId = `TRASH_${Date.now()}_${oldRec.recordId || oldRec.unique_id}`;
      if (internalStaff) {
        DualCloudSync.deleteNamsariRecord({ ...oldRec, recordId: archivedId }).catch(() => {});
      } else {
        const trash = JSON.parse(localStorage.getItem('namsari_local_trash_v1') || '[]');
        trash.unshift({ ...oldRec, recordId: archivedId, _deleted: true, deletedAt: new Date().toLocaleString(), deletedBy: 'duplicate-replaced' });
        localStorage.setItem('namsari_local_trash_v1', JSON.stringify(trash));
      }
      list[idx] = record;
    } else if (idx >= 0) {
      list[idx] = record;
    } else {
      list.unshift(record);
    }

    currentCase._isLoadedExisting = true;
    localStorage.setItem(getCasesKey(), JSON.stringify(list));
    NepaliUtils.FloatingTipot.saveSessionCase(currentCase);

    if (internalStaff && currentCase._pendingSubmissionId) {
      DualCloudSync.updatePublicSubmissionStatus(currentCase._pendingSubmissionId, 'accepted').catch(() => {});
      delete currentCase._pendingSubmissionId;
    }
    if (internalStaff) {
      DualCloudSync.saveNamsariRecord(record).catch(e => console.warn('Cloud save warn:', e));
    }
    return uid;
  }

  function loadCaseByUniqueId(uid) {
    const raw = String(uid || '').trim();
    const norm = NepaliUtils.toEngStr(raw).trim();
    const found = listSavedCases().find(x => x.unique_id === norm || x.unique_id === raw);
    if (!found) return false;
    const base = createEmptyCase();
    currentCase = Object.assign(base, found.payload);
    currentCase.suchanaMeta = Object.assign(base.suchanaMeta, found.payload.suchanaMeta || {});
    currentCase.tipot = Object.assign(base.tipot, found.payload.tipot || {});
    currentCase._isLoadedExisting = true;
    currentCase.isSelected = true;
    NepaliUtils.FloatingTipot.saveSessionCase(currentCase);
    notifyChange();
    return true;
  }

  function startNewCase() {
    currentCase = createEmptyCase();
    currentCase.isSelected = true;
    NepaliUtils.FloatingTipot.saveSessionCase(currentCase);
    notifyChange();
  }

  function ensureMisilOnPrint() {
    if (!currentCase.meta.misil_no || !currentCase.meta.misil_no.trim()) {
      const nextNum = Number(localStorage.getItem(MISIL_COUNTER_KEY) || '1');
      currentCase.meta.misil_no = NepaliUtils.toNepNum(nextNum);
      localStorage.setItem(MISIL_COUNTER_KEY, String(nextNum + 1));
    }
    if (!currentCase.meta.misil_date || !currentCase.meta.misil_date.trim()) {
      const todayBS = (global.NepaliDateTool && global.NepaliDateTool.getTodayBS())
        ? global.NepaliDateTool.getTodayBS().formatted : '';
      currentCase.meta.misil_date = todayBS;
    }
    currentCase.meta.misil_generated = true;
    if (getUniqueInfo().uid) saveCurrentCase();
    notifyChange();
  }

  function getOffices() {
    try { return JSON.parse(localStorage.getItem(OFFICES_KEY) || 'null') || getDefaultOffices(); }
    catch { return getDefaultOffices(); }
  }
  function saveOffices(list) { localStorage.setItem(OFFICES_KEY, JSON.stringify(list)); }

  function notifyChange() {
    recomputeDerived();
    if (currentCase.isSelected) NepaliUtils.FloatingTipot.saveSessionCase(currentCase);
    const { uid } = getUniqueInfo();
    NepaliUtils.FloatingTipot.update({
      applicantName: currentCase.apps[0]?.name || '',
      tippaniType: 'नामसारी',
      uniqueId: uid,
      isSelected: currentCase.isSelected
    });
    listeners.forEach(fn => fn(currentCase));
  }

function refreshVdcList() {
    if (!valuationDb) return;
    const defDist = (typeof getOfficeSettings === 'function' ? (getOfficeSettings().def_dist || '') : '').trim();
    const s = new Set();
    const matched = (valuationDb.districts || []).filter(d =>
      !defDist || d.name === defDist || defDist.includes(d.name) || d.name.includes(defDist)
    );
    const listDists = matched.length ? matched : (valuationDb.districts || []);
    listDists.forEach(d => (d.locals || []).forEach(l => (l.mapping || []).forEach(m => (m.links || []).forEach(lk => { if (lk.vdc) s.add(lk.vdc); }))));
    const dl = document.getElementById('vdc_list');
    if (dl) dl.innerHTML = Array.from(s).sort().map(v => `<option value="${v}">`).join('');
  }

  async function initMasterData() {
    try { const r1 = await fetch('/tool/land_revenue_master_data.json'); if (r1.ok) landRevenueMaster = await r1.json(); } catch {}
    try {
      const r2 = await fetch('/registration/land_valuation_final.json');
      if (r2.ok) {
        valuationDb = await r2.json();
        refreshVdcList();
      }
    } catch {}
    notifyChange();
  }

  const LETTERHEAD_PREF_KEY = 'namsari_keep_letterhead';
  function getKeepLetterhead() {
    const v = localStorage.getItem(LETTERHEAD_PREF_KEY);
    return v === null ? true : (v === 'true');
  }
  function setKeepLetterhead(val) {
    localStorage.setItem(LETTERHEAD_PREF_KEY, val ? 'true' : 'false');
    notifyChange();
  }

  function matchAddressToRecommendation(addr) {
    if (!addr || !valuationDb || !valuationDb.districts) return null;
    const normAddr = NepaliUtils.toEngStr(addr).trim();
    const wardMatch = normAddr.match(/(\d+)/);
    const wardEng = wardMatch ? wardMatch[1] : '';
    const wardNep = wardEng ? NepaliUtils.toNepNum(wardEng) : '';

    const hasModernKeyword = /(नगरपालिका|गाउँपालिका|महानगर|उपमहानगर|न\.पा\.|गा\.पा\.)/.test(normAddr);
    const cleanedName = normAddr.replace(/नगरपालिका|गाउँपालिका|महानगरपालिका|उपमहानगरपालिका|न\.पा\.|गा\.पा\.|वडा|नं\.?|\d+|[-,।]/g, ' ').replace(/\s+/g, ' ').trim();

    if (!hasModernKeyword) {
      // पहिले साविक गा.वि.स. (पुरानो) मा खोज्ने
      for (const d of valuationDb.districts) {
        for (const l of d.locals) {
          for (const m of (l.mapping || [])) {
            for (const lk of (m.links || [])) {
              if (lk.vdc && (normAddr.includes(lk.vdc) || (cleanedName && lk.vdc.includes(cleanedName)))) {
                const mapped = wardEng ? findCurrentMapping(lk.vdc, wardEng) : null;
                if (mapped) return { loc: mapped.currentLocal, ward: mapped.currentWard };
                return { loc: l.name, ward: wardNep || NepaliUtils.toNepNum(m.wardNo) };
              }
            }
          }
        }
      }
    }

    // हालको स्थानीय तह नामबाट खोज्ने
    for (const d of valuationDb.districts) {
      for (const l of d.locals) {
        if (l.name && (normAddr.includes(l.name) || (cleanedName && l.name.includes(cleanedName)))) {
          return { loc: l.name, ward: wardNep };
        }
      }
    }
    return null;
  }
  function refreshAll() {
    refreshVdcList();
    recomputeDerived();
    if (currentCase.isSelected) NepaliUtils.FloatingTipot.saveSessionCase(currentCase);
    const { uid } = getUniqueInfo();
    NepaliUtils.FloatingTipot.update({
      applicantName: currentCase.apps[0]?.name || '',
      tippaniType: 'नामसारी',
      uniqueId: uid,
      isSelected: currentCase.isSelected
    });
    listeners.forEach(fn => fn(currentCase, true));
  }

  function loadPublicSubmission(sub) {
    if (!sub || !sub.payload) return false;
    const base = createEmptyCase();
    currentCase = Object.assign(base, sub.payload);
    currentCase.suchanaMeta = Object.assign(base.suchanaMeta, sub.payload.suchanaMeta || {});
    currentCase.tipot = Object.assign(base.tipot, sub.payload.tipot || {});
    currentCase._pendingSubmissionId = sub.subId;
    currentCase.isSelected = true;
    NepaliUtils.FloatingTipot.saveSessionCase(currentCase);
    refreshAll();
    return true;
  }

  async function deleteCaseByUniqueId(uid, officeCodeOpt) {
    const norm = NepaliUtils.toEngStr(uid).trim();
    const list = listSavedCases();
    const idx = list.findIndex(x => x.unique_id === norm && (!officeCodeOpt || x.officeCode === officeCodeOpt));
    if (idx < 0) return false;
    const target = list[idx];

if (isInternalCloudStaff()) {
      await DualCloudSync.deleteNamsariRecord(target);
    } else {
      const trash = JSON.parse(localStorage.getItem('namsari_local_trash_v1') || '[]');
      trash.unshift({ ...target, _deleted: true, deletedAt: new Date().toLocaleString(), deletedBy: 'offline' });
      localStorage.setItem('namsari_local_trash_v1', JSON.stringify(trash));
    }

    list.splice(idx, 1);
    localStorage.setItem(getCasesKey(), JSON.stringify(list));

    if (getUniqueInfo().uid === norm) {
      currentCase = createEmptyCase();
      NepaliUtils.FloatingTipot.clearSessionCase();
    }
    refreshAll();
    return true;
  }

  async function recoverCaseFromTrash(rec) {
    if (!rec) return false;
    if (isInternalCloudStaff()) {
      await DualCloudSync.recoverNamsariRecord(rec.recordId);
    } else {
      const trash = JSON.parse(localStorage.getItem('namsari_local_trash_v1') || '[]')
        .filter(x => x.unique_id !== rec.unique_id);
      localStorage.setItem('namsari_local_trash_v1', JSON.stringify(trash));
    }
    const list = listSavedCases();
    const clean = { ...rec, _deleted: false };
    const idx = list.findIndex(x => x.unique_id === clean.unique_id && x.officeCode === clean.officeCode);
    if (idx >= 0) list[idx] = clean; else list.unshift(clean);
    localStorage.setItem(getCasesKey(), JSON.stringify(list));
    refreshAll();
    return true;
  }


  global.CaseStore = {
    get: () => currentCase,
    getOfficeSettings,
    getDefaultOffices,
    getOffices,
    saveOffices,
    getLandRevenueMaster: () => landRevenueMaster,
    subscribe: fn => listeners.add(fn),
    notifyChange,
    calcRowMinVal,
    computeFinancials,
    updateRoadDatalist,
    lookupValuationRate,
    syncRecsFromLands,
    getUniqueInfo,
    listSavedCases,
    saveCurrentCase,
    loadCaseByUniqueId,
    startNewCase,
    ensureMisilOnPrint,
    getKeepLetterhead, 
    setKeepLetterhead,
    getCurrentOfficeCode, getCurrentFiscalAaba, getNextMisilInfo, setAdminStartingMisil, commitMisilNumber,calcRowKayamThaili,
    refreshAll, loadPublicSubmission, deleteCaseByUniqueId, recoverCaseFromTrash, calcHouseEntryValue, matchAddressToRecommendation, findCurrentMapping, findLocalInfo, matchClassification, recomputeDerived,
    resetActiveToBlank,
    getValuationDb: () => valuationDb,


    restoreFromSession: () => {
      const saved = NepaliUtils.FloatingTipot.loadSessionCase();
      if (saved) {
        const base = createEmptyCase();
        currentCase = Object.assign(base, saved);
        currentCase.suchanaMeta = Object.assign(base.suchanaMeta, saved.suchanaMeta || {});
        currentCase.tipot = Object.assign(base.tipot, saved.tipot || {});
      }
      notifyChange();
    },
    initMasterData
  };
})(window);
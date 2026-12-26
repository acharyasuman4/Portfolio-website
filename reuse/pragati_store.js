// File: reuse/pragati_store.js
(function (global) {
  const LS_PRAGATI_KEY = 'bhumi_pragati_21_reports_v1';
  const NEP_MONTHS = ["वैशाख", "जेठ", "असार", "साउन", "भदौ", "असोज", "कार्तिक", "मङ्सिर", "पुस", "माघ", "फागुन", "चैत"];
  const FISCAL_MONTHS = [4, 5, 6, 7, 8, 9, 10, 11, 12, 1, 2, 3]; // श्रावण..असार

  function createEmptyReport(officeCode, aaba, year, month) {
    return {
      officeCode,
      aaba,
      year: Number(year),
      month: Number(month),
      s1: { gov:{k:'',b:'',r:'',s:''}, pub:{k:'',b:'',r:'',s:''}, body:{k:'',b:'',r:'',s:''}, lease:{k:'',b:'',r:'',s:''}, rem:'' },
      s2: { khet:{a:'',d:'',s:'',c:''}, pakho:{a:'',d:'',s:'',c:''}, fifth:'', other:'', rem:'' },
      s3: { raj:{k:'',r:'',b:'',s:''}, niji:{k:'',r:'',b:'',s:''}, anya:{k:'',rb:''}, rem:'' },
      s4: { ownerPrev:0, ownerAdd:0, ownerDel:0, kittaPrev:0, kittaAdd:0, kittaDel:0, rem:'LRIMS' },
      s5: { asarEnd:0, curBind:0, remBind:0, repair:0, rem:'' },
      s6: { reg:0, form:0, nyayik:0, rokka:0, sewa:0, vividh:0, labh:0, anya:0, rem:'', manualOverride:false },
      s7: { mahila:{g:0,s:0}, dalit:{g:0,s:0}, sahid:{g:0,s:0}, apanga:{g:0,s:0}, anya:{g:0,s:0}, rem:'' },
      s8: { mahila:{g:0,s:0}, dalit:{g:0,s:0}, sahid:{g:0,s:0}, apanga:{g:0,s:0}, anya:{g:0,s:0}, rem:'' },
      s9: { months: Array(12).fill(0), rem:'' },
      s10: {
        likhat:0, namsari:0, sansodhan:0, halsabik:0, rokka:0, fukuwa:0, apartment:0,
        jaggadarta:0, dakhil:0, mohikayam:0, mohinamsari:0, mohikatta:0, bandfad:0,
        pratilipi:0, guthilikhat:0, guthinamsari:0, guthidakhil:0, guthisampada:0,
        gairghar:0, srestaeki:0, aayojana:0
      },
      s11: {
        chhut:{prev:0,cur:0,disp:0}, namsari:{prev:0,cur:0,disp:0},
        sansodhan:{prev:0,cur:0,disp:0}, dakha:{prev:0,cur:0,disp:0},
        haksafi:{prev:0,cur:0,disp:0}, rem:''
      },
      s12: { months: Array(12).fill(0), rem:'' },
      s13: { regFee:0, province:0, local:0, malpot:0, remaining:0 },
      s14: {
        kayam:{prev:0,disp:0}, namsari:{prev:0,disp:0}, bedakhali:{prev:0,disp:0},
        sansodhan:{prev:0,disp:0}, teromero:{prev:0,disp:0}, praman:{prev:0,disp:0},
        nishkasan:{prev:0,disp:0}, bigo:{prev:0,disp:0}, hadbandi:{prev:0,disp:0},
        anya:{prev:0,disp:0}, rem:''
      },
      s15: {
        bandfad:{prev:0,disp:0}, bhageko:{prev:0,disp:0}, ekasangol:{prev:0,disp:0},
        hakdar:{prev:0,disp:0}, milapatra:{prev:0,disp:0}, faisala:{prev:0,disp:0},
        chhabbiska:{prev:0,disp:0}, nishkasan:{prev:0,disp:0}, jotna:{prev:0,disp:0},
        anya:{prev:0,disp:0}, rem:''
      },
      s16: { chhPrev:0, chhCur:0, jafPrev:0, jafCur:0, bikriPrev:0, bikriCur:0, rem:'' },
      s17: { rajaswo:0, niyamit:0, praman:0, asul:0, peshki:0 },
      s18: [{ lessee:'', date:'', duration:'', purpose:'', dist:'', localWard:'', sheetNo:'', kittaNo:'', area:'' }],
      s19: [{ user:'', date:'', duration:'', purpose:'', dist:'', localWard:'', sheetNo:'', kittaNo:'', area:'' }],
      s20: [{ desc:'', area:'', rem:'' }],
      s21: { inspected:'भएको', date:'' },
      manualLocks: {}
    };
  }

  function getAllMap() {
    try { return JSON.parse(localStorage.getItem(LS_PRAGATI_KEY) || '{}'); } catch { return {}; }
  }

  function docKey(officeCode, aaba, month) {
    return `${officeCode}__${aaba}_${month}`;
  }

  function getPrevFiscalYearMonth(year, month) {
    const idx = FISCAL_MONTHS.indexOf(Number(month));
    if (idx <= 0) return null; // श्रावणमा पुरानो आ.व. को असारबाट Carry-Forward नहुने
    const prevM = FISCAL_MONTHS[idx - 1];
    const prevY = (prevM === 12 && Number(month) === 1) ? Number(year) - 1 : Number(year);
    return { year: prevY, month: prevM, aaba: NepaliUtils.computeAaba(`${prevY}।${String(prevM).padStart(2,'0')}।15`) };
  }

const _s = v => String(v ?? '').trim();
  const hasS1 = r => !!r?.s1 && ['gov','pub','body','lease'].some(k => Object.values(r.s1[k]||{}).some(v => _s(v) !== ''));
  const hasS2 = r => !!r?.s2 && (Object.values(r.s2.khet||{}).some(v=>_s(v)!=='') || Object.values(r.s2.pakho||{}).some(v=>_s(v)!=='') || _s(r.s2.fifth)!=='' || _s(r.s2.other)!=='');
  const hasS3 = r => !!r?.s3 && (Object.values(r.s3.raj||{}).some(v=>_s(v)!=='') || Object.values(r.s3.niji||{}).some(v=>_s(v)!=='') || _s(r.s3.anya?.k)!=='');
  const hasS4 = r => !!(Number(r?.s4?.ownerPrev||0) || Number(r?.s4?.ownerAdd||0) || Number(r?.s4?.ownerDel||0) || Number(r?.s4?.kittaPrev||0) || Number(r?.s4?.kittaAdd||0));
  const hasS5 = r => !!(Number(r?.s5?.asarEnd||0) || Number(r?.s5?.curBind||0) || Number(r?.s5?.remBind||0) || Number(r?.s5?.repair||0));
  const hasS16 = r => !!(Number(r?.s16?.chhPrev||0) || Number(r?.s16?.chhCur||0) || Number(r?.s16?.jafPrev||0) || Number(r?.s16?.bikriPrev||0));
  const hasS17 = r => !!(Number(r?.s17?.rajaswo||0) || Number(r?.s17?.niyamit||0) || Number(r?.s17?.praman||0) || Number(r?.s17?.asul||0) || Number(r?.s17?.peshki||0));
  const hasS18 = r => Array.isArray(r?.s18) && r.s18.some(x => _s(x.lessee) || _s(x.kittaNo) || _s(x.area));
  const hasS19 = r => Array.isArray(r?.s19) && r.s19.some(x => _s(x.user) || _s(x.kittaNo) || _s(x.area));
  const hasS20 = r => Array.isArray(r?.s20) && r.s20.some(x => _s(x.desc) || _s(x.area));
  const hasS11 = r => !!r?.s11 && ['chhut','namsari','sansodhan','dakha','haksafi'].some(k => Number(r.s11[k]?.prev||0) || Number(r.s11[k]?.cur||0) || Number(r.s11[k]?.disp||0));
  const hasS14 = r => !!r?.s14 && Object.keys(r.s14).some(k => k !== 'rem' && (Number(r.s14[k]?.prev||0) || Number(r.s14[k]?.disp||0)));
  const hasS15 = r => !!r?.s15 && Object.keys(r.s15).some(k => k !== 'rem' && (Number(r.s15[k]?.prev||0) || Number(r.s15[k]?.disp||0)));

  function buildPrevChain(map, officeCode, year, month) {
    const chain = [];
    let y = Number(year), m = Number(month), crossedFY = false;
    for (let step = 0; step < 12; step++) {
      const pYM = getPrevFiscalYearMonth(y, m);
      if (!pYM) break;
      if (pYM.isNewFiscalYear) crossedFY = true;
      const found = map[docKey(officeCode, pYM.aaba, pYM.month)];
      if (found) chain.push({ prev: found, isNewFiscalYear: crossedFY });
      y = pYM.year; m = pYM.month;
    }
    return chain;
  }

  function applyCarryForward(rep, prev, isNewFiscalYear = false, onlyMissing = false) {
    if (!prev) return rep;
    const cp = x => JSON.parse(JSON.stringify(x));

    // १, २, ३, ४, ५, १६, १७, १८, १९, २० (आ.व. चेञ्ज हुँदा पनि सर्ने)
    if (!onlyMissing || !hasS1(rep)) { if (hasS1(prev)) rep.s1 = cp(prev.s1); }
    if (!onlyMissing || !hasS2(rep)) { if (hasS2(prev)) rep.s2 = cp(prev.s2); }
    if (!onlyMissing || !hasS3(rep)) { if (hasS3(prev)) rep.s3 = cp(prev.s3); }
    if (!onlyMissing || !hasS4(rep)) {
      if (hasS4(prev)) {
        rep.s4.ownerPrev = Number(prev.s4?.ownerPrev||0) + Number(prev.s4?.ownerAdd||0) - Number(prev.s4?.ownerDel||0);
        rep.s4.kittaPrev = Number(prev.s4?.kittaPrev||0) + Number(prev.s4?.kittaAdd||0) - Number(prev.s4?.kittaDel||0);
        rep.s4.rem = prev.s4?.rem || rep.s4.rem;
      }
    }
    if (!onlyMissing || !hasS5(rep)) {
      if (hasS5(prev)) {
        rep.s5 = cp(prev.s5);
        rep.s5.asarEnd = Number(prev.s5?.asarEnd||0) + Number(prev.s5?.curBind||0);
        rep.s5.curBind = 0;
      }
    }
    if (!onlyMissing || !hasS16(rep)) {
      if (hasS16(prev)) {
        rep.s16.chhPrev = Number(prev.s16?.chhPrev||0) + Number(prev.s16?.chhCur||0);
        rep.s16.jafPrev = Number(prev.s16?.jafPrev||0) + Number(prev.s16?.jafCur||0);
        rep.s16.bikriPrev = Number(prev.s16?.bikriPrev||0) + Number(prev.s16?.bikriCur||0);
        rep.s16.rem = prev.s16?.rem || rep.s16.rem;
      }
    }
    if (!onlyMissing || !hasS17(rep)) { if (hasS17(prev)) rep.s17 = cp(prev.s17); }
    if (!onlyMissing || !hasS18(rep)) { if (hasS18(prev)) rep.s18 = cp(prev.s18); }
    if (!onlyMissing || !hasS19(rep)) { if (hasS19(prev)) rep.s19 = cp(prev.s19); }
    if (!onlyMissing || !hasS20(rep)) { if (hasS20(prev)) rep.s20 = cp(prev.s20); }

    // ९, ११, १२, १४, १५, २१ (सोही आ.व. भित्र मात्र सर्ने)
    if (!isNewFiscalYear) {
      if (!onlyMissing || !hasS11(rep)) {
        if (hasS11(prev)) {
          ['chhut','namsari','sansodhan','dakha','haksafi'].forEach(mk => {
            const pm = prev.s11?.[mk] || {};
            rep.s11[mk].prev = Math.max(0, Number(pm.prev||0) + Number(pm.cur||0) - Number(pm.disp||0));
          });
          rep.s11.rem = prev.s11?.rem || rep.s11.rem;
        }
      }
      if (!onlyMissing || !hasS14(rep)) {
        if (hasS14(prev)) {
          Object.keys(rep.s14).forEach(mk => {
            if (mk === 'rem') return;
            const pm = prev.s14?.[mk] || {};
            rep.s14[mk].prev = Math.max(0, Number(pm.prev||0) - Number(pm.disp||0));
          });
          rep.s14.rem = prev.s14?.rem || rep.s14.rem;
        }
      }
      if (!onlyMissing || !hasS15(rep)) {
        if (hasS15(prev)) {
          Object.keys(rep.s15).forEach(mk => {
            if (mk === 'rem') return;
            const pm = prev.s15?.[mk] || {};
            rep.s15[mk].prev = Math.max(0, Number(pm.prev||0) - Number(pm.disp||0));
          });
          rep.s15.rem = prev.s15?.rem || rep.s15.rem;
        }
      }
      if (!onlyMissing || !_s(rep.s21?.date)) { if (_s(prev.s21?.date)) rep.s21 = cp(prev.s21); }
      if (Array.isArray(prev.s9?.months)) {
        rep.s9.months = rep.s9.months.map((v, i) => Number(v || 0) > 0 ? v : Number(prev.s9.months[i] || 0));
      }
      if (Array.isArray(prev.s12?.months)) {
        rep.s12.months = rep.s12.months.map((v, i) => Number(v || 0) > 0 ? v : Number(prev.s12.months[i] || 0));
      }
    }
    return rep;
  }

  function getOrBuildReport(officeCode, aaba, year, month) {
    const map = getAllMap();
    const k = docKey(officeCode, aaba, month);
    const base = createEmptyReport(officeCode, aaba, year, month);
    const rep = map[k] ? { ...base, ...map[k] } : base;

    const chain = buildPrevChain(map, officeCode, year, month);
    for (const item of chain) {
      applyCarryForward(rep, item.prev, item.isNewFiscalYear, true);
    }
    return rep;
  }

function autoSyncFromPortals(rep, force = false) {
    if (typeof RajaswoBridge === 'undefined') return rep;
    const locks = force ? {} : (rep.manualLocks || {});
    if (force) rep.s6.manualOverride = false;

    const records = RajaswoBridge.listRecords(rep.officeCode);
    const parseD = bs => {
      const p = NepaliUtils.toEngStr(bs || '').split(/[।/.\-]/).filter(Boolean).map(Number);
      return p.length >= 2 ? { y: p[0], m: p[1], aaba: NepaliUtils.computeAaba(bs) } : null;
    };

    let reg = 0, nyayik = 0, rokka = 0, sewa = 0, labh = 0, anya = 0;
    const cnts = {
      likhat: 0, namsari: 0, sansodhan: 0, halsabik: 0, rokka: 0, fukuwa: 0,
      jaggadarta: 0, dakhil: 0, mohikayam: 0, mohinamsari: 0, mohikatta: 0,
      bandfad: 0, pratilipi: 0, srestaeki: 0,
      guthilikhat: 0, guthinamsari: 0, guthidakhil: 0, dakhaAll: 0,

    };
    const muddaFallback = { chhut: 0, namsari: 0, sansodhan: 0, dakha: 0 };
    const monthLabh = Array(12).fill(0), monthTotal = Array(12).fill(0);

    records.forEach(r => {
      const tp = (r.topic || '').trim();
      const fn = (r.fantName || '').trim();
      const isGuthi = fn.includes('गुठी') || tp.includes('गुठी');
      const isMuddaFant = fn.includes('मुद्दा') || fn.includes('नामसारी');
      let countedThisRec = false;

      (r.lines || []).forEach(ln => {
        const dp = parseD(ln.reportDateBS || ln.dateBS || r.dateBS);
        if (!dp || dp.aaba !== rep.aaba) return;
        const fIdx = FISCAL_MONTHS.indexOf(dp.m);
        if (fIdx < 0) return;

        let lnTot = 0, lnLabh = 0;
        Object.entries(ln.amountsByHead || {}).forEach(([hid, amt]) => {
          const n = Number(amt || 0);
          if (n <= 0) return;
          lnTot += n;
          if (hid === 'labh') lnLabh += n;
        });
        monthTotal[fIdx] += lnTot;
        monthLabh[fIdx] += lnLabh;

        if (dp.y === Number(rep.year) && dp.m === Number(rep.month)) {
          Object.entries(ln.amountsByHead || {}).forEach(([hid, amt]) => {
            const n = Number(amt || 0);
            if (n <= 0) return;
            if (hid === 'labh') labh += n;
            else if (hid === 'adalati') nyayik += n;
            else if (hid === 'late' || hid === 'dor' || hid === 'other') anya += n;
            else if (hid === 'reg' || tp === 'रजिष्ट्रेशन') reg += n;
            else if (hid === 'rokka' || tp === 'रोक्का' || tp === 'दृ.ब.') rokka += n;
            else sewa += n;
          });
          if (!countedThisRec) {
            const dc = (r.docCount !== undefined && r.docCount !== null) ? Number(r.docCount) : 1;
            if (tp === 'रजिष्ट्रेशन' || tp === 'दृ.ब.') {
              if (isGuthi) cnts.guthilikhat += dc; else cnts.likhat += dc;
            }
            else if (tp === 'नामसारी') {
              if (isGuthi) cnts.guthinamsari += dc; else cnts.namsari += dc;
              if (isMuddaFant) muddaFallback.namsari += dc;
            }
            else if (tp === 'संशोधन') { cnts.sansodhan += dc; if (isMuddaFant) muddaFallback.sansodhan += dc; }
            else if (tp.includes('हालसाबिक') || tp.includes('हाल साविक')) cnts.halsabik += dc;
            else if (tp === 'रोक्का') cnts.rokka += dc;
            else if (tp === 'रोक्का / फुकुवा' || tp === 'फुकुवा') cnts.fukuwa += dc;
            else if (tp === 'जग्गा दर्ता') { cnts.jaggadarta += dc; if (isMuddaFant) muddaFallback.chhut += dc; }
            else if (tp.includes('दाखिला') || tp.includes('दाखिल')) {
              if (isGuthi) cnts.guthidakhil += dc; else cnts.dakhil += dc;
              if (isMuddaFant) muddaFallback.dakha += dc;
              muddaFallback.dakhaAll += dc;

            }
            else if (tp.includes('मोही') && tp.includes('कायम')) cnts.mohikayam += dc;
            else if (tp.includes('मोही') && tp.includes('नामसारी')) cnts.mohinamsari += dc;
            else if (tp.includes('मोही') && tp.includes('कट्टा')) cnts.mohikatta += dc;
            else if (tp.includes('बाँडफाँड')) cnts.bandfad += dc;
            else if (tp.includes('पुर्जा') || tp.includes('प्रतिलिपि') || tp.includes('प्रतिलिपी') || tp.includes('श्रेस्ता उतार')) cnts.pratilipi += dc;
            else if (tp.includes('एकिकरण') || tp.includes('एकीकरण')) cnts.srestaeki += dc;
            countedThisRec = true;
          }
        }
      });
    });

    // सिट ६ (राजश्व असुली) र सिट १३ (रजिष्ट्रेशन दस्तुर)
    if (!rep.s6.manualOverride && !locks.s6) {
      if (reg + nyayik + rokka + sewa + labh + anya > 0 || force) {
        rep.s6.reg = reg; rep.s6.nyayik = nyayik; rep.s6.rokka = rokka;
        rep.s6.sewa = sewa; rep.s6.labh = labh; rep.s6.anya = anya;
      }
    }
    if (!locks.s13 && rep.s6.reg > 0 && Number(rep.s13.regFee || 0) === 0) {
      rep.s13.regFee = rep.s6.reg;
    }

    // सिट ९ र सिट १२ (पहिले .xlsm बाट आएको महिना सुरक्षित राख्दै नयाँ महिनाको थप्ने)
    for (let i = 0; i < 12; i++) {
      if (!locks.s9 && (monthLabh[i] > 0 || (force && i === FISCAL_MONTHS.indexOf(Number(rep.month))))) {
        rep.s9.months[i] = monthLabh[i];
      }
      if (!locks.s12 && (monthTotal[i] > 0 || (force && i === FISCAL_MONTHS.indexOf(Number(rep.month))))) {
        rep.s12.months[i] = monthTotal[i];
      }
    }

    // सिट १० (कारोबार संख्या)
    if (!locks.s10) {
      Object.keys(cnts).forEach(k => {
        if (cnts[k] > 0 || force) rep.s10[k] = cnts[k];
      });
    }

    // सिट ११ (नामसारी पोर्टल + मुद्दा फाँट फलब्याक)
if (!locks.s11) {
      let namParedo = 0, namFarchaut = 0;
      try {
        const nList = JSON.parse(localStorage.getItem('namsari_saved_cases_v1') || '[]');
        nList.forEach(c => {
          if (c._deleted || (c.officeCode && c.officeCode !== rep.officeCode)) return;
          const dd = parseD(c.darta_date || c.payload?.meta?.darta_date);
          if (dd && dd.y === Number(rep.year) && dd.m === Number(rep.month)) namParedo++;
          const md = parseD(c.payload?.meta?.misil_date);
          if ((c.misil_no || c.payload?.meta?.misil_no) && md && md.y === Number(rep.year) && md.m === Number(rep.month)) namFarchaut++;
        });
      } catch {}
      if (namParedo > 0) rep.s11.namsari.cur = namParedo;
      else if (muddaFallback.namsari > 0 && !rep.s11.namsari.cur) {
        rep.s11.namsari.cur = muddaFallback.namsari;
        rep.s11.namsari.disp = muddaFallback.namsari;
      }
      if (namFarchaut > 0) rep.s11.namsari.disp = namFarchaut;

      if (muddaFallback.sansodhan > 0) {
        rep.s11.sansodhan.disp = muddaFallback.sansodhan;
        if (!rep.s11.sansodhan.cur) rep.s11.sansodhan.cur = muddaFallback.sansodhan;
      }
      const dakhaVal = muddaFallback.dakha > 0 ? muddaFallback.dakha : muddaFallback.dakhaAll;
      if (dakhaVal > 0) {
        rep.s11.dakha.disp = dakhaVal;
        if (!rep.s11.dakha.cur) rep.s11.dakha.cur = dakhaVal;
      }
    }

    return rep;
  }

  // .xlsx र .xlsm दुवैबाट Dynamic Header पत्ता लगाई २१-सिट Import गर्ने
  function parse21SheetWorkbook(wb, officeCode, aaba, year, month) {
    const rep = createEmptyReport(officeCode, aaba, year, month);
    const str = v => String(v ?? '').trim();
    const num = v => {
      if (typeof v === 'number') return isNaN(v) ? 0 : v;
      const s = str(v).replace(/,/g, '');
      if (!s || s === '-' || s === '—') return 0;
      const eng = NepaliUtils.toEngStr(s).replace(/[^0-9.\-]/g, '');
      const n = parseFloat(eng);
      return isNaN(n) ? 0 : n;
    };

    const getSheetRows = (numIdx) => {
      const target = `Sheet${numIdx}`;
      let sName = wb.SheetNames.find(n => n.trim().toLowerCase() === target.toLowerCase());
      if (!sName) sName = wb.SheetNames.find(n => new RegExp(`(^|\\D)${numIdx}(\\D|$)`).test(n.trim()));
      if (!sName && wb.SheetNames[numIdx - 1]) sName = wb.SheetNames[numIdx - 1];
      if (!sName || !wb.Sheets[sName]) return [];
      return XLSX.utils.sheet_to_json(wb.Sheets[sName], { header: 1, defval: '' });
    };

    const HEADER_TOKENS = [
      'कार्यालयको नाम', 'कित्ता संख्या', 'वर्ग मिटर', 'अब्बल', 'दोयम', 'राजगुठी',
      'गत महिना', 'गत महिनो', 'यस महिना', 'वाइन्डिङ', 'रजिष्ट्रेशन दस्तुर', 'उल्लेखित शिर्षक',
      'ग्रामिण', 'शहरी', 'श्रावण', 'लिखत पारित', 'परेको', 'फर्छ्यौट', 'छानविनबाट',
      'राजश्व सम्बन्धि', 'निरिक्षण भएको', 'जिल्ला', 'सिट नं.', 'जग्गाको क्षेत्रफल'
    ];
    const isHdr = (rw) => {
      if (!rw || !rw.some(c => str(c) !== '')) return true;
      const joined = rw.map(str).join(' ');
      return HEADER_TOKENS.some(tk => joined.includes(tk));
    };
    const findLastHdrIdx = (rows) => {
      let last = -1;
      for (let i = 0; i < Math.min(rows.length, 12); i++) {
        if (isHdr(rows[i]) && (rows[i] || []).some(c => str(c) !== '')) last = i;
      }
      return last;
    };
    const pickDataRow = (rows, fallbackIdx) => {
      const lastHdr = findLastHdrIdx(rows);
      if (lastHdr >= 0) {
        for (let i = lastHdr + 1; i < rows.length; i++) {
          if (rows[i] && rows[i].some(c => str(c) !== '') && !isHdr(rows[i])) return rows[i];
        }
      }
      return rows[fallbackIdx] || [];
    };

    const s1 = pickDataRow(getSheetRows(1), 7);
    rep.s1 = {
      gov: { k: str(s1[1]), b: str(s1[2]), r: str(s1[3]), s: str(s1[4]) },
      pub: { k: str(s1[5]), b: str(s1[6]), r: str(s1[7]), s: str(s1[8]) },
      body: { k: str(s1[9]), b: str(s1[10]), r: str(s1[11]), s: str(s1[12]) },
      lease: { k: str(s1[13]), b: str(s1[14]), r: str(s1[15]), s: str(s1[16]) },
      rem: str(s1[17])
    };

    const s2 = pickDataRow(getSheetRows(2), 5);
    rep.s2 = {
      khet: { a: str(s2[1]), d: str(s2[2]), s: str(s2[3]), c: str(s2[4]) },
      pakho: { a: str(s2[5]), d: str(s2[6]), s: str(s2[7]), c: str(s2[8]) },
      fifth: str(s2[9]), other: str(s2[10]), rem: str(s2[11])
    };

    const s3 = pickDataRow(getSheetRows(3), 5);
    rep.s3 = {
      raj: { k: str(s3[1]), r: str(s3[2]), b: str(s3[3]), s: str(s3[4]) },
      niji: { k: str(s3[5]), r: str(s3[6]), b: str(s3[7]), s: str(s3[8]) },
      anya: { k: str(s3[9]), rb: str(s3[10]) }, rem: str(s3[11])
    };

    const s4 = pickDataRow(getSheetRows(4), 5);
    let oPrev = num(s4[1]), oAdd = num(s4[2]), oDel = num(s4[4]);
    let kPrev = num(s4[6]), kAdd = num(s4[7]), kDel = num(s4[9]);
    if (oPrev === 0 && oAdd === 0 && oDel === 0 && num(s4[5]) > 0) oPrev = num(s4[5]);
    if (kPrev === 0 && kAdd === 0 && kDel === 0 && num(s4[10]) > 0) kPrev = num(s4[10]);
    rep.s4 = { ownerPrev: oPrev, ownerAdd: oAdd, ownerDel: oDel, kittaPrev: kPrev, kittaAdd: kAdd, kittaDel: kDel, rem: str(s4[11]) || 'LRIMS' };

    const s5 = pickDataRow(getSheetRows(5), 6);
    rep.s5 = { asarEnd: num(s5[1]), curBind: num(s5[2]), remBind: num(s5[3]), repair: num(s5[5]), rem: str(s5[6]) };

    const s6 = pickDataRow(getSheetRows(6), 5);
    rep.s6 = { reg: num(s6[1]), form: num(s6[2]), nyayik: num(s6[3]), rokka: num(s6[4]), sewa: num(s6[5]), vividh: num(s6[6]), labh: num(s6[7]), anya: num(s6[8]), rem: str(s6[10]), manualOverride: true };

    const s7 = pickDataRow(getSheetRows(7), 5);
    rep.s7 = { mahila:{g:num(s7[1]),s:num(s7[2])}, dalit:{g:num(s7[4]),s:num(s7[5])}, sahid:{g:num(s7[7]),s:num(s7[8])}, apanga:{g:num(s7[10]),s:num(s7[11])}, anya:{g:num(s7[13]),s:num(s7[14])}, rem: str(s7[19]) };

    const s8 = pickDataRow(getSheetRows(8), 5);
    rep.s8 = { mahila:{g:num(s8[1]),s:num(s8[2])}, dalit:{g:num(s8[4]),s:num(s8[5])}, sahid:{g:num(s8[7]),s:num(s8[8])}, apanga:{g:num(s8[10]),s:num(s8[11])}, anya:{g:num(s8[13]),s:num(s8[14])}, rem: str(s8[19]) };

    const s9 = pickDataRow(getSheetRows(9), 5);
    rep.s9 = { months: Array.from({ length: 12 }, (_, i) => num(s9[i + 1])), rem: str(s9[14]) };

    const s10 = pickDataRow(getSheetRows(10), 3);
    const k10 = ['likhat','namsari','sansodhan','halsabik','rokka','fukuwa','apartment','jaggadarta','dakhil','mohikayam','mohinamsari','mohikatta','bandfad','pratilipi','guthilikhat','guthinamsari','guthidakhil','guthisampada','gairghar','srestaeki','aayojana'];
    k10.forEach((k, idx) => { rep.s10[k] = num(s10[idx + 1]); });

    const s11Rows = getSheetRows(11);
    const s11 = pickDataRow(s11Rows, 5);
    const is28Col = s11.length >= 28 || s11Rows.some(rw => str(rw[22]).includes('हकसाफी'));
    rep.s11 = {
      chhut:{prev:num(s11[1]),cur:num(s11[2]),disp:num(s11[4])},
      namsari:{prev:num(s11[6]),cur:num(s11[7]),disp:num(s11[9])},
      sansodhan:{prev:num(s11[11]),cur:num(s11[12]),disp:num(s11[14])},
      dakha:{prev:num(s11[16]),cur:num(s11[17]),disp:num(s11[19])},
      haksafi: is28Col
        ? {prev:num(s11[21]),cur:num(s11[23]),disp:num(s11[25])}
        : {prev:num(s11[21]),cur:num(s11[22]),disp:num(s11[24])},
      rem: str(s11[is28Col ? 27 : 26])
    };

    const s12 = pickDataRow(getSheetRows(12), 5);
    rep.s12 = { months: Array.from({ length: 12 }, (_, i) => num(s12[i + 1])), rem: str(s12[14]) };

    const s13 = pickDataRow(getSheetRows(13), 3);
    rep.s13 = { regFee: num(s13[1]), province: num(s13[2]), local: num(s13[3]), malpot: num(s13[4]), remaining: num(s13[5]) };

    const s14 = pickDataRow(getSheetRows(14), 4);
    const k14 = ['kayam','namsari','bedakhali','sansodhan','teromero','praman','nishkasan','bigo','hadbandi','anya'];
    k14.forEach((k, idx) => { rep.s14[k] = { prev: num(s14[1 + idx * 3]), disp: num(s14[2 + idx * 3]) }; });
    rep.s14.rem = str(s14[34]);

    const s15 = pickDataRow(getSheetRows(15), 4);
    const k15 = ['bandfad','bhageko','ekasangol','hakdar','milapatra','faisala','chhabbiska','nishkasan','jotna','anya'];
    k15.forEach((k, idx) => { rep.s15[k] = { prev: num(s15[1 + idx * 3]), disp: num(s15[2 + idx * 3]) }; });
    rep.s15.rem = str(s15[34]);

    const s16 = pickDataRow(getSheetRows(16), 4);
    rep.s16 = { chhPrev:num(s16[1]), chhCur:num(s16[2]), jafPrev:num(s16[4]), jafCur:num(s16[5]), bikriPrev:num(s16[8]), bikriCur:num(s16[9]), rem:str(s16[12]) };

    const s17 = pickDataRow(getSheetRows(17), 3);
    rep.s17 = { rajaswo:num(s17[1]), niyamit:num(s17[2]), praman:num(s17[3]), asul:num(s17[4]), peshki:num(s17[5]) };

    const s18a = getSheetRows(18);
    const s18Start = Math.max(4, findLastHdrIdx(s18a) + 1);
    rep.s18 = [];
    for (let i = s18Start; i < s18a.length; i++) {
      const rw = s18a[i]; if (!rw || str(rw[1]).includes('कुल') || str(rw[0]).includes('कुल')) break;
      if (str(rw[1]) || str(rw[7]) || str(rw[8])) {
        rep.s18.push({ lessee:str(rw[1]), date:str(rw[2]), duration:str(rw[3]), purpose:str(rw[4]), dist:str(rw[5]), localWard:str(rw[6]), sheetNo:str(rw[7]), kittaNo:str(rw[8]), area:str(rw[9]) });
      }
    }
    if (!rep.s18.length) rep.s18.push({ lessee:'', date:'', duration:'', purpose:'', dist:'', localWard:'', sheetNo:'', kittaNo:'', area:'' });

    const s19a = getSheetRows(19);
    const s19Start = Math.max(4, findLastHdrIdx(s19a) + 1);
    rep.s19 = [];
    for (let i = s19Start; i < s19a.length; i++) {
      const rw = s19a[i]; if (!rw || str(rw[0]).includes('कुल') || str(rw[1]).includes('कुल')) break;
      if (str(rw[2]) || str(rw[8]) || str(rw[9])) {
        rep.s19.push({ user:str(rw[2]), date:str(rw[3]), duration:str(rw[4]), purpose:str(rw[5]), dist:str(rw[6]), localWard:str(rw[7]), sheetNo:str(rw[8]), kittaNo:str(rw[9]), area:str(rw[10]) });
      }
    }
    if (!rep.s19.length) rep.s19.push({ user:'', date:'', duration:'', purpose:'', dist:'', localWard:'', sheetNo:'', kittaNo:'', area:'' });

    const s20a = getSheetRows(20);
    const s20Start = Math.max(3, findLastHdrIdx(s20a) + 1);
    rep.s20 = [];
    for (let i = s20Start; i < s20a.length; i++) {
      const rw = s20a[i]; if (!rw || str(rw[0]).includes('कुल')) break;
      if (str(rw[2]) || str(rw[3])) {
        rep.s20.push({ desc:str(rw[2]), area:str(rw[3]), rem:str(rw[4]) });
      }
    }
    if (!rep.s20.length) rep.s20.push({ desc:'', area:'', rem:'' });

    const s21 = pickDataRow(getSheetRows(21), 3);
    rep.s21 = { inspected: str(s21[1]) || 'भएको', date: str(s21[2]) };

    rep.manualLocks = { s6: true, s9: true, s10: true, s11: true, s12: true };
    rep._importedAt = new Date().toISOString();
    return rep;
  }

  async function saveReport(rep) {
    const k = docKey(rep.officeCode, rep.aaba, rep.month);
    const payload = { ...rep, docId: k, updatedAtMs: Date.now() };
    const map = getAllMap();
    map[k] = payload;
    localStorage.setItem(LS_PRAGATI_KEY, JSON.stringify(map));

    if (global.DualCloudSync && DualCloudSync.getCurrentUser() && DualCloudSync.getTippaniDb()) {
      await DualCloudSync.getTippaniDb().collection('pragati_reports').doc(k).set(payload, { merge: true });
    }
    return payload;
  }

  async function deleteReport(officeCode, aaba, year, month) {
    const k = docKey(officeCode, aaba, month);
    const map = getAllMap();
    delete map[k];
    localStorage.setItem(LS_PRAGATI_KEY, JSON.stringify(map));
    if (global.DualCloudSync && DualCloudSync.getCurrentUser() && DualCloudSync.getTippaniDb()) {
      await DualCloudSync.getTippaniDb().collection('pragati_reports').doc(k).delete().catch(() => {});
    }
    return true;
  }

  async function syncFromCloud(officeCode, aaba, year, month) {
    if (!global.DualCloudSync || !DualCloudSync.getCurrentUser() || !DualCloudSync.getTippaniDb()) {
      return getOrBuildReport(officeCode, aaba, year, month);
    }
    const k = docKey(officeCode, aaba, month);
    try {
      const snap = await DualCloudSync.getTippaniDb().collection('pragati_reports').doc(k).get();
      if (snap.exists) {
        const cloudData = snap.data();
        const map = getAllMap();
        const localData = map[k];
        if (!localData || Number(cloudData.updatedAtMs || 0) >= Number(localData.updatedAtMs || 0)) {
          const base = createEmptyReport(officeCode, aaba, year, month);
          const merged = { ...base, ...cloudData };
          map[k] = merged;
          localStorage.setItem(LS_PRAGATI_KEY, JSON.stringify(map));
          return merged;
        }
      }
    } catch (e) { console.warn('Pragati cloud fetch warn:', e); }
    return getOrBuildReport(officeCode, aaba, year, month);
  }



global.PragatiStore = {
    NEP_MONTHS, FISCAL_MONTHS,
    createEmptyReport, getOrBuildReport, applyCarryForward, autoSyncFromPortals,
    saveReport, deleteReport, syncFromCloud, parse21SheetWorkbook, getPrevFiscalYearMonth
  };
})(window);
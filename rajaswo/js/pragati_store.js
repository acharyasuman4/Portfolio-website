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
      s21: { inspected:'भएको', date:'' }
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
    if (idx <= 0) return null; // श्रावणमा अघिल्लो महिना यही आ.व. को होइन
    const prevM = FISCAL_MONTHS[idx - 1];
    const prevY = (prevM === 12 && Number(month) === 1) ? Number(year) - 1 : Number(year);
    return { year: prevY, month: prevM, aaba: NepaliUtils.computeAaba(`${prevY}।${String(prevM).padStart(2,'0')}।15`) };
  }

  function getOrBuildReport(officeCode, aaba, year, month) {
    const map = getAllMap();
    const k = docKey(officeCode, aaba, month);
    if (map[k]) {
      const base = createEmptyReport(officeCode, aaba, year, month);
      return { ...base, ...map[k] };
    }

    // नयाँ महिना भए अघिल्लो महिनाको क्लोजिङ / स्थिर विवरण स्वतः तान्ने (Carry-Forward)
    const rep = createEmptyReport(officeCode, aaba, year, month);
    const prevYM = getPrevFiscalYearMonth(year, month);
    if (prevYM) {
      const prev = map[docKey(officeCode, prevYM.aaba, prevYM.month)];
      if (prev) {
        rep.s1 = JSON.parse(JSON.stringify(prev.s1 || rep.s1));
        rep.s2 = JSON.parse(JSON.stringify(prev.s2 || rep.s2));
        rep.s3 = JSON.parse(JSON.stringify(prev.s3 || rep.s3));
        rep.s4.ownerPrev = Number(prev.s4?.ownerPrev || 0) + Number(prev.s4?.ownerAdd || 0) - Number(prev.s4?.ownerDel || 0);
        rep.s4.kittaPrev = Number(prev.s4?.kittaPrev || 0) + Number(prev.s4?.kittaAdd || 0) - Number(prev.s4?.kittaDel || 0);
        rep.s5 = JSON.parse(JSON.stringify(prev.s5 || rep.s5));
        rep.s5.asarEnd = Number(prev.s5?.asarEnd || 0) + Number(prev.s5?.curBind || 0);
        rep.s5.curBind = 0;

        ['chhut','namsari','sansodhan','dakha','haksafi'].forEach(mk => {
          const pm = prev.s11?.[mk] || {};
          rep.s11[mk].prev = Number(pm.prev || 0) + Number(pm.cur || 0) - Number(pm.disp || 0);
        });
        Object.keys(rep.s14).forEach(mk => {
          if (mk === 'rem') return;
          const pm = prev.s14?.[mk] || {};
          rep.s14[mk].prev = Math.max(0, Number(pm.prev || 0) - Number(pm.disp || 0));
        });
        Object.keys(rep.s15).forEach(mk => {
          if (mk === 'rem') return;
          const pm = prev.s15?.[mk] || {};
          rep.s15[mk].prev = Math.max(0, Number(pm.prev || 0) - Number(pm.disp || 0));
        });

        rep.s16.chhPrev = Number(prev.s16?.chhPrev || 0) + Number(prev.s16?.chhCur || 0);
        rep.s16.jafPrev = Number(prev.s16?.jafPrev || 0) + Number(prev.s16?.jafCur || 0);
        rep.s16.bikriPrev = Number(prev.s16?.bikriPrev || 0) + Number(prev.s16?.bikriCur || 0);
        rep.s17 = JSON.parse(JSON.stringify(prev.s17 || rep.s17));
        rep.s18 = JSON.parse(JSON.stringify(prev.s18 || rep.s18));
        rep.s19 = JSON.parse(JSON.stringify(prev.s19 || rep.s19));
        rep.s20 = JSON.parse(JSON.stringify(prev.s20 || rep.s20));
        rep.s21 = JSON.parse(JSON.stringify(prev.s21 || rep.s21));
        rep.s9.months = [...(prev.s9?.months || rep.s9.months)];
        rep.s12.months = [...(prev.s12?.months || rep.s12.months)];
      }
    }
    return rep;
  }

  // राजस्व पोर्टल र नामसारी प्रणालीबाट चालु महिनाको डाटा स्वतः तान्ने
  function autoSyncFromPortals(rep) {
    if (typeof RajaswoBridge === 'undefined') return rep;
    const records = RajaswoBridge.listRecords(rep.officeCode);
    const parseD = bs => {
      const p = NepaliUtils.toEngStr(bs || '').split(/[।/.\-]/).filter(Boolean).map(Number);
      return p.length >= 2 ? { y: p[0], m: p[1], aaba: NepaliUtils.computeAaba(bs) } : null;
    };

    let reg = 0, nyayik = 0, rokka = 0, sewa = 0, labh = 0, anya = 0;
    const cnts = { likhat:0, namsari:0, sansodhan:0, rokka:0, fukuwa:0, jaggadarta:0, dakhil:0, pratilipi:0 };
    const monthLabh = Array(12).fill(0), monthTotal = Array(12).fill(0);

    records.forEach(r => {
      const tp = (r.topic || '').trim();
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
            const dc = Number(r.docCount || 1);
            if (tp === 'रजिष्ट्रेशन' || tp === 'दृ.ब.') cnts.likhat += dc;
            else if (tp === 'नामसारी') cnts.namsari += dc;
            else if (tp === 'संशोधन') cnts.sansodhan += dc;
            else if (tp === 'रोक्का') cnts.rokka += dc;
            else if (tp === 'रोक्का / फुकुवा' || tp === 'फुकुवा') cnts.fukuwa += dc;
            else if (tp === 'जग्गा दर्ता') cnts.jaggadarta += dc;
            else if (tp === 'दाखिला खारेज') cnts.dakhil += dc;
            else if (tp.includes('पुर्जा') || tp.includes('प्रतिलिपि')) cnts.pratilipi += dc;
            countedThisRec = true;
          }
        }
      });
    });

    if (!rep.s6.manualOverride) {
      rep.s6.reg = reg; rep.s6.nyayik = nyayik; rep.s6.rokka = rokka;
      rep.s6.sewa = sewa; rep.s6.labh = labh; rep.s6.anya = anya;
    }
    const curFIdx = FISCAL_MONTHS.indexOf(Number(rep.month));
    if (curFIdx >= 0) {
      if (monthLabh[curFIdx] > 0) rep.s9.months[curFIdx] = monthLabh[curFIdx];
      if (monthTotal[curFIdx] > 0) rep.s12.months[curFIdx] = monthTotal[curFIdx];
    }
    if (cnts.namsari > 0) rep.s10.namsari = cnts.namsari;
    if (cnts.likhat > 0) rep.s10.likhat = cnts.likhat;
    if (cnts.sansodhan > 0) rep.s10.sansodhan = cnts.sansodhan;
    if (cnts.dakhil > 0) rep.s10.dakhil = cnts.dakhil;
    if (cnts.pratilipi > 0) rep.s10.pratilipi = cnts.pratilipi;
    if (cnts.rokka > 0) rep.s10.rokka = cnts.rokka;
    if (cnts.fukuwa > 0) rep.s10.fukuwa = cnts.fukuwa;

    // नामसारी पोर्टलबाट मुद्दा शाखाको नामसारी परेको / फर्छ्यौट संख्या तान्ने
    try {
      const nList = JSON.parse(localStorage.getItem('namsari_saved_cases_v1') || '[]');
      let namParedo = 0, namFarchaut = 0;
      nList.forEach(c => {
        if (c._deleted || (c.officeCode && c.officeCode !== rep.officeCode)) return;
        const dd = parseD(c.darta_date || c.payload?.meta?.darta_date);
        if (dd && dd.y === Number(rep.year) && dd.m === Number(rep.month)) namParedo++;
        const md = parseD(c.payload?.meta?.misil_date);
        if ((c.misil_no || c.payload?.meta?.misil_no) && md && md.y === Number(rep.year) && md.m === Number(rep.month)) namFarchaut++;
      });
      if (namParedo > 0) rep.s11.namsari.cur = namParedo;
      if (namFarchaut > 0) rep.s11.namsari.disp = namFarchaut;
    } catch {}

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

  // विद्यमान २१-सिट Excel Import (Sheet1..Sheet21 बाट सिधै डाटा तान्ने)
  function parse21SheetWorkbook(wb, officeCode, aaba, year, month) {
    const rep = createEmptyReport(officeCode, aaba, year, month);
    const num = v => NepaliUtils.n2e(v);
    const str = v => String(v ?? '').trim();
    const aoa = name => wb.Sheets[name] ? XLSX.utils.sheet_to_json(wb.Sheets[name], { header: 1 }) : [];

    const s1 = aoa('Sheet1')[7] || [];
    rep.s1 = {
      gov: { k: str(s1[1]), b: str(s1[2]), r: str(s1[3]), s: str(s1[4]) },
      pub: { k: str(s1[5]), b: str(s1[6]), r: str(s1[7]), s: str(s1[8]) },
      body: { k: str(s1[9]), b: str(s1[10]), r: str(s1[11]), s: str(s1[12]) },
      lease: { k: str(s1[13]), b: str(s1[14]), r: str(s1[15]), s: str(s1[16]) },
      rem: str(s1[17])
    };

    const s2 = aoa('Sheet2')[5] || [];
    rep.s2 = {
      khet: { a: str(s2[1]), d: str(s2[2]), s: str(s2[3]), c: str(s2[4]) },
      pakho: { a: str(s2[5]), d: str(s2[6]), s: str(s2[7]), c: str(s2[8]) },
      fifth: str(s2[9]), other: str(s2[10]), rem: str(s2[11])
    };

    const s3 = aoa('Sheet3')[5] || [];
    rep.s3 = {
      raj: { k: str(s3[1]), r: str(s3[2]), b: str(s3[3]), s: str(s3[4]) },
      niji: { k: str(s3[5]), r: str(s3[6]), b: str(s3[7]), s: str(s3[8]) },
      anya: { k: str(s3[9]), rb: str(s3[10]) }, rem: str(s3[11])
    };

    const s4 = aoa('Sheet4')[5] || [];
    rep.s4 = { ownerPrev: num(s4[1]), ownerAdd: num(s4[2]), ownerDel: num(s4[4]), kittaPrev: num(s4[6]), kittaAdd: num(s4[7]), kittaDel: num(s4[9]), rem: str(s4[11]) || 'LRIMS' };

    const s5 = aoa('Sheet5')[6] || [];
    rep.s5 = { asarEnd: num(s5[1]), curBind: num(s5[2]), remBind: num(s5[3]), repair: num(s5[5]), rem: str(s5[6]) };

    const s6 = aoa('Sheet6')[5] || [];
    rep.s6 = { reg: num(s6[1]), form: num(s6[2]), nyayik: num(s6[3]), rokka: num(s6[4]), sewa: num(s6[5]), vividh: num(s6[6]), labh: num(s6[7]), anya: num(s6[8]), rem: str(s6[10]), manualOverride: true };

    const s7 = aoa('Sheet7')[5] || [];
    rep.s7 = { mahila:{g:num(s7[1]),s:num(s7[2])}, dalit:{g:num(s7[4]),s:num(s7[5])}, sahid:{g:num(s7[7]),s:num(s7[8])}, apanga:{g:num(s7[10]),s:num(s7[11])}, anya:{g:num(s7[13]),s:num(s7[14])}, rem: str(s7[19]) };

    const s8 = aoa('Sheet8')[5] || [];
    rep.s8 = { mahila:{g:num(s8[1]),s:num(s8[2])}, dalit:{g:num(s8[4]),s:num(s8[5])}, sahid:{g:num(s8[7]),s:num(s8[8])}, apanga:{g:num(s8[10]),s:num(s8[11])}, anya:{g:num(s8[13]),s:num(s8[14])}, rem: str(s8[19]) };

    const s9 = aoa('Sheet9')[5] || [];
    rep.s9 = { months: Array.from({ length: 12 }, (_, i) => num(s9[i + 1])), rem: str(s9[14]) };

    const s10 = aoa('Sheet10')[3] || [];
    const k10 = ['likhat','namsari','sansodhan','halsabik','rokka','fukuwa','apartment','jaggadarta','dakhil','mohikayam','mohinamsari','mohikatta','bandfad','pratilipi','guthilikhat','guthinamsari','guthidakhil','guthisampada','gairghar','srestaeki','aayojana'];
    k10.forEach((k, idx) => { rep.s10[k] = num(s10[idx + 1]); });

    const s11 = aoa('Sheet11')[5] || [];
    rep.s11 = {
      chhut:{prev:num(s11[1]),cur:num(s11[2]),disp:num(s11[4])},
      namsari:{prev:num(s11[6]),cur:num(s11[7]),disp:num(s11[9])},
      sansodhan:{prev:num(s11[11]),cur:num(s11[12]),disp:num(s11[14])},
      dakha:{prev:num(s11[16]),cur:num(s11[17]),disp:num(s11[19])},
      haksafi:{prev:num(s11[21]),cur:num(s11[23]),disp:num(s11[25])},
      rem: str(s11[27])
    };

    const s12 = aoa('Sheet12')[5] || [];
    rep.s12 = { months: Array.from({ length: 12 }, (_, i) => num(s12[i + 1])), rem: str(s12[14]) };

    const s13 = aoa('Sheet13')[3] || [];
    rep.s13 = { regFee: num(s13[1]), province: num(s13[2]), local: num(s13[3]), malpot: num(s13[4]), remaining: num(s13[5]) };

    const s14 = aoa('Sheet14')[4] || [];
    const k14 = ['kayam','namsari','bedakhali','sansodhan','teromero','praman','nishkasan','bigo','hadbandi','anya'];
    k14.forEach((k, idx) => { rep.s14[k] = { prev: num(s14[1 + idx * 3]), disp: num(s14[2 + idx * 3]) }; });
    rep.s14.rem = str(s14[34]);

    const s15 = aoa('Sheet15')[4] || [];
    const k15 = ['bandfad','bhageko','ekasangol','hakdar','milapatra','faisala','chhabbiska','nishkasan','jotna','anya'];
    k15.forEach((k, idx) => { rep.s15[k] = { prev: num(s15[1 + idx * 3]), disp: num(s15[2 + idx * 3]) }; });
    rep.s15.rem = str(s15[34]);

    const s16 = aoa('Sheet16')[4] || [];
    rep.s16 = { chhPrev:num(s16[1]), chhCur:num(s16[2]), jafPrev:num(s16[4]), jafCur:num(s16[5]), bikriPrev:num(s16[8]), bikriCur:num(s16[9]), rem:str(s16[12]) };

    const s17 = aoa('Sheet17')[3] || [];
    rep.s17 = { rajaswo:num(s17[1]), niyamit:num(s17[2]), praman:num(s17[3]), asul:num(s17[4]), peshki:num(s17[5]) };

    const s18a = aoa('Sheet18');
    rep.s18 = [];
    for (let i = 4; i < s18a.length; i++) {
      const rw = s18a[i]; if (!rw || str(rw[1]).includes('कुल')) break;
      if (str(rw[1]) || str(rw[7])) rep.s18.push({ lessee:str(rw[1]), date:str(rw[2]), duration:str(rw[3]), purpose:str(rw[4]), dist:str(rw[5]), localWard:str(rw[6]), sheetNo:str(rw[7]), kittaNo:str(rw[8]), area:str(rw[9]) });
    }
    if (!rep.s18.length) rep.s18.push({ lessee:'', date:'', duration:'', purpose:'', dist:'', localWard:'', sheetNo:'', kittaNo:'', area:'' });

    const s21 = aoa('Sheet21')[3] || [];
    rep.s21 = { inspected: str(s21[1]) || 'भएको', date: str(s21[2]) };

    return rep;
  }

  global.PragatiStore = {
    NEP_MONTHS, FISCAL_MONTHS,
    createEmptyReport, getOrBuildReport, autoSyncFromPortals, saveReport, parse21SheetWorkbook
  };
})(window);
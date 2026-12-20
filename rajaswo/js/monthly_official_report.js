// File: rajaswo/js/monthly_official_report.js
(function (global) {
  const NEP_MONTHS = ["वैशाख", "जेठ", "असार", "साउन", "भदौ", "असोज", "कार्तिक", "मङ्सिर", "पुस", "माघ", "फागुन", "चैत"];
  const FISCAL_MONTH_ORDER = [4, 5, 6, 7, 8, 9, 10, 11, 12, 1, 2, 3];

  const OFFICIAL_ROWS = [
    { key: 'रजिष्ट्रेशन',     kind: 'topic', aliases: ['रजिष्ट्रेशन'] },
    { key: 'दृ.ब.',            kind: 'topic', aliases: ['दृ.ब.', 'दृष्टिबन्धक'] },
    { key: 'प्रतिलिपी पुर्जा',   kind: 'topic', aliases: ['प्रतिलिपी पुर्जा', 'प्रतिलिपि पुर्जा', 'पुर्जा'] },
    { key: 'रोक्का',            kind: 'topic', aliases: ['रोक्का', 'रोक्का / फुकुवा'] },
    { key: 'संशोधन',           kind: 'topic', aliases: ['संशोधन'] },
    { key: 'श्रेस्ता उतार',      kind: 'topic', aliases: ['श्रेस्ता उतार'] },
    { key: 'घर कायम/ पाताल',    kind: 'topic', aliases: ['घर कायम/ पाताल', 'घर कायम'] },
    { key: 'नामसारी',          kind: 'topic', aliases: ['नामसारी'] },
    { key: 'दाखिला खारेज',     kind: 'topic', aliases: ['दाखिला खारेज', 'दाखिल खारेज'] },
    { key: 'कित्ता एकिकरण',    kind: 'topic', aliases: ['कित्ता एकिकरण', 'कित्ता एकीकरण'] },
    { key: 'अदालती दस्तुर',    kind: 'head',  headId: 'adalati', aliases: ['अदालती दस्तुर'] },
    { key: 'पुँजिगत लाभकर',    kind: 'head',  headId: 'labh',    aliases: ['पुँजिगत लाभकर', 'लाभकर'] },
    { key: 'डोर दस्तुर',        kind: 'head',  headId: 'dor',     aliases: ['डोर दस्तुर'] },
    { key: 'जरिवाना/विलम्ब',    kind: 'head',  headId: 'late_other', aliases: ['जरिवाना/विलम्ब', 'विलम्ब शुल्क', 'जरिवाना'] },
    { key: 'जग्गा दर्ता',       kind: 'topic', aliases: ['जग्गा दर्ता'] }
  ];

  const SHEET2_ORDER = [
    'रजिष्ट्रेशन', 'दृ.ब.', 'प्रतिलिपी पुर्जा', 'रोक्का', 'संशोधन', 'श्रेस्ता उतार',
    'घर कायम/ पाताल', 'नामसारी', 'जग्गा दर्ता', 'दाखिला खारेज', 'कित्ता एकिकरण',
    'अदालती दस्तुर', 'पुँजिगत लाभकर', 'डोर दस्तुर', 'जरिवाना/विलम्ब'
  ];

  let viewState = { initialized: false, year: 2083, month: 7, aaba: '8384' };

  function initViewDefaults() {
    if (viewState.initialized) return;
    const t = NepaliDateTool.getTodayBS();
    if (t) {
      let y = t.year, m = t.month;
      if (t.day <= 7) { if (m === 1) { m = 12; y -= 1; } else m -= 1; }
      viewState.year = y; viewState.month = m;
      viewState.aaba = NepaliUtils.computeAaba(`${y}।${String(m).padStart(2, '0')}।15`) || '8384';
    }
    viewState.initialized = true;
  }

  function parseDate(bsStr) {
    const eng = NepaliUtils.toEngStr(bsStr || '');
    const p = eng.split(/[।/.\-]/).filter(Boolean).map(Number);
    if (p.length < 2) return null;
    return { year: p[0], month: p[1], aaba: NepaliUtils.computeAaba(eng) };
  }

  function matchTopicRow(topicName) {
    const t = String(topicName || '').trim();
    return OFFICIAL_ROWS.find(r => r.kind === 'topic' && (r.key === t || r.aliases.some(a => t.includes(a))))?.key || 'संशोधन';
  }

  function computeMonthFantMatrix(records, fantsList, targetYear, targetMonth) {
    const mat = {};
    OFFICIAL_ROWS.forEach(r => {
      mat[r.key] = {};
      fantsList.forEach(f => { mat[r.key][f] = { cnt: 0, rev: 0 }; });
      mat[r.key]._total = { cnt: 0, rev: 0 };
    });

    const matchFant = (fn) => {
      const s = String(fn || '').trim();
      if (fantsList.includes(s)) return s;
      if (s.includes('नामसारी') || s.includes('मुद्दा')) return fantsList.find(f => f.includes('मुद्दा') || f.includes('नामसारी')) || fantsList[0];
      if (s.includes('रजिष्ट्रेशन')) return fantsList.find(f => f.includes('रजिष्ट्रेशन')) || fantsList[0];
      if (s.includes('गुठी')) return fantsList.find(f => f.includes('गुठी')) || fantsList[0];
      if (s.includes('मोठ')) return fantsList.find(f => f.includes('मोठ')) || fantsList[0];
      return fantsList[0];
    };

    records.forEach(r => {
      const fant = matchFant(r.fantName);
      const topicRow = matchTopicRow(r.topic);
      let topicCountAdded = false;

      (r.lines || []).forEach(ln => {
        const effDt = ln.reportDateBS || ln.dateBS || r.dateBS || '';
        const dp = parseDate(effDt);
        if (!dp || dp.year !== Number(targetYear) || dp.month !== Number(targetMonth)) return;

        const amts = ln.amountsByHead || {};
        let primaryAmt = 0;

        Object.entries(amts).forEach(([hid, val]) => {
          const n = Number(val || 0);
          if (n <= 0) return;
          if (hid === 'labh') mat['पुँजिगत लाभकर'][fant].rev += n;
          else if (hid === 'adalati') mat['अदालती दस्तुर'][fant].rev += n;
          else if (hid === 'dor') mat['डोर दस्तुर'][fant].rev += n;
          else if (hid === 'late' || hid === 'other') mat['जरिवाना/विलम्ब'][fant].rev += n;
          else primaryAmt += n;
        });

        if (primaryAmt > 0 || !topicCountAdded) {
          mat[topicRow][fant].rev += primaryAmt;
          if (!topicCountAdded && (primaryAmt > 0 || Number(r.docCount || 0) > 0)) {
            if (primaryAmt > 0 || r.entryType === 'bulk') {
              mat[topicRow][fant].cnt += Number(r.docCount || 1);
              topicCountAdded = true;
            }
          }
        }
      });
    });

    OFFICIAL_ROWS.forEach(r => {
      let c = 0, rv = 0;
      fantsList.forEach(f => { c += mat[r.key][f].cnt; rv += mat[r.key][f].rev; });
      mat[r.key]._total = { cnt: c, rev: rv };
    });
    return mat;
  }

  function computeAly(records, cfg, fantsList, aaba, targetMonth) {
    const aly = {};
    OFFICIAL_ROWS.forEach(r => { aly[r.key] = { cnt: 0, rev: 0 }; });

    const openingKey = `${aaba}_${targetMonth}`;
    const savedOpening = cfg.openingBalances?.[openingKey];
    if (savedOpening) {
      OFFICIAL_ROWS.forEach(r => {
        if (savedOpening[r.key]) {
          aly[r.key].rev = Number(savedOpening[r.key].rev || 0);
          aly[r.key].cnt = Number(savedOpening[r.key].cnt || 0);
        }
      });
      return aly;
    }

    const startIdx = FISCAL_MONTH_ORDER.indexOf(Number(targetMonth));
    const yy1 = parseInt(aaba.slice(0, 2), 10) + 2000;

    let baseIdx = -1;
    for (let i = startIdx - 1; i >= 0; i--) {
      const m = FISCAL_MONTH_ORDER[i];
      if (cfg.openingBalances?.[`${aaba}_${m}`]) {
        const ob = cfg.openingBalances[`${aaba}_${m}`];
        OFFICIAL_ROWS.forEach(r => {
          aly[r.key].rev += Number(ob[r.key]?.rev || 0);
          aly[r.key].cnt += Number(ob[r.key]?.cnt || 0);
        });
        baseIdx = i;
        break;
      }
    }

    const fromIdx = baseIdx >= 0 ? baseIdx : 0;
    for (let i = fromIdx; i < startIdx; i++) {
      const m = FISCAL_MONTH_ORDER[i];
      const y = (m >= 4) ? yy1 : (yy1 + 1);
      const mMat = computeMonthFantMatrix(records, fantsList, y, m);
      OFFICIAL_ROWS.forEach(r => {
        aly[r.key].rev += mMat[r.key]._total.rev;
        aly[r.key].cnt += mMat[r.key]._total.cnt;
      });
    }
    return aly;
  }

  function computeSixHeadSummary(curTotals) {
    const g = k => curTotals[k]?.rev || 0;
    const regFee = g('रजिष्ट्रेशन');
    const nyayik = g('अदालती दस्तुर');
    const rokka = g('रोक्का') + g('दृ.ब.');
    const sewa = g('प्रतिलिपी पुर्जा') + g('संशोधन') + g('श्रेस्ता उतार') + g('घर कायम/ पाताल') + g('नामसारी') + g('दाखिला खारेज') + g('कित्ता एकिकरण') + g('जग्गा दर्ता');
    const labh = g('पुँजिगत लाभकर');
    const anya = g('जरिवाना/विलम्ब') + g('डोर दस्तुर');
    return [
      { label: 'रजिष्ट्रेशन दस्तुर', val: regFee },
      { label: 'न्यायिक दण्ड जरिवाना', val: nyayik },
      { label: 'रोक्का', val: rokka },
      { label: 'सेवा शुल्क', val: sewa },
      { label: 'पुँजिगत लाभकर', val: labh },
      { label: 'अन्य', val: anya },
      { label: 'जम्मा', val: regFee + nyayik + rokka + sewa + labh + anya, isTotal: true }
    ];
  }

  function render(cont) {
    initViewDefaults();
    const cfg = RajaswoBridge.getOfficeConfig();
    const records = RajaswoBridge.listRecords(RajaswoBridge.getOfficeCode());
    // रेकर्डमा भएका वास्तविक फाँट + सेटिङका फाँट मिलाउने (प्रशासन फाँटमा डाटा नभए स्तम्भमा नदेखाउने)
    const recFants = records.map(r => (r.fantName || '').trim()).filter(Boolean);
    const fants = Array.from(new Set([...cfg.fants, ...recFants]))
      .filter(f => f !== cfg.adminFant || recFants.includes(f));

    const curMat = computeMonthFantMatrix(records, fants, viewState.year, viewState.month);
    const aly = computeAly(records, cfg, fants, viewState.aaba, viewState.month);
    const curMonthName = NEP_MONTHS[viewState.month - 1] || '';

    let alyRevTot = 0, curRevTot = 0, alyCntTot = 0, curCntTot = 0;
    const sheet1RowsHtml = OFFICIAL_ROWS.map(r => {
      const ar = aly[r.key].rev, cr = curMat[r.key]._total.rev, tr = ar + cr;
      const ac = aly[r.key].cnt, cc = curMat[r.key]._total.cnt, tc = ac + cc;
      alyRevTot += ar; curRevTot += cr; alyCntTot += ac; curCntTot += cc;
      return `<tr>
        <td style="text-align:left; font-weight:600;">${r.key}</td>
        <td style="text-align:right;">${NepaliUtils.toNepNum(ar)}</td>
        <td style="text-align:right;">${NepaliUtils.toNepNum(cr)}</td>
        <td style="text-align:right; font-weight:700;">${NepaliUtils.toNepNum(tr)}</td>
        <td>${NepaliUtils.toNepNum(ac)}</td>
        <td>${NepaliUtils.toNepNum(cc)}</td>
        <td style="font-weight:700;">${NepaliUtils.toNepNum(tc)}</td>
        <td></td>
      </tr>`;
    }).join('');

    const curTotalsMap = {};
    OFFICIAL_ROWS.forEach(r => curTotalsMap[r.key] = curMat[r.key]._total);
    const sixHeads = computeSixHeadSummary(curTotalsMap);

    const fantTotals = {};
    fants.forEach(f => { fantTotals[f] = { cnt: 0, rev: 0 }; });
    const sheet2RowsHtml = SHEET2_ORDER.map(key => {
      const row = curMat[key];
      let cells = '';
      fants.forEach(f => {
        fantTotals[f].cnt += row[f].cnt;
        fantTotals[f].rev += row[f].rev;
        cells += `<td>${NepaliUtils.toNepNum(row[f].cnt)}</td><td style="text-align:right;">${NepaliUtils.toNepNum(row[f].rev)}</td>`;
      });
      return `<tr>
        <td style="text-align:left; font-weight:600;">${key}</td>
        ${cells}
        <td><b>${NepaliUtils.toNepNum(row._total.cnt)}</b></td>
        <td style="text-align:right;"><b>${NepaliUtils.toNepNum(row._total.rev)}</b></td>
      </tr>`;
    }).join('');

    const curY = NepaliDateTool.getTodayBS()?.year || 2083;

    cont.innerHTML = `
      <div class="panel no-print">
        <div class="flex-row" style="justify-content:space-between; margin:0;">
          <div class="flex-row" style="margin:0;">
            <div><label>साल:</label>
              <select id="mor_year" class="input-box" style="width:auto;">
                ${[curY - 2, curY - 1, curY, curY + 1].map(y => `<option value="${y}" ${viewState.year === y ? 'selected' : ''}>${NepaliUtils.toNepNum(y)}</option>`).join('')}
              </select>
            </div>
            <div><label>महिना:</label>
              <select id="mor_month" class="input-box" style="width:auto;">
                ${NEP_MONTHS.map((m, i) => `<option value="${i + 1}" ${viewState.month === (i + 1) ? 'selected' : ''}>${m}</option>`).join('')}
              </select>
            </div>
            <div style="padding-bottom:6px; font-size:14px;">आ.व.: <b>${NepaliUtils.toNepNum(viewState.aaba)}</b></div>
          </div>
          <div style="display:flex; gap:8px; flex-wrap:wrap;">
            <button type="button" id="mor_edit_aly" class="btn btn-amber">✏️ अ.ल्या. मिलाउनुहोस्</button>
            <button type="button" id="mor_import_xls" class="btn btn-dark">📥 मासिक Excel Import</button>
            <button type="button" id="mor_export_xls" class="btn btn-green">📊 २-सिट Excel Export</button>
            <button type="button" onclick="window.print()" class="btn btn-blue">🖨️ Print</button>
          </div>
        </div>
      </div>

      <div class="panel">
        <div class="panel-title"><span>१. मासिक विवरण (${NepaliUtils.toNepNum(viewState.year)} ${curMonthName})</span></div>
        <div style="overflow-x:auto;">
          <table class="doc-table">
            <thead>
              <tr><th rowspan="2">शिर्षक</th><th colspan="3">राजस्वको विवरण</th><th colspan="3">कारोबार सङ्ख्या</th><th rowspan="2">कैफियत</th></tr>
              <tr><th>अ.ल्या.</th><th>${curMonthName}</th><th>जम्मा</th><th>अ.ल्या.</th><th>${curMonthName}</th><th>जम्मा</th></tr>
            </thead>
            <tbody>
              ${sheet1RowsHtml}
              <tr style="background:#fefce8; font-weight:700;">
                <td>जम्मा</td>
                <td style="text-align:right;">${NepaliUtils.toNepNum(alyRevTot)}</td>
                <td style="text-align:right;">${NepaliUtils.toNepNum(curRevTot)}</td>
                <td style="text-align:right;">${NepaliUtils.toNepNum(alyRevTot + curRevTot)}</td>
                <td>${NepaliUtils.toNepNum(alyCntTot)}</td>
                <td>${NepaliUtils.toNepNum(curCntTot)}</td>
                <td>${NepaliUtils.toNepNum(alyCntTot + curCntTot)}</td>
                <td></td>
              </tr>
            </tbody>
          </table>
        </div>

        <div style="max-width:420px; margin-top:12px;">
          <table class="doc-table">
            <thead><tr><th>शिर्षक</th><th>चालु महिनाको (${curMonthName})</th></tr></thead>
            <tbody>
              ${sixHeads.map(h => `<tr style="${h.isTotal ? 'background:#fefce8; font-weight:700;' : ''}"><td style="text-align:left;">${h.label}</td><td style="text-align:right;">${NepaliUtils.toNepNum(h.val)}</td></tr>`).join('')}
            </tbody>
          </table>
        </div>
      </div>

      <div class="panel">
        <div class="panel-title"><span>२. फाँटगत मासिक विवरण (${curMonthName})</span></div>
        <div style="overflow-x:auto;">
          <table class="doc-table">
            <thead>
              <tr>
                <th rowspan="2">शिर्षक</th>
                ${fants.map(f => `<th colspan="2">${f}</th>`).join('')}
                <th colspan="2">जम्मा</th>
              </tr>
              <tr>${fants.map(() => '<th>संख्या</th><th>राजस्व</th>').join('')}<th>संख्या</th><th>राजस्व</th></tr>
            </thead>
            <tbody>
              ${sheet2RowsHtml}
              <tr style="background:#fefce8; font-weight:700;">
                <td>जम्मा</td>
                ${fants.map(f => `<td>${NepaliUtils.toNepNum(fantTotals[f].cnt)}</td><td style="text-align:right;">${NepaliUtils.toNepNum(fantTotals[f].rev)}</td>`).join('')}
                <td>${NepaliUtils.toNepNum(curCntTot)}</td>
                <td style="text-align:right;">${NepaliUtils.toNepNum(curRevTot)}</td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>
      <input type="file" id="mor_file_input" accept=".xlsx,.xls" style="display:none;">
    `;

    cont.querySelector('#mor_year').onchange = e => {
      viewState.year = Number(e.target.value);
      viewState.aaba = NepaliUtils.computeAaba(`${viewState.year}।${String(viewState.month).padStart(2, '0')}।15`) || viewState.aaba;
      render(cont);
    };
    cont.querySelector('#mor_month').onchange = e => {
      viewState.month = Number(e.target.value);
      viewState.aaba = NepaliUtils.computeAaba(`${viewState.year}।${String(viewState.month).padStart(2, '0')}।15`) || viewState.aaba;
      render(cont);
    };
    cont.querySelector('#mor_export_xls').onclick = () => exportTwoSheetExcel(curMat, aly, fants, curMonthName, sixHeads);
    cont.querySelector('#mor_import_xls').onclick = () => triggerTwoSheetImport(cont);
    cont.querySelector('#mor_edit_aly').onclick = () => openAlyEditorModal(cfg, aly, cont);
  }

  function exportTwoSheetExcel(curMat, aly, fants, curMonthName, sixHeads) {
    if (typeof XLSX === 'undefined') return alert('XLSX library लोड भएको छैन ।');
    const wb = XLSX.utils.book_new();
    const s1 = [
      ['शिर्षक', 'राजस्वको विवरण', '', '', 'कारोबार सङ्ख्या', '', '', 'कैफियत'],
      ['', 'अ.ल्या.', curMonthName, 'जम्मा', 'अ.ल्या.', curMonthName, 'जम्मा', '']
    ];
    let arT = 0, crT = 0, acT = 0, ccT = 0;
    OFFICIAL_ROWS.forEach(r => {
      const ar = aly[r.key].rev, cr = curMat[r.key]._total.rev, ac = aly[r.key].cnt, cc = curMat[r.key]._total.cnt;
      arT += ar; crT += cr; acT += ac; ccT += cc;
      s1.push([r.key, ar, cr, ar + cr, ac, cc, ac + cc, '']);
    });
    s1.push(['जम्मा', arT, crT, arT + crT, acT, ccT, acT + ccT, '']);
    s1.push([]); s1.push(['शिर्षक', 'चालु महिनाको']);
    sixHeads.forEach(h => s1.push([h.label, h.val]));
    const ws1 = XLSX.utils.aoa_to_sheet(s1);
    ws1['!merges'] = [{ s:{r:0,c:0},e:{r:1,c:0} },{ s:{r:0,c:1},e:{r:0,c:3} },{ s:{r:0,c:4},e:{r:0,c:6} },{ s:{r:0,c:7},e:{r:1,c:7} }];
    XLSX.utils.book_append_sheet(wb, ws1, 'मासिक विवरण');

    const h1 = ['शिर्षक'], h2 = [''], merges2 = [{ s:{r:0,c:0},e:{r:1,c:0} }];
    let col = 1;
    [...fants, 'जम्मा'].forEach(f => {
      h1.push(f, ''); h2.push('संख्या', 'राजस्व');
      merges2.push({ s:{r:0,c:col},e:{r:0,c:col+1} }); col += 2;
    });
    const s2 = [h1, h2];
    const ft = {}; fants.forEach(f => ft[f] = { c:0, r:0 });
    SHEET2_ORDER.forEach(k => {
      const row = [k];
      fants.forEach(f => { ft[f].c += curMat[k][f].cnt; ft[f].r += curMat[k][f].rev; row.push(curMat[k][f].cnt, curMat[k][f].rev); });
      row.push(curMat[k]._total.cnt, curMat[k]._total.rev);
      s2.push(row);
    });
    const totRow = ['जम्मा'];
    fants.forEach(f => totRow.push(ft[f].c, ft[f].r));
    totRow.push(ccT, crT);
    s2.push(totRow);
    const ws2 = XLSX.utils.aoa_to_sheet(s2); ws2['!merges'] = merges2;
    XLSX.utils.book_append_sheet(wb, ws2, 'फाँटगत मासिक विवरण');

    XLSX.writeFile(wb, `मासिक_राजस्व_विवरण_${viewState.year}_${curMonthName}.xlsx`);
  }

  // स्मार्ट सिट र हेडर पङ्क्ति पत्ता लगाउने Import (सबै फाँट + पुराना फाइल Trash सुरक्षा)
  function triggerTwoSheetImport(cont) {
    const inp = cont.querySelector('#mor_file_input');
    inp.value = '';
    inp.onchange = async (e) => {
      const file = e.target.files?.[0];
      if (!file || typeof XLSX === 'undefined') return;
      const wb = XLSX.read(await file.arrayBuffer());
      const cfg = RajaswoBridge.getOfficeConfig();
      const isAdmin = RajaswoBridge.isRajaswoAdmin();
      const myFant = RajaswoBridge.getMyFant();
      const offCode = RajaswoBridge.getOfficeCode();

      const findSheetAoa = (keywords) => {
        for (const name of wb.SheetNames) {
          if (keywords.some(kw => name.includes(kw))) return XLSX.utils.sheet_to_json(wb.Sheets[name], { header: 1 });
        }
        return null;
      };

      const aoa1 = findSheetAoa(['मासिक विवरण']) || (wb.SheetNames[0] ? XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { header: 1 }) : null);
      const aoa2 = findSheetAoa(['फाँटगत', 'फाँट']) || (wb.SheetNames[1] ? XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[1]], { header: 1 }) : null);

      let targetMonth = viewState.month;
      let obObj = null;

      if (aoa1) {
        const hdrIdx = aoa1.findIndex(rw => rw && String(rw[0] || '').includes('शिर्षक'));
        if (hdrIdx >= 0) {
          const subHdr = aoa1[hdrIdx + 1] || [];
          const mLabel = String(subHdr[2] || '').trim();
          const foundM = NEP_MONTHS.findIndex(m => m === mLabel);
          if (foundM >= 0) targetMonth = foundM + 1;

          obObj = {};
          for (let r = hdrIdx + 2; r < aoa1.length; r++) {
            const title = String(aoa1[r]?.[0] || '').trim();
            if (!title) continue;
            if (title === 'जम्मा') break;
            const matched = OFFICIAL_ROWS.find(x => x.key === title || x.aliases.includes(title));
            if (matched) {
              obObj[matched.key] = { rev: NepaliUtils.n2e(aoa1[r][1]), cnt: NepaliUtils.n2e(aoa1[r][4]) };
            }
          }
        }
      }

      // पहिले नै यस महिनाको डाटा भए अलर्ट र Trash सुरक्षा
      const existingInMonth = RajaswoBridge.listRecords(offCode).filter(rec => {
        const dt = rec.lines?.[0]?.reportDateBS || rec.lines?.[0]?.dateBS || rec.dateBS || '';
        const dp = parseDate(dt);
        if (!dp || dp.year !== Number(viewState.year) || dp.month !== Number(targetMonth)) return false;
        return isAdmin ? true : (!myFant || rec.fantName === myFant);
      });

      if (existingInMonth.length > 0) {
        const ok = confirm(
          `⚠️ चेतावनी: ${NepaliUtils.toNepNum(viewState.year)} ${NEP_MONTHS[targetMonth - 1]} महिनाको लागि पहिले नै ${NepaliUtils.toNepNum(existingInMonth.length)} वटा विवरण सिस्टममा छन् !\n\n` +
          `अगाडि बढेमा पुराना विवरणहरू Trash मा सुरक्षित सर्नेछन् (पछि Recover गर्न मिल्ने) र Excel को नयाँ विवरण सेभ हुनेछ । अगाडि बढ्ने?`
        );
        if (!ok) return;
        for (const oldRec of existingInMonth) await RajaswoBridge.trashRecordObj(oldRec, 're-import');
      }

      if (obObj) {
        cfg.openingBalances = cfg.openingBalances || {};
        cfg.openingBalances[`${viewState.aaba}_${targetMonth}`] = obObj;
      }

      let importedCount = 0;
      if (aoa2) {
        const hdr2Idx = aoa2.findIndex(rw => rw && String(rw[0] || '').includes('शिर्षक'));
        const row2Hdr = hdr2Idx >= 0 ? aoa2[hdr2Idx] : (aoa2[0] || []);
        const startRow = hdr2Idx >= 0 ? (hdr2Idx + 2) : 2;

        const fantCols = [];
        for (let c = 1; c < row2Hdr.length; c += 2) {
          const fName = String(row2Hdr[c] || '').trim();
          if (fName && fName !== 'जम्मा') {
            fantCols.push({ fName, cIdx: c });
            if (isAdmin && !cfg.fants.includes(fName)) cfg.fants.push(fName);
          }
        }

        const dateStr = NepaliUtils.toNep(`${viewState.year}।${String(targetMonth).padStart(2, '0')}।28`);
        for (let r = startRow; r < aoa2.length; r++) {
          const title = String(aoa2[r]?.[0] || '').trim();
          if (!title) continue;
          if (title === 'जम्मा') break;
          const rowDef = OFFICIAL_ROWS.find(x => x.key === title || x.aliases.includes(title));
          if (!rowDef) continue;

          for (const fc of fantCols) {
            if (!isAdmin && myFant && fc.fName !== myFant) continue;
            const cnt = NepaliUtils.n2e(aoa2[r][fc.cIdx]);
            const rev = NepaliUtils.n2e(aoa2[r][fc.cIdx + 1]);
            if (cnt <= 0 && rev <= 0) continue;

            const headId = rowDef.kind === 'head'
              ? (rowDef.headId === 'late_other' ? 'late' : rowDef.headId)
              : (rowDef.key === 'रजिष्ट्रेशन' ? 'reg' : (rowDef.key === 'रोक्का' || rowDef.key === 'दृ.ब.' ? 'rokka' : 'sewa'));
            const topicToUse = rowDef.kind === 'topic' ? rowDef.key : 'अन्य';

            await RajaswoBridge.saveRecord({
              recordId: `${offCode}__IMP_${viewState.aaba}_${targetMonth}_${fc.fName}_${rowDef.key}`,
              entryType: 'bulk',
              sourceType: 'excel_import',
              dateBS: dateStr,
              fantName: fc.fName,
              topic: topicToUse,
              localLevel: 'सबै स्थानीय तह',
              docCount: cnt,
              lines: [{ payMode: 'voucher', refNo: 'Excel-Import', dateBS: dateStr, payerName: 'मासिक Import', amountsByHead: { [headId]: rev } }]
            });
            importedCount++;
          }
        }
      }

      await RajaswoBridge.saveOfficeConfig(cfg);
      viewState.month = targetMonth;
      alert(`✅ सफलतापूर्वक Import भयो! (${NepaliUtils.toNepNum(importedCount)} वटा फाँटगत पङ्क्ति)`);
      render(cont);
    };
    inp.click();
  }

  function openAlyEditorModal(cfg, curAly, cont) {
    const body = document.getElementById('rEntryBody');
    document.getElementById('rEntryTitle').textContent = `✏️ अ.ल्या. (Opening Balance) मिलाउनुहोस् — आ.व. ${NepaliUtils.toNepNum(viewState.aaba)} (${NEP_MONTHS[viewState.month - 1]})`;
    body.innerHTML = `
      <table class="doc-table">
        <thead><tr><th>शिर्षक</th><th>अ.ल्या. राजस्व (रू.)</th><th>अ.ल्या. कारोबार संख्या</th></tr></thead>
        <tbody>
          ${OFFICIAL_ROWS.map(r => `
            <tr>
              <td style="text-align:left; font-weight:700;">${r.key}</td>
              <td><input type="text" class="input-box aly-rev" data-k="${r.key}" value="${NepaliUtils.toNepNum(curAly[r.key].rev)}" style="margin:0; text-align:right;"></td>
              <td><input type="text" class="input-box aly-cnt" data-k="${r.key}" value="${NepaliUtils.toNepNum(curAly[r.key].cnt)}" style="margin:0; text-align:center;"></td>
            </tr>`).join('')}
        </tbody>
      </table>
      <div style="text-align:right; margin-top:10px;"><button type="button" id="aly_save_btn" class="btn btn-green">💾 अ.ल्या. सेभ गर्नुहोस्</button></div>
    `;
    body.querySelector('#aly_save_btn').onclick = async () => {
      const ob = {};
      OFFICIAL_ROWS.forEach(r => {
        ob[r.key] = {
          rev: NepaliUtils.n2e(body.querySelector(`.aly-rev[data-k="${r.key}"]`).value),
          cnt: NepaliUtils.n2e(body.querySelector(`.aly-cnt[data-k="${r.key}"]`).value)
        };
      });
      cfg.openingBalances = cfg.openingBalances || {};
      cfg.openingBalances[`${viewState.aaba}_${viewState.month}`] = ob;
      await RajaswoBridge.saveOfficeConfig(cfg);
      RajaswoApp.closeEntryModal();
      render(cont);
    };
    document.getElementById('rEntryOverlay').style.display = 'block';
    document.getElementById('rEntryModal').style.display = 'flex';
  }

  global.MonthlyOfficialReport = { render };
})(window);
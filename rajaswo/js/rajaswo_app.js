// File: rajaswo/js/rajaswo_app.js
(function (global) {
  let activeTab = 'dashboard'; // 'dashboard' | 'reports' | 'settings'
  let valuationDb = null;
  let charts = { trend: null, head: null, local: null };
  let cachedOfficeUsers = [];

  const filterState = {
    initialized: false,
    periodType: 'monthly', // 'daily' | 'monthly' | 'quarterly' | 'yearly' | 'all'
    dateBS: '',
    year: 2083,
    month: 8,
    quarter: 1,
    aaba: '8384',
    localLevel: 'ALL',
    topic: 'ALL',
    headId: 'ALL',
    fant: 'ALL',
    officeCode: 'ALL'
  };

  function initFilterDefaults() {
    if (filterState.initialized) return;
    const t = NepaliDateTool.getTodayBS();
    if (t) {
      filterState.dateBS = t.formatted;
      let y = t.year, m = t.month;
      if (t.day <= 7) {
        if (m === 1) { m = 12; y = y - 1; } else { m = m - 1; }
      }
      filterState.year = y;
      filterState.month = m;
      filterState.aaba = NepaliUtils.computeAaba(`${y}।${String(m).padStart(2, '0')}।15`) || '8384';
      filterState.quarter = (m >= 4 && m <= 6) ? 1 : (m >= 7 && m <= 9) ? 2 : (m >= 10 && m <= 12) ? 3 : 4;
    }
    filterState.initialized = true;
  }

  async function loadValuationLocals() {
    try {
      const r = await fetch('/registration/land_valuation_final.json');
      if (r.ok) valuationDb = await r.json();
    } catch {}
    render();
  }

  function getDistrictLocalLevels() {
    const gs = JSON.parse(localStorage.getItem('global_office_settings') || 'null') || {};
    const defDist = (gs.def_dist || '').trim();
    const set = new Set();
    if (valuationDb?.districts) {
      valuationDb.districts.forEach(d => {
        if (!defDist || d.name === defDist || defDist.includes(d.name) || d.name.includes(defDist)) {
          (d.locals || []).forEach(l => { if (l.name) set.add(l.name); });
        }
      });
      if (!set.size) {
        valuationDb.districts.forEach(d => (d.locals || []).forEach(l => { if (l.name) set.add(l.name); }));
      }
    }
    return Array.from(set).sort();
  }

  function parseBSDate(bsStr) {
    const eng = NepaliUtils.toEngStr(bsStr || '');
    const p = eng.split(/[।/.\-]/).filter(Boolean).map(Number);
    if (p.length < 3) return null;
    return { year: p[0], month: p[1], day: p[2], norm: `${p[0]}-${String(p[1]).padStart(2, '0')}-${String(p[2]).padStart(2, '0')}`, aaba: NepaliUtils.computeAaba(eng) };
  }

  function matchesPeriod(bsStr) {
    if (filterState.periodType === 'all') return true;
    const dp = parseBSDate(bsStr);
    if (!dp) return false;
    if (filterState.periodType === 'daily') {
      const td = parseBSDate(filterState.dateBS);
      return td ? dp.norm === td.norm : true;
    }
    if (filterState.periodType === 'monthly') return dp.year === Number(filterState.year) && dp.month === Number(filterState.month);
    if (filterState.periodType === 'quarterly') {
      if (dp.aaba !== filterState.aaba) return false;
      const q = Number(filterState.quarter);
      if (q === 1) return dp.month >= 4 && dp.month <= 6;
      if (q === 2) return dp.month >= 7 && dp.month <= 9;
      if (q === 3) return dp.month >= 10 && dp.month <= 12;
      return dp.month >= 1 && dp.month <= 3;
    }
    return dp.aaba === filterState.aaba;
  }

  function getScopedOfficeCode() {
    const p = RajaswoBridge.getMyProfile();
    if (p && p.role === 'owner' && filterState.officeCode !== 'ALL') return filterState.officeCode;
    if (p && p.role === 'owner' && filterState.officeCode === 'ALL') return 'ALL';
    return RajaswoBridge.getOfficeCode();
  }

  function getFilteredRecords() {
    const offCode = getScopedOfficeCode();
    const isAdmin = RajaswoBridge.isRajaswoAdmin();
    const myFant = RajaswoBridge.getMyFant();

    return RajaswoBridge.listRecords(offCode).filter(r => {
      if (!isAdmin && myFant && (r.fantName || '') !== myFant) return false;
      if (isAdmin && filterState.fant !== 'ALL' && (r.fantName || '') !== filterState.fant) return false;
      if (filterState.localLevel !== 'ALL' && (r.localLevel || '') !== filterState.localLevel) return false;
      if (filterState.topic !== 'ALL' && (r.topic || '') !== filterState.topic) return false;

      const dateToUse = r.dateBS || r.lines?.[0]?.dateBS || '';
      if (!matchesPeriod(dateToUse)) return false;

      if (filterState.headId !== 'ALL') {
        const hasHead = (r.lines || []).some(ln => Number(ln.amountsByHead?.[filterState.headId] || 0) > 0);
        if (!hasHead) return false;
      }
      return true;
    });
  }

  function getFilteredDeposits() {
    const offCode = getScopedOfficeCode();
    const isAdmin = RajaswoBridge.isRajaswoAdmin();
    const myFant = RajaswoBridge.getMyFant();
    return RajaswoBridge.listDeposits(offCode).filter(d => {
      if (!isAdmin && myFant && (d.fantName || '') !== myFant) return false;
      if (isAdmin && filterState.fant !== 'ALL' && (d.fantName || '') !== filterState.fant) return false;
      if (!matchesPeriod(d.dateBS)) return false;
      if (filterState.headId !== 'ALL' && Number(d.amountsByHead?.[filterState.headId] || 0) <= 0) return false;
      return true;
    });
  }

  function sumRecordTotal(r) {
    let t = 0;
    (r.lines || []).forEach(ln => {
      Object.entries(ln.amountsByHead || {}).forEach(([hid, amt]) => {
        if (filterState.headId === 'ALL' || filterState.headId === hid) t += Number(amt || 0);
      });
    });
    return t;
  }

  function getPeriodLabel() {
    const ms = NepaliDateTool.NEP_MONTHS || [];
    if (filterState.periodType === 'daily') return `दैनिक (${filterState.dateBS})`;
    if (filterState.periodType === 'monthly') return `${NepaliUtils.toNepNum(filterState.year)} ${ms[filterState.month - 1] || ''} महिना`;
    if (filterState.periodType === 'quarterly') {
      const qN = { 1: 'प्रथम (साउन–असोज)', 2: 'द्वितीय (कार्तिक–पुस)', 3: 'तृतीय (माघ–चैत)', 4: 'चौथो (वैशाख–असार)' };
      return `आ.व. ${NepaliUtils.toNepNum(filterState.aaba)} — ${qN[filterState.quarter]}`;
    }
    if (filterState.periodType === 'yearly') return `आ.व. ${NepaliUtils.toNepNum(filterState.aaba)} (वार्षिक)`;
    return 'सम्पूर्ण अवधि';
  }

  function renderFilterBarHtml(cfg, isAdmin, isOwner) {
    const todayBS = NepaliDateTool.getTodayBS();
    const curY = todayBS ? todayBS.year : 2083;
    const ms = NepaliDateTool.NEP_MONTHS || [];
    const locals = Array.from(new Set([...getDistrictLocalLevels(), ...RajaswoBridge.listRecords('ALL').map(r => r.localLevel).filter(Boolean)]));
    const offices = Array.from(new Set([RajaswoBridge.getOfficeCode(), ...RajaswoBridge.listRecords('ALL').map(r => r.officeCode).filter(Boolean)]));

    return `
      <div class="panel no-print">
        <div class="flex-row" style="margin-bottom:0;">
          ${isOwner ? `
            <div><label>कार्यालय:</label>
              <select id="f_office" class="input-box no-nepali" style="width:auto;">
                <option value="ALL" ${filterState.officeCode === 'ALL' ? 'selected' : ''}>सबै कार्यालय</option>
                ${offices.map(o => `<option value="${o}" ${filterState.officeCode === o ? 'selected' : ''}>${o}</option>`).join('')}
              </select>
            </div>` : ''}
          <div><label>अवधि:</label>
            <select id="f_period" class="input-box" style="width:auto;">
              <option value="daily" ${filterState.periodType === 'daily' ? 'selected' : ''}>दैनिक</option>
              <option value="monthly" ${filterState.periodType === 'monthly' ? 'selected' : ''}>मासिक</option>
              <option value="quarterly" ${filterState.periodType === 'quarterly' ? 'selected' : ''}>त्रैमासिक</option>
              <option value="yearly" ${filterState.periodType === 'yearly' ? 'selected' : ''}>वार्षिक (आ.व.)</option>
              <option value="all" ${filterState.periodType === 'all' ? 'selected' : ''}>सबै</option>
            </select>
          </div>
          ${filterState.periodType === 'daily' ? `
            <div><label>मिति:</label><input type="text" id="f_date" class="input-box bs-date-input" maxlength="10" value="${filterState.dateBS}" style="width:130px;"></div>
          ` : filterState.periodType === 'monthly' ? `
            <div><label>साल:</label><select id="f_year" class="input-box" style="width:auto;">${[curY - 2, curY - 1, curY, curY + 1].map(y => `<option value="${y}" ${Number(filterState.year) === y ? 'selected' : ''}>${NepaliUtils.toNepNum(y)}</option>`).join('')}</select></div>
            <div><label>महिना:</label><select id="f_month" class="input-box" style="width:auto;">${ms.map((m, i) => `<option value="${i + 1}" ${Number(filterState.month) === (i + 1) ? 'selected' : ''}>${m}</option>`).join('')}</select></div>
          ` : (filterState.periodType === 'quarterly' || filterState.periodType === 'yearly') ? `
            <div><label>आ.व.:</label><select id="f_aaba" class="input-box" style="width:auto;">${[curY - 2, curY - 1, curY].map(y => { const ab = String(y % 100).padStart(2, '0') + String((y + 1) % 100).padStart(2, '0'); return `<option value="${ab}" ${filterState.aaba === ab ? 'selected' : ''}>${NepaliUtils.toNepNum(ab)}</option>`; }).join('')}</select></div>
            ${filterState.periodType === 'quarterly' ? `<div><label>त्रैमासिक:</label><select id="f_quarter" class="input-box" style="width:auto;"><option value="1" ${Number(filterState.quarter) === 1 ? 'selected' : ''}>प्रथम (साउन–असोज)</option><option value="2" ${Number(filterState.quarter) === 2 ? 'selected' : ''}>द्वितीय (कार्तिक–पुस)</option><option value="3" ${Number(filterState.quarter) === 3 ? 'selected' : ''}>तृतीय (माघ–चैत)</option><option value="4" ${Number(filterState.quarter) === 4 ? 'selected' : ''}>चौथो (वैशाख–असार)</option></select></div>` : ''}
          ` : ''}
          <div><label>स्थानीय तह:</label>
            <select id="f_local" class="input-box" style="width:auto;">
              <option value="ALL">सबै स्थानीय तह</option>
              ${locals.map(l => `<option value="${l}" ${filterState.localLevel === l ? 'selected' : ''}>${l}</option>`).join('')}
            </select>
          </div>
          <div><label>विषय:</label>
            <select id="f_topic" class="input-box" style="width:auto;">
              <option value="ALL">सबै विषय</option>
              ${cfg.topics.map(t => `<option value="${t}" ${filterState.topic === t ? 'selected' : ''}>${t}</option>`).join('')}
            </select>
          </div>
          <div><label>शीर्षक:</label>
            <select id="f_head" class="input-box" style="width:auto;">
              <option value="ALL">सबै शीर्षक</option>
              ${cfg.heads.filter(h => h.active !== false).map(h => `<option value="${h.id}" ${filterState.headId === h.id ? 'selected' : ''}>${h.name}</option>`).join('')}
            </select>
          </div>
          ${isAdmin ? `
            <div><label>फाँट:</label>
              <select id="f_fant" class="input-box" style="width:auto;">
                <option value="ALL">सबै फाँट</option>
                ${cfg.fants.map(f => `<option value="${f}" ${filterState.fant === f ? 'selected' : ''}>${f}</option>`).join('')}
              </select>
            </div>` : ''}
        </div>
      </div>`;
  }

  function bindFilterEvents() {
    const bind = (id, fn) => { const el = document.getElementById(id); if (el) el.onchange = e => { fn(e.target.value); render(); }; };
    bind('f_office', v => filterState.officeCode = v);
    bind('f_period', v => filterState.periodType = v);
    bind('f_date', v => filterState.dateBS = v);
    bind('f_year', v => filterState.year = Number(v));
    bind('f_month', v => filterState.month = Number(v));
    bind('f_aaba', v => filterState.aaba = v);
    bind('f_quarter', v => filterState.quarter = Number(v));
    bind('f_local', v => filterState.localLevel = v);
    bind('f_topic', v => filterState.topic = v);
    bind('f_head', v => filterState.headId = v);
    bind('f_fant', v => filterState.fant = v);
  }

  // ==================== १. ड्यासबोर्ड (Charts + KPIs + पूरा राजस्व तालिका) ====================
  function renderDashboard(cont) {
    const cfg = RajaswoBridge.getOfficeConfig();
    const isAdmin = RajaswoBridge.isRajaswoAdmin();
    const isOwner = typeof DualOfficeAdmin !== 'undefined' && DualOfficeAdmin.isOwner();
    const canBulk = RajaswoBridge.canBulkEntry();
    const myFant = RajaswoBridge.getMyFant();
    const recs = getFilteredRecords();

    let totalRev = 0, totalVoucher = 0, totalCash = 0, totalDocsCount = 0;
    const byHead = {}, byLocal = {}, byDate = {};

    recs.forEach(r => {
      totalDocsCount += Number(r.docCount || 1);
      const dtKey = r.dateBS || r.lines?.[0]?.dateBS || 'अन्य';
      (r.lines || []).forEach(ln => {
        let lnSum = 0;
        Object.entries(ln.amountsByHead || {}).forEach(([hid, amt]) => {
          if (filterState.headId !== 'ALL' && filterState.headId !== hid) return;
          const n = Number(amt || 0);
          if (n <= 0) return;
          lnSum += n;
          byHead[hid] = (byHead[hid] || 0) + n;
        });
        totalRev += lnSum;
        if (ln.payMode === 'cash') totalCash += lnSum; else totalVoucher += lnSum;
        const loc = r.localLevel || 'अन्य';
        byLocal[loc] = (byLocal[loc] || 0) + lnSum;
        byDate[dtKey] = (byDate[dtKey] || 0) + lnSum;
      });
    });

    const cashSummary = RajaswoBridge.computeCashSummary(getScopedOfficeCode(), isAdmin ? filterState.fant : (myFant || 'ALL'));
    const missingNamsari = RajaswoBridge.listMissingNamsariVouchers(getScopedOfficeCode());
    const missingHtml = missingNamsari.length ? `
      <div class="panel no-print" style="background:#fff7ed; border:2px solid #f59e0b;">
        <div class="panel-title" style="color:#9a3412; border-color:#fed7aa;">
          <span>⚠️ भौचर / रसिद भर्न बाँकी "नामसारी भएका" फाइलहरू (${NepaliUtils.toNepNum(missingNamsari.length)} वटा)</span>
          <small>मासिक विवरण नमिल्ला भनी छुटेका फाइल यहाँ सिधै देखिन्छन्</small>
        </div>
        <div style="display:flex; flex-wrap:wrap; gap:8px;">
          ${missingNamsari.slice(0, 12).map((nc, mi) => `
            <div style="background:#fff; border:1px solid #fdba74; border-radius:6px; padding:6px 10px; display:flex; align-items:center; gap:8px; font-size:13px;">
              <span><b>${NepaliUtils.toNepNum(nc.unique_id)}</b> | ${nc.applicant_main || '-'} (मि.नं. ${nc.misil_no || '-'})</span>
              <button type="button" class="btn btn-blue r-fill-missing" data-mi="${mi}" style="padding:3px 9px; font-size:12px;">💰 भर्नुहोस्</button>
            </div>`).join('')}
        </div>
      </div>` : '';

    cont.innerHTML = `
      <div class="hero no-print">
        <div>
          <h2 style="margin:0; font-size:21px;">💰 एकीकृत राजस्व व्यवस्थापन ड्यासबोर्ड</h2>
          <div style="font-size:13.5px; color:#cbd5e1; margin-top:3px;">
            अवधि: <b style="color:#fef08a;">${getPeriodLabel()}</b>
            ${!isAdmin && myFant ? ` | फाँट: <b style="color:#86efac;">${myFant}</b>` : ''}
          </div>
        </div>
        <div style="display:flex; gap:8px; flex-wrap:wrap;">
          <button type="button" onclick="RajaswoApp.openVoucherModal()" class="btn btn-blue">+ भौचर / रसिद ईन्ट्री</button>
          ${canBulk ? `<button type="button" onclick="RajaswoApp.openBulkModal()" class="btn btn-amber">+ एकमुष्ठ (Bulk) ईन्ट्री</button>` : ''}
          <button type="button" onclick="RajaswoApp.openDepositModal()" class="btn btn-green">🏦 बैङ्क दाखिला (बाँकी: रू. ${NepaliUtils.toNepNum(cashSummary.totalRemaining)})</button>
          <button type="button" onclick="RajaswoApp.triggerExcelImport()" class="btn btn-dark">📤 Excel Import</button>
          <button type="button" onclick="RajaswoApp.downloadSampleExcel()" class="btn btn-dark">📄 नमुना Excel</button>
        </div>
      </div>

      ${renderFilterBarHtml(cfg, isAdmin, isOwner)}
      ${missingHtml}

      <div class="kpi-grid no-print">
        <div class="kpi-card" style="border-left:5px solid #2563eb;"><div class="kpi-num">रू. ${NepaliUtils.toNepNum(totalRev)}</div><div class="kpi-lbl">जम्मा राजस्व</div></div>
        <div class="kpi-card" style="border-left:5px solid #0284c7;"><div class="kpi-num">रू. ${NepaliUtils.toNepNum(totalVoucher)}</div><div class="kpi-lbl">बैङ्क भौचर प्राप्त</div></div>
        <div class="kpi-card" style="border-left:5px solid #7c3aed;"><div class="kpi-num">रू. ${NepaliUtils.toNepNum(totalCash)}</div><div class="kpi-lbl">नगद रसिद प्राप्त</div></div>
        <div class="kpi-card" style="border-left:5px solid ${cashSummary.totalRemaining > 0 ? '#dc2626' : '#16a34a'};">
          <div class="kpi-num" style="color:${cashSummary.totalRemaining > 0 ? '#dc2626' : '#16a34a'};">रू. ${NepaliUtils.toNepNum(cashSummary.totalRemaining)}</div>
          <div class="kpi-lbl">बैङ्क दाखिला गर्न बाँकी नगद</div>
        </div>
        <div class="kpi-card" style="border-left:5px solid #d97706;"><div class="kpi-num">${NepaliUtils.toNepNum(totalDocsCount)}</div><div class="kpi-lbl">कुल लिखत / फाइल संख्या</div></div>
      </div>

      <div class="charts-grid no-print">
        <div class="chart-box"><div style="font-weight:700; font-size:13.5px; margin-bottom:4px;">📈 मिति अनुसार राजस्व</div><div class="chart-canvas-wrap"><canvas id="chTrend"></canvas></div></div>
        <div class="chart-box"><div style="font-weight:700; font-size:13.5px; margin-bottom:4px;">🥧 शीर्षक अनुसार राजस्व</div><div class="chart-canvas-wrap"><canvas id="chHead"></canvas></div></div>
        <div class="chart-box"><div style="font-weight:700; font-size:13.5px; margin-bottom:4px;">🏘️ स्थानीय तह अनुसार राजस्व</div><div class="chart-canvas-wrap"><canvas id="chLocal"></canvas></div></div>
      </div>

      <div class="panel">
        <div class="panel-title">
          <span>📋 प्रविष्ट राजस्व विवरण (${NepaliUtils.toNepNum(recs.length)} ईन्ट्री / कुल रू. ${NepaliUtils.toNepNum(totalRev)})</span>
          <div class="no-print" style="display:flex; gap:6px;">
            <button type="button" onclick="RajaswoApp.exportExcel()" class="btn btn-green">📥 Excel Export</button>
            <button type="button" onclick="window.print()" class="btn btn-blue">🖨️ Print</button>
          </div>
        </div>
        <div style="overflow-x:auto;">
          <table class="doc-table">
            <thead>
              <tr><th>क्र.सं.</th><th>प्रकार</th><th>मिति</th><th>फाँट</th><th>विषय</th><th>स्थानीय तह</th><th>बुझाउने / विवरण</th><th>संख्या</th><th>कुल रकम (रू.)</th><th class="no-print">कार्य</th></tr>
            </thead>
            <tbody>
              ${recs.map((r, i) => {
                const tot = sumRecordTotal(r);
                const payer = r.entryType === 'bulk' ? '(एकमुष्ठ)' : (r.lines?.map(l => `${l.payMode === 'cash' ? 'रसिद' : 'भौचर'}: ${l.refNo || '-'} (${l.payerName || '-'})`).join('<br>') || '-');
                return `
                  <tr>
                    <td>${NepaliUtils.toNepNum(i + 1)}</td>
                    <td>${r.entryType === 'bulk' ? '📦 एकमुष्ठ' : '🧾 भौचर/रसिद'}</td>
                    <td>${r.dateBS || r.lines?.[0]?.dateBS || '-'}</td>
                    <td>${r.fantName || '-'}</td>
                    <td>${r.topic || '-'}${r.sourceUid ? `<br><small>(ID: ${NepaliUtils.toNepNum(r.sourceUid)})</small>` : ''}</td>
                    <td>${r.localLevel || '-'}</td>
                    <td style="text-align:left;">${payer}</td>
                    <td>${NepaliUtils.toNepNum(r.docCount || 1)}</td>
                    <td style="text-align:right; font-weight:700;">${NepaliUtils.toNepNum(tot)}</td>
                    <td class="no-print" style="white-space:nowrap;">
                      <button type="button" class="btn btn-blue r-edit-btn" data-id="${r.recordId}" style="padding:3px 8px; font-size:12px;">✏️</button>
                      <button type="button" class="btn btn-red r-del-btn" data-id="${r.recordId}" style="padding:3px 8px; font-size:12px;">🗑️</button>
                    </td>
                  </tr>`;
              }).join('') || '<tr><td colspan="10">कुनै राजस्व विवरण छैन ।</td></tr>'}
            </tbody>
          </table>
        </div>
      </div>
    `;

    bindFilterEvents();


cont.querySelectorAll('.r-fill-missing').forEach(b => {
      b.onclick = () => {
        const nc = missingNamsari[Number(b.dataset.mi)];
        if (!nc) return;
        const p = nc.payload || {};
        const bestLoc = RajaswoBridge.computeMaxAreaLocalLevel(p.lands || [], p.areas || {}, valuationDb).bestLocal || getDistrictLocalLevels()[0] || '';
        const sewa = NepaliUtils.n2e(p.extra?.fee_s || 0);
        const late = p.flags?.late ? NepaliUtils.n2e(p.extra?.fee_l || 0) : 0;
        const labh = Number(p.extra?.labhakar || 0);
        const payer = (p.apps || []).map(a => a.name).filter(Boolean).join(', ') || nc.applicant_main || '';
        const dt = p.meta?.misil_date || NepaliDateTool.getTodayBS()?.formatted || '';
        openVoucherModal({
          entryType: 'voucher',
          sourceType: 'namsari',
          sourceUid: nc.unique_id,
          officeCode: nc.officeCode || RajaswoBridge.getOfficeCode(),
          dateBS: dt,
          fantName: RajaswoBridge.getMyFant() || 'मुद्दा फाँट',
          topic: 'नामसारी',
          localLevel: bestLoc,
          docCount: 1,
          expectedAmounts: { sewa, late, labh },
          lines: [{ payMode: 'voucher', refNo: '', dateBS: dt, payerName: payer, amountsByHead: { sewa, late, labh } }]
        });
      };
    });

    cont.querySelectorAll('.r-edit-btn').forEach(b => {
      b.onclick = () => {
        const rec = RajaswoBridge.listRecords('ALL').find(x => x.recordId === b.dataset.id);
        if (!rec) return;
        if (rec.entryType === 'bulk') openBulkModal(rec); else openVoucherModal(rec);
      };
    });
    cont.querySelectorAll('.r-del-btn').forEach(b => {
      b.onclick = async () => { if (confirm('के तपाईं यो राजस्व ईन्ट्री मेटाउन चाहनुहुन्छ?')) await RajaswoBridge.deleteRecord(b.dataset.id); };
    });

    drawCharts(cfg, byDate, byHead, byLocal);
  }

  function drawCharts(cfg, byDate, byHead, byLocal) {
    if (typeof Chart === 'undefined') return;
    Object.keys(charts).forEach(k => { if (charts[k]) { charts[k].destroy(); charts[k] = null; } });

    const dLabels = Object.keys(byDate).sort().slice(-15);
    charts.trend = new Chart(document.getElementById('chTrend'), {
      type: 'bar',
      data: { labels: dLabels, datasets: [{ label: 'राजस्व (रू.)', data: dLabels.map(l => byDate[l]), backgroundColor: '#2563eb' }] },
      options: { responsive: true, maintainAspectRatio: false, plugins: { legend: { display: false } } }
    });

    const hLabels = [], hVals = [];
    cfg.heads.forEach(h => { if (byHead[h.id] > 0) { hLabels.push(h.name); hVals.push(byHead[h.id]); } });
    charts.head = new Chart(document.getElementById('chHead'), {
      type: 'doughnut',
      data: { labels: hLabels, datasets: [{ data: hVals, backgroundColor: ['#2563eb', '#16a34a', '#d97706', '#7c3aed', '#dc2626', '#0891b2', '#db2777'] }] },
      options: { responsive: true, maintainAspectRatio: false }
    });

    const lLabels = Object.keys(byLocal);
    charts.local = new Chart(document.getElementById('chLocal'), {
      type: 'bar',
      data: { labels: lLabels, datasets: [{ label: 'स्थानीय तह (रू.)', data: lLabels.map(l => byLocal[l]), backgroundColor: '#16a34a' }] },
      options: { responsive: true, maintainAspectRatio: false, plugins: { legend: { display: false } } }
    });
  }

  // ==================== २. विवरण र रिपोर्ट ट्याब (दुई हेडर + कन्टिन्यु क्र.सं. + गतिशील शीर्षक) ====================
  function renderReports(cont) {
    const cfg = RajaswoBridge.getOfficeConfig();
    const isAdmin = RajaswoBridge.isRajaswoAdmin();
    const isOwner = typeof DualOfficeAdmin !== 'undefined' && DualOfficeAdmin.isOwner();
    const recs = getFilteredRecords();
    const deps = getFilteredDeposits();
    const gs = JSON.parse(localStorage.getItem('global_office_settings') || 'null') || { office: 'भूमि प्रशासन कार्यालय', addr: '' };

    const voucherRows = [], cashRows = [], bulkRows = [];
    const usedHeadSet = new Set();

    recs.forEach(r => {
      if (r.entryType === 'bulk') {
        bulkRows.push(r);
        (r.lines || []).forEach(ln => Object.entries(ln.amountsByHead || {}).forEach(([hid, amt]) => { if (Number(amt) > 0) usedHeadSet.add(hid); }));
        return;
      }
      (r.lines || []).forEach(ln => {
        let rowTot = 0;
        const amts = {};
        Object.entries(ln.amountsByHead || {}).forEach(([hid, amt]) => {
          if (filterState.headId !== 'ALL' && filterState.headId !== hid) return;
          const v = Number(amt || 0);
          if (v > 0) { amts[hid] = v; rowTot += v; usedHeadSet.add(hid); }
        });
        if (rowTot <= 0) return;
        const item = { refNo: ln.refNo || '-', dateBS: ln.dateBS || r.dateBS || '-', payerName: ln.payerName || '-', topic: r.topic || '-', amts, rowTot };
        if (ln.payMode === 'cash') cashRows.push(item); else voucherRows.push(item);
      });
      const topicSummary = {};
    recs.forEach(r => {
      const tp = r.topic || 'अन्य';
      if (!topicSummary[tp]) topicSummary[tp] = { count: 0, heads: {} };
      topicSummary[tp].count += Number(r.docCount || 1);
      (r.lines || []).forEach(ln => Object.entries(ln.amountsByHead || {}).forEach(([hid, amt]) => {
        if (filterState.headId !== 'ALL' && filterState.headId !== hid) return;
        topicSummary[tp].heads[hid] = (topicSummary[tp].heads[hid] || 0) + Number(amt || 0);
      }));
    });
    });

    const activeHeads = cfg.heads.filter(h => usedHeadSet.has(h.id));
    const depUsedSet = new Set();
    deps.forEach(d => Object.entries(d.amountsByHead || {}).forEach(([hid, amt]) => { if (Number(amt) > 0) depUsedSet.add(hid); }));
    const depHeads = cfg.heads.filter(h => depUsedSet.has(h.id));

    let sn = 1;
    const renderLineRows = (rows) => rows.map(row => `
      <tr>
        <td>${NepaliUtils.toNepNum(sn++)}</td>
        <td>${row.refNo}</td>
        <td>${row.dateBS}</td>
        <td style="text-align:left;">${row.payerName}</td>
        <td>${row.topic}</td>
        ${activeHeads.map(h => `<td style="text-align:right;">${row.amts[h.id] ? NepaliUtils.toNepNum(row.amts[h.id]) : '-'}</td>`).join('')}
        <td style="text-align:right; font-weight:700;">${NepaliUtils.toNepNum(row.rowTot)}</td>
      </tr>`).join('');

    const sumHeadsRow = (rows, label, colCountBefore) => {
      let grand = 0;
      const cells = activeHeads.map(h => {
        const s = rows.reduce((acc, r) => acc + (r.amts[h.id] || 0), 0);
        grand += s;
        return `<td style="text-align:right;">${NepaliUtils.toNepNum(s)}</td>`;
      }).join('');
      return `<tr style="background:#fefce8; font-weight:700;"><td colspan="${colCountBefore}" style="text-align:right;">${label}</td>${cells}<td style="text-align:right;">${NepaliUtils.toNepNum(grand)}</td></tr>`;
    };

    // स्थानीय तह × शीर्षक Matrix
    const matrix = {};
    recs.forEach(r => {
      const loc = r.localLevel || 'अन्य';
      matrix[loc] = matrix[loc] || {};
      (r.lines || []).forEach(ln => Object.entries(ln.amountsByHead || {}).forEach(([hid, amt]) => {
        if (filterState.headId !== 'ALL' && filterState.headId !== hid) return;
        matrix[loc][hid] = (matrix[loc][hid] || 0) + Number(amt || 0);
      }));
    });

    cont.innerHTML = `
      ${renderFilterBarHtml(cfg, isAdmin, isOwner)}

      <div class="panel">
        <div class="print-only-hdr" style="display:none; text-align:center; margin-bottom:10px;">
          <h2 style="margin:0;">${gs.office} — ${gs.addr}</h2>
          <h3 style="margin:3px 0;">राजस्व प्रतिवेदन (${getPeriodLabel()}) ${filterState.fant !== 'ALL' ? `— ${filterState.fant}` : ''}</h3>
        </div>

        <div class="panel-title">
          <span>📑 १. भौचर / रसिद विवरण (${getPeriodLabel()})</span>
          <div class="no-print" style="display:flex; gap:8px;">
            <button type="button" onclick="RajaswoApp.exportExcel()" class="btn btn-green">📥 Excel Export</button>
            <button type="button" onclick="window.print()" class="btn btn-blue">🖨️ रिपोर्ट Print</button>
          </div>
        </div>

        <table class="doc-table">
          ${voucherRows.length ? `
            <thead><tr><th>क्र.सं.</th><th>भौचर नं.</th><th>मिति</th><th>बुझाउनेको नाम</th><th>विषय</th>${activeHeads.map(h => `<th>${h.name}</th>`).join('')}<th>कुल रकम</th></tr></thead>
            <tbody>${renderLineRows(voucherRows)}${sumHeadsRow(voucherRows, 'भौचर जम्मा:', 5)}</tbody>
          ` : ''}
          ${cashRows.length ? `
            <thead><tr><th>क्र.सं.</th><th>रसिद नं. (नगद)</th><th>मिति</th><th>बुझाउनेको नाम</th><th>विषय</th>${activeHeads.map(h => `<th>${h.name}</th>`).join('')}<th>कुल रकम</th></tr></thead>
            <tbody>${renderLineRows(cashRows)}${sumHeadsRow(cashRows, 'नगद रसिद जम्मा:', 5)}</tbody>
          ` : ''}
          ${(!voucherRows.length && !cashRows.length) ? '<tr><td>व्यक्तिगत भौचर/रसिद ईन्ट्री छैन ।</td></tr>' : ''}
        </table>

        ${bulkRows.length ? `
          <div style="font-weight:700; margin:12px 0 6px 0;">एकमुष्ठ (Bulk) प्रविष्टि विवरण:</div>
          <table class="doc-table">
            <thead><tr><th>क्र.सं.</th><th>मिति</th><th>फाँट</th><th>विषय</th><th>स्थानीय तह</th><th>संख्या</th><th>माध्यम</th>${activeHeads.map(h => `<th>${h.name}</th>`).join('')}<th>कुल रकम</th></tr></thead>
            <tbody>
              ${bulkRows.map((r, bi) => {
                const ln = r.lines?.[0] || {}, amts = ln.amountsByHead || {};
                const tot = activeHeads.reduce((a, h) => a + Number(amts[h.id] || 0), 0);
                return `<tr><td>${NepaliUtils.toNepNum(bi + 1)}</td><td>${r.dateBS}</td><td>${r.fantName || '-'}</td><td>${r.topic}</td><td>${r.localLevel || '-'}</td><td>${NepaliUtils.toNepNum(r.docCount || 1)}</td><td>${ln.payMode === 'cash' ? 'नगद' : 'भौचर'}</td>${activeHeads.map(h => `<td style="text-align:right;">${amts[h.id] ? NepaliUtils.toNepNum(amts[h.id]) : '-'}</td>`).join('')}<td style="text-align:right; font-weight:700;">${NepaliUtils.toNepNum(tot)}</td></tr>`;
              }).join('')}
            </tbody>
          </table>` : ''}
      </div>

      <div class="panel">
        <div class="panel-title"><span>🏦 २. कार्यालय / फाँटबाट नगद बैङ्क दाखिला रिपोर्ट</span></div>
        <table class="doc-table">
          <thead><tr><th>क्र.सं.</th><th>भौचर नं.</th><th>मिति</th><th>फाँट / दाखिला गर्ने</th>${depHeads.map(h => `<th>${h.name}</th>`).join('')}<th>कुल रकम</th></tr></thead>
          <tbody>
            ${deps.map((d, i) => {
              const amts = d.amountsByHead || {};
              const rowTot = depHeads.reduce((a, h) => a + Number(amts[h.id] || 0), 0);
              return `<tr><td>${NepaliUtils.toNepNum(i + 1)}</td><td>${d.voucherNo || '-'}</td><td>${d.dateBS || '-'}</td><td>${d.fantName || '-'} (${d.depositorName || '-'})</td>${depHeads.map(h => `<td style="text-align:right;">${amts[h.id] ? NepaliUtils.toNepNum(amts[h.id]) : '-'}</td>`).join('')}<td style="text-align:right; font-weight:700;">${NepaliUtils.toNepNum(rowTot)}</td></tr>`;
            }).join('') || `<tr><td colspan="${5 + depHeads.length}">कुनै बैङ्क दाखिला विवरण छैन ।</td></tr>`}
          </tbody>
        </table>
      </div>

      <div class="panel">
        <div class="panel-title"><span>🏘️ ३. स्थानीय तह × राजस्व शीर्षक सारांश (Matrix)</span></div>
        <table class="doc-table">
          <thead><tr><th>स्थानीय तह</th>${activeHeads.map(h => `<th>${h.name}</th>`).join('')}<th>जम्मा रकम (रू.)</th></tr></thead>
          <tbody>
            ${Object.keys(matrix).map(loc => {
              let rowTot = 0;
              const cells = activeHeads.map(h => { const v = matrix[loc][h.id] || 0; rowTot += v; return `<td style="text-align:right;">${NepaliUtils.toNepNum(v)}</td>`; }).join('');
              return `<tr><td style="text-align:left; font-weight:700;">${loc}</td>${cells}<td style="text-align:right; font-weight:700;">${NepaliUtils.toNepNum(rowTot)}</td></tr>`;
            }).join('') || `<tr><td colspan="${2 + activeHeads.length}">डाटा छैन ।</td></tr>`}
          </tbody>
        </table>
      </div>

<div class="panel">
        <div class="panel-title"><span>📊 ४. विषयगत लिखत/फाइल संख्या र राजस्व शीर्षक सारांश</span></div>
        <table class="doc-table">
          <thead><tr><th>क्र.सं.</th><th>विषय</th><th>जम्मा संख्या</th>${activeHeads.map(h => `<th>${h.name}</th>`).join('')}<th>कुल राजस्व (रू.)</th></tr></thead>
          <tbody>
            ${Object.entries(topicSummary).map(([tp, d], ti) => {
              let rowTot = 0;
              const cells = activeHeads.map(h => { const v = d.heads[h.id] || 0; rowTot += v; return `<td style="text-align:right;">${NepaliUtils.toNepNum(v)}</td>`; }).join('');
              return `<tr><td>${NepaliUtils.toNepNum(ti + 1)}</td><td style="text-align:left; font-weight:700;">${tp}</td><td><b>${NepaliUtils.toNepNum(d.count)}</b></td>${cells}<td style="text-align:right; font-weight:700;">${NepaliUtils.toNepNum(rowTot)}</td></tr>`;
            }).join('') || `<tr><td colspan="${4 + activeHeads.length}">डाटा छैन ।</td></tr>`}
          </tbody>
        </table>
      </div>

    `;
    bindFilterEvents();
  }

  // ==================== ३. सेटिङ ट्याब (फाँट, विशेष फाँट, कर्मचारी अधिकार, राजस्व शीर्षक) ====================
  async function renderSettings(cont) {
    if (!RajaswoBridge.isRajaswoAdmin()) {
      cont.innerHTML = `<div class="panel" style="color:#dc2626;">यो ट्याब केवल Office Admin, Owner, वा विशेष फाँट का कर्मचारीका लागि मात्र हो।</div>`;
      return;
    }
    const cfg = RajaswoBridge.getOfficeConfig();
    if (!cachedOfficeUsers.length && DualCloudSync.getCurrentUser()) {
      try { cachedOfficeUsers = await RajaswoBridge.fetchOfficeUsers(); } catch {}
    }

    cont.innerHTML = `
      <div class="row-2">
        <div class="panel">
          <div class="panel-title"><span>🏢 १. कार्यालयका फाँटहरू र विशेष फाँट सेटिङ</span></div>
          <div class="flex-row">
            <input type="text" id="set_new_fant" class="input-box" placeholder="नयाँ फाँटको नाम (उदा: तामेली फाँट)" style="flex:1;">
            <button type="button" id="set_add_fant_btn" class="btn btn-blue">+ थप्नुहोस्</button>
          </div>
          <div style="margin-bottom:10px;">
            ${cfg.fants.map((f, i) => `
              <span style="display:inline-flex; align-items:center; gap:6px; background:#eff6ff; border:1px solid #93c5fd; padding:3px 10px; border-radius:16px; margin:3px; font-size:13.5px;">
                ${f} <span class="set-del-fant" data-i="${i}" style="color:#dc2626; cursor:pointer; font-weight:bold;">×</span>
              </span>`).join('')}
          </div>
          <label>विशेष फाँट (यस फाँटका कर्मचारीले राजस्व पोर्टलमा Admin अधिकार पाउनेछन्):</label>
          <div class="flex-row">
            <select id="set_admin_fant" class="input-box" style="flex:1;">
              <option value="">-- कुनै विशेष फाँट छैन --</option>
              ${cfg.fants.map(f => `<option value="${f}" ${cfg.adminFant === f ? 'selected' : ''}>${f}</option>`).join('')}
            </select>
            <button type="button" id="set_save_fant_btn" class="btn btn-green">💾 फाँट सेभ</button>
          </div>
        </div>

        <div class="panel">
          <div class="panel-title"><span>🏷️ २. राजस्व शीर्षक र विषय व्यवस्थापन</span></div>
          <div class="flex-row">
            <input type="text" id="set_new_head" class="input-box" placeholder="नयाँ शीर्षक (उदा: पुर्जा दस्तुर)" style="flex:1;">
            <button type="button" id="set_add_head_btn" class="btn btn-blue">+ शीर्षक थप्नुहोस्</button>
          </div>
          <div style="margin-bottom:10px;">
            ${cfg.heads.map((h, i) => `
              <span style="display:inline-flex; align-items:center; gap:6px; background:#f0fdf4; border:1px solid #86efac; padding:3px 10px; border-radius:16px; margin:3px; font-size:13.5px;">
                ${h.name} ${i >= 5 ? `<span class="set-del-head" data-i="${i}" style="color:#dc2626; cursor:pointer; font-weight:bold;">×</span>` : ''}
              </span>`).join('')}
          </div>
          <div class="flex-row">
            <input type="text" id="set_new_topic" class="input-box" placeholder="नयाँ विषय (उदा: जग्गा नामसारी संशोधन)" style="flex:1;">
            <button type="button" id="set_add_topic_btn" class="btn btn-amber">+ विषय थप्नुहोस्</button>
          </div>
          <div>${cfg.topics.map((t, i) => `<span style="display:inline-flex; align-items:center; gap:5px; background:#fefce8; border:1px solid #facc15; padding:2px 9px; border-radius:14px; margin:2px; font-size:13px;">${t} <span class="set-del-topic" data-i="${i}" style="color:#dc2626; cursor:pointer; font-weight:bold;">×</span></span>`).join('')}</div>
        </div>
      </div>

      <div class="panel">
        <div class="panel-title">
          <span>👥 ३. कार्यालयका कर्मचारीहरूलाई फाँट र एकमुष्ठ (Bulk) इन्ट्री अधिकार तोक्नुहोस्</span>
          <button type="button" id="set_save_users_btn" class="btn btn-green">💾 कर्मचारी सेटिङ सेभ गर्नुहोस्</button>
        </div>
        <table class="doc-table">
          <thead><tr><th>कर्मचारीको नाम (पद)</th><th>Email</th><th>रोल</th><th>तोकिएको फाँट</th><th>एकमुष्ठ (Bulk) इन्ट्री अधिकार</th></tr></thead>
          <tbody>
            ${cachedOfficeUsers.map(u => {
              const em = (u.email || '').toLowerCase();
              const curFant = cfg.userFantMap[em] || '';
              const curBulk = !!cfg.userBulkMap[em];
              return `
                <tr>
                  <td><b>${u.name || '-'}</b> (${u.pad || '-'})</td>
                  <td>${u.email}</td>
                  <td>${u.role}</td>
                  <td>
                    <select class="input-box set-ufant" data-email="${em}" style="margin:0;">
                      <option value="">-- फाँट तोक्नुहोस् --</option>
                      ${cfg.fants.map(f => `<option value="${f}" ${curFant === f ? 'selected' : ''}>${f}</option>`).join('')}
                    </select>
                  </td>
                  <td><input type="checkbox" class="set-ubulk" data-email="${em}" ${curBulk ? 'checked' : ''} style="transform:scale(1.4);"></td>
                </tr>`;
            }).join('') || '<tr><td colspan="5">अनलाइन लगइन भएपछि यहाँ यस कार्यालयका सबै कर्मचारीको सूची आउँछ ।</td></tr>'}
          </tbody>
        </table>
      </div>
    `;

    cont.querySelector('#set_add_fant_btn').onclick = async () => {
      const v = cont.querySelector('#set_new_fant').value.trim(); if (!v) return;
      if (!cfg.fants.includes(v)) cfg.fants.push(v);
      await RajaswoBridge.saveOfficeConfig(cfg);
    };
    cont.querySelectorAll('.set-del-fant').forEach(el => {
      el.onclick = async () => { cfg.fants.splice(Number(el.dataset.i), 1); await RajaswoBridge.saveOfficeConfig(cfg); };
    });
    cont.querySelector('#set_save_fant_btn').onclick = async () => {
      cfg.adminFant = cont.querySelector('#set_admin_fant').value;
      await RajaswoBridge.saveOfficeConfig(cfg);
      alert('✅ फाँट र विशेष फाँट सेभ भयो !');
    };

    cont.querySelector('#set_add_head_btn').onclick = async () => {
      const name = cont.querySelector('#set_new_head').value.trim(); if (!name) return;
      cfg.heads.push({ id: 'h_' + Date.now(), name, order: cfg.heads.length + 1, active: true });
      await RajaswoBridge.saveOfficeConfig(cfg);
    };
    cont.querySelectorAll('.set-del-head').forEach(el => {
      el.onclick = async () => { cfg.heads.splice(Number(el.dataset.i), 1); await RajaswoBridge.saveOfficeConfig(cfg); };
    });

    cont.querySelector('#set_add_topic_btn').onclick = async () => {
      const name = cont.querySelector('#set_new_topic').value.trim(); if (!name) return;
      if (!cfg.topics.includes(name)) cfg.topics.push(name);
      await RajaswoBridge.saveOfficeConfig(cfg);
    };
    cont.querySelectorAll('.set-del-topic').forEach(el => {
      el.onclick = async () => { cfg.topics.splice(Number(el.dataset.i), 1); await RajaswoBridge.saveOfficeConfig(cfg); };
    });

    cont.querySelector('#set_save_users_btn').onclick = async () => {
      cont.querySelectorAll('.set-ufant').forEach(sel => { cfg.userFantMap[sel.dataset.email] = sel.value; });
      cont.querySelectorAll('.set-ubulk').forEach(cb => { cfg.userBulkMap[cb.dataset.email] = cb.checked; });
      await RajaswoBridge.saveOfficeConfig(cfg);
      alert('✅ कर्मचारीको फाँट र एकमुष्ठ अधिकार सुरक्षित सेभ भयो !');
    };
  }

  // ==================== ४. व्यक्तिगत भौचर / नगद रसिद ईन्ट्री Modal ====================
  function openVoucherModal(existingRec = null) {
    const cfg = RajaswoBridge.getOfficeConfig();
    const isAdmin = RajaswoBridge.isRajaswoAdmin();
    const myFant = RajaswoBridge.getMyFant();
    const todayStr = NepaliDateTool.getTodayBS()?.formatted || '';
    const locals = getDistrictLocalLevels();

    const rec = existingRec ? JSON.parse(JSON.stringify(existingRec)) : {
      entryType: 'voucher',
      dateBS: todayStr,
      fantName: myFant || cfg.fants[0] || '',
      topic: cfg.topics[0] || 'नामसारी',
      localLevel: locals[0] || '',
      sourceUid: '',
      docCount: 1,
      lines: [{ payMode: 'voucher', refNo: '', dateBS: todayStr, payerName: '', amountsByHead: {} }]
    };

    document.getElementById('rEntryTitle').textContent = existingRec ? '✏️ भौचर / रसिद सच्याउनुहोस्' : '🧾 नयाँ भौचर / नगद रसिद ईन्ट्री';
    const body = document.getElementById('rEntryBody');

    const renderBody = () => {
      body.innerHTML = `
        <div class="row-3">
          <div><label>विषय:</label><select id="ve_topic" class="input-box">${cfg.topics.map(t => `<option value="${t}" ${rec.topic === t ? 'selected' : ''}>${t}</option>`).join('')}</select></div>
          <div><label>स्थानीय तह:</label>
            <select id="ve_local" class="input-box">
              ${locals.map(l => `<option value="${l}" ${rec.localLevel === l ? 'selected' : ''}>${l}</option>`).join('')}
              <option value="अन्य" ${rec.localLevel === 'अन्य' ? 'selected' : ''}>अन्य</option>
            </select>
          </div>
          <div><label>फाँट:</label>
            <select id="ve_fant" class="input-box" ${isAdmin ? '' : 'disabled'}>
              ${cfg.fants.map(f => `<option value="${f}" ${rec.fantName === f ? 'selected' : ''}>${f}</option>`).join('')}
            </select>
          </div>
        </div>
        <div class="row-2">
          <div><label>मुख्य मिति (BS):</label><input type="text" id="ve_date" class="input-box bs-date-input" maxlength="10" value="${rec.dateBS || ''}"></div>
          <div><label>फाइल नं. / Unique ID (ऐच्छिक):</label><input type="text" id="ve_uid" class="input-box no-nepali" value="${rec.sourceUid || ''}" placeholder="उदा: 105-8384"></div>
        </div>

        <div style="display:flex; justify-content:space-between; align-items:center; margin:8px 0;">
          <b>भौचर / नगद रसिद लाइनहरू (एउटै वा अलग–अलग भौचर/रसिद):</b>
          <button type="button" id="ve_add_line" class="btn btn-blue" style="padding:4px 10px;">+ अर्को भौचर/रसिद थप्नुहोस्</button>
        </div>

        ${rec.lines.map((ln, li) => `
          <div style="background:#f8fafc; border:1px solid #cbd5e1; border-radius:8px; padding:10px; margin-bottom:8px;">
            <div style="display:grid; grid-template-columns:1.1fr 1fr 1fr 1.5fr auto; gap:6px; align-items:end; margin-bottom:8px;">
              <div><label>माध्यम:</label><select class="input-box vl-mode" data-i="${li}" style="margin:0;"><option value="voucher" ${ln.payMode !== 'cash' ? 'selected' : ''}>🏦 बैङ्क भौचर</option><option value="cash" ${ln.payMode === 'cash' ? 'selected' : ''}>💵 नगद रसिद</option></select></div>
              <div><label>${ln.payMode === 'cash' ? 'रसिद नं.' : 'भौचर नं.'}:</label><input type="text" class="input-box vl-in" data-i="${li}" data-f="refNo" value="${ln.refNo || ''}" style="margin:0;"></div>
              <div><label>मिति:</label><input type="text" class="input-box bs-date-input vl-in" maxlength="10" data-i="${li}" data-f="dateBS" value="${ln.dateBS || rec.dateBS}" style="margin:0;"></div>
              <div><label>बुझाउनेको नाम:</label><input type="text" class="input-box vl-in" data-i="${li}" data-f="payerName" value="${ln.payerName || ''}" style="margin:0;"></div>
              ${rec.lines.length > 1 ? `<button type="button" class="btn btn-red vl-del" data-i="${li}" style="padding:6px 10px;">×</button>` : '<span></span>'}
            </div>
            <div style="display:grid; grid-template-columns:repeat(auto-fit, minmax(130px, 1fr)); gap:6px;">
              ${cfg.heads.map(h => `
                <div><label>${h.name}:</label><input type="text" class="input-box vl-amt" data-i="${li}" data-h="${h.id}" value="${ln.amountsByHead?.[h.id] ? NepaliUtils.toNepNum(ln.amountsByHead[h.id]) : ''}" placeholder="०" style="margin:0;"></div>
              `).join('')}
            </div>
          </div>
        `).join('')}

        <div style="text-align:right; margin-top:10px;">
          <button type="button" id="ve_save_btn" class="btn btn-green" style="padding:9px 24px; font-size:15px;">💾 राजस्व सेभ गर्नुहोस्</button>
        </div>
      `;

      body.querySelector('#ve_topic').onchange = e => { rec.topic = e.target.value; };
      body.querySelector('#ve_local').onchange = e => { rec.localLevel = e.target.value; };
      body.querySelector('#ve_fant').onchange = e => { rec.fantName = e.target.value; };
      body.querySelector('#ve_date').oninput = e => { rec.dateBS = e.target.value; };
      body.querySelector('#ve_uid').oninput = e => { rec.sourceUid = e.target.value; };
      body.querySelector('#ve_add_line').onclick = () => {
        rec.lines.push({ payMode: 'voucher', refNo: '', dateBS: rec.dateBS, payerName: rec.lines[0]?.payerName || '', amountsByHead: {} });
        renderBody();
      };
      body.querySelectorAll('.vl-mode').forEach(sel => { sel.onchange = e => { rec.lines[Number(sel.dataset.i)].payMode = e.target.value; renderBody(); }; });
      body.querySelectorAll('.vl-del').forEach(b => { b.onclick = () => { rec.lines.splice(Number(b.dataset.i), 1); renderBody(); }; });
      body.querySelectorAll('.vl-in').forEach(inp => { inp.oninput = e => { rec.lines[Number(inp.dataset.i)][inp.dataset.f] = e.target.value; }; });
      body.querySelectorAll('.vl-amt').forEach(inp => {
        inp.oninput = e => {
          const i = Number(inp.dataset.i), h = inp.dataset.h;
          rec.lines[i].amountsByHead = rec.lines[i].amountsByHead || {};
          rec.lines[i].amountsByHead[h] = NepaliUtils.n2e(e.target.value);
        };
      });
      body.querySelector('#ve_save_btn').onclick = async () => {
        await RajaswoBridge.saveRecord(rec);
        closeEntryModal();
      };
    };

    renderBody();
    document.getElementById('rEntryOverlay').style.display = 'block';
    document.getElementById('rEntryModal').style.display = 'flex';
  }

  // ==================== ५. एकमुष्ठ (Bulk) ईन्ट्री Modal ====================
  function openBulkModal(existingRec = null) {
    if (!RajaswoBridge.canBulkEntry()) return alert('तपाईंलाई एकमुष्ठ ईन्ट्री अधिकार छैन ।');
    const cfg = RajaswoBridge.getOfficeConfig();
    const isAdmin = RajaswoBridge.isRajaswoAdmin();
    const myFant = RajaswoBridge.getMyFant();
    const todayStr = NepaliDateTool.getTodayBS()?.formatted || '';
    const locals = getDistrictLocalLevels();
    const ms = NepaliDateTool.NEP_MONTHS || [];
    const curBS = NepaliDateTool.getTodayBS() || { year: 2083, month: 8 };
    // rec मा महिना ड्रपडाउनबाट dateBS अटो मिलाउन:

    const rec = existingRec ? JSON.parse(JSON.stringify(existingRec)) : {
      entryType: 'bulk',
      dateBS: todayStr,
      fantName: myFant || cfg.fants[0] || '',
      topic: cfg.topics[0] || 'रजिष्ट्रेशन',
      localLevel: locals[0] || '',
      docCount: 1,
      
      lines: [{ payMode: 'voucher', refNo: '', dateBS: todayStr, payerName: 'एकमुष्ठ', amountsByHead: {} }]
      
    };

    document.getElementById('rEntryTitle').textContent = '📦 एकमुष्ठ (Bulk) राजस्व ईन्ट्री (भौचर नं. नचाहिने)';
    const body = document.getElementById('rEntryBody');
    const ln = rec.lines[0];

    body.innerHTML = `
      <div class="row-3">
        <div><label>मिति (BS):</label><input type="text" id="bk_date" class="input-box bs-date-input" maxlength="10" value="${rec.dateBS}"></div>
        <div><label>फाँट:</label><select id="bk_fant" class="input-box" ${isAdmin ? '' : 'disabled'}>${cfg.fants.map(f => `<option value="${f}" ${rec.fantName === f ? 'selected' : ''}>${f}</option>`).join('')}</select></div>
        <div><label>विषय:</label><select id="bk_topic" class="input-box">${cfg.topics.map(t => `<option value="${t}" ${rec.topic === t ? 'selected' : ''}>${t}</option>`).join('')}</select></div>
      </div>
      <div class="row-3">
<option value="सबै स्थानीय तह" ${rec.localLevel === 'सबै स्थानीय तह' ? 'selected' : ''}>🌐 सबै स्थानीय तह (एकमुष्ठ)</option>
        <div><label>लिखत / फाइल संख्या:</label><input type="text" id="bk_cnt" class="input-box" value="${NepaliUtils.toNepNum(rec.docCount || 1)}"></div>
        <div><label>माध्यम:</label><select id="bk_mode" class="input-box"><option value="voucher" ${ln.payMode !== 'cash' ? 'selected' : ''}>🏦 बैङ्क भौचर</option><option value="cash" ${ln.payMode === 'cash' ? 'selected' : ''}>💵 नगद</option></select></div>
      </div>
      <div style="display:grid; grid-template-columns:repeat(auto-fit, minmax(150px, 1fr)); gap:8px; margin-top:8px;">
        ${cfg.heads.map(h => `<div><label>${h.name} (रू.):</label><input type="text" class="input-box bk-amt" data-h="${h.id}" value="${ln.amountsByHead?.[h.id] ? NepaliUtils.toNepNum(ln.amountsByHead[h.id]) : ''}" placeholder="०"></div>`).join('')}
      </div>
      <div style="text-align:right; margin-top:12px;"><button type="button" id="bk_save" class="btn btn-green" style="padding:9px 24px;">💾 सेभ गर्नुहोस्</button></div>
    `;

    body.querySelector('#bk_date').oninput = e => { rec.dateBS = e.target.value; ln.dateBS = e.target.value; };
    body.querySelector('#bk_fant').onchange = e => { rec.fantName = e.target.value; };
    body.querySelector('#bk_topic').onchange = e => { rec.topic = e.target.value; };
    body.querySelector('#bk_local').onchange = e => { rec.localLevel = e.target.value; };
    body.querySelector('#bk_cnt').oninput = e => { rec.docCount = NepaliUtils.n2e(e.target.value) || 1; };
    body.querySelector('#bk_mode').onchange = e => { ln.payMode = e.target.value; };
    body.querySelectorAll('.bk-amt').forEach(inp => {
      inp.oninput = e => { ln.amountsByHead[inp.dataset.h] = NepaliUtils.n2e(e.target.value); };
    });
    body.querySelector('#bk_save').onclick = async () => { await RajaswoBridge.saveRecord(rec); closeEntryModal(); };

    document.getElementById('rEntryOverlay').style.display = 'block';
    document.getElementById('rEntryModal').style.display = 'flex';
  }

  function closeEntryModal() {
    document.getElementById('rEntryOverlay').style.display = 'none';
    document.getElementById('rEntryModal').style.display = 'none';
  }

  // ==================== ६. नगद बैङ्क दाखिला Modal ====================
  function openDepositModal() {
    const cfg = RajaswoBridge.getOfficeConfig();
    const isAdmin = RajaswoBridge.isRajaswoAdmin();
    const myFant = RajaswoBridge.getMyFant();
    const todayStr = NepaliDateTool.getTodayBS()?.formatted || '';
    let selectedFant = isAdmin ? (filterState.fant !== 'ALL' ? filterState.fant : (myFant || cfg.fants[0])) : (myFant || cfg.fants[0]);

    const body = document.getElementById('rDepBody');
    const renderDep = () => {
      const cash = RajaswoBridge.computeCashSummary(RajaswoBridge.getOfficeCode(), selectedFant);
      const pendingHeads = cfg.heads.filter(h => (cash.remainingByHead[h.id] || 0) > 0);
      const myProf = RajaswoBridge.getMyProfile();

      body.innerHTML = `
        <div class="row-2" style="background:#f0fdf4; border:1px solid #86efac; padding:10px; border-radius:8px; margin-bottom:10px;">
          <div>
            <label>कुन फाँटको नगद दाखिला गर्ने?</label>
            <select id="dp_fant" class="input-box" ${isAdmin ? '' : 'disabled'}>
              ${cfg.fants.map(f => `<option value="${f}" ${selectedFant === f ? 'selected' : ''}>${f}</option>`).join('')}
            </select>
          </div>
          <div style="font-size:14px; padding-top:16px;">
            बाँकी नगद: <b style="color:#dc2626; font-size:18px;">रू. ${NepaliUtils.toNepNum(cash.totalRemaining)}</b>
          </div>
        </div>

        ${pendingHeads.length ? `
          <div class="row-3">
            <div><label>दाखिला भौचर नं.:</label><input type="text" id="dp_vno" class="input-box" placeholder="भौचर नं."></div>
            <div><label>दाखिला मिति (BS):</label><input type="text" id="dp_date" class="input-box bs-date-input" maxlength="10" value="${todayStr}"></div>
            <div><label>बुझाउने कर्मचारी:</label><input type="text" id="dp_person" class="input-box" value="${myProf?.name || ''}"></div>
          </div>
          <div style="font-weight:700; margin:8px 0;">नगद प्राप्त भएका शीर्षकहरूमध्ये दाखिला रकम राख्नुहोस्:</div>
          <div style="display:grid; grid-template-columns:repeat(auto-fit, minmax(180px, 1fr)); gap:8px;">
            ${pendingHeads.map(h => `
              <div style="background:#f8fafc; border:1px solid #cbd5e1; padding:8px; border-radius:6px;">
                <label>${h.name} (बाँकी: रू. ${NepaliUtils.toNepNum(cash.remainingByHead[h.id])})</label>
                <input type="text" class="input-box dp-amt" data-h="${h.id}" value="${NepaliUtils.toNepNum(cash.remainingByHead[h.id])}" style="margin:0;">
              </div>`).join('')}
          </div>
          <div style="text-align:right; margin-top:12px;">
            <button type="button" id="dp_save_btn" class="btn btn-green" style="padding:9px 22px;">✅ बैङ्क दाखिला सेभ गर्नुहोस्</button>
          </div>
        ` : `<div style="padding:20px; text-align:center; color:#166534; font-weight:700;">यस फाँटमा बैङ्क दाखिला गर्न बाँकी नगद छैन ।</div>`}
      `;

      body.querySelector('#dp_fant').onchange = e => { selectedFant = e.target.value; renderDep(); };
      const saveBtn = body.querySelector('#dp_save_btn');
      if (saveBtn) {
        saveBtn.onclick = async () => {
          const voucherNo = body.querySelector('#dp_vno').value.trim();
          const dateBS = body.querySelector('#dp_date').value.trim();
          const depositorName = body.querySelector('#dp_person').value.trim();
          if (!voucherNo || !dateBS) return alert('दाखिला भौचर नं. र मिति भर्नुहोस् ।');
          const amountsByHead = {};
          let total = 0;
          body.querySelectorAll('.dp-amt').forEach(inp => {
            const val = NepaliUtils.n2e(inp.value);
            if (val > 0) { amountsByHead[inp.dataset.h] = val; total += val; }
          });
          if (total <= 0) return alert('कम्तिमा एक शीर्षकमा रकम भर्नुहोस् ।');
          await RajaswoBridge.saveDeposit({ fantName: selectedFant, voucherNo, dateBS, depositorName, amountsByHead });
          alert(`✅ रू. ${NepaliUtils.toNepNum(total)} बैङ्क दाखिला दर्ता भयो !`);
          closeDepositModal();
        };
      }
    };

    renderDep();
    document.getElementById('rDepOverlay').style.display = 'block';
    document.getElementById('rDepModal').style.display = 'flex';
  }

  function closeDepositModal() {
    document.getElementById('rDepOverlay').style.display = 'none';
    document.getElementById('rDepModal').style.display = 'none';
  }

  // ==================== ७. Excel Export / Import / Sample ====================
  function exportExcel() {
    const cfg = RajaswoBridge.getOfficeConfig();
    const recs = getFilteredRecords();
    const rows = [];
    recs.forEach(r => {
      (r.lines || []).forEach(ln => {
        const obj = {
          'प्रकार': r.entryType === 'bulk' ? 'एकमुष्ठ' : (ln.payMode === 'cash' ? 'नगद रसिद' : 'भौचर'),
          'भौचर/रसिद नं.': ln.refNo || '',
          'मिति': ln.dateBS || r.dateBS || '',
          'फाँट': r.fantName || '',
          'विषय': r.topic || '',
          'स्थानीय तह': r.localLevel || '',
          'बुझाउनेको नाम': ln.payerName || '',
          'लिखत संख्या': r.docCount || 1
        };
        let tot = 0;
        cfg.heads.forEach(h => { const v = Number(ln.amountsByHead?.[h.id] || 0); obj[h.name] = v; tot += v; });
        obj['कुल रकम'] = tot;
        rows.push(obj);
      });
    });

    if (typeof XLSX !== 'undefined') {
      const ws = XLSX.utils.json_to_sheet(rows);
      const wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, ws, 'Rajaswo');
      XLSX.writeFile(wb, `rajaswo_${filterState.aaba}.xlsx`);
    }
  }

  function downloadSampleExcel() {
    if (typeof XLSX === 'undefined') return alert('XLSX library लोड भएको छैन ।');
    const cfg = RajaswoBridge.getOfficeConfig();
    const row = { 'प्रकार': 'भौचर', 'भौचर/रसिद नं.': '१०१', 'मिति': NepaliDateTool.getTodayBS()?.formatted || '२०८३।०९।०३', 'फाँट': cfg.fants[0] || '', 'विषय': 'नामसारी', 'स्थानीय तह': getDistrictLocalLevels()[0] || '', 'बुझाउनेको नाम': 'उदाहरण नाम', 'लिखत संख्या': 1 };
    cfg.heads.forEach(h => { row[h.name] = 0; });
    const ws = XLSX.utils.json_to_sheet([row]);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Sample');
    XLSX.writeFile(wb, 'rajaswo_import_sample.xlsx');
  }

  function triggerExcelImport() {
    const inp = document.getElementById('rExcelFileInput');
    inp.value = '';
    inp.onchange = async (e) => {
      const file = e.target.files?.[0];
      if (!file || typeof XLSX === 'undefined') return;
      const buf = await file.arrayBuffer();
      const wb = XLSX.read(buf);
      const rows = XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]] || {});
      if (!rows.length) return alert('Excel खाली छ ।');
      const cfg = RajaswoBridge.getOfficeConfig();
      const myFant = RajaswoBridge.getMyFant();
      let imported = 0;

      for (const row of rows) {
        const typeStr = String(row['प्रकार'] || row['type'] || '').trim();
        const isBulk = typeStr.includes('एकमुष्ठ') || typeStr.toLowerCase() === 'bulk';
        const isCash = typeStr.includes('नगद') || typeStr.includes('रसिद') || typeStr.toLowerCase() === 'cash';
        const dateBS = NepaliUtils.toNep(String(row['मिति'] || row['date'] || NepaliDateTool.getTodayBS()?.formatted || ''));
        const amountsByHead = {};
        let sum = 0;
        cfg.heads.forEach(h => {
          const val = NepaliUtils.n2e(row[h.name] ?? row[h.id] ?? 0);
          if (val > 0) { amountsByHead[h.id] = val; sum += val; }
        });
        if (sum <= 0) continue;

        await RajaswoBridge.saveRecord({
          entryType: isBulk ? 'bulk' : 'voucher',
          dateBS,
          fantName: String(row['फाँट'] || myFant || cfg.fants[0] || ''),
          topic: String(row['विषय'] || 'अन्य'),
          localLevel: String(row['स्थानीय तह'] || ''),
          docCount: NepaliUtils.n2e(row['लिखत संख्या'] || 1) || 1,
          lines: [{
            payMode: isCash ? 'cash' : 'voucher',
            refNo: String(row['भौचर/रसिद नं.'] || row['भौचर नं.'] || row['रसिद नं.'] || ''),
            dateBS,
            payerName: String(row['बुझाउनेको नाम'] || ''),
            amountsByHead
          }]
        });
        imported++;
      }
      alert(`✅ ${NepaliUtils.toNepNum(imported)} वटा राजस्व ईन्ट्री सफलतापूर्वक Import भयो !`);
    };
    inp.click();
  }

  function render() {
    initFilterDefaults();
    const cont = document.getElementById('r_main_container');
    if (!cont) return;
    if (activeTab === 'reports') renderReports(cont);
    else if (activeTab === 'settings') renderSettings(cont);
    else renderDashboard(cont);
  }

  function switchTab(tabKey, btnEl) {
    activeTab = tabKey;
    document.querySelectorAll('#r_tabs_list .tab-btn').forEach(b => b.classList.remove('active'));
    if (btnEl) btnEl.classList.add('active');
    render();
  }

  global.RajaswoApp = {
    init: () => loadValuationLocals(),
    render,
    switchTab,
    openVoucherModal,
    openBulkModal,
    closeEntryModal,
    openDepositModal,
    closeDepositModal,
    exportExcel,
    downloadSampleExcel,
    triggerExcelImport
  };
})(window);


// File: rajaswo/js/rajaswo_app.js
(function (global) {
  let activeTab = 'dashboard'; // 'dashboard' | 'reports' | 'official_monthly' | 'pragati_21' | 'settings'
  let valuationDb = null;
  let charts = { trend: null, head: null, local: null };
  let cachedOfficeUsers = [];

  const LS_STICKY_FANT = 'rajaswo_sticky_fant_v1';
  const LS_STICKY_MODE = 'rajaswo_sticky_mode_v1';
  const LS_STICKY_VDATE = 'rajaswo_sticky_vdate_v1';
  const LS_STICKY_RECEIPT = 'rajaswo_sticky_receipt_v1';

  const NEP_MONTH_ALIASES = {
    'वैशाख': 1, 'बैशाख': 1, 'जेठ': 2, 'जेष्ठ': 2, 'असार': 3, 'आषाढ': 3,
    'साउन': 4, 'श्रावण': 4, 'भदौ': 5, 'भाद्र': 5, 'असोज': 6, 'आश्विन': 6,
    'कार्तिक': 7, 'कात्तिक': 7, 'मङ्सिर': 8, 'मंसिर': 8, 'मार्ग': 8,
    'पुस': 9, 'पौष': 9, 'माघ': 10, 'फागुन': 11, 'फाल्गुन': 11, 'चैत': 12, 'चैत्र': 12
  };

  const filterState = {
    initialized: false,
    periodType: 'monthly', // 'daily' | 'monthly' | 'quarterly' | 'yearly' | 'all'
    dateBS: '',
    year: 2083,
    month: 9,
    quarter: 2,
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
    return {
      year: p[0],
      month: p[1],
      day: p[2],
      norm: `${p[0]}-${String(p[1]).padStart(2, '0')}-${String(p[2]).padStart(2, '0')}`,
      aaba: NepaliUtils.computeAaba(eng)
    };
  }

  function addOneBSDay(bsStr) {
    const dp = parseBSDate(bsStr);
    if (!dp) return NepaliDateTool.getTodayBS()?.formatted || bsStr;
    try {
      const toAd = NepaliDateTool.bsToAd || NepaliDateTool.BS2AD || NepaliDateTool.bsToAdDate;
      const toBs = NepaliDateTool.adToBs || NepaliDateTool.AD2BS || NepaliDateTool.adToBsDate;
      if (typeof toAd === 'function' && typeof toBs === 'function') {
        const ad = toAd(dp.year, dp.month, dp.day);
        if (ad) {
          const dt = (ad instanceof Date) ? new Date(ad.getTime()) : new Date(ad.year, (ad.month || 1) - 1, ad.day);
          dt.setDate(dt.getDate() + 1);
          const next = toBs(dt.getFullYear(), dt.getMonth() + 1, dt.getDate()) || toBs(dt);
          if (next?.formatted) return next.formatted;
          if (next?.year) return NepaliUtils.toNep(`${next.year}।${String(next.month).padStart(2, '0')}।${String(next.day).padStart(2, '0')}`);
        }
      }
    } catch {}
    let { year, month, day } = dp;
    day += 1;
    const maxD = (typeof NepaliDateTool.getDaysInMonth === 'function' ? NepaliDateTool.getDaysInMonth(year, month) : 30) || 30;
    if (day > maxD) { day = 1; month += 1; if (month > 12) { month = 1; year += 1; } }
    return NepaliUtils.toNep(`${year}।${String(month).padStart(2, '0')}।${String(day).padStart(2, '0')}`);
  }

  function incrementNepNumStr(str) {
    const clean = String(str || '').trim();
    if (!clean) return '';
    const m = NepaliUtils.toEngStr(clean).match(/^(.*?)(\d+)([^\d]*)$/);
    if (!m) return clean;
    const nextNum = String(parseInt(m[2], 10) + 1).padStart(m[2].length, '0');
    return NepaliUtils.toNep(`${m[1]}${nextNum}${m[3]}`);
  }

  function isDifferentMonthFromToday(bsDateStr) {
    const dp = parseBSDate(bsDateStr);
    const today = NepaliDateTool.getTodayBS();
    if (!dp || !today) return false;
    return dp.year !== Number(today.year) || dp.month !== Number(today.month);
  }

  function getLineEffectiveDate(ln, rec) {
    return (ln && ln.reportDateBS) || (ln && ln.dateBS) || (rec && rec.dateBS) || '';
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

  function lineMatchesCurrentFilter(ln, rec) {
    if (!matchesPeriod(getLineEffectiveDate(ln, rec))) return false;
    if (filterState.headId !== 'ALL') {
      if (Number(ln.amountsByHead?.[filterState.headId] || 0) <= 0) return false;
    }
    return true;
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

      const lines = r.lines || [];
      if (!lines.length) return matchesPeriod(r.dateBS || '');
      return lines.some(ln => lineMatchesCurrentFilter(ln, r));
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
      if (!lineMatchesCurrentFilter(ln, r)) return;
      Object.entries(ln.amountsByHead || {}).forEach(([hid, amt]) => {
        if (filterState.headId === 'ALL' || filterState.headId === hid) t += Number(amt || 0);
      });
    });
    return t;
  }

  function getDocCountVal(r) {
    return (r.docCount !== undefined && r.docCount !== null && r.docCount !== '') ? Number(r.docCount) : 1;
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

  // ==================== Autocomplete + Dropdown Combobox ====================
  function attachComboBox(inputEl, listEl, arrowBtn, options, onChoose) {
    if (!inputEl || !listEl) return;
    let activeIdx = -1;
    let filtered = [...options];

    const renderList = (showAll = false) => {
      const q = showAll ? '' : inputEl.value.trim().toLowerCase();
      filtered = q ? options.filter(o => o.toLowerCase().includes(q)) : [...options];
      activeIdx = filtered.length ? 0 : -1;
      if (!filtered.length) { listEl.style.display = 'none'; return; }
      listEl.innerHTML = filtered.map((o, idx) =>
        `<div class="r-combo-item ${idx === activeIdx ? 'active' : ''}" data-idx="${idx}">${o}</div>`
      ).join('');
      listEl.style.display = 'block';
      listEl.querySelectorAll('.r-combo-item').forEach(el => {
        el.onmousedown = (ev) => {
          ev.preventDefault();
          const val = filtered[Number(el.dataset.idx)];
          inputEl.value = val;
          listEl.style.display = 'none';
          if (onChoose) onChoose(val);
        };
      });
    };

    inputEl.onfocus = () => { inputEl.select(); };
    inputEl.oninput = () => renderList(false);
    inputEl.onblur = () => { setTimeout(() => { listEl.style.display = 'none'; }, 150); };
    if (arrowBtn) {
      arrowBtn.onmousedown = (ev) => {
        ev.preventDefault();
        if (listEl.style.display === 'block') listEl.style.display = 'none';
        else { inputEl.focus(); renderList(true); }
      };
    }

    inputEl._handleComboKey = (e) => {
      if (listEl.style.display !== 'block') {
        if (e.key === 'ArrowDown') { e.preventDefault(); renderList(true); return true; }
        return false;
      }
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        activeIdx = Math.min(filtered.length - 1, activeIdx + 1);
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        activeIdx = Math.max(0, activeIdx - 1);
      } else if (e.key === 'Escape') {
        e.preventDefault();
        listEl.style.display = 'none';
        return true;
      } else if (e.key === 'Enter' && activeIdx >= 0 && filtered[activeIdx]) {
        e.preventDefault();
        const val = filtered[activeIdx];
        inputEl.value = val;
        listEl.style.display = 'none';
        if (onChoose) onChoose(val);
        return 'picked';
      } else {
        return false;
      }
      listEl.querySelectorAll('.r-combo-item').forEach((el, i) => el.classList.toggle('active', i === activeIdx));
      const actEl = listEl.querySelector('.r-combo-item.active');
      if (actEl) actEl.scrollIntoView({ block: 'nearest' });
      return true;
    };
  }

  function renderFilterBarHtml(cfg, isAdmin, isOwner) {
    const todayBS = NepaliDateTool.getTodayBS();
    const curY = todayBS ? todayBS.year : 2083;
    const ms = NepaliDateTool.NEP_MONTHS || [];
    const locals = Array.from(new Set(['सबै स्थानीय तह', ...getDistrictLocalLevels(), ...RajaswoBridge.listRecords('ALL').map(r => r.localLevel).filter(Boolean)]));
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
              <option value="ALL">सबै (फिल्टर)</option>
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

  // ==================== १. ड्यासबोर्ड ====================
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
      totalDocsCount += getDocCountVal(r);
      (r.lines || []).forEach(ln => {
        if (!lineMatchesCurrentFilter(ln, r)) return;
        const dtKey = ln.dateBS || r.dateBS || 'अन्य';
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
          <small>छुटेका फाइल सिधै यहाँबाट भर्न सकिन्छ</small>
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
          <button type="button" id="r_btn_new_voucher" class="btn btn-blue">+ भौचर / रसिद ईन्ट्री</button>
          ${canBulk ? `<button type="button" id="r_btn_new_bulk" class="btn btn-amber">+ एकमुष्ठ (Bulk) ईन्ट्री</button>` : ''}
          ${canBulk ? `<button type="button" id="r_btn_local_split" class="btn btn-dark" style="background:#4f46e5;">🏘️ फाँटगत स्थानीय तह बाँडफाँड</button>` : ''}
          <button type="button" id="r_btn_deposit" class="btn btn-green">🏦 बैङ्क दाखिला (बाँकी: रू. ${NepaliUtils.toNepNum(cashSummary.totalRemaining)})</button>
          <button type="button" onclick="RajaswoApp.triggerExcelImport()" class="btn btn-dark">📤 Excel Import</button>
          <button type="button" onclick="RajaswoApp.downloadSampleExcel()" class="btn btn-dark">📄 नमुना Excel</button>
          ${isAdmin ? `<button type="button" onclick="RajaswoApp.openDeleteMonthModal()" class="btn btn-red">🗑️ महिनाको डाटा मेटाउने</button>` : ''}
          ${isAdmin ? `<button type="button" onclick="RajaswoApp.openTrashModal()" class="btn btn-red">🗑️ Trash / Recover</button>` : ''}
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
              <tr><th>क्र.सं.</th><th>प्रकार</th><th>भौचर / ईन्ट्री मिति</th><th>फाँट</th><th>विषय</th><th>स्थानीय तह</th><th>बुझाउने / विवरण</th><th>संख्या</th><th>कुल रकम (रू.)</th><th class="no-print">कार्य</th></tr>
            </thead>
            <tbody>
              ${recs.map((r, i) => {
                const tot = sumRecordTotal(r);
                const payer = r.entryType === 'bulk'
                  ? (r.localLevel && r.localLevel !== 'सबै स्थानीय तह' ? '(स्थानीय तह बाँडफाँड)' : '(मासिक/एकमुष्ठ)')
                  : (r.lines?.map(l => `${l.payMode === 'cash' ? 'रसिद' : 'भौचर'}: ${l.refNo || '-'} (${l.payerName || '-'})${l.reportDateBS ? ` <small style="color:#b45309;">[प्रतिवेदन: ${l.reportDateBS.slice(0,7)}]</small>` : ''}`).join('<br>') || '-');
                return `
                  <tr>
                    <td>${NepaliUtils.toNepNum(i + 1)}</td>
                    <td>${r.entryType === 'bulk' ? '📦 एकमुष्ठ' : '🧾 भौचर/रसिद'}</td>
                    <td>${r.lines?.[0]?.dateBS || r.dateBS || '-'}</td>
                    <td>${r.fantName || '-'}</td>
                    <td>${r.topic || '-'}${r.sourceUid ? `<br><small>(ID: ${NepaliUtils.toNepNum(r.sourceUid)})</small>` : ''}</td>
                    <td>${r.localLevel || '-'}</td>
                    <td style="text-align:left;">${payer}</td>
                    <td>${NepaliUtils.toNepNum(getDocCountVal(r))}</td>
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

    const btnV = cont.querySelector('#r_btn_new_voucher');
    if (btnV) btnV.onclick = () => openVoucherModal(null);
    const btnB = cont.querySelector('#r_btn_new_bulk');
    if (btnB) btnB.onclick = () => openBulkModal(null);
    const btnS = cont.querySelector('#r_btn_local_split');
    if (btnS) btnS.onclick = () => openLocalSplitModal();
    const btnD = cont.querySelector('#r_btn_deposit');
    if (btnD) btnD.onclick = () => openDepositModal();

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
        const dt = localStorage.getItem(LS_STICKY_VDATE) || NepaliDateTool.getTodayBS()?.formatted || p.meta?.misil_date || '';
        openVoucherModal({
          entryType: 'voucher',
          sourceType: 'namsari',
          sourceUid: nc.unique_id,
          officeCode: nc.officeCode || RajaswoBridge.getOfficeCode(),
          dateBS: dt,
          fantName: RajaswoBridge.getMyFant() || 'मुद्दा',
          topic: 'नामसारी',
          localLevel: bestLoc,
          docCount: 1,
          lines: [{ payMode: 'voucher', refNo: '', dateBS: dt, reportDateBS: '', payerName: payer, amountsByHead: { sewa, late, labh } }]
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
      b.onclick = async () => {
        if (!confirm('के तपाईं यो राजस्व ईन्ट्री मेटाउन चाहनुहुन्छ?')) return;
        const rec = RajaswoBridge.listRecords('ALL').find(x => x.recordId === b.dataset.id);
        if (rec) await RajaswoBridge.trashRecordObj(rec, 'manual-delete');
        else await RajaswoBridge.deleteRecord(b.dataset.id);
      };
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

  // ==================== २. विवरण र रिपोर्ट ट्याब ====================
  function renderReports(cont) {
    const cfg = RajaswoBridge.getOfficeConfig();
    const isAdmin = RajaswoBridge.isRajaswoAdmin();
    const isOwner = typeof DualOfficeAdmin !== 'undefined' && DualOfficeAdmin.isOwner();
    const recs = getFilteredRecords();
    const deps = getFilteredDeposits();
    const gs = JSON.parse(localStorage.getItem('global_office_settings') || 'null') || { office: 'भूमि प्रशासन कार्यालय', addr: '' };

    const voucherRows = [], cashRows = [], bulkRows = [];
    const usedHeadSet = new Set();
    const topicSummary = {};
    const matrix = {};

    recs.forEach(r => {
      const tp = r.topic || 'अन्य';
      const loc = r.localLevel || 'अन्य';
      if (!topicSummary[tp]) topicSummary[tp] = { count: 0, heads: {} };
      topicSummary[tp].count += getDocCountVal(r);
      matrix[loc] = matrix[loc] || {};

      if (r.entryType === 'bulk') {
        bulkRows.push(r);
        (r.lines || []).forEach(ln => {
          if (!lineMatchesCurrentFilter(ln, r)) return;
          Object.entries(ln.amountsByHead || {}).forEach(([hid, amt]) => {
            if (filterState.headId !== 'ALL' && filterState.headId !== hid) return;
            const n = Number(amt || 0);
            if (n > 0) {
              usedHeadSet.add(hid);
              topicSummary[tp].heads[hid] = (topicSummary[tp].heads[hid] || 0) + n;
              matrix[loc][hid] = (matrix[loc][hid] || 0) + n;
            }
          });
        });
        return;
      }

      (r.lines || []).forEach(ln => {
        if (!lineMatchesCurrentFilter(ln, r)) return;
        let rowTot = 0;
        const amts = {};
        Object.entries(ln.amountsByHead || {}).forEach(([hid, amt]) => {
          if (filterState.headId !== 'ALL' && filterState.headId !== hid) return;
          const v = Number(amt || 0);
          if (v > 0) {
            amts[hid] = v; rowTot += v; usedHeadSet.add(hid);
            topicSummary[tp].heads[hid] = (topicSummary[tp].heads[hid] || 0) + v;
            matrix[loc][hid] = (matrix[loc][hid] || 0) + v;
          }
        });
        if (rowTot <= 0) return;
        const item = { refNo: ln.refNo || '-', dateBS: ln.dateBS || r.dateBS || '-', payerName: ln.payerName || '-', topic: tp, amts, rowTot };
        if (ln.payMode === 'cash') cashRows.push(item); else voucherRows.push(item);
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

const hasAnyVcb = voucherRows.length || cashRows.length || bulkRows.length;

    cont.innerHTML = `
      ${renderFilterBarHtml(cfg, isAdmin, isOwner)}

      ${hasAnyVcb ? `
      <div class="panel">
        <div class="print-only-hdr" style="display:none; text-align:center; margin-bottom:10px;">
          <h2 style="margin:0;">${gs.office} — ${gs.addr}</h2>
          <h3 style="margin:3px 0;">राजस्व प्रतिवेदन (${getPeriodLabel()}) ${filterState.fant !== 'ALL' ? `— ${filterState.fant}` : ''}</h3>
        </div>

        <div class="panel-title">
          <span>📑 भौचर / रसिद विवरण (${getPeriodLabel()})</span>
          <div class="no-print" style="display:flex; gap:8px;">
            <button type="button" onclick="RajaswoApp.exportExcel()" class="btn btn-green">📥 Excel Export</button>
            <button type="button" onclick="window.print()" class="btn btn-blue">🖨️ रिपोर्ट Print</button>
          </div>
        </div>

        ${(voucherRows.length || cashRows.length) ? `
        <table class="doc-table">
          ${voucherRows.length ? `
            <thead><tr><th>क्र.सं.</th><th>भौचर नं.</th><th>मिति</th><th>बुझाउनेको नाम</th><th>विषय</th>${activeHeads.map(h => `<th>${h.name}</th>`).join('')}<th>कुल रकम</th></tr></thead>
            <tbody>${renderLineRows(voucherRows)}${sumHeadsRow(voucherRows, 'भौचर जम्मा:', 5)}</tbody>
          ` : ''}
          ${cashRows.length ? `
            <thead><tr><th>क्र.सं.</th><th>रसिद नं. (नगद)</th><th>मिति</th><th>बुझाउनेको नाम</th><th>विषय</th>${activeHeads.map(h => `<th>${h.name}</th>`).join('')}<th>कुल रकम</th></tr></thead>
            <tbody>${renderLineRows(cashRows)}${sumHeadsRow(cashRows, 'नगद रसिद जम्मा:', 5)}</tbody>
          ` : ''}
        </table>` : ''}

        ${bulkRows.length ? `
          <div style="font-weight:700; margin:12px 0 6px 0;">एकमुष्ठ (Bulk) प्रविष्टि विवरण:</div>
          <table class="doc-table">
            <thead><tr><th>क्र.सं.</th><th>मिति</th><th>फाँट</th><th>विषय</th><th>स्थानीय तह</th><th>संख्या</th><th>माध्यम</th>${activeHeads.map(h => `<th>${h.name}</th>`).join('')}<th>कुल रकम</th></tr></thead>
            <tbody>
              ${bulkRows.map((r, bi) => {
                const ln = r.lines?.[0] || {}, amts = ln.amountsByHead || {};
                const tot = activeHeads.reduce((a, h) => a + Number(amts[h.id] || 0), 0);
                return `<tr><td>${NepaliUtils.toNepNum(bi + 1)}</td><td>${r.dateBS}</td><td>${r.fantName || '-'}</td><td>${r.topic}</td><td>${r.localLevel || '-'}</td><td>${NepaliUtils.toNepNum(getDocCountVal(r))}</td><td>${ln.payMode === 'cash' ? 'नगद' : 'भौचर'}</td>${activeHeads.map(h => `<td style="text-align:right;">${amts[h.id] ? NepaliUtils.toNepNum(amts[h.id]) : '-'}</td>`).join('')}<td style="text-align:right; font-weight:700;">${NepaliUtils.toNepNum(tot)}</td></tr>`;
              }).join('')}
            </tbody>
          </table>` : ''}
      </div>` : ''}

      ${deps.length ? `
      <div class="panel">
        <div class="panel-title"><span>🏦 कार्यालय / फाँटबाट नगद बैङ्क दाखिला रिपोर्ट</span></div>
        <table class="doc-table">
          <thead><tr><th>क्र.सं.</th><th>भौचर नं.</th><th>मिति</th><th>फाँट / दाखिला गर्ने</th>${depHeads.map(h => `<th>${h.name}</th>`).join('')}<th>कुल रकम</th></tr></thead>
          <tbody>
            ${deps.map((d, i) => {
              const amts = d.amountsByHead || {};
              const rowTot = depHeads.reduce((a, h) => a + Number(amts[h.id] || 0), 0);
              return `<tr><td>${NepaliUtils.toNepNum(i + 1)}</td><td>${d.voucherNo || '-'}</td><td>${d.dateBS || '-'}</td><td>${d.fantName || '-'} (${d.depositorName || '-'})</td>${depHeads.map(h => `<td style="text-align:right;">${amts[h.id] ? NepaliUtils.toNepNum(amts[h.id]) : '-'}</td>`).join('')}<td style="text-align:right; font-weight:700;">${NepaliUtils.toNepNum(rowTot)}</td></tr>`;
            }).join('')}
          </tbody>
        </table>
      </div>` : ''}

      ${Object.keys(matrix).length ? `
      <div class="panel">
        <div class="panel-title"><span>🏘️ स्थानीय तह × राजस्व शीर्षक सारांश (Matrix)</span></div>
        <table class="doc-table">
          <thead><tr><th>स्थानीय तह</th>${activeHeads.map(h => `<th>${h.name}</th>`).join('')}<th>जम्मा रकम (रू.)</th></tr></thead>
          <tbody>
            ${Object.keys(matrix).map(loc => {
              let rowTot = 0;
              const cells = activeHeads.map(h => { const v = matrix[loc][h.id] || 0; rowTot += v; return `<td style="text-align:right;">${NepaliUtils.toNepNum(v)}</td>`; }).join('');
              return `<tr><td style="text-align:left; font-weight:700;">${loc}</td>${cells}<td style="text-align:right; font-weight:700;">${NepaliUtils.toNepNum(rowTot)}</td></tr>`;
            }).join('')}
          </tbody>
        </table>
      </div>` : ''}

      ${Object.keys(topicSummary).length ? `
      <div class="panel">
        <div class="panel-title"><span>📊 विषयगत लिखत/फाइल संख्या र राजस्व शीर्षक सारांश</span></div>
        <table class="doc-table">
          <thead><tr><th>क्र.सं.</th><th>विषय</th><th>जम्मा संख्या</th>${activeHeads.map(h => `<th>${h.name}</th>`).join('')}<th>कुल राजस्व (रू.)</th></tr></thead>
          <tbody>
            ${Object.entries(topicSummary).map(([tp, d], ti) => {
              let rowTot = 0;
              const cells = activeHeads.map(h => { const v = d.heads[h.id] || 0; rowTot += v; return `<td style="text-align:right;">${NepaliUtils.toNepNum(v)}</td>`; }).join('');
              return `<tr><td>${NepaliUtils.toNepNum(ti + 1)}</td><td style="text-align:left; font-weight:700;">${tp}</td><td><b>${NepaliUtils.toNepNum(d.count)}</b></td>${cells}<td style="text-align:right; font-weight:700;">${NepaliUtils.toNepNum(rowTot)}</td></tr>`;
            }).join('')}
          </tbody>
        </table>
      </div>` : ''}
    `;
        bindFilterEvents();
  }

  // ==================== ३. सेटिङ ट्याब ====================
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

      <button type="button" id="set_reset_official" class="btn btn-amber" style="margin:0 0 12px 0;">🔄 आधिकारिक फाँट र शीर्षक (कार्तिक/असोज Excel अनुसार) लोड गर्नुहोस्</button>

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
    cont.querySelector('#set_reset_official').onclick = async () => {
      if (!confirm('आधिकारिक फाँट, शीर्षक र विषयहरू डिफल्ट अनुसार लोड गर्ने?')) return;
      cfg.heads = JSON.parse(JSON.stringify(RajaswoBridge.DEFAULT_HEADS));
      cfg.fants = [...RajaswoBridge.DEFAULT_FANTS];
      cfg.topics = [...RajaswoBridge.DEFAULT_TOPICS];
      cfg.adminFant = 'प्रशासन फाँट';
      await RajaswoBridge.saveOfficeConfig(cfg);
      alert('✅ आधिकारिक फाँट र शीर्षक लोड भयो !');
    };
    cont.querySelector('#set_save_users_btn').onclick = async () => {
      cont.querySelectorAll('.set-ufant').forEach(sel => { cfg.userFantMap[sel.dataset.email] = sel.value; });
      cont.querySelectorAll('.set-ubulk').forEach(cb => { cfg.userBulkMap[cb.dataset.email] = cb.checked; });
      await RajaswoBridge.saveOfficeConfig(cfg);
      alert('✅ कर्मचारीको फाँट र एकमुष्ठ अधिकार सुरक्षित सेभ भयो !');
    };
  }

  // ==================== ४. Full-Window छिटो भौचर / रसिद ईन्ट्री ====================
  function openVoucherModal(existingRec = null) {
    const cfg = RajaswoBridge.getOfficeConfig();
    const isAdmin = RajaswoBridge.isRajaswoAdmin();
    const myFant = RajaswoBridge.getMyFant();
    const todayBS = NepaliDateTool.getTodayBS();
    const todayStr = todayBS?.formatted || '';
    const locals = Array.from(new Set([...getDistrictLocalLevels(), 'अन्य']));
    const ms = NepaliDateTool.NEP_MONTHS || [];
    const curY = todayBS ? todayBS.year : 2083;
    const activeHeads = cfg.heads.filter(h => h.active !== false);

    const getStickyFant = () => {
      if (!isAdmin && myFant) return myFant;
      const saved = localStorage.getItem(LS_STICKY_FANT);
      return (saved && cfg.fants.includes(saved)) ? saved : (myFant || cfg.fants[0] || '');
    };
    const getStickyMode = () => localStorage.getItem(LS_STICKY_MODE) || 'voucher';
    const getStickyDate = () => localStorage.getItem(LS_STICKY_VDATE) || todayStr;

    const createBlankDraft = () => {
      const mode = getStickyMode();
      const dt = getStickyDate();
      const lastRecNo = mode === 'cash' ? (localStorage.getItem(LS_STICKY_RECEIPT) || '') : '';
      return {
        entryType: 'voucher',
        dateBS: dt,
        fantName: getStickyFant(),
        topic: cfg.topics[0] || 'नामसारी',
        localLevel: locals[0] || '',
        sourceUid: '',
        docCount: 1,
        lines: [{ payMode: mode, refNo: lastRecNo, dateBS: dt, reportDateBS: '', payerName: '', amountsByHead: {} }]
      };
    };

    let editingId = existingRec?.recordId || null;
    let rec = existingRec ? JSON.parse(JSON.stringify(existingRec)) : createBlankDraft();
    let ln = rec.lines?.[0] || { payMode: getStickyMode(), refNo: '', dateBS: rec.dateBS, reportDateBS: '', payerName: '', amountsByHead: {} };
    rec.lines = [ln];

    // मुख्य शीर्षक र रकम पत्ता लगाउने
    let firstHeadEntry = Object.entries(ln.amountsByHead || {}).find(([, v]) => Number(v) > 0);
    let selectedHeadId = firstHeadEntry ? firstHeadEntry[0] : (activeHeads[0]?.id || 'sewa');
    let selectedHeadName = activeHeads.find(h => h.id === selectedHeadId)?.name || activeHeads[0]?.name || '';
    let primaryAmtVal = firstHeadEntry ? firstHeadEntry[1] : '';
    let showExtraHeads = Object.entries(ln.amountsByHead || {}).filter(([, v]) => Number(v) > 0).length > 1;
    let listScope = 'month'; // 'date' | 'month'

    const modalEl = document.getElementById('rEntryModal');
    modalEl.classList.add('modal-fullscreen');
    document.getElementById('rEntryTitle').textContent = editingId ? '✏️ भौचर / रसिद सच्याउनुहोस्' : '🧾 द्रुत भौचर / नगद रसिद ईन्ट्री कार्यस्थान';
    const body = document.getElementById('rEntryBody');

    const renderVoucherWorkspace = (focusRefAfter = false) => {
      const refLabel = ln.payMode === 'cash' ? 'रसिद नं.' : 'भौचर नं.';
      const showRepMonth = isDifferentMonthFromToday(ln.dateBS || rec.dateBS) || !!(ln.reportDateBS);
      const baseRepP = parseBSDate(ln.reportDateBS || ln.dateBS || rec.dateBS) || { year: curY, month: todayBS?.month || 9 };

      // तालिकामा देखिने ईन्ट्रीहरू (अहिलेको फाँट र मिति/महिना अनुसार)
      const curDP = parseBSDate(ln.dateBS || rec.dateBS);
      const visibleRecs = RajaswoBridge.listRecords(getScopedOfficeCode()).filter(r => {
        if (r.entryType === 'bulk') return false;
        if (!isAdmin && myFant && r.fantName !== myFant) return false;
        if (isAdmin && rec.fantName && r.fantName !== rec.fantName) return false;
        const rdp = parseBSDate(r.lines?.[0]?.dateBS || r.dateBS || '');
        if (!curDP || !rdp) return true;
        if (listScope === 'date') return rdp.norm === curDP.norm;
        return rdp.year === curDP.year && rdp.month === curDP.month;
      });
      const listTotal = visibleRecs.reduce((acc, r) => acc + (r.lines || []).reduce((s, l) => s + Object.values(l.amountsByHead || {}).reduce((a, b) => a + Number(b || 0), 0), 0), 0);

      body.innerHTML = `
        <!-- माथि फिक्स फाँट र माध्यम -->
        <div style="background:#0f172a; color:#fff; padding:10px 14px; border-radius:8px; display:flex; gap:14px; align-items:center; flex-wrap:wrap; margin-bottom:10px;">
          <div style="display:flex; align-items:center; gap:6px;">
            <label style="margin:0; color:#fef08a;">🏢 फाँट (फिक्स):</label>
            <select id="ve_fant" class="input-box" style="width:auto; margin:0; font-weight:700;" ${isAdmin ? '' : 'disabled'}>
              ${cfg.fants.map(f => `<option value="${f}" ${rec.fantName === f ? 'selected' : ''}>${f}</option>`).join('')}
            </select>
          </div>
          <div style="display:flex; align-items:center; gap:6px;">
            <label style="margin:0; color:#86efac;">💳 माध्यम (फिक्स):</label>
            <select id="ve_mode" class="input-box" style="width:auto; margin:0; font-weight:700;">
              <option value="voucher" ${ln.payMode !== 'cash' ? 'selected' : ''}>🏦 बैङ्क भौचर</option>
              <option value="cash" ${ln.payMode === 'cash' ? 'selected' : ''}>💵 नगद रसिद (Auto +१)</option>
            </select>
          </div>
          <div style="display:flex; align-items:center; gap:6px;">
            <label style="margin:0; color:#cbd5e1;">📅 मिति (फिक्स):</label>
            <input type="text" id="ve_date" class="input-box bs-date-input" maxlength="10" value="${ln.dateBS || rec.dateBS}" style="width:120px; margin:0; font-weight:700;">
            <button type="button" id="ve_date_plus" class="btn btn-amber" title="१ दिन थप्नुहोस्" style="padding:5px 10px;">+१ दिन</button>
          </div>
          <div style="margin-left:auto; font-size:12.5px; color:#cbd5e1;">
            ⌨️ कुनै पनि बक्समा <b>Enter</b> थिच्दा सेभ भई कर्सर <b>${refLabel}</b> मा जान्छ
          </div>
        </div>

        <!-- छिटो ईन्ट्री फारम -->
        <div style="background:#f8fafc; border:2px solid #93c5fd; border-radius:8px; padding:12px; margin-bottom:12px;">
          <div style="display:grid; grid-template-columns: 1.1fr 1.6fr 1.4fr 1.5fr 1.6fr 1.1fr auto; gap:8px; align-items:end;">
            <div>
              <label>${refLabel}:</label>
              <input type="text" id="ve_refno" class="input-box ve-enter" value="${ln.refNo || ''}" placeholder="${refLabel}" style="margin:0; font-weight:700;">
            </div>
            <div>
              <label>स्थानीय तह:</label>
              <div class="r-combo-wrap">
                <input type="text" id="ve_local" class="input-box ve-enter" value="${rec.localLevel || ''}" placeholder="टाइप वा छान्नुहोस्" style="margin:0; padding-right:30px;">
                <button type="button" id="ve_local_btn" class="r-combo-arrow" tabindex="-1">▾</button>
                <div id="ve_local_list" class="r-combo-list"></div>
              </div>
            </div>
            <div>
              <label>विषय:</label>
              <div class="r-combo-wrap">
                <input type="text" id="ve_topic" class="input-box ve-enter" value="${rec.topic || ''}" placeholder="विषय" style="margin:0; padding-right:30px;">
                <button type="button" id="ve_topic_btn" class="r-combo-arrow" tabindex="-1">▾</button>
                <div id="ve_topic_list" class="r-combo-list"></div>
              </div>
            </div>
            <div>
              <label>राजस्व शीर्षक:</label>
              <div class="r-combo-wrap">
                <input type="text" id="ve_head" class="input-box ve-enter" value="${selectedHeadName}" placeholder="शीर्षक" style="margin:0; padding-right:30px;">
                <button type="button" id="ve_head_btn" class="r-combo-arrow" tabindex="-1">▾</button>
                <div id="ve_head_list" class="r-combo-list"></div>
              </div>
            </div>
            <div>
              <label>बुझाउनेको नाम:</label>
              <input type="text" id="ve_payer" class="input-box ve-enter" value="${ln.payerName || ''}" placeholder="नाम" style="margin:0;">
            </div>
            <div>
              <label>रकम (रू.):</label>
              <input type="text" id="ve_amt" class="input-box ve-enter" value="${primaryAmtVal ? NepaliUtils.toNepNum(primaryAmtVal) : ''}" placeholder="०" style="margin:0; text-align:right; font-weight:700;">
            </div>
            <div style="display:flex; gap:4px;">
              <button type="button" id="ve_add_save" class="btn btn-green" style="padding:7px 14px; white-space:nowrap;">${editingId ? '💾 अपडेट' : '➕ थप्नुहोस्'}</button>
              ${editingId ? `<button type="button" id="ve_cancel_edit" class="btn btn-dark" style="padding:7px 10px;">रद्द</button>` : ''}
            </div>
          </div>

          <div style="display:flex; justify-content:space-between; align-items:center; margin-top:8px; flex-wrap:wrap; gap:8px;">
            <div style="display:flex; gap:10px; align-items:center; font-size:12.5px;">
              <label style="margin:0; display:inline-flex; align-items:center; gap:4px;">संख्या: <input type="text" id="ve_cnt" class="input-box ve-enter" value="${NepaliUtils.toNepNum(getDocCountVal(rec))}" style="width:55px; margin:0; padding:2px 6px;"></label>
              <label style="margin:0; display:inline-flex; align-items:center; gap:4px;">ID: <input type="text" id="ve_uid" class="input-box no-nepali ve-enter" value="${rec.sourceUid || ''}" placeholder="ऐच्छिक" style="width:100px; margin:0; padding:2px 6px;"></label>
              <button type="button" id="ve_tog_multi" class="btn btn-blue" style="padding:2px 8px; font-size:12px;">${showExtraHeads ? '▲ बहु-शीर्षक लुकाउनुहोस्' : '▼ एउटै भौचरमा धेरै शीर्षक भए'}</button>
            </div>
            <div id="ve_status_toast" style="font-size:13px; font-weight:700; color:#15803d;"></div>
          </div>

          ${showExtraHeads ? `
            <div style="display:grid; grid-template-columns:repeat(auto-fit, minmax(140px, 1fr)); gap:6px; margin-top:8px; padding-top:8px; border-top:1px dashed #cbd5e1;">
              ${activeHeads.map(h => `
                <div><label>${h.name}:</label><input type="text" class="input-box ve-multi-amt ve-enter" data-h="${h.id}" value="${ln.amountsByHead?.[h.id] ? NepaliUtils.toNepNum(ln.amountsByHead[h.id]) : ''}" placeholder="०" style="margin:0;"></div>
              `).join('')}
            </div>` : ''}

          ${showRepMonth ? `
            <div style="margin-top:8px; padding:6px 8px; background:#fffbeb; border:1px dashed #f59e0b; border-radius:6px; display:flex; align-items:center; gap:8px; font-size:13px;">
              <span style="font-weight:700; color:#92400e;">📅 प्रतिवेदन महिना:</span>
              <select id="ve_rep_y" class="input-box" style="width:auto; margin:0; padding:2px 8px;">
                ${[curY - 1, curY, curY + 1].map(y => `<option value="${y}" ${baseRepP.year === y ? 'selected' : ''}>${NepaliUtils.toNepNum(y)}</option>`).join('')}
              </select>
              <select id="ve_rep_m" class="input-box" style="width:auto; margin:0; padding:2px 8px;">
                ${ms.map((mn, mi) => `<option value="${mi + 1}" ${baseRepP.month === (mi + 1) ? 'selected' : ''}>${mn}</option>`).join('')}
              </select>
            </div>` : ''}
        </div>

        <!-- भौचर ईन्ट्री भित्रै प्रविष्ट राजस्व विवरण -->
        <div style="background:#fff; border:1px solid #cbd5e1; border-radius:8px; padding:10px;">
          <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:6px; flex-wrap:wrap; gap:8px;">
            <b>📋 प्रविष्ट राजस्व विवरण (${rec.fantName || 'सबै'} — ${NepaliUtils.toNepNum(visibleRecs.length)} ईन्ट्री / जम्मा रू. ${NepaliUtils.toNepNum(listTotal)})</b>
            <div style="display:flex; gap:6px;">
              <button type="button" id="ve_scope_date" class="btn ${listScope === 'date' ? 'btn-blue' : 'btn-dark'}" style="padding:3px 10px; font-size:12px;">यो मितिको मात्र</button>
              <button type="button" id="ve_scope_month" class="btn ${listScope === 'month' ? 'btn-blue' : 'btn-dark'}" style="padding:3px 10px; font-size:12px;">यो महिनाको सबै</button>
            </div>
          </div>
          <div style="max-height:360px; overflow-y:auto;">
            <table class="doc-table" style="font-size:13px;">
              <thead>
                <tr><th>क्र.सं.</th><th>माध्यम / नं.</th><th>मिति</th><th>स्थानीय तह</th><th>विषय</th><th>शीर्षक अनुसार रकम</th><th>बुझाउने</th><th>कुल (रू.)</th><th>कार्य</th></tr>
              </thead>
              <tbody>
                ${visibleRecs.map((r, ri) => {
                  const rl = r.lines?.[0] || {};
                  const amts = rl.amountsByHead || {};
                  const rowSum = Object.values(amts).reduce((a, b) => a + Number(b || 0), 0);
                  const headStr = Object.entries(amts).filter(([, v]) => Number(v) > 0)
                    .map(([hid, v]) => `${cfg.heads.find(h => h.id === hid)?.name || hid}: ${NepaliUtils.toNepNum(v)}`).join(', ');
                  return `
                    <tr style="${editingId === r.recordId ? 'background:#fef3c7;' : ''}">
                      <td>${NepaliUtils.toNepNum(ri + 1)}</td>
                      <td>${rl.payMode === 'cash' ? '💵 रसिद' : '🏦 भौचर'}: <b>${rl.refNo || '-'}</b></td>
                      <td>${rl.dateBS || r.dateBS || '-'}</td>
                      <td>${r.localLevel || '-'}</td>
                      <td>${r.topic || '-'}</td>
                      <td style="text-align:left;">${headStr || '-'}</td>
                      <td>${rl.payerName || '-'}</td>
                      <td style="text-align:right; font-weight:700;">${NepaliUtils.toNepNum(rowSum)}</td>
                      <td style="white-space:nowrap;">
                        <button type="button" class="btn btn-blue ve-row-edit" data-id="${r.recordId}" style="padding:2px 7px; font-size:11.5px;">✏️</button>
                        <button type="button" class="btn btn-red ve-row-del" data-id="${r.recordId}" style="padding:2px 7px; font-size:11.5px;">🗑️</button>
                      </td>
                    </tr>`;
                }).join('') || '<tr><td colspan="9">यस अवधिमा भौचर/रसिद ईन्ट्री छैन ।</td></tr>'}
              </tbody>
            </table>
          </div>
        </div>
      `;

      // Autocomplete जडान
      const locEl = body.querySelector('#ve_local');
      const topEl = body.querySelector('#ve_topic');
      const headEl = body.querySelector('#ve_head');
      attachComboBox(locEl, body.querySelector('#ve_local_list'), body.querySelector('#ve_local_btn'), locals, v => { rec.localLevel = v; });
      attachComboBox(topEl, body.querySelector('#ve_topic_list'), body.querySelector('#ve_topic_btn'), cfg.topics, v => { rec.topic = v; });
      attachComboBox(headEl, body.querySelector('#ve_head_list'), body.querySelector('#ve_head_btn'), activeHeads.map(h => h.name), v => {
        selectedHeadName = v;
        const found = activeHeads.find(h => h.name === v);
        if (found) selectedHeadId = found.id;
      });

      // Sticky हेडर इभेन्टहरू
      body.querySelector('#ve_fant').onchange = e => {
        rec.fantName = e.target.value;
        localStorage.setItem(LS_STICKY_FANT, e.target.value);
        renderVoucherWorkspace(false);
      };
      body.querySelector('#ve_mode').onchange = e => {
        ln.payMode = e.target.value;
        localStorage.setItem(LS_STICKY_MODE, e.target.value);
        if (!editingId && ln.payMode === 'cash' && !ln.refNo) {
          ln.refNo = localStorage.getItem(LS_STICKY_RECEIPT) || '';
        }
        renderVoucherWorkspace(true);
      };
      body.querySelector('#ve_date').onchange = e => {
        const val = e.target.value.trim();
        rec.dateBS = val; ln.dateBS = val;
        localStorage.setItem(LS_STICKY_VDATE, val);
        if (!isDifferentMonthFromToday(val)) ln.reportDateBS = '';
        renderVoucherWorkspace(false);
      };
      body.querySelector('#ve_date_plus').onclick = () => {
        const nextDt = addOneBSDay(ln.dateBS || rec.dateBS);
        rec.dateBS = nextDt; ln.dateBS = nextDt;
        localStorage.setItem(LS_STICKY_VDATE, nextDt);
        if (!isDifferentMonthFromToday(nextDt)) ln.reportDateBS = '';
        renderVoucherWorkspace(false);
      };

      const repY = body.querySelector('#ve_rep_y'), repM = body.querySelector('#ve_rep_m');
      if (repY && repM) {
        const syncRep = () => { ln.reportDateBS = NepaliUtils.toNep(`${repY.value}।${String(repM.value).padStart(2, '0')}।01`); };
        repY.onchange = syncRep; repM.onchange = syncRep;
      }

      body.querySelector('#ve_tog_multi').onclick = () => { showExtraHeads = !showExtraHeads; renderVoucherWorkspace(false); };
      body.querySelector('#ve_scope_date').onclick = () => { listScope = 'date'; renderVoucherWorkspace(false); };
      body.querySelector('#ve_scope_month').onclick = () => { listScope = 'month'; renderVoucherWorkspace(false); };

      const doSaveEntry = async () => {
        const refVal = body.querySelector('#ve_refno').value.trim();
        const locVal = body.querySelector('#ve_local').value.trim();
        const topVal = body.querySelector('#ve_topic').value.trim();
        const hdName = body.querySelector('#ve_head').value.trim();
        const payerVal = body.querySelector('#ve_payer').value.trim();
        const amtVal = NepaliUtils.n2e(body.querySelector('#ve_amt').value);
        const cntVal = NepaliUtils.n2e(body.querySelector('#ve_cnt').value);
        const uidVal = body.querySelector('#ve_uid').value.trim();
        const dtVal = body.querySelector('#ve_date').value.trim();

        const matchedHead = activeHeads.find(h => h.name === hdName) || activeHeads.find(h => h.name.includes(hdName)) || activeHeads.find(h => h.id === selectedHeadId);
        const headId = matchedHead ? matchedHead.id : 'other';

        ln.refNo = refVal;
        ln.dateBS = dtVal;
        rec.dateBS = dtVal;
        rec.localLevel = locVal || 'अन्य';
        rec.topic = topVal || cfg.topics[0] || 'अन्य';
        rec.docCount = isNaN(cntVal) ? 1 : cntVal;
        rec.sourceUid = uidVal;
        ln.payerName = payerVal;

        if (!showExtraHeads) {
          ln.amountsByHead = {};
          if (amtVal > 0) ln.amountsByHead[headId] = amtVal;
        } else {
          const mapAmt = {};
          body.querySelectorAll('.ve-multi-amt').forEach(inp => {
            const v = NepaliUtils.n2e(inp.value);
            if (v > 0) mapAmt[inp.dataset.h] = v;
          });
          if (amtVal > 0 && !mapAmt[headId]) mapAmt[headId] = amtVal;
          ln.amountsByHead = mapAmt;
        }

        const totalAmt = Object.values(ln.amountsByHead || {}).reduce((a, b) => a + Number(b || 0), 0);
        if (totalAmt <= 0) {
          alert('कृपया रकम भर्नुहोस् ।');
          body.querySelector('#ve_amt').focus();
          return;
        }

        // मिति र माध्यम रसिद Auto-increment सुरक्षित राख्ने
        localStorage.setItem(LS_STICKY_VDATE, dtVal);
        if (ln.payMode === 'cash' && refVal) {
          localStorage.setItem(LS_STICKY_RECEIPT, incrementNepNumStr(refVal));
        }

        if (editingId) rec.recordId = editingId;
        await RajaswoBridge.saveRecord(rec);

        // अर्को प्रविष्टिका लागि ताजा फारम तयार पार्ने (फाँट, माध्यम, मिति, स्थानीय तह, विषय, शीर्षक स्थिर राख्दै)
        const keepLocal = rec.localLevel;
        const keepTopic = rec.topic;
        const keepHeadId = headId;
        const keepHeadName = matchedHead ? matchedHead.name : hdName;

        editingId = null;
        document.getElementById('rEntryTitle').textContent = '🧾 द्रुत भौचर / नगद रसिद ईन्ट्री कार्यस्थान';
        rec = createBlankDraft();
        rec.localLevel = keepLocal;
        rec.topic = keepTopic;
        ln = rec.lines[0];
        selectedHeadId = keepHeadId;
        selectedHeadName = keepHeadName;
        primaryAmtVal = '';
        showExtraHeads = false;

        renderVoucherWorkspace(true);
        const toast = body.querySelector('#ve_status_toast');
        if (toast) toast.textContent = `✅ रू. ${NepaliUtils.toNepNum(totalAmt)} सुरक्षित सेभ भयो !`;
      };

      body.querySelector('#ve_add_save').onclick = doSaveEntry;
      const cancelBtn = body.querySelector('#ve_cancel_edit');
      if (cancelBtn) {
        cancelBtn.onclick = () => {
          editingId = null;
          rec = createBlankDraft();
          ln = rec.lines[0];
          primaryAmtVal = '';
          showExtraHeads = false;
          renderVoucherWorkspace(true);
        };
      }

      // कुनै पनि फिल्डमा Enter थिच्दा सेभ + भौचर नं. मा focus
      body.querySelectorAll('.ve-enter').forEach(inp => {
        inp.onkeydown = (e) => {
          if (typeof inp._handleComboKey === 'function') {
            const handled = inp._handleComboKey(e);
            if (handled === 'picked') {
              // छानिएपछि अर्को फिल्डमा वा रकममा
              return;
            }
            if (handled) return;
          }
          if (e.key === 'Enter') {
            e.preventDefault();
            doSaveEntry();
          }
        };
      });

      // तालिकाको Edit / Delete
      body.querySelectorAll('.ve-row-edit').forEach(b => {
        b.onclick = () => {
          const found = RajaswoBridge.listRecords('ALL').find(x => x.recordId === b.dataset.id);
          if (!found) return;
          editingId = found.recordId;
          rec = JSON.parse(JSON.stringify(found));
          ln = rec.lines?.[0] || { payMode: 'voucher', refNo: '', dateBS: rec.dateBS, reportDateBS: '', payerName: '', amountsByHead: {} };
          rec.lines = [ln];
          const fe = Object.entries(ln.amountsByHead || {}).find(([, v]) => Number(v) > 0);
          selectedHeadId = fe ? fe[0] : (activeHeads[0]?.id || 'sewa');
          selectedHeadName = activeHeads.find(h => h.id === selectedHeadId)?.name || '';
          primaryAmtVal = fe ? fe[1] : '';
          showExtraHeads = Object.entries(ln.amountsByHead || {}).filter(([, v]) => Number(v) > 0).length > 1;
          document.getElementById('rEntryTitle').textContent = '✏️ भौचर / रसिद सच्याउनुहोस्';
          renderVoucherWorkspace(true);
        };
      });
      body.querySelectorAll('.ve-row-del').forEach(b => {
        b.onclick = async () => {
          if (!confirm('यो ईन्ट्री मेटाउने?')) return;
          const found = RajaswoBridge.listRecords('ALL').find(x => x.recordId === b.dataset.id);
          if (found) await RajaswoBridge.trashRecordObj(found, 'voucher-window-delete');
          renderVoucherWorkspace(false);
        };
      });

      if (focusRefAfter) {
        setTimeout(() => {
          const rEl = body.querySelector('#ve_refno');
          if (rEl) { rEl.focus(); rEl.select(); }
        }, 30);
      }
    };

    renderVoucherWorkspace(true);
    document.getElementById('rEntryOverlay').style.display = 'block';
    modalEl.style.display = 'flex';
  }

  // ==================== ५. एकमुष्ठ (Bulk) ईन्ट्री Modal ====================
  function openBulkModal(existingRec = null) {
    if (!RajaswoBridge.canBulkEntry()) return alert('तपाईंलाई एकमुष्ठ ईन्ट्री अधिकार छैन ।');
    const cfg = RajaswoBridge.getOfficeConfig();
    const isAdmin = RajaswoBridge.isRajaswoAdmin();
    const myFant = RajaswoBridge.getMyFant();
    const todayBS = NepaliDateTool.getTodayBS() || { year: 2083, month: 9, day: 5, formatted: '२०८३।०९।०५' };
    const ms = NepaliDateTool.NEP_MONTHS || [];
    const locals = getDistrictLocalLevels();

    let defY = todayBS.year, defM = todayBS.month;
    if (todayBS.day <= 7) {
      if (defM === 1) { defM = 12; defY -= 1; } else defM -= 1;
    }
    const defDateStr = NepaliUtils.toNep(`${defY}।${String(defM).padStart(2, '0')}।28`);

    const rec = existingRec ? JSON.parse(JSON.stringify(existingRec)) : {
      entryType: 'bulk',
      dateBS: defDateStr,
      fantName: myFant || cfg.fants[0] || '',
      topic: cfg.topics[0] || 'रजिष्ट्रेशन',
      localLevel: 'सबै स्थानीय तह',
      docCount: 1,
      lines: [{ payMode: 'voucher', refNo: '', dateBS: defDateStr, payerName: 'एकमुष्ठ', amountsByHead: {} }]
    };

    const parsed = parseBSDate(rec.dateBS) || { year: defY, month: defM };
    const modalEl = document.getElementById('rEntryModal');
    modalEl.classList.remove('modal-fullscreen');
    document.getElementById('rEntryTitle').textContent = existingRec ? '✏️ एकमुष्ठ (Bulk) सच्याउनुहोस्' : '📦 मासिक / एकमुष्ठ (Bulk) राजस्व ईन्ट्री';
    const body = document.getElementById('rEntryBody');
    const ln = rec.lines[0] || { payMode: 'voucher', refNo: '', dateBS: rec.dateBS, payerName: 'एकमुष्ठ', amountsByHead: {} };
    rec.lines = [ln];

    body.innerHTML = `
      <div class="row-3">
        <div><label>साल (BS):</label>
          <select id="bk_year" class="input-box">${[todayBS.year - 2, todayBS.year - 1, todayBS.year, todayBS.year + 1].map(y => `<option value="${y}" ${parsed.year === y ? 'selected' : ''}>${NepaliUtils.toNepNum(y)}</option>`).join('')}</select>
        </div>
        <div><label>महिना:</label>
          <select id="bk_month" class="input-box">${ms.map((m, i) => `<option value="${i + 1}" ${parsed.month === (i + 1) ? 'selected' : ''}>${m}</option>`).join('')}</select>
        </div>
        <div><label>मिति (BS):</label><input type="text" id="bk_date" class="input-box bs-date-input" maxlength="10" value="${rec.dateBS}"></div>
      </div>

      <div class="row-3">
        <div><label>फाँट:</label><select id="bk_fant" class="input-box" ${isAdmin ? '' : 'disabled'}>${cfg.fants.map(f => `<option value="${f}" ${rec.fantName === f ? 'selected' : ''}>${f}</option>`).join('')}</select></div>
        <div><label>विषय:</label><select id="bk_topic" class="input-box">${cfg.topics.map(t => `<option value="${t}" ${rec.topic === t ? 'selected' : ''}>${t}</option>`).join('')}</select></div>
        <div><label>स्थानीय तह:</label>
          <select id="bk_local" class="input-box">
            <option value="सबै स्थानीय तह" ${rec.localLevel === 'सबै स्थानीय तह' ? 'selected' : ''}>🌐 सबै स्थानीय तह (एकमुष्ठ)</option>
            ${locals.map(l => `<option value="${l}" ${rec.localLevel === l ? 'selected' : ''}>${l}</option>`).join('')}
            <option value="अन्य" ${rec.localLevel === 'अन्य' ? 'selected' : ''}>अन्य</option>
          </select>
        </div>
      </div>

      <div class="row-2">
        <div><label>लिखत / फाइल संख्या:</label><input type="text" id="bk_cnt" class="input-box" value="${NepaliUtils.toNepNum(getDocCountVal(rec))}"></div>
        <div><label>माध्यम:</label><select id="bk_mode" class="input-box"><option value="voucher" ${ln.payMode !== 'cash' ? 'selected' : ''}>🏦 बैङ्क भौचर</option><option value="cash" ${ln.payMode === 'cash' ? 'selected' : ''}>💵 नगद</option></select></div>
      </div>

      <div style="display:grid; grid-template-columns:repeat(auto-fit, minmax(150px, 1fr)); gap:8px; margin-top:8px;">
        ${cfg.heads.map(h => `<div><label>${h.name} (रू.):</label><input type="text" class="input-box bk-amt" data-h="${h.id}" value="${ln.amountsByHead?.[h.id] ? NepaliUtils.toNepNum(ln.amountsByHead[h.id]) : ''}" placeholder="०"></div>`).join('')}
      </div>
      <div style="text-align:right; margin-top:12px;"><button type="button" id="bk_save" class="btn btn-green" style="padding:9px 24px;">💾 सेभ गर्नुहोस्</button></div>
    `;

    const syncBulkYM = () => {
      const y = body.querySelector('#bk_year').value;
      const m = String(body.querySelector('#bk_month').value).padStart(2, '0');
      const dStr = NepaliUtils.toNep(`${y}।${m}।28`);
      body.querySelector('#bk_date').value = dStr;
      rec.dateBS = dStr; ln.dateBS = dStr;
    };
    body.querySelector('#bk_year').onchange = syncBulkYM;
    body.querySelector('#bk_month').onchange = syncBulkYM;
    body.querySelector('#bk_date').oninput = e => { rec.dateBS = e.target.value; ln.dateBS = e.target.value; };
    body.querySelector('#bk_fant').onchange = e => { rec.fantName = e.target.value; };
    body.querySelector('#bk_topic').onchange = e => { rec.topic = e.target.value; };
    body.querySelector('#bk_local').onchange = e => { rec.localLevel = e.target.value; };
    body.querySelector('#bk_cnt').oninput = e => { const n = NepaliUtils.n2e(e.target.value); rec.docCount = isNaN(n) ? 1 : n; };
    body.querySelector('#bk_mode').onchange = e => { ln.payMode = e.target.value; };
    body.querySelectorAll('.bk-amt').forEach(inp => {
      inp.oninput = e => { ln.amountsByHead[inp.dataset.h] = NepaliUtils.n2e(e.target.value); };
    });
    body.querySelector('#bk_save').onclick = async () => { await RajaswoBridge.saveRecord(rec); closeEntryModal(); };

    document.getElementById('rEntryOverlay').style.display = 'block';
    modalEl.style.display = 'flex';
  }

  // ==================== ५(क). फाँटगत स्थानीय तह बाँडफाँड (Tab-मैत्री २ फिल्ड) ====================
  function openLocalSplitModal() {
    if (!RajaswoBridge.canBulkEntry()) return alert('तपाईंलाई एकमुष्ठ / स्थानीय तह बाँडफाँड अधिकार छैन ।');
    const cfg = RajaswoBridge.getOfficeConfig();
    const isAdmin = RajaswoBridge.isRajaswoAdmin();
    const myFant = RajaswoBridge.getMyFant();
    const todayBS = NepaliDateTool.getTodayBS() || { year: 2083, month: 9 };
    const ms = NepaliDateTool.NEP_MONTHS || [];
    const locals = Array.from(new Set([...getDistrictLocalLevels(), 'अन्य']));
    const heads = cfg.heads.filter(h => h.active !== false);

    let selY = Number(filterState.year || todayBS.year);
    let selM = Number(filterState.month || todayBS.month);
    let selFant = isAdmin ? (filterState.fant !== 'ALL' ? filterState.fant : (cfg.fants[0] || '')) : (myFant || cfg.fants[0] || '');
    let h1 = heads.find(h => h.id === 'reg')?.id || heads[0]?.id || 'reg';
    let h2 = heads.find(h => h.id === 'labh')?.id || heads[1]?.id || 'sewa';

    const modalEl = document.getElementById('rEntryModal');
    modalEl.classList.add('modal-fullscreen');
    document.getElementById('rEntryTitle').textContent = '🏘️ फाँटगत समष्टिगत राजस्व — स्थानीय तह अनुसार बाँडफाँड (Tab बाट छिटो भर्नुहोस्)';
    const body = document.getElementById('rEntryBody');

    const renderSplit = () => {
      const offCode = RajaswoBridge.getOfficeCode();
      const allMonthFant = RajaswoBridge.listRecords(offCode).filter(r => {
        if (r.entryType !== 'bulk' || r.fantName !== selFant) return false;
        const dp = parseBSDate(r.lines?.[0]?.dateBS || r.dateBS || '');
        return dp && dp.year === selY && dp.month === selM;
      });

      // फाँटको कुल (h1 र h2) र पहिले नै स्थानीय तहमा बाँडिएको मान
      let totH1 = 0, totH2 = 0;
      const existingLocMap = {};
      allMonthFant.forEach(r => {
        const amts = r.lines?.[0]?.amountsByHead || {};
        const v1 = Number(amts[h1] || 0), v2 = Number(amts[h2] || 0);
        totH1 += v1; totH2 += v2;
        if (r.localLevel && r.localLevel !== 'सबै स्थानीय तह') {
          existingLocMap[r.localLevel] = existingLocMap[r.localLevel] || { v1: 0, v2: 0 };
          existingLocMap[r.localLevel].v1 += v1;
          existingLocMap[r.localLevel].v2 += v2;
        }
      });

      const h1Name = heads.find(h => h.id === h1)?.name || h1;
      const h2Name = heads.find(h => h.id === h2)?.name || h2;

      body.innerHTML = `
        <div style="background:#eff6ff; border:1px solid #93c5fd; border-radius:8px; padding:10px; margin-bottom:10px; display:flex; gap:10px; flex-wrap:wrap; align-items:end;">
          <div><label>साल:</label><select id="sp_y" tabindex="-1" class="input-box" style="width:auto; margin:0;">${[todayBS.year - 2, todayBS.year - 1, todayBS.year, todayBS.year + 1].map(y => `<option value="${y}" ${selY === y ? 'selected' : ''}>${NepaliUtils.toNepNum(y)}</option>`).join('')}</select></div>
          <div><label>महिना:</label><select id="sp_m" tabindex="-1" class="input-box" style="width:auto; margin:0;">${ms.map((m, i) => `<option value="${i + 1}" ${selM === (i + 1) ? 'selected' : ''}>${m}</option>`).join('')}</select></div>
          <div><label>फाँट:</label><select id="sp_fant" tabindex="-1" class="input-box" style="width:auto; margin:0; font-weight:700;" ${isAdmin ? '' : 'disabled'}>${cfg.fants.map(f => `<option value="${f}" ${selFant === f ? 'selected' : ''}>${f}</option>`).join('')}</select></div>
          <div><label>फिल्ड १ (Tab १):</label><select id="sp_h1" tabindex="-1" class="input-box" style="width:auto; margin:0;">${heads.map(h => `<option value="${h.id}" ${h1 === h.id ? 'selected' : ''}>${h.name}</option>`).join('')}</select></div>
          <div><label>फिल्ड २ (Tab २):</label><select id="sp_h2" tabindex="-1" class="input-box" style="width:auto; margin:0;">${heads.map(h => `<option value="${h.id}" ${h2 === h.id ? 'selected' : ''}>${h.name}</option>`).join('')}</select></div>
          <div style="margin-left:auto; text-align:right; font-size:13px;">
            <div>${selFant} कुल (${h1Name}): <b style="color:#1e40af;">रू. ${NepaliUtils.toNepNum(totH1)}</b></div>
            <div>${selFant} कुल (${h2Name}): <b style="color:#065f46;">रू. ${NepaliUtils.toNepNum(totH2)}</b></div>
          </div>
        </div>

        <table class="doc-table">
          <thead>
            <tr><th style="width:55px;">क्र.सं.</th><th style="text-align:left;">स्थानीय तहको नाम</th><th>${h1Name} (रू.)</th><th>${h2Name} (रू.)</th></tr>
          </thead>
          <tbody>
            ${locals.map((loc, idx) => {
              const cur = existingLocMap[loc] || { v1: 0, v2: 0 };
              return `
                <tr>
                  <td>${NepaliUtils.toNepNum(idx + 1)}</td>
                  <td style="text-align:left; font-weight:600;">${loc}</td>
                  <td><input type="text" class="input-box sp-in-1" data-loc="${loc}" value="${cur.v1 ? NepaliUtils.toNepNum(cur.v1) : ''}" placeholder="०" style="margin:0; text-align:right;"></td>
                  <td><input type="text" class="input-box sp-in-2" data-loc="${loc}" value="${cur.v2 ? NepaliUtils.toNepNum(cur.v2) : ''}" placeholder="०" style="margin:0; text-align:right;"></td>
                </tr>`;
            }).join('')}
          </tbody>
          <tfoot>
            <tr style="background:#fefce8; font-weight:700;">
              <td colspan="2" style="text-align:right;">बाँडफाँड गरिएको कुल जम्मा:</td>
              <td id="sp_sum_1" style="text-align:right;">०</td>
              <td id="sp_sum_2" style="text-align:right;">०</td>
            </tr>
          </tfoot>
        </table>

        <div style="display:flex; justify-content:space-between; align-items:center; margin-top:10px;">
          <small style="color:#475569;">ℹ️ सेभ गर्दा "सबै स्थानीय तह" मा रहेको एकमुष्ठ रकमबाट बाँडफाँड गरिएको रकम स्वतः समायोजन (दोहोरो नहुने गरी) हुनेछ।</small>
          <button type="button" id="sp_save_btn" class="btn btn-green" style="padding:9px 24px;">💾 स्थानीय तह बाँडफाँड सेभ गर्नुहोस्</button>
        </div>
      `;

      const updateSums = () => {
        let s1 = 0, s2 = 0;
        body.querySelectorAll('.sp-in-1').forEach(el => { s1 += NepaliUtils.n2e(el.value); });
        body.querySelectorAll('.sp-in-2').forEach(el => { s2 += NepaliUtils.n2e(el.value); });
        body.querySelector('#sp_sum_1').textContent = `रू. ${NepaliUtils.toNepNum(s1)}`;
        body.querySelector('#sp_sum_2').textContent = `रू. ${NepaliUtils.toNepNum(s2)}`;
      };
      updateSums();
      body.querySelectorAll('.sp-in-1, .sp-in-2').forEach(el => { el.oninput = updateSums; });

      body.querySelector('#sp_y').onchange = e => { selY = Number(e.target.value); renderSplit(); };
      body.querySelector('#sp_m').onchange = e => { selM = Number(e.target.value); renderSplit(); };
      body.querySelector('#sp_fant').onchange = e => { selFant = e.target.value; renderSplit(); };
      body.querySelector('#sp_h1').onchange = e => { h1 = e.target.value; renderSplit(); };
      body.querySelector('#sp_h2').onchange = e => { h2 = e.target.value; renderSplit(); };

      body.querySelector('#sp_save_btn').onclick = async () => {
        const dtStr = NepaliUtils.toNep(`${selY}।${String(selM).padStart(2, '0')}।28`);
        let alloc1 = 0, alloc2 = 0;
        const perLocal = [];
        locals.forEach(loc => {
          const v1 = NepaliUtils.n2e(body.querySelector(`.sp-in-1[data-loc="${loc}"]`)?.value || 0);
          const v2 = NepaliUtils.n2e(body.querySelector(`.sp-in-2[data-loc="${loc}"]`)?.value || 0);
          alloc1 += v1; alloc2 += v2;
          perLocal.push({ loc, v1, v2 });
        });

        // पहिलेका यही फाँट/महिनाका 'स्थानीय तह बाँडफाँड' रेकर्डबाट h1, h2 हटाउने/रिफ्रेस गर्ने
        for (const r of allMonthFant) {
          if (r.localLevel === 'सबै स्थानीय तह') continue;
          const amts = r.lines?.[0]?.amountsByHead || {};
          if (amts[h1] || amts[h2]) {
            delete amts[h1]; delete amts[h2];
            const remSum = Object.values(amts).reduce((a, b) => a + Number(b || 0), 0);
            if (remSum <= 0) await RajaswoBridge.deleteRecord(r.recordId);
            else await RajaswoBridge.saveRecord(r);
          }
        }

        // 'सबै स्थानीय तह' मा रहेको कुलबाट बाँडफाँड भएको रकम घटाएर दोहोरो गणना रोक्ने
        let remToDeduct1 = alloc1, remToDeduct2 = alloc2;
        const allLocRecs = allMonthFant.filter(r => r.localLevel === 'सबै स्थानीय तह');
        // एकमुष्ठमा कुल h1 र h2 कति छ जाँच्ने
        for (const r of allLocRecs) {
          const amts = r.lines?.[0]?.amountsByHead || {};
          if (remToDeduct1 > 0 && amts[h1] > 0) {
            const take = Math.min(amts[h1], remToDeduct1);
            amts[h1] -= take; remToDeduct1 -= take;
            if (amts[h1] <= 0) delete amts[h1];
          }
          if (remToDeduct2 > 0 && amts[h2] > 0) {
            const take = Math.min(amts[h2], remToDeduct2);
            amts[h2] -= take; remToDeduct2 -= take;
            if (amts[h2] <= 0) delete amts[h2];
          }
          const leftSum = Object.values(amts).reduce((a, b) => a + Number(b || 0), 0);
          if (leftSum <= 0 && getDocCountVal(r) <= 0) await RajaswoBridge.deleteRecord(r.recordId);
          else await RajaswoBridge.saveRecord(r);
        }

        // नयाँ स्थानीय तहगत रेकर्ड सेभ गर्ने
        for (const item of perLocal) {
          if (item.v1 <= 0 && item.v2 <= 0) continue;
          const amountsByHead = {};
          if (item.v1 > 0) amountsByHead[h1] = item.v1;
          if (item.v2 > 0) amountsByHead[h2] = (amountsByHead[h2] || 0) + item.v2;
          await RajaswoBridge.saveRecord({
            entryType: 'bulk',
            dateBS: dtStr,
            fantName: selFant,
            topic: 'स्थानीय तह बाँडफाँड',
            localLevel: item.loc,
            docCount: 0,
            lines: [{ payMode: 'voucher', refNo: '', dateBS: dtStr, payerName: 'स्थानीय तह बाँडफाँड', amountsByHead }]
          });
        }
        alert('✅ स्थानीय तह अनुसार बाँडफाँड सुरक्षित सेभ भयो !');
        closeEntryModal();
      };

      setTimeout(() => { body.querySelector('.sp-in-1')?.focus(); }, 30);
    };

    renderSplit();
    document.getElementById('rEntryOverlay').style.display = 'block';
    modalEl.style.display = 'flex';
  }

  function closeEntryModal() {
    document.getElementById('rEntryOverlay').style.display = 'none';
    const m = document.getElementById('rEntryModal');
    m.style.display = 'none';
    m.classList.remove('modal-fullscreen');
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

  // ==================== ६(क). Trash / Recover Modal ====================

  function openDeleteMonthModal() {
    if (!RajaswoBridge.isRajaswoAdmin()) return alert('Admin अधिकार आवश्यक छ ।');
    const todayBS = NepaliDateTool.getTodayBS() || { year: 2083, month: 9 };
    const ms = NepaliDateTool.NEP_MONTHS || [];
    const cfg = RajaswoBridge.getOfficeConfig();
    const body = document.getElementById('rDepBody');
    body.innerHTML = `
      <div style="font-weight:700; font-size:15px; color:#991b1b; margin-bottom:10px;">🗑️ जुनसुकै महिनाको पुरानो/इम्पोर्ट भएको राजस्व डाटा मेटाउनुहोस् (Trash मा सर्नेछ)</div>
      <div class="row-3">
        <div><label>साल:</label><select id="dm_y" class="input-box">${[todayBS.year-2,todayBS.year-1,todayBS.year,todayBS.year+1].map(y=>`<option value="${y}" ${Number(filterState.year)===y?'selected':''}>${NepaliUtils.toNepNum(y)}</option>`).join('')}</select></div>
        <div><label>महिना:</label><select id="dm_m" class="input-box">${ms.map((m,i)=>`<option value="${i+1}" ${Number(filterState.month)===(i+1)?'selected':''}>${m}</option>`).join('')}</select></div>
        <div><label>फाँट:</label><select id="dm_f" class="input-box"><option value="ALL">सबै फाँट</option>${cfg.fants.map(f=>`<option value="${f}">${f}</option>`).join('')}</select></div>
      </div>
      <div style="text-align:right; margin-top:10px;"><button type="button" id="dm_go" class="btn btn-red">🗑️ छानिएको महिनाको डाटा मेटाउनुहोस्</button></div>
    `;
    document.getElementById('rDepOverlay').style.display = 'block';
    document.getElementById('rDepModal').style.display = 'flex';
    body.querySelector('#dm_go').onclick = async () => {
      const y = Number(body.querySelector('#dm_y').value), m = Number(body.querySelector('#dm_m').value), f = body.querySelector('#dm_f').value;
      const list = RajaswoBridge.listRecords(RajaswoBridge.getOfficeCode()).filter(rec => {
        const dp = parseBSDate(rec.lines?.[0]?.reportDateBS || rec.lines?.[0]?.dateBS || rec.dateBS || '');
        if (!dp || dp.year !== y || dp.month !== m) return false;
        return f === 'ALL' || rec.fantName === f;
      });
      if (!list.length) return alert('छानिएको महिनामा कुनै डाटा भेटिएन ।');
      if (!confirm(`${NepaliUtils.toNepNum(y)} ${ms[m-1]} को ${NepaliUtils.toNepNum(list.length)} वटा विवरण Trash मा सार्दै मेटाउने?`)) return;
      for (const r of list) await RajaswoBridge.trashRecordObj(r, 'month-delete');
      closeDepositModal();
      alert('✅ छानिएको महिनाको डाटा Trash मा सर्यो !');
    };
  }


  async function openTrashModal() {
    if (!RajaswoBridge.isRajaswoAdmin()) return alert('Trash हेर्न Admin अधिकार आवश्यक छ ।');
    const modalEl = document.getElementById('rEntryModal');
    modalEl.classList.add('modal-fullscreen');
    document.getElementById('rEntryTitle').textContent = '🗑️ मेटाइएका / रि-इम्पोर्ट Trash राजस्व विवरण (Recover)';
    const body = document.getElementById('rEntryBody');
    body.innerHTML = '<div style="padding:20px;">Trash लोड हुँदैछ...</div>';
    document.getElementById('rEntryOverlay').style.display = 'block';
    modalEl.style.display = 'flex';

    const list = await RajaswoBridge.fetchTrashedRecords(getScopedOfficeCode());
    body.innerHTML = `
      <div style="margin-bottom:8px; color:#475569; font-size:13px;">जम्मा मेटाइएका: <b>${NepaliUtils.toNepNum(list.length)}</b></div>
      <table class="doc-table" style="font-size:13px;">
        <thead><tr><th>क्र.सं.</th><th>मिति</th><th>फाँट</th><th>विषय</th><th>स्थानीय तह</th><th>रकम (रू.)</th><th>कारण / मिति</th><th>कार्य</th></tr></thead>
        <tbody>
          ${list.map((r, i) => {
            const tot = (r.lines || []).reduce((s, l) => s + Object.values(l.amountsByHead || {}).reduce((a, b) => a + Number(b || 0), 0), 0);
            return `
              <tr>
                <td>${NepaliUtils.toNepNum(i + 1)}</td>
                <td>${r.dateBS || '-'}</td>
                <td>${r.fantName || '-'}</td>
                <td>${r.topic || '-'}</td>
                <td>${r.localLevel || '-'}</td>
                <td style="text-align:right; font-weight:700;">${NepaliUtils.toNepNum(tot)}</td>
                <td>${r.deleteReason || '-'} (${r.deletedAt || ''})</td>
                <td><button type="button" class="btn btn-green tr-rec-btn" data-i="${i}" style="padding:3px 9px; font-size:12px;">♻️ Recover</button></td>
              </tr>`;
          }).join('') || '<tr><td colspan="8">Trash खाली छ ।</td></tr>'}
        </tbody>
      </table>
    `;
    body.querySelectorAll('.tr-rec-btn').forEach(b => {
      b.onclick = async () => {
        const rec = list[Number(b.dataset.i)];
        if (!rec) return;
        await RajaswoBridge.recoverRajaswoRecord(rec);
        alert('✅ विवरण सफलतापूर्वक Recover भयो !');
        openTrashModal();
      };
    });
  }

  // ==================== ७. Excel Export / Import / Sample ====================
  function exportExcel() {
    const cfg = RajaswoBridge.getOfficeConfig();
    const recs = getFilteredRecords();
    const rows = [];
    recs.forEach(r => {
      (r.lines || []).forEach(ln => {
        if (!lineMatchesCurrentFilter(ln, r)) return;
        const obj = {
          'प्रकार': r.entryType === 'bulk' ? 'एकमुष्ठ' : (ln.payMode === 'cash' ? 'नगद रसिद' : 'भौचर'),
          'भौचर/रसिद नं.': ln.refNo || '',
          'भौचर मिति': ln.dateBS || r.dateBS || '',
          'प्रतिवेदन मिति': ln.reportDateBS || '',
          'फाँट': r.fantName || '',
          'विषय': r.topic || '',
          'स्थानीय तह': r.localLevel || '',
          'बुझाउनेको नाम': ln.payerName || '',
          'लिखत संख्या': getDocCountVal(r)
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
    const row = { 'प्रकार': 'भौचर', 'भौचर/रसिद नं.': '१०१', 'भौचर मिति': NepaliDateTool.getTodayBS()?.formatted || '२०८३।०९।०५', 'फाँट': cfg.fants[0] || '', 'विषय': 'नामसारी', 'स्थानीय तह': getDistrictLocalLevels()[0] || '', 'बुझाउनेको नाम': 'उदाहरण नाम', 'लिखत संख्या': 1 };
    cfg.heads.forEach(h => { row[h.name] = 0; });
    const ws = XLSX.utils.json_to_sheet([row]);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Sample');
    XLSX.writeFile(wb, 'rajaswo_import_sample.xlsx');
  }

function normKey(s) {
    return NepaliUtils.toEngStr(String(s || ''))
      .replace(/[\s\-_./\\:।()]/g, '')
      .replace(/ष्ट्र/g, 'स्ट')
      .replace(/शं/g, 'सं')
      .replace(/पूँ|पुँ|पू|पूं/g, 'पु')
      .replace(/ी/g, 'ि')
      .replace(/ू/g, 'ु')
      .replace(/ई/g, 'इ')
      .replace(/ङ्/g, 'ं')
      .replace(/स्रे/g, 'श्रे')
      .toLowerCase();
  }

  function canonicalFant(name) {
    return normKey(String(name || '').replace(/फाँट|शाखा|विभाग/g, ''));
  }

  function resolveFantDisplay(rawFant, fantList) {
    const cf = canonicalFant(rawFant);
    if (!cf) return fantList[0] || '';
    const exact = fantList.find(f => canonicalFant(f) === cf);
    if (exact) return exact;
    return fantList.find(f => canonicalFant(f).includes(cf) || cf.includes(canonicalFant(f))) || String(rawFant).trim();
  }

  function mapTopicToHeadId(topicName, heads) {
    const nt = normKey(topicName);
    if (nt.includes(normKey('रजिष्ट्रेशन')) || nt.includes(normKey('रजिस्ट्रेशन'))) return 'reg';
    if (nt.includes(normKey('दृ.ब')) || nt.includes(normKey('रोक्का'))) return 'rokka';
    if (nt.includes(normKey('लाभकर'))) return 'labh';
    if (nt.includes(normKey('अदालती')) || nt.includes(normKey('न्यायिक'))) return 'adalati';
    if (nt.includes(normKey('डोर'))) return 'dor';
    if (nt.includes(normKey('जरिवाना')) || nt.includes(normKey('विलम्ब'))) return 'late';
    if (['प्रतिलिपी', 'संशोधन', 'श्रेस्ता', 'घर कायम', 'नामसारी', 'दाखिला', 'कित्ता', 'जग्गा दर्ता'].some(k => nt.includes(normKey(k)))) return 'sewa';
    const match = heads.find(h => normKey(h.name) === nt || nt.includes(normKey(h.name)) || normKey(h.name).includes(nt));
    return match ? match.id : 'other';
  }

  async function importFantMonthlyExcel(wb) {
    const fantSheetName = wb.SheetNames.find(n => normKey(n).includes(normKey('फाँटगत'))) || wb.SheetNames.find(n => {
      const a = XLSX.utils.sheet_to_json(wb.Sheets[n], { header: 1 });
      return a[1] && a[1].some(c => normKey(c).includes(normKey('संख्या'))) && a[1].some(c => normKey(c).includes(normKey('राजस्व')));
    });
    if (!fantSheetName) return false;

    const fantAoa = XLSX.utils.sheet_to_json(wb.Sheets[fantSheetName], { header: 1 });
    const r0 = fantAoa[0] || [], r1 = fantAoa[1] || [];

    let detectedMonth = Number(filterState.month || 6);
    const masikSheetName = wb.SheetNames.find(n => normKey(n).includes(normKey('मासिक विवरण')));
    if (masikSheetName) {
      const mAoa = XLSX.utils.sheet_to_json(wb.Sheets[masikSheetName], { header: 1 });
      const mHdr = (mAoa[1] || []).map(x => String(x || '').trim());
      for (const cell of mHdr) {
        if (NEP_MONTH_ALIASES[cell]) { detectedMonth = NEP_MONTH_ALIASES[cell]; break; }
      }
    }

    const cfg = RajaswoBridge.getOfficeConfig();
    const fantCols = [];
    for (let c = 1; c < r0.length; c++) {
      const rawF = String(r0[c] || '').trim();
      if (!rawF) continue;
      if (normKey(rawF) === normKey('जम्मा') || normKey(rawF).includes(normKey('कुल'))) break;
      const sub0 = normKey(r1[c]);
      const sub1 = normKey(r1[c + 1]);
      if (sub0.includes(normKey('संख्या')) || sub0.includes(normKey('सङख्या')) || sub1.includes(normKey('राजस्व'))) {
        fantCols.push({ name: resolveFantDisplay(rawF, cfg.fants), cntCol: c, amtCol: c + 1 });
        c++;
      }
    }
    if (!fantCols.length) return false;

    const parsedItems = [];
    let previewTotal = 0, previewCount = 0;

    for (let r = 2; r < fantAoa.length; r++) {
      const row = fantAoa[r] || [];
      const topic = String(row[0] || '').trim();
      if (!topic || normKey(topic) === normKey('जम्मा') || normKey(topic).startsWith(normKey('कुल'))) break;
      const headId = mapTopicToHeadId(topic, cfg.heads);

      fantCols.forEach(fc => {
        const cnt = NepaliUtils.n2e(row[fc.cntCol] || 0);
        const amt = NepaliUtils.n2e(row[fc.amtCol] || 0);
        if (cnt > 0 || amt > 0) {
          parsedItems.push({ fantName: fc.name, topic, headId, cnt, amt });
          previewTotal += amt;
          previewCount += cnt;
        }
      });
    }

    if (!parsedItems.length) { alert('फाँटगत सिटमा कुनै डाटा भेटिएन ।'); return true; }

    const todayBS = NepaliDateTool.getTodayBS() || { year: 2083, month: 9 };
    const ms = NepaliDateTool.NEP_MONTHS || [];
    const body = document.getElementById('rDepBody');
    let chosenY = Number(filterState.year || todayBS.year);
    let chosenM = Number(detectedMonth);

    body.innerHTML = `
      <div style="background:#eff6ff; border:1px solid #93c5fd; border-radius:8px; padding:12px; margin-bottom:10px;">
        <div style="font-weight:700; font-size:15px; color:#1e3a8a; margin-bottom:6px;">📥 फाँटगत मासिक विवरण Excel Import पुष्टी</div>
        <div style="font-size:13.5px; line-height:1.6;">
          • फेला परेका फाँटहरू (${NepaliUtils.toNepNum(fantCols.length)}): <b>${fantCols.map(f => f.name).join(', ')}</b><br>
          • कुल कारोबार संख्या: <b>${NepaliUtils.toNepNum(previewCount)}</b> | कुल राजस्व: <b style="color:#15803d;">रू. ${NepaliUtils.toNepNum(previewTotal)}</b><br>
          • चिनिएको महिना: <b>${ms[chosenM - 1] || ''}</b>
        </div>
      </div>
      <div class="row-2">
        <div><label>इम्पोर्ट गर्ने साल (BS):</label><select id="imp_fy" class="input-box">${[todayBS.year - 2, todayBS.year - 1, todayBS.year, todayBS.year + 1].map(y => `<option value="${y}" ${chosenY === y ? 'selected' : ''}>${NepaliUtils.toNepNum(y)}</option>`).join('')}</select></div>
        <div><label>इम्पोर्ट गर्ने महिना:</label><select id="imp_fm" class="input-box">${ms.map((m, i) => `<option value="${i + 1}" ${chosenM === (i + 1) ? 'selected' : ''}>${m}</option>`).join('')}</select></div>
      </div>
      <div style="background:#fff7ed; border:1px solid #fdba74; padding:8px 10px; border-radius:6px; font-size:13px; color:#9a3412; margin:8px 0;">
        ⚠️ <b>नोट:</b> छानिएको महिनाको पुरानो राजस्व डाटा भए Trash मा सुरक्षित राखी यो नयाँ Excel डाटा ले प्रतिस्थापन (Replace) गर्नेछ।
      </div>
      <div style="text-align:right; margin-top:10px;">
        <button type="button" id="imp_confirm_btn" class="btn btn-green" style="padding:9px 22px;">✅ Replace & Import गर्नुहोस्</button>
      </div>
    `;
    document.getElementById('rDepOverlay').style.display = 'block';
    document.getElementById('rDepModal').style.display = 'flex';

    body.querySelector('#imp_confirm_btn').onclick = async () => {
      chosenY = Number(body.querySelector('#imp_fy').value);
      chosenM = Number(body.querySelector('#imp_fm').value);
      const offCode = RajaswoBridge.getOfficeCode();
      const isAdmin = RajaswoBridge.isRajaswoAdmin();
      const myFant = RajaswoBridge.getMyFant();

      const conflicts = RajaswoBridge.listRecords(offCode).filter(rec => {
        const dp = parseBSDate(rec.lines?.[0]?.reportDateBS || rec.lines?.[0]?.dateBS || rec.dateBS || '');
        if (!dp || dp.year !== chosenY || dp.month !== chosenM) return false;
        return isAdmin ? true : (!myFant || canonicalFant(rec.fantName) === canonicalFant(myFant));
      });
      for (const oldRec of conflicts) await RajaswoBridge.trashRecordObj(oldRec, 're-import');

      let cfgChanged = false;
      fantCols.forEach(fc => {
        if (!cfg.fants.some(f => canonicalFant(f) === canonicalFant(fc.name))) {
          cfg.fants.push(fc.name);
          cfgChanged = true;
        }
      });
      parsedItems.forEach(it => {
        if (!cfg.topics.some(t => normKey(t) === normKey(it.topic))) {
          cfg.topics.push(it.topic);
          cfgChanged = true;
        }
      });
      if (cfgChanged) await RajaswoBridge.saveOfficeConfig(cfg);

      const dtStr = NepaliUtils.toNep(`${chosenY}।${String(chosenM).padStart(2, '0')}।28`);
      let savedCnt = 0;
      for (const it of parsedItems) {
        if (!isAdmin && myFant && canonicalFant(it.fantName) !== canonicalFant(myFant)) continue;
        await RajaswoBridge.saveRecord({
          entryType: 'bulk',
          dateBS: dtStr,
          fantName: it.fantName,
          topic: it.topic,
          localLevel: 'सबै स्थानीय तह',
          docCount: it.cnt,
          lines: [{
            payMode: 'voucher',
            refNo: '',
            dateBS: dtStr,
            reportDateBS: '',
            payerName: 'मासिक फाँटगत विवरण',
            amountsByHead: it.amt > 0 ? { [it.headId]: it.amt } : {}
          }]
        });
        savedCnt++;
      }
      filterState.periodType = 'monthly';
      filterState.year = chosenY;
      filterState.month = chosenM;
      filterState.aaba = NepaliUtils.computeAaba(`${chosenY}।${String(chosenM).padStart(2, '0')}।15`) || filterState.aaba;
      closeDepositModal();
      alert(`✅ ${NepaliUtils.toNepNum(chosenY)} ${ms[chosenM - 1] || ''} को ${NepaliUtils.toNepNum(savedCnt)} फाँटगत ईन्ट्री सफलतापूर्वक Import भयो !`);
      render();
    };
    return true;
  }

  function triggerExcelImport() {
    const inp = document.getElementById('rExcelFileInput');
    inp.value = '';
    inp.onchange = async (e) => {
      const file = e.target.files?.[0];
      if (!file || typeof XLSX === 'undefined') return;
      const buf = await file.arrayBuffer();
      const wb = XLSX.read(buf);

      // १. पहिले 'फाँटगत मासिक विवरण' फर्मेट हो कि जाँच्ने
      const handledFant = await importFantMonthlyExcel(wb);
      if (handledFant) return;

      // २. नत्र पुरानो Flat Row-by-Row फर्मेट इम्पोर्ट गर्ने
      const rows = XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]] || {});
      if (!rows.length) return alert('Excel खाली छ ।');
      const cfg = RajaswoBridge.getOfficeConfig();
      const myFant = RajaswoBridge.getMyFant();
      let imported = 0;

      const isAdmin = RajaswoBridge.isRajaswoAdmin();
      const offCode = RajaswoBridge.getOfficeCode();
      const targetMonths = new Set();
      rows.forEach(row => {
        const dStr = NepaliUtils.toNep(String(row['भौचर मिति'] || row['मिति'] || row['date'] || NepaliDateTool.getTodayBS()?.formatted || ''));
        const dp = parseBSDate(dStr);
        if (dp) targetMonths.add(`${dp.year}-${dp.month}`);
      });

      const conflicts = RajaswoBridge.listRecords(offCode).filter(rec => {
        const dp = parseBSDate(rec.lines?.[0]?.reportDateBS || rec.lines?.[0]?.dateBS || rec.dateBS || '');
        if (!dp || !targetMonths.has(`${dp.year}-${dp.month}`)) return false;
        return isAdmin ? true : (!myFant || rec.fantName === myFant);
      });

      if (conflicts.length > 0) {
        const ok = confirm(
          `⚠️ चेतावनी: Import गर्न लागिएको महिनाको लागि पहिले नै ${NepaliUtils.toNepNum(conflicts.length)} वटा विवरण सिस्टममा छन् !\n\nअगाडि बढेमा ती पुराना विवरणहरू Trash मा सुरक्षित बस्नेछन् र Excel का नयाँ विवरण सेभ हुनेछन् । अगाडि बढ्ने?`
        );
        if (!ok) return;
        for (const oldRec of conflicts) await RajaswoBridge.trashRecordObj(oldRec, 're-import');
      }

      for (const row of rows) {
        const typeStr = String(row['प्रकार'] || row['type'] || '').trim();
        const isBulk = typeStr.includes('एकमुष्ठ') || typeStr.toLowerCase() === 'bulk';
        const isCash = typeStr.includes('नगद') || typeStr.includes('रसिद') || typeStr.toLowerCase() === 'cash';
        const dateBS = NepaliUtils.toNep(String(row['भौचर मिति'] || row['मिति'] || row['date'] || NepaliDateTool.getTodayBS()?.formatted || ''));
        const reportDateBS = row['प्रतिवेदन मिति'] ? NepaliUtils.toNep(String(row['प्रतिवेदन मिति'])) : '';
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
          docCount: row['लिखत संख्या'] !== undefined ? NepaliUtils.n2e(row['लिखत संख्या']) : 1,
          lines: [{
            payMode: isCash ? 'cash' : 'voucher',
            refNo: String(row['भौचर/रसिद नं.'] || row['भौचर नं.'] || row['रसिद नं.'] || ''),
            dateBS,
            reportDateBS,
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
    const prof = RajaswoBridge.getMyProfile();
    if (prof && prof.role === 'group_viewer') {
      const cont = document.getElementById('r_main_container');
      if (cont) cont.innerHTML = `<div class="panel" style="max-width:600px; margin:30px auto; text-align:center; border:2px solid #dc2626; background:#fef2f2;"><h2 style="color:#991b1b;">⛔ राजस्व पोर्टलमा पहुँच अनुमति छैन</h2><p>लेखापढी (<code>group_viewer</code>) लगइनबाट राजस्व पोर्टल चलाउन मिल्दैन।</p><a href="/tippani/namsari_tippani/" class="btn btn-blue" style="text-decoration:none;">📝 नामसारी डाटा इन्ट्रीमा जानुहोस्</a></div>`;
      return;
    }

    initFilterDefaults();
    const cont = document.getElementById('r_main_container');
    if (!cont) return;

    if (activeTab === 'reports') {
      renderReports(cont);
    } else if (activeTab === 'settings') {
      renderSettings(cont);
    } else if (activeTab === 'official_monthly') {
      if (typeof MonthlyOfficialReport !== 'undefined') {
        MonthlyOfficialReport.render(cont);
      } else {
        cont.innerHTML = `<div class="panel" style="color:#dc2626; font-weight:bold;">⚠️ monthly_official_report.js लोड भएन । rajaswo/index.html मा &lt;script src="./js/monthly_official_report.js"&gt; जाँच्नुहोस् ।</div>`;
      }
    } else if (activeTab === 'pragati_21') {
      if (typeof Pragati21UI !== 'undefined' && typeof PragatiStore !== 'undefined') {
        Pragati21UI.render(cont);
      } else {
        cont.innerHTML = `<div class="panel" style="color:#dc2626; font-weight:bold;">⚠️ pragati_store.js वा pragati_21_ui.js लोड भएन । rajaswo/index.html मा दुवै &lt;script&gt; जाँच्नुहोस् ।</div>`;
      }
    } else {
      renderDashboard(cont);
    }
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
    openLocalSplitModal,
    closeEntryModal,
    openDepositModal,
    closeDepositModal,
    openTrashModal,
    openDeleteMonthModal,
    exportExcel,
    downloadSampleExcel,
    triggerExcelImport
  };
})(window);
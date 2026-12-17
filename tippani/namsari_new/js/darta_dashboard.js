// File: tippani/namsari_tippani/js/darta_dashboard.js
(function (global) {
  global.NamsariTabRenderers = global.NamsariTabRenderers || {};

  let activeStatusFilter = 'all';
  let activeOfficeFilter = 'ALL';
  let reportState = {
    initialized: false,
    periodType: 'monthly',
    year: 2083,
    month: 8,
    quarter: 1,
    aaba: '8384'
  };

  function initDefaultReportPeriod() {
    if (reportState.initialized) return;
    const todayBS = NepaliDateTool.getTodayBS();
    if (todayBS) {
      let y = todayBS.year, m = todayBS.month;
      if (todayBS.day <= 7) {
        if (m === 1) { m = 12; y = y - 1; }
        else { m = m - 1; }
      }
      reportState.year = y;
      reportState.month = m;
      reportState.aaba = NepaliUtils.computeAaba(`${y}।${String(m).padStart(2, '0')}।15`) || '8384';
      reportState.quarter = (m >= 4 && m <= 6) ? 1 : (m >= 7 && m <= 9) ? 2 : (m >= 10 && m <= 12) ? 3 : 4;
    }
    reportState.initialized = true;
  }

  function getCaseStatus(c) {
    const p = c.payload || {};
    if (c.misil_no || (p.meta?.misil_generated && p.meta?.misil_no)) return 'completed';
    if (p.flags?.issue_sarjamin) return 'sarjamin';
    if (p.flags?.issue_suchana) return 'suchana';
    return 'initial';
  }

  const STATUS_META = {
    initial:   { label: 'सुरू ईन्ट्री भएका', color: '#2563eb', bg: '#eff6ff' },
    suchana:   { label: 'सूचना प्रकाशित भएका', color: '#d97706', bg: '#fefce8' },
    sarjamin:  { label: 'सर्जमिन आदेश भएका', color: '#7c3aed', bg: '#faf5ff' },
    completed: { label: 'नामसारी भएका', color: '#16a34a', bg: '#f0fdf4' }
  };

  function getCaseDateParts(c) {
    const eng = NepaliUtils.toEngStr(c.darta_date || c.payload?.meta?.darta_date || '');
    const p = eng.split(/[।/.\-]/).filter(Boolean).map(Number);
    if (p.length < 2) return null;
    return { year: p[0], month: p[1], day: p[2] || 1, aaba: NepaliUtils.computeAaba(eng) };
  }

  function matchesReportPeriod(c) {
    const dp = getCaseDateParts(c);
    if (!dp) return false;
    if (reportState.periodType === 'monthly') return dp.year === Number(reportState.year) && dp.month === Number(reportState.month);
    if (reportState.periodType === 'quarterly') {
      if (dp.aaba !== reportState.aaba) return false;
      const q = Number(reportState.quarter);
      if (q === 1) return dp.month >= 4 && dp.month <= 6;
      if (q === 2) return dp.month >= 7 && dp.month <= 9;
      if (q === 3) return dp.month >= 10 && dp.month <= 12;
      return dp.month >= 1 && dp.month <= 3;
    }
    return dp.aaba === reportState.aaba;
  }

  function getPeriodLabel() {
    const months = NepaliDateTool.NEP_MONTHS || [];
    if (reportState.periodType === 'monthly') return `${NepaliUtils.toNepNum(reportState.year)} ${months[reportState.month - 1] || ''} महिना`;
    if (reportState.periodType === 'quarterly') {
      const qNames = { 1: 'प्रथम त्रैमासिक (साउन–असोज)', 2: 'द्वितीय त्रैमासिक (कार्तिक–पुस)', 3: 'तृतीय त्रैमासिक (माघ–चैत)', 4: 'चौथो त्रैमासिक (वैशाख–असार)' };
      return `आ.व. ${NepaliUtils.toNepNum(reportState.aaba)} — ${qNames[reportState.quarter]}`;
    }
    return `आ.व. ${NepaliUtils.toNepNum(reportState.aaba)} (वार्षिक)`;
  }

  function getCaseRevenueInfo(c) {
    if (typeof c.total_revenue === 'number' && typeof c.total_thaili === 'number') {
      return { thaili: c.total_thaili, revenue: c.total_revenue };
    }
    const p = c.payload || {};
    const sewa = NepaliUtils.n2e(p.extra?.fee_s || 0);
    const late = p.flags?.late ? NepaliUtils.n2e(p.extra?.fee_l || 0) : 0;
    const labh = Number(p.extra?.labhakar || 0);
    return { thaili: Number(c.total_thaili || 0), revenue: sewa + late + labh };
  }

  function exportReportExcel(rows, officeLabel) {
    const title = `नामसारी तथा राजस्व प्रतिवेदन — ${getPeriodLabel()} (${officeLabel})`;
    let totThaili = 0, totRev = 0;
    const trs = rows.map((c, idx) => {
      const st = STATUS_META[getCaseStatus(c)].label;
      const rv = getCaseRevenueInfo(c);
      totThaili += rv.thaili; totRev += rv.revenue;
      return `<tr>
        <td>${NepaliUtils.toNepNum(idx + 1)}</td>
        <td>${NepaliUtils.toNepNum(c.unique_id)}</td>
        <td>${c.darta_no || '-'}</td>
        <td>${c.darta_date || '-'}</td>
        <td>${c.misil_no || '-'}</td>
        <td>${c.applicant_main || '-'}</td>
        <td>${c.landowner_main || '-'}</td>
        <td style="text-align:right;">${NepaliUtils.toNepNum(rv.thaili)}</td>
        <td style="text-align:right;">${NepaliUtils.toNepNum(rv.revenue)}</td>
        <td>${st}</td>
      </tr>`;
    }).join('');

    const html = `<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:x="urn:schemas-microsoft-com:office:excel">
      <head><meta charset="utf-8"><style>table{border-collapse:collapse;} th,td{border:1px solid #000; padding:5px;}</style></head>
      <body>
        <h3>${title}</h3>
        <table>
          <thead><tr><th>क्र.सं.</th><th>Unique ID</th><th>द.नं.</th><th>दर्ता मिति</th><th>मि.नं.</th><th>निवेदक</th><th>जग्गाधनी</th><th>थैली अङ्क</th><th>कुल राजस्व</th><th>अवस्था</th></tr></thead>
          <tbody>${trs}<tr style="font-weight:bold;"><td colspan="7" style="text-align:right;">जम्मा:</td><td style="text-align:right;">${NepaliUtils.toNepNum(totThaili)}</td><td style="text-align:right;">${NepaliUtils.toNepNum(totRev)}</td><td></td></tr></tbody>
        </table>
      </body></html>`;
    const blob = new Blob(['\ufeff', html], { type: 'application/vnd.ms-excel' });
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = `नामसारी_प्रतिवेदन_${reportState.aaba}.xls`; a.click();
  }

  function printDashboardReport() {
    document.body.classList.add('printing-dash-report');
    setTimeout(() => { window.print(); setTimeout(() => document.body.classList.remove('printing-dash-report'), 300); }, 60);
  }

  function openTipotFromDashboard(uid) {
    if (!CaseStore.loadCaseByUniqueId(uid)) return;
    setTimeout(() => {
      const pop = document.getElementById('floatingTipotPopup');
      if (pop) {
        NepaliUtils.FloatingTipot.renderPopup();
        pop.style.display = 'block';
        if (typeof NepaliUtils.FloatingTipot._positionPopupNearBar === 'function') NepaliUtils.FloatingTipot._positionPopupNearBar();
      }
    }, 50);
  }

  async function openOwnerTrashModal() {
    let modal = document.getElementById('ownerTrashModal');
    if (!modal) {
      modal = document.createElement('div');
      modal.id = 'ownerTrashModal';
      modal.className = 'modal-overlay';
      modal.style.zIndex = '1870';
      modal.innerHTML = `
        <div style="background:#fff; width:95vw; max-width:980px; max-height:86vh; margin:5vh auto; border-radius:10px; display:flex; flex-direction:column; overflow:hidden; box-shadow:0 15px 45px rgba(0,0,0,0.45);">
          <div style="background:#7f1d1d; color:#fff; padding:10px 16px; display:flex; justify-content:space-between; align-items:center;">
            <b>🗑️ मेटिएका फाइलहरू (Trash — केवल Owner ले रिकभर गर्न मिल्ने)</b>
            <button type="button" onclick="document.getElementById('ownerTrashModal').style.display='none'" style="background:#0f172a; color:#fff; border:none; border-radius:4px; padding:4px 10px; cursor:pointer;">✕</button>
          </div>
          <div id="ownerTrashBody" style="padding:14px; overflow-y:auto;">लोड हुँदैछ...</div>
        </div>`;
      document.body.appendChild(modal);
    }
    modal.style.display = 'block';
    const body = modal.querySelector('#ownerTrashBody');
    body.innerHTML = 'लोड हुँदैछ...';

    let list = [];
    if (typeof DualCloudSync !== 'undefined' && DualCloudSync.getCurrentUser()) {
      list = await DualCloudSync.fetchTrashedRecords();
    } else {
      list = JSON.parse(localStorage.getItem('namsari_local_trash_v1') || '[]');
    }
    if (!list.length) { body.innerHTML = '<div style="padding:20px; text-align:center; color:#64748b;">Trash खाली छ ।</div>'; return; }

    body.innerHTML = `
      <table class="doc-table" style="font-size:13.5px;">
        <thead><tr style="background:#f1f5f9;"><th>Unique ID</th><th>निवेदक</th><th>जग्गाधनी</th><th>कार्यालय</th><th>मेटाउने र मिति</th><th>कार्य</th></tr></thead>
        <tbody>
          ${list.map((r, i) => `
            <tr>
              <td><b>${NepaliUtils.toNepNum(r.unique_id)}</b></td>
              <td>${r.applicant_main || '-'}</td>
              <td>${r.landowner_main || '-'}</td>
              <td>${r.officeCode || '-'}</td>
              <td><small>${r.deletedBy || '-'}<br>${r.deletedAt || ''}</small></td>
              <td style="white-space:nowrap;">
                <button type="button" class="btn btn-green tr-rec" data-i="${i}" style="width:auto; margin:0; padding:4px 10px;">♻️ Recover</button>
                <button type="button" class="btn btn-red tr-purge" data-i="${i}" style="width:auto; margin:0 0 0 4px; padding:4px 8px;" title="स्थायी मेटाउने">✕</button>
              </td>
            </tr>`).join('')}
        </tbody>
      </table>`;

    body.querySelectorAll('.tr-rec').forEach(btn => {
      btn.onclick = async () => {
        const rec = list[Number(btn.dataset.i)];
        await CaseStore.recoverCaseFromTrash(rec);
        alert(`✅ फाइल (${NepaliUtils.toNepNum(rec.unique_id)}) रिकभर भयो !`);
        openOwnerTrashModal();
      };
    });
    body.querySelectorAll('.tr-purge').forEach(btn => {
      btn.onclick = async () => {
        const rec = list[Number(btn.dataset.i)];
        if (!confirm(`⚠️ के तपाईं फाइल (${NepaliUtils.toNepNum(rec.unique_id)}) स्थायी रूपमा मेटाउन चाहनुहुन्छ?`)) return;
        if (typeof DualCloudSync !== 'undefined' && DualCloudSync.getCurrentUser()) await DualCloudSync.permanentDeleteNamsariRecord(rec.recordId);
        openOwnerTrashModal();
      };
    });
  }

  global.NamsariTabRenderers.darta = function (s, off) {
    initDefaultReportPeriod();
    const isOwner = typeof DualOfficeAdmin !== 'undefined' && DualOfficeAdmin.isOwner();
    const isAdminOrOwner = typeof DualOfficeAdmin !== 'undefined' && DualOfficeAdmin.isAdmin();
    const isLoggedIn = !!(typeof DualCloudSync !== 'undefined' && DualCloudSync.getCurrentUser());
    const myOfficeCode = typeof DualOfficeAdmin !== 'undefined'
      ? DualOfficeAdmin.getCurrentOfficeCode()
      : NepaliUtils.buildOfficeCodeFromAddress(off.addr);

    const allCasesRaw = CaseStore.listSavedCases();
    const officeList = Array.from(new Set(allCasesRaw.map(c => c.officeCode).filter(Boolean)));
    if (myOfficeCode && !officeList.includes(myOfficeCode)) officeList.unshift(myOfficeCode);

    const scopedCases = allCasesRaw.filter(c => {
      if (isOwner) return activeOfficeFilter === 'ALL' ? true : (c.officeCode === activeOfficeFilter);
      return !c.officeCode || c.officeCode === myOfficeCode;
    });

    const counts = { initial: 0, suchana: 0, sarjamin: 0, completed: 0 };
    scopedCases.forEach(c => { counts[getCaseStatus(c)]++; });

    const todayBS = NepaliDateTool.getTodayBS();
    const todayStr = todayBS ? todayBS.formatted : '';
    const ns = (todayBS && typeof NepaliDateTool.getNepalSambatFromBS === 'function')
      ? NepaliDateTool.getNepalSambatFromBS(todayStr) : null;

    const months = NepaliDateTool.NEP_MONTHS || ["वैशाख", "जेठ", "असार", "साउन", "भदौ", "असोज", "कार्तिक", "मङ्सिर", "पुस", "माघ", "फागुन", "चैत"];
    const curY = todayBS ? todayBS.year : 2083;
    const yearOpts = [curY - 2, curY - 1, curY, curY + 1].map(y =>
      `<option value="${y}" ${Number(reportState.year) === y ? 'selected' : ''}>${NepaliUtils.toNepNum(y)}</option>`
    ).join('');
    const aabaList = [curY - 2, curY - 1, curY].map(y => {
      const yy = y % 100;
      const ab = String(yy).padStart(2, '0') + String(yy + 1).padStart(2, '0');
      return `<option value="${ab}" ${reportState.aaba === ab ? 'selected' : ''}>आ.व. ${NepaliUtils.toNepNum(ab)}</option>`;
    }).join('');

    const periodMatchedCases = scopedCases.filter(matchesReportPeriod);
    let repTotThaili = 0, repTotRev = 0;
    periodMatchedCases.forEach(c => { const r = getCaseRevenueInfo(c); repTotThaili += r.thaili; repTotRev += r.revenue; });

    const officeLabel = isOwner ? (activeOfficeFilter === 'ALL' ? 'सबै कार्यालय' : activeOfficeFilter) : `${off.office} (${myOfficeCode})`;

    let pendingSubs = [];
    if (isLoggedIn) {
      try { pendingSubs = JSON.parse(localStorage.getItem('namsari_public_submissions_v1') || '[]'); } catch {}
    }
    const subsHtml = (isLoggedIn && pendingSubs.length) ? `
      <div class="dash-panel dash-no-print" style="background:#fff7ed; border:2px solid #f59e0b;">
        <div class="dash-panel-title" style="color:#9a3412;">📥 बाहिरबाट प्राप्त निवेदनहरू (${NepaliUtils.toNepNum(pendingSubs.length)})</div>
        ${pendingSubs.map((sub, i) => `
          <div class="item-list" style="background:#fff; border-color:#fdba74;">
            <span>
              <b>${sub.applicant_main || 'निवेदक'}</b> | ID: <b>${NepaliUtils.toNepNum(sub.unique_id || '-')}</b>
              ${sub.senderName ? `| पठाउने: ${sub.senderName} (${sub.senderPhone || '-'})` : ''}
              <small style="color:#64748b;">(${sub.submittedAt || ''})</small>
            </span>
            <span class="item-actions">
              <button type="button" class="btn btn-green dash-sub-accept" data-i="${i}" style="width:auto; margin:0; padding:4px 10px;">📝 लोड गरी सच्याउनुहोस्</button>
              <button type="button" class="btn btn-red dash-sub-reject" data-id="${sub.subId}" style="width:auto; margin:0; padding:4px 8px;">✕</button>
            </span>
          </div>`).join('')}
      </div>` : '';

    const activeUid = CaseStore.getUniqueInfo().uid;
    const preview = document.getElementById('preview');
    preview.innerHTML = `
      <div class="dash-hero dash-no-print">
        <div>
          <h2 style="margin:0; font-size:21px;">🏛️ नामसारी दर्ता तथा कार्य व्यवस्थापन ड्यासबोर्ड</h2>
          <div style="font-size:14px; color:#cbd5e1; margin-top:3px;">
            ${off.office}, ${off.addr} &nbsp;|&nbsp;
            आज: <b style="color:#fef08a;">${todayStr} ${todayBS ? todayBS.weekday : ''}</b>
            ${ns ? `<span style="color:#93c5fd;"> (${ns.formatted.replace('ने.सं.', 'नेपाल संवत्')})</span>` : ''}
          </div>
        </div>
        <div style="display:flex; gap:8px; flex-wrap:wrap; align-items:center;">
          ${isOwner ? `
            <select id="dashOfficeFilter" class="input-box no-nepali" style="width:auto; margin:0; font-size:13.5px !important; padding:5px 10px !important;">
              <option value="ALL" ${activeOfficeFilter === 'ALL' ? 'selected' : ''}>🏢 सबै कार्यालय (${NepaliUtils.toNepNum(allCasesRaw.length)})</option>
              ${officeList.map(o => `<option value="${o}" ${activeOfficeFilter === o ? 'selected' : ''}>${o}</option>`).join('')}
            </select>
          ` : ''}
          <button type="button" id="dashNewBtn" class="btn btn-blue" style="width:auto; margin:0; padding:8px 16px; font-size:14px;">➕ नयाँ दर्ता (Popup)</button>
          <button type="button" id="dashEditBtn" class="btn btn-green" style="width:auto; margin:0; padding:8px 16px; font-size:14px;">✏️ सक्रिय फाइल</button>
          <button type="button" id="dashExportJsonBtn" class="btn btn-dark" style="width:auto; margin:0; padding:8px 12px; font-size:13px;">⬇️ Backup</button>
          ${isOwner ? `<button type="button" id="dashTrashBtn" class="btn btn-red" style="width:auto; margin:0; padding:8px 12px; font-size:13px;">🗑️ Trash / Recover</button>` : ''}
        </div>
      </div>

      ${subsHtml}

      <div class="dash-status-grid dash-no-print">
        <div class="dash-status-card ${activeStatusFilter === 'initial' ? 'active' : ''}" data-st="initial" style="border-left:5px solid #2563eb;">
          <div class="dash-status-num">${NepaliUtils.toNepNum(counts.initial)}</div>
          <div class="dash-status-lbl">📝 सुरू ईन्ट्री भएका</div>
          <div class="dash-status-sub">फाइल हेर्न क्लिक गर्नुहोस्</div>
        </div>
        <div class="dash-status-card ${activeStatusFilter === 'suchana' ? 'active' : ''}" data-st="suchana" style="border-left:5px solid #d97706;">
          <div class="dash-status-num">${NepaliUtils.toNepNum(counts.suchana)}</div>
          <div class="dash-status-lbl">📢 सूचना प्रकाशित भएका</div>
          <div class="dash-status-sub">फाइल हेर्न क्लिक गर्नुहोस्</div>
        </div>
        <div class="dash-status-card ${activeStatusFilter === 'sarjamin' ? 'active' : ''}" data-st="sarjamin" style="border-left:5px solid #7c3aed;">
          <div class="dash-status-num">${NepaliUtils.toNepNum(counts.sarjamin)}</div>
          <div class="dash-status-lbl">👥 सर्जमिन आदेश भएका</div>
          <div class="dash-status-sub">फाइल हेर्न क्लिक गर्नुहोस्</div>
        </div>
        <div class="dash-status-card ${activeStatusFilter === 'completed' ? 'active' : ''}" data-st="completed" style="border-left:5px solid #16a34a;">
          <div class="dash-status-num">${NepaliUtils.toNepNum(counts.completed)}</div>
          <div class="dash-status-lbl">✅ नामसारी भएका</div>
          <div class="dash-status-sub">फाइल हेर्न क्लिक गर्नुहोस्</div>
        </div>
      </div>

      <div class="dash-panel dash-no-print">
        <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:8px; margin-bottom:8px;">
          <div class="dash-panel-title" style="margin:0; border:none;">
            📂 फाइलहरूको स्थिति (${activeStatusFilter === 'all' ? 'सबै' : STATUS_META[activeStatusFilter].label})
            ${activeStatusFilter !== 'all' ? `<button type="button" id="dashClearStBtn" class="btn btn-dark" style="width:auto; margin-left:8px; padding:2px 8px; font-size:12px;">सबै देखाउनुहोस् (${NepaliUtils.toNepNum(scopedCases.length)})</button>` : ''}
          </div>
          <small style="color:#475569;">💡 Unique ID वा निवेदकको नाममा क्लिक गरी टिपोट हेर्नुहोस्</small>
        </div>

        <input type="search" id="dashSearchInput" name="case_search_q" autocomplete="off" readonly onfocus="this.removeAttribute('readonly')" class="input-box no-nepali" placeholder="खोज्नुहोस्: Unique ID, निवेदक, जग्गाधनी, कि.नं. वा मि.नं...." style="margin-bottom:8px;">

        <div style="overflow-x:auto;">
          <table class="doc-table" style="font-size:14px;">
            <thead>
              <tr style="background:#f1f5f9;">
                <th>Unique ID</th><th>द.नं. / दर्ता मिति</th><th>निवेदक</th><th>जग्गाधनी</th><th>अवस्था</th><th>टिपोट</th><th>कार्य</th>
              </tr>
            </thead>
            <tbody id="dashCasesTbody"></tbody>
          </table>
        </div>
      </div>

      <div class="dash-panel">
        <div class="dash-report-only-hdr" style="display:none; text-align:center; margin-bottom:12px;">
          <h2 style="margin:0;">${off.office} — ${off.addr}</h2>
          <h3 style="margin:4px 0;">नामसारी तथा राजस्व प्रतिवेदन (${getPeriodLabel()})</h3>
          <div style="font-size:12pt;">कार्यालय: ${officeLabel} | कुल फाइल: ${NepaliUtils.toNepNum(periodMatchedCases.length)} | कुल राजस्व: रू. ${NepaliUtils.toNepNum(repTotRev)}</div>
        </div>

        <div class="dash-no-print" style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:8px; margin-bottom:10px; border-bottom:1px solid #e2e8f0; padding-bottom:8px;">
          <div style="font-size:15px; font-weight:700; color:#1e293b;">📊 नामसारी र राजस्व प्रतिवेदन (मासिक / त्रैमासिक / वार्षिक)</div>
          <div style="display:flex; gap:6px; flex-wrap:wrap; align-items:center;">
            <select id="repPeriodType" class="input-box" style="width:auto; margin:0; font-size:14px !important;">
              <option value="monthly" ${reportState.periodType === 'monthly' ? 'selected' : ''}>मासिक</option>
              <option value="quarterly" ${reportState.periodType === 'quarterly' ? 'selected' : ''}>त्रैमासिक</option>
              <option value="yearly" ${reportState.periodType === 'yearly' ? 'selected' : ''}>वार्षिक (आ.व.)</option>
            </select>
            ${reportState.periodType === 'monthly' ? `
              <select id="repYear" class="input-box" style="width:auto; margin:0; font-size:14px !important;">${yearOpts}</select>
              <select id="repMonth" class="input-box" style="width:auto; margin:0; font-size:14px !important;">
                ${months.map((mn, i) => `<option value="${i + 1}" ${Number(reportState.month) === (i + 1) ? 'selected' : ''}>${mn}</option>`).join('')}
              </select>
            ` : `
              <select id="repAaba" class="input-box" style="width:auto; margin:0; font-size:14px !important;">${aabaList}</select>
              ${reportState.periodType === 'quarterly' ? `
                <select id="repQuarter" class="input-box" style="width:auto; margin:0; font-size:14px !important;">
                  <option value="1" ${Number(reportState.quarter) === 1 ? 'selected' : ''}>प्रथम (साउन–असोज)</option>
                  <option value="2" ${Number(reportState.quarter) === 2 ? 'selected' : ''}>द्वितीय (कार्तिक–पुस)</option>
                  <option value="3" ${Number(reportState.quarter) === 3 ? 'selected' : ''}>तृतीय (माघ–चैत)</option>
                  <option value="4" ${Number(reportState.quarter) === 4 ? 'selected' : ''}>चौथो (वैशाख–असार)</option>
                </select>
              ` : ''}
            `}
            <button type="button" id="repExcelBtn" class="btn btn-green" style="width:auto; margin:0; padding:6px 12px;">📥 Excel Export</button>
            <button type="button" id="repPrintBtn" class="btn btn-blue" style="width:auto; margin:0; padding:6px 12px;">🖨️ रिपोर्ट Print</button>
          </div>
        </div>

        <div style="font-size:13.5px; margin-bottom:8px; color:#334155;">
          <b>अवधि:</b> ${getPeriodLabel()} &nbsp;|&nbsp; <b>कार्यालय:</b> ${officeLabel} &nbsp;|&nbsp;
          <b>कुल दर्ता:</b> ${NepaliUtils.toNepNum(periodMatchedCases.length)} &nbsp;|&nbsp;
          <b>कुल राजस्व:</b> रू. ${NepaliUtils.toNepNum(repTotRev)}
        </div>

        <div style="overflow-x:auto;">
          <table class="doc-table" style="font-size:13.5px;">
            <thead>
              <tr style="background:#f1f5f9;">
                <th>क्र.सं.</th><th>Unique ID</th><th>द.नं.</th><th>दर्ता मिति</th><th>मि.नं.</th><th>निवेदक</th><th>जग्गाधनी</th><th>थैली अङ्क</th><th>राजस्व (रू.)</th><th>अवस्था</th>
              </tr>
            </thead>
            <tbody>
              ${periodMatchedCases.map((c, idx) => {
                const rv = getCaseRevenueInfo(c);
                return `
                  <tr>
                    <td>${NepaliUtils.toNepNum(idx + 1)}</td>
                    <td>${NepaliUtils.toNepNum(c.unique_id)}</td>
                    <td>${c.darta_no || '-'}</td>
                    <td>${c.darta_date || '-'}</td>
                    <td>${c.misil_no || '-'}</td>
                    <td>${c.applicant_main || '-'}</td>
                    <td>${c.landowner_main || '-'}</td>
                    <td style="text-align:right;">${NepaliUtils.toNepNum(rv.thaili)}</td>
                    <td style="text-align:right; font-weight:bold;">${NepaliUtils.toNepNum(rv.revenue)}</td>
                    <td>${STATUS_META[getCaseStatus(c)].label}</td>
                  </tr>`;
              }).join('') || '<tr><td colspan="10">यस अवधिमा कुनै फाइल दर्ता भएको छैन ।</td></tr>'}
              ${periodMatchedCases.length ? `
                <tr style="background:#fefce8; font-weight:bold;">
                  <td colspan="7" style="text-align:right;">जम्मा:</td>
                  <td style="text-align:right;">${NepaliUtils.toNepNum(repTotThaili)}</td>
                  <td style="text-align:right;">${NepaliUtils.toNepNum(repTotRev)}</td>
                  <td></td>
                </tr>` : ''}
            </tbody>
          </table>
        </div>
      </div>
    `;

    const renderCasesTable = (q = '') => {
      const ql = q.trim().toLowerCase();
      const filtered = scopedCases.filter(c => {
        if (activeStatusFilter !== 'all' && getCaseStatus(c) !== activeStatusFilter) return false;
        if (!ql) return true;
        const blob = `${c.unique_id} ${c.darta_no} ${c.misil_no} ${c.applicant_main} ${c.landowner_main} ${JSON.stringify(c.payload?.lands || [])}`.toLowerCase();
        return blob.includes(ql);
      });

      document.getElementById('dashCasesTbody').innerHTML = filtered.slice(0, 30).map(c => {
        const stKey = getCaseStatus(c);
        const st = STATUS_META[stKey];
        const tp = c.payload?.tipot || {};
        const pendDocs = (tp.missingDocs || []).filter(d => !d.done).length;
        const hasTipot = pendDocs > 0 || !!(tp.notes && tp.notes.trim());
        const isCurrentActive = activeUid && activeUid === c.unique_id;

        return `
          <tr style="${isCurrentActive ? 'background:#eff6ff;' : ''}">
            <td><span class="clickable-link dash-tipot-link" data-uid="${c.unique_id}">${NepaliUtils.toNepNum(c.unique_id)}</span></td>
            <td>${c.darta_no || '-'} / ${c.darta_date || '-'}</td>
            <td><span class="clickable-link dash-tipot-link" data-uid="${c.unique_id}">${c.applicant_main || '-'}</span></td>
            <td>${c.landowner_main || '-'}</td>
            <td><span style="background:${st.bg}; color:${st.color}; border:1px solid ${st.color}; padding:2px 7px; border-radius:12px; font-size:12px; font-weight:700;">${st.label}</span></td>
            <td>${hasTipot ? `<span class="clickable-link dash-tipot-link" data-uid="${c.unique_id}">📝 (${NepaliUtils.toNepNum(pendDocs)})</span>` : `<span class="clickable-link dash-tipot-link" data-uid="${c.unique_id}" style="color:#64748b;">+ टिपोट</span>`}</td>
            <td style="white-space:nowrap;">
              <button type="button" class="btn ${isCurrentActive ? 'btn-green' : 'btn-dark'} dash-select-btn" data-uid="${c.unique_id}" style="width:auto; margin:0; padding:4px 9px;">${isCurrentActive ? '✔ छानिएको' : '✅ छान्नुहोस्'}</button>
              <button type="button" class="btn btn-blue dash-open-btn" data-uid="${c.unique_id}" style="width:auto; margin:0 0 0 4px; padding:4px 9px;">✏️ Edit</button>
              ${(!isLoggedIn || isOwner || (isAdminOrOwner && (!c.officeCode || c.officeCode === myOfficeCode)))
                ? `<button type="button" class="btn btn-red dash-del-btn" data-uid="${c.unique_id}" data-off="${c.officeCode || ''}" style="width:auto; margin:0 0 0 4px; padding:4px 8px;" title="मेटाउनुहोस्">🗑️</button>`
                : ''}
            </td>
          </tr>`;
      }).join('') || '<tr><td colspan="7">कुनै फाइल भेटिएन ।</td></tr>';

      preview.querySelectorAll('.dash-tipot-link').forEach(el => {
        el.onclick = () => openTipotFromDashboard(el.dataset.uid);
      });
      preview.querySelectorAll('.dash-select-btn').forEach(b => {
        b.onclick = () => CaseStore.loadCaseByUniqueId(b.dataset.uid);
      });
      preview.querySelectorAll('.dash-open-btn').forEach(b => {
        b.onclick = () => { if (CaseStore.loadCaseByUniqueId(b.dataset.uid)) DataEntryModal.open('nivedak'); };
      });
      preview.querySelectorAll('.dash-del-btn').forEach(b => {
        b.onclick = async () => {
          if (!confirm(`के तपाईं फाइल (${NepaliUtils.toNepNum(b.dataset.uid)}) मेटाउन चाहनुहुन्छ?`)) return;
          try { await CaseStore.deleteCaseByUniqueId(b.dataset.uid, b.dataset.off || undefined); }
          catch (e) { alert('त्रुटि: ' + e.message); }
        };
      });
    };

    renderCasesTable();

    preview.querySelectorAll('.dash-sub-accept').forEach(b => {
      b.onclick = () => { const sub = pendingSubs[Number(b.dataset.i)]; if (sub && CaseStore.loadPublicSubmission(sub)) DataEntryModal.open('nivedak'); };
    });
    preview.querySelectorAll('.dash-sub-reject').forEach(b => {
      b.onclick = async () => { if (confirm('यो प्राप्त निवेदन हटाउने?') && typeof DualCloudSync !== 'undefined') await DualCloudSync.updatePublicSubmissionStatus(b.dataset.id, 'rejected'); };
    });
    preview.querySelectorAll('.dash-status-card').forEach(card => {
      card.onclick = () => { activeStatusFilter = (activeStatusFilter === card.dataset.st) ? 'all' : card.dataset.st; CaseStore.refreshAll(); };
    });
    const clrBtn = document.getElementById('dashClearStBtn');
    if (clrBtn) clrBtn.onclick = () => { activeStatusFilter = 'all'; CaseStore.refreshAll(); };
    const offSel = document.getElementById('dashOfficeFilter');
    if (offSel) offSel.onchange = e => { activeOfficeFilter = e.target.value; CaseStore.refreshAll(); };

    document.getElementById('dashSearchInput').oninput = e => renderCasesTable(e.target.value);
    document.getElementById('dashNewBtn').onclick = () => { CaseStore.startNewCase(); DataEntryModal.open('nivedak'); };
    document.getElementById('dashEditBtn').onclick = () => DataEntryModal.open('nivedak');
    document.getElementById('dashExportJsonBtn').onclick = () => {
      const blob = new Blob([JSON.stringify(scopedCases, null, 2)], { type: 'application/json' });
      const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = `namsari_backup_${todayStr || 'all'}.json`; a.click();
    };
    const trashBtn = document.getElementById('dashTrashBtn');
    if (trashBtn) trashBtn.onclick = openOwnerTrashModal;

    document.getElementById('repPeriodType').onchange = e => { reportState.periodType = e.target.value; CaseStore.refreshAll(); };
    const rY = document.getElementById('repYear'), rM = document.getElementById('repMonth');
    const rA = document.getElementById('repAaba'), rQ = document.getElementById('repQuarter');
    if (rY) rY.onchange = e => { reportState.year = Number(e.target.value); CaseStore.refreshAll(); };
    if (rM) rM.onchange = e => { reportState.month = Number(e.target.value); CaseStore.refreshAll(); };
    if (rA) rA.onchange = e => { reportState.aaba = e.target.value; CaseStore.refreshAll(); };
    if (rQ) rQ.onchange = e => { reportState.quarter = Number(e.target.value); CaseStore.refreshAll(); };

    document.getElementById('repExcelBtn').onclick = () => exportReportExcel(periodMatchedCases, officeLabel);
    document.getElementById('repPrintBtn').onclick = printDashboardReport;
  };
})(window);
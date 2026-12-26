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

function openNamsariRajaswoModal(caseObj) {
    if (typeof RajaswoBridge === 'undefined') return alert('RajaswoBridge लोड भएको छैन ।');
    const p = caseObj.payload || {};
    const cfg = RajaswoBridge.getOfficeConfig(caseObj.officeCode);
    const valDb = CaseStore.getValuationDb ? CaseStore.getValuationDb() : null;
    const areaCalc = RajaswoBridge.computeMaxAreaLocalLevel(p.lands || [], p.areas || {}, valDb);

    const localsSet = new Set();
    if (valDb?.districts) valDb.districts.forEach(d => (d.locals || []).forEach(l => { if (l.name) localsSet.add(l.name); }));
    if (areaCalc.bestLocal) localsSet.add(areaCalc.bestLocal);
    const locals = Array.from(localsSet).sort();

    const expSewa = NepaliUtils.n2e(p.extra?.fee_s || 0);
    const expLate = p.flags?.late ? NepaliUtils.n2e(p.extra?.fee_l || 0) : 0;
    const expLabh = Number(p.extra?.labhakar || 0);
    const expTotal = expSewa + expLate + expLabh;

    const payerDefault = (p.apps || []).map(a => a.name).filter(Boolean).join(', ') || caseObj.applicant_main || '';
    const defaultDt = p.meta?.misil_date || NepaliDateTool.getTodayBS()?.formatted || '';

    const existing = RajaswoBridge.findRecordBySource('namsari', caseObj.unique_id, caseObj.officeCode);
    const rec = existing ? JSON.parse(JSON.stringify(existing)) : {
      entryType: 'voucher',
      sourceType: 'namsari',
      sourceUid: caseObj.unique_id,
      officeCode: caseObj.officeCode || RajaswoBridge.getOfficeCode(),
      dateBS: defaultDt,
      fantName: RajaswoBridge.getMyFant() || 'नामसारी / मुद्दा फाँट',
      topic: 'नामसारी',
      localLevel: areaCalc.bestLocal || locals[0] || '',
      docCount: 1,
      lines: [{
        payMode: 'voucher',
        refNo: '',
        dateBS: defaultDt,
        reportDateBS: '',
        payerName: payerDefault,
        amountsByHead: { sewa: expSewa, late: expLate, labh: expLabh }
      }]
    };

    let modal = document.getElementById('namsariRajaswoModal');
    if (!modal) {
      modal = document.createElement('div');
      modal.id = 'namsariRajaswoModal';
      modal.className = 'modal-overlay';
      modal.style.zIndex = '1880';
      modal.innerHTML = `
        <div style="background:#fff; width:95vw; max-width:920px; max-height:90vh; margin:4vh auto; border-radius:10px; display:flex; flex-direction:column; overflow:hidden; box-shadow:0 15px 50px rgba(0,0,0,0.45);">
          <div style="background:#064e3b; color:#fff; padding:10px 16px; display:flex; justify-content:space-between; align-items:center;">
            <b>💰 नामसारी राजस्व भौचर / नगद रसिद विवरण (ID: <span id="nr_uid_lbl"></span>)</b>
            <button type="button" onclick="document.getElementById('namsariRajaswoModal').style.display='none'" style="background:#ef4444; color:#fff; border:none; border-radius:4px; padding:4px 10px; cursor:pointer;">✕</button>
          </div>
          <div id="nr_body" style="padding:14px 16px; overflow-y:auto;"></div>
        </div>`;
      document.body.appendChild(modal);
    }

    modal.querySelector('#nr_uid_lbl').textContent = NepaliUtils.toNepNum(caseObj.unique_id);
    const body = modal.querySelector('#nr_body');

    const buildNrRepHtml = (ln, li) => {
      const tBS = NepaliDateTool.getTodayBS();
      const pEng = NepaliUtils.toEngStr(ln.dateBS || rec.dateBS).split(/[।/.\-]/).map(Number);
      const isDiff = tBS && pEng.length >= 2 && (pEng[0] !== tBS.year || pEng[1] !== tBS.month);
      if (!isDiff && !ln.reportDateBS) return '';
      const ms = NepaliDateTool.NEP_MONTHS || [];
      const curY = tBS ? tBS.year : 2083;
      const rp = ln.reportDateBS ? NepaliUtils.toEngStr(ln.reportDateBS).split(/[।/.\-]/).map(Number) : pEng;
      return `<div style="margin-top:6px; padding:5px 8px; background:#fffbeb; border:1px dashed #f59e0b; border-radius:6px; font-size:12.5px; display:flex; gap:8px; align-items:center; flex-wrap:wrap;">
        <b>📅 भौचर मिति हालको महिनाभन्दा फरक भएकाले प्रतिवेदन महिना छान्नुहोस्:</b>
        <select class="input-box nr-rep-y" data-i="${li}" style="width:auto; margin:0; padding:2px 6px;">${[curY - 1, curY, curY + 1].map(y => `<option value="${y}" ${rp[0] === y ? 'selected' : ''}>${NepaliUtils.toNepNum(y)}</option>`).join('')}</select>
        <select class="input-box nr-rep-m" data-i="${li}" style="width:auto; margin:0; padding:2px 6px;">${ms.map((m, mi) => `<option value="${mi + 1}" ${rp[1] === (mi + 1) ? 'selected' : ''}>${m}</option>`).join('')}</select>
      </div>`;
    };

    const renderBody = () => {
      let enteredSum = 0;
      rec.lines.forEach(ln => Object.values(ln.amountsByHead || {}).forEach(v => { enteredSum += Number(v || 0); }));
      const diff = expTotal - enteredSum;

      body.innerHTML = `
        <div style="background:#eff6ff; border:1px solid #93c5fd; padding:8px 12px; border-radius:6px; margin-bottom:10px; font-size:13.5px; display:flex; justify-content:space-between; flex-wrap:wrap; gap:8px;">
          <span>निवेदक (बुझाउने): <b>${payerDefault}</b> | अपेक्षित: सेवा <b>${NepaliUtils.toNepNum(expSewa)}</b>, विलम्ब <b>${NepaliUtils.toNepNum(expLate)}</b>, लाभकर <b>${NepaliUtils.toNepNum(expLabh)}</b> (जम्मा: <b>रू. ${NepaliUtils.toNepNum(expTotal)}</b>)</span>
          <span id="nr_diff_lbl" style="font-weight:bold; color:${diff === 0 ? '#166534' : '#b45309'};">
            ${diff === 0 ? '✅ भरिएको रकम मिल्यो' : `भरिएको: रू. ${NepaliUtils.toNepNum(enteredSum)} (फरक: रू. ${NepaliUtils.toNepNum(diff)})`}
          </span>
        </div>

        <div class="row-3" style="margin-bottom:8px;">
          <div>
            <label>स्थानीय तह (बढी जग्गा अनुसार अटो):</label>
            <select id="nr_local" class="input-box">${locals.map(l => `<option value="${l}" ${rec.localLevel === l ? 'selected' : ''}>${l}</option>`).join('')}<option value="अन्य" ${rec.localLevel === 'अन्य' ? 'selected' : ''}>अन्य</option></select>
          </div>
          <div>
            <label>फाँट:</label>
            <select id="nr_fant" class="input-box">${cfg.fants.map(f => `<option value="${f}" ${rec.fantName === f ? 'selected' : ''}>${f}</option>`).join('')}</select>
          </div>
          <div>
            <label>मुख्य मिति (BS):</label>
            <input type="text" id="nr_date" class="input-box bs-date-input" maxlength="10" value="${rec.dateBS}">
          </div>
        </div>

        <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:8px;">
          <b>भौचर / नगद रसिद लाइनहरू (अलग–अलग रसिद वा भौचर भए थप्नुहोस्):</b>
          <button type="button" id="nr_add_line" class="btn btn-blue" style="width:auto; margin:0; padding:4px 12px;">+ अर्को रसिद/भौचर थप्नुहोस्</button>
        </div>

        ${rec.lines.map((ln, li) => `
          <div style="background:#f8fafc; border:1px solid #cbd5e1; border-radius:8px; padding:10px; margin-bottom:8px;">
            <div style="display:grid; grid-template-columns:1.1fr 1fr 1fr 1.5fr auto; gap:6px; align-items:end; margin-bottom:8px;">
              <div><label>माध्यम:</label><select class="input-box nr-mode" data-i="${li}" style="margin:0;"><option value="voucher" ${ln.payMode !== 'cash' ? 'selected' : ''}>🏦 बैङ्क भौचर</option><option value="cash" ${ln.payMode === 'cash' ? 'selected' : ''}>💵 नगद रसिद</option></select></div>
              <div><label>${ln.payMode === 'cash' ? 'रसिद नं.' : 'भौचर नं.'}:</label><input type="text" class="input-box nr-in nr-ref-inp" data-i="${li}" data-f="refNo" value="${ln.refNo || ''}" style="margin:0;"></div>
              <div><label>भौचर तिरेको मिति:</label><input type="text" class="input-box bs-date-input nr-in" maxlength="10" data-i="${li}" data-f="dateBS" value="${ln.dateBS || rec.dateBS}" style="margin:0;"></div>
              <div><label>बुझाउनेको नाम:</label><input type="text" class="input-box nr-in" data-i="${li}" data-f="payerName" value="${ln.payerName || ''}" style="margin:0;"></div>
              ${rec.lines.length > 1 ? `<button type="button" class="btn btn-red nr-del" data-i="${li}" style="width:auto; margin:0; padding:6px 10px;">×</button>` : '<span></span>'}
            </div>
            <div style="display:grid; grid-template-columns:repeat(auto-fit, minmax(130px, 1fr)); gap:6px;">
              ${cfg.heads.map(h => `<div><label>${h.name}:</label><input type="text" class="input-box nr-amt" data-i="${li}" data-h="${h.id}" value="${ln.amountsByHead?.[h.id] ? NepaliUtils.toNepNum(ln.amountsByHead[h.id]) : ''}" placeholder="०" style="margin:0;"></div>`).join('')}
            </div>
            <div id="nr_rep_slot_${li}">${buildNrRepHtml(ln, li)}</div>
          </div>`).join('')}

        <div style="text-align:right; margin-top:10px;">
          <button type="button" id="nr_save_btn" class="btn btn-green" style="width:auto; padding:9px 24px;">💾 राजस्व पोर्टलमा सेभ गर्नुहोस्</button>
        </div>
      `;

      const bindNrRepSlot = (li) => {
        const slot = body.querySelector('#nr_rep_slot_' + li);
        if (!slot) return;
        const yEl = slot.querySelector('.nr-rep-y'), mEl = slot.querySelector('.nr-rep-m');
        if (yEl && mEl) {
          const sync = () => {
            rec.lines[li].reportDateBS = NepaliUtils.toNep(`${yEl.value}।${String(mEl.value).padStart(2, '0')}।01`);
          };
          yEl.onchange = sync;
          mEl.onchange = sync;
        }
      };
      rec.lines.forEach((_, li) => bindNrRepSlot(li));

      body.querySelector('#nr_local').onchange = e => { rec.localLevel = e.target.value; };
      body.querySelector('#nr_fant').onchange = e => { rec.fantName = e.target.value; };
      body.querySelector('#nr_date').oninput = e => { rec.dateBS = e.target.value; };
      body.querySelector('#nr_add_line').onclick = () => {
        rec.lines.push({ payMode: 'voucher', refNo: '', dateBS: rec.dateBS, reportDateBS: '', payerName: payerDefault, amountsByHead: {} });
        renderBody();
      };
      body.querySelectorAll('.nr-mode').forEach(sel => { sel.onchange = e => { rec.lines[Number(sel.dataset.i)].payMode = e.target.value; renderBody(); }; });
      body.querySelectorAll('.nr-del').forEach(b => { b.onclick = () => { rec.lines.splice(Number(b.dataset.i), 1); renderBody(); }; });

      body.querySelectorAll('.nr-in').forEach(inp => {
        inp.oninput = e => {
          const li = Number(inp.dataset.i), f = inp.dataset.f;
          rec.lines[li][f] = e.target.value;
          if (f === 'dateBS') {
            const tBS = NepaliDateTool.getTodayBS();
            const pEng = NepaliUtils.toEngStr(e.target.value).split(/[।/.\-]/).map(Number);
            if (tBS && pEng.length >= 2 && pEng[0] === tBS.year && pEng[1] === tBS.month) {
              rec.lines[li].reportDateBS = '';
            }
            const slot = body.querySelector('#nr_rep_slot_' + li);
            if (slot) { slot.innerHTML = buildNrRepHtml(rec.lines[li], li); bindNrRepSlot(li); }
          }
        };
        inp.onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); body.querySelector('#nr_save_btn').click(); } };
      });

      body.querySelectorAll('.nr-amt').forEach(inp => {
        inp.oninput = e => {
          const i = Number(inp.dataset.i), h = inp.dataset.h;
          rec.lines[i].amountsByHead = rec.lines[i].amountsByHead || {};
          rec.lines[i].amountsByHead[h] = NepaliUtils.n2e(e.target.value);
          let sum = 0; rec.lines.forEach(ln => Object.values(ln.amountsByHead || {}).forEach(v => { sum += Number(v || 0); }));
          const d2 = expTotal - sum;
          const lbl = body.querySelector('#nr_diff_lbl');
          if (lbl) {
            lbl.style.color = d2 === 0 ? '#166534' : '#b45309';
            lbl.textContent = d2 === 0 ? '✅ भरिएको रकम मिल्यो' : `भरिएको: रू. ${NepaliUtils.toNepNum(sum)} (फरक: रू. ${NepaliUtils.toNepNum(d2)})`;
          }
        };
        inp.onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); body.querySelector('#nr_save_btn').click(); } };
      });

      body.querySelector('#nr_save_btn').onclick = async () => {
        await RajaswoBridge.saveRecord(rec);
        modal.style.display = 'none';
        alert('✅ नामसारीको राजस्व विवरण राजस्व पोर्टलमा सफलतापूर्वक सेभ भयो !');
        CaseStore.refreshAll();
      };
      body.querySelector('.nr-ref-inp')?.focus();
    };

    renderBody();
    modal.style.display = 'block';
  }

  function openPendingRajaswoQueueModal(pendingList) {
    if (typeof RajaswoBridge === 'undefined') return alert('RajaswoBridge लोड भएको छैन । कृपया index.html मा rajaswo_bridge.js जोड्नुहोस् ।');
    let modal = document.getElementById('pendingRajaswoQueueModal');
    if (!modal) {
      modal = document.createElement('div');
      modal.id = 'pendingRajaswoQueueModal';
      modal.className = 'modal-overlay';
      modal.style.zIndex = '1875';
      modal.innerHTML = `
        <div style="background:#fff; width:96vw; max-width:1180px; max-height:88vh; margin:4vh auto; border-radius:10px; display:flex; flex-direction:column; overflow:hidden; box-shadow:0 15px 50px rgba(0,0,0,0.45);">
          <div style="background:#92400e; color:#fff; padding:10px 16px; display:flex; justify-content:space-between; align-items:center;">
            <b>💰 राजस्व विवरण ईन्ट्री बाँकी फाइलहरू (भौचर नं. हानी Enter थिच्नासाथ सिधै सेभ हुने)</b>
            <button type="button" onclick="document.getElementById('pendingRajaswoQueueModal').style.display='none'" style="background:#0f172a; color:#fff; border:none; border-radius:4px; padding:4px 10px; cursor:pointer;">✕</button>
          </div>
          <div id="prq_body" style="padding:14px; overflow-y:auto;"></div>
        </div>`;
      document.body.appendChild(modal);
    }

    const valDb = CaseStore.getValuationDb ? CaseStore.getValuationDb() : null;
    const localsSet = new Set();
    if (valDb?.districts) valDb.districts.forEach(d => (d.locals || []).forEach(l => { if (l.name) localsSet.add(l.name); }));
    const allLocals = Array.from(localsSet).sort();

    let items = [...(pendingList || [])];

    const renderQueue = () => {
      const body = modal.querySelector('#prq_body');
      if (!items.length) {
        body.innerHTML = '<div style="padding:24px; text-align:center; font-size:16px; color:#166534; font-weight:bold;">🎉 सबै नामसारी भएका फाइलहरूको राजस्व विवरण इन्ट्री भइसकेको छ !</div>';
        return;
      }

      body.innerHTML = `
        <table class="doc-table" style="font-size:13.5px;">
          <thead>
            <tr style="background:#f1f5f9;">
              <th>ID / मि.नं.</th>
              <th>निवेदक (बुझाउने)</th>
              <th>स्थानीय तह</th>
              <th>सेवा शुल्क</th>
              <th>विलम्ब</th>
              <th>लाभकर</th>
              <th>माध्यम</th>
              <th>भौचर / रसिद नं. (Enter)</th>
              <th>कार्य</th>
            </tr>
          </thead>
          <tbody>
            ${items.map((c, idx) => {
              const p = c.payload || {};
              const bestLoc = RajaswoBridge.computeMaxAreaLocalLevel(p.lands || [], p.areas || {}, valDb).bestLocal || allLocals[0] || '';
              const locOpts = Array.from(new Set([bestLoc, ...allLocals].filter(Boolean)));
              const sewa = NepaliUtils.n2e(p.extra?.fee_s || 0);
              const late = p.flags?.late ? NepaliUtils.n2e(p.extra?.fee_l || 0) : 0;
              const labh = Number(p.extra?.labhakar || 0);
              const payer = (p.apps || []).map(a => a.name).filter(Boolean).join(', ') || c.applicant_main || '';

              return `
                <tr data-row="${idx}">
                  <td><b>${NepaliUtils.toNepNum(c.unique_id)}</b><br><small>मि.नं. ${c.misil_no || '-'}</small></td>
                  <td style="text-align:left;"><input type="text" class="input-box prq-payer" value="${payer}" style="margin:0; min-width:130px;"></td>
                  <td>
                    <select class="input-box prq-local" style="margin:0; min-width:140px;">
                      ${locOpts.map(l => `<option value="${l}" ${l === bestLoc ? 'selected' : ''}>${l}</option>`).join('')}
                      <option value="अन्य">अन्य</option>
                    </select>
                  </td>
                  <td><input type="text" class="input-box prq-sewa" value="${NepaliUtils.toNepNum(sewa)}" style="margin:0; width:80px; text-align:right;"></td>
                  <td><input type="text" class="input-box prq-late" value="${NepaliUtils.toNepNum(late)}" style="margin:0; width:65px; text-align:right;"></td>
                  <td><input type="text" class="input-box prq-labh" value="${NepaliUtils.toNepNum(labh)}" style="margin:0; width:80px; text-align:right;"></td>
                  <td>
                    <select class="input-box prq-mode" style="margin:0; width:95px;">
                      <option value="voucher">🏦 भौचर</option>
                      <option value="cash">💵 नगद</option>
                    </select>
                  </td>
                  <td><input type="text" class="input-box prq-ref" data-idx="${idx}" placeholder="भौचर नं." style="margin:0; width:115px; font-weight:bold; border:2px solid #2563eb;"></td>
                  <td style="white-space:nowrap;">
                    <button type="button" class="btn btn-green prq-save" data-idx="${idx}" style="width:auto; margin:0; padding:5px 10px;">💾</button>
                    <button type="button" class="btn btn-blue prq-split" data-idx="${idx}" style="width:auto; margin:0 0 0 3px; padding:5px 8px;" title="धेरै भौचर/रसिद भए">✂️</button>
                  </td>
                </tr>`;
            }).join('')}
          </tbody>
        </table>`;

      const saveRow = async (idx) => {
        const tr = body.querySelector(`tr[data-row="${idx}"]`);
        const c = items[idx];
        if (!tr || !c) return;
        const refNo = tr.querySelector('.prq-ref').value.trim();
        if (!refNo) { alert('कृपया भौचर / रसिद नं. भर्नुहोस् ।'); tr.querySelector('.prq-ref').focus(); return; }

        const p = c.payload || {};
const dt = p.meta?.misil_date || NepaliDateTool.getTodayBS()?.formatted || '';
        const sewa = NepaliUtils.n2e(tr.querySelector('.prq-sewa').value);
        const late = NepaliUtils.n2e(tr.querySelector('.prq-late').value);
        const labh = NepaliUtils.n2e(tr.querySelector('.prq-labh').value);
        const payMode = tr.querySelector('.prq-mode').value;
        const payerName = tr.querySelector('.prq-payer').value.trim();
        const localLevel = tr.querySelector('.prq-local').value;

        await RajaswoBridge.saveRecord({
          entryType: 'voucher',
          sourceType: 'namsari',
          sourceUid: c.unique_id,
          officeCode: c.officeCode || RajaswoBridge.getOfficeCode(),
          dateBS: dt,
          fantName: RajaswoBridge.getMyFant() || 'नामसारी / मुद्दा फाँट',
          topic: 'नामसारी',
          localLevel,
          docCount: 1,
          lines: [{ payMode, refNo, dateBS: dt, payerName, amountsByHead: { sewa, late, labh } }]
        });

        items.splice(idx, 1);
        renderQueue();
        CaseStore.refreshAll();
        setTimeout(() => { body.querySelector('.prq-ref')?.focus(); }, 40);
      };

      body.querySelectorAll('.prq-ref, .prq-sewa, .prq-late, .prq-labh').forEach(inp => {
        inp.onkeydown = e => {
          if (e.key === 'Enter') {
            e.preventDefault();
            saveRow(Number(inp.closest('tr').dataset.row));
          }
        };
      });
      body.querySelectorAll('.prq-save').forEach(b => { b.onclick = () => saveRow(Number(b.dataset.idx)); });
      body.querySelectorAll('.prq-split').forEach(b => {
        b.onclick = () => {
          const c = items[Number(b.dataset.idx)];
          modal.style.display = 'none';
          if (c) openNamsariRajaswoModal(c);
        };
      });
      body.querySelector('.prq-ref')?.focus();
    };

    renderQueue();
    modal.style.display = 'block';
  }

  function renderGroupViewerWorkspace(off, profile) {
    const todayBS = NepaliDateTool.getTodayBS();
    const todayStr = todayBS ? todayBS.formatted : '';
    const ns = (todayBS && typeof NepaliDateTool.getNepalSambatFromBS === 'function')
      ? NepaliDateTool.getNepalSambatFromBS(todayStr) : null;

    const drafts = CaseStore.listSavedCases();
    const activeUid = CaseStore.getUniqueInfo().uid || CaseStore.get()._localDraftId || '';
    const preview = document.getElementById('preview');

    preview.innerHTML = `
      <div class="dash-hero dash-no-print" style="background:linear-gradient(135deg,#3b0764,#1e1b4b);">
        <div>
          <h2 style="margin:0; font-size:21px;">✍️ लेखापढी / सार्वजनिक डाटा प्रविष्टि कार्यस्थान</h2>
          <div style="font-size:14px; color:#e9d5ff; margin-top:4px;">
            प्रयोगकर्ता: <b>${profile.name || '-'}</b> | तोकिएको कार्यालय: <b style="color:#fef08a;">${off.office} (${profile.officeCode || off.addr})</b>
            &nbsp;|&nbsp; आज: <b>${todayStr} ${todayBS ? todayBS.weekday : ''}</b>
            ${ns ? `<span> (${ns.formatted.replace('ने.सं.', 'नेपाल संवत्')})</span>` : ''}
          </div>
        </div>
        <div style="display:flex; gap:8px; flex-wrap:wrap;">
          <button type="button" id="gvNewBtn" class="btn btn-blue" style="width:auto; margin:0; padding:9px 18px; font-size:14px;">➕ नयाँ निवेदन प्रविष्टि (Data Entry)</button>
          <button type="button" id="gvScanBtn" class="btn btn-dark" style="width:auto; margin:0; padding:9px 16px; font-size:14px; background:#0d9488;">📷 फोटो / PDF स्क्यान</button>
          <button type="button" id="gvEditBtn" class="btn btn-green" style="width:auto; margin:0; padding:9px 16px; font-size:14px;">✏️ सक्रिय फाइल सच्याउनुहोस्</button>
          <button type="button" id="gvSubmitBtn" class="btn btn-amber" style="width:auto; margin:0; padding:9px 18px; font-size:14px;">📤 कार्यालयमा पेश गर्नुहोस्</button>
        </div>
      </div>

      <div class="dash-panel dash-no-print" style="background:#eff6ff; border:1px solid #93c5fd;">
        <div style="font-size:14px; color:#1e3a8a; line-height:1.6;">
          <b>ℹ️ जानकारी:</b> भू-सेवा प्रयोगकर्ता (<code>group_viewer</code>) लगइनबाट तपाईंले <b>Data Entry</b> भरी सिधै आफ्नो तोकिएको कार्यालय (<b>${profile.officeCode || off.addr}</b>) मा पेश गर्न सक्नुहुन्छ।
        </div>
      </div>

      <div class="dash-panel dash-no-print">
        <div class="dash-panel-title">📝 तपाईंको उपकरणमा सेभ भएका स्थानीय ड्राफ्टहरू (${NepaliUtils.toNepNum(drafts.length)})</div>
        <div style="overflow-x:auto;">
          <table class="doc-table" style="font-size:14px;">
            <thead><tr style="background:#f1f5f9;"><th>ड्राफ्ट / ID</th><th>द.नं. / मिति</th><th>निवेदक</th><th>जग्गाधनी</th><th>कार्य</th></tr></thead>
            <tbody>
              ${drafts.map(c => {
                const isAct = activeUid && activeUid === c.unique_id;
                return `
                  <tr style="${isAct ? 'background:#eff6ff;' : ''}">
                    <td><b>${NepaliUtils.toNepNum(c.unique_id)}</b></td>
                    <td>${c.darta_no || '-'} / ${c.darta_date || '-'}</td>
                    <td>${c.applicant_main || '-'}</td>
                    <td>${c.landowner_main || '-'}</td>
                    <td style="white-space:nowrap;">
                      <button type="button" class="btn ${isAct ? 'btn-green' : 'btn-dark'} gv-select-btn" data-uid="${c.unique_id}" style="width:auto; margin:0; padding:4px 9px;">${isAct ? '✔ सक्रिय' : '✅ छान्नुहोस्'}</button>
                      <button type="button" class="btn btn-blue gv-edit-btn" data-uid="${c.unique_id}" style="width:auto; margin:0 0 0 4px; padding:4px 9px;">✏️ Edit</button>
                      <button type="button" class="btn btn-amber gv-sub-btn" data-uid="${c.unique_id}" style="width:auto; margin:0 0 0 4px; padding:4px 9px;">📤 पेश</button>
                      <button type="button" class="btn btn-red gv-del-btn" data-uid="${c.unique_id}" style="width:auto; margin:0 0 0 4px; padding:4px 8px;">🗑️</button>
                    </td>
                  </tr>`;
              }).join('') || '<tr><td colspan="5">कुनै स्थानीय ड्राफ्ट सेभ छैन ।</td></tr>'}
            </tbody>
          </table>
        </div>
      </div>
    `;

    document.getElementById('gvNewBtn').onclick = () => { CaseStore.startNewCase(); DataEntryModal.open('nivedak'); };
    const gvScan = document.getElementById('gvScanBtn');
    if (gvScan) gvScan.onclick = () => { if (typeof NamsariOCRScanner !== 'undefined') NamsariOCRScanner.open(); };
    document.getElementById('gvEditBtn').onclick = () => DataEntryModal.open('nivedak');
    document.getElementById('gvSubmitBtn').onclick = () => { if (typeof global.openPublicSubmitModal === 'function') global.openPublicSubmitModal(); };
    preview.querySelectorAll('.gv-select-btn').forEach(b => { b.onclick = () => CaseStore.loadCaseByUniqueId(b.dataset.uid); });
    preview.querySelectorAll('.gv-edit-btn').forEach(b => { b.onclick = () => { if (CaseStore.loadCaseByUniqueId(b.dataset.uid)) DataEntryModal.open('nivedak'); }; });
    preview.querySelectorAll('.gv-sub-btn').forEach(b => {
      b.onclick = () => { if (CaseStore.loadCaseByUniqueId(b.dataset.uid) && typeof global.openPublicSubmitModal === 'function') global.openPublicSubmitModal(); };
    });
    preview.querySelectorAll('.gv-del-btn').forEach(b => {
      b.onclick = async () => {
        if (confirm(`ड्राफ्ट (${NepaliUtils.toNepNum(b.dataset.uid)}) मेटाउने?`)) await CaseStore.deleteCaseByUniqueId(b.dataset.uid);
      };
    });
  }

  global.NamsariTabRenderers.darta = function (s, off) {
    const profile = (typeof DualCloudSync !== 'undefined' && DualCloudSync.getUserProfile) ? DualCloudSync.getUserProfile() : null;
    if (profile && profile.role === 'group_viewer') {
      renderGroupViewerWorkspace(off, profile);
      return;
    }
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

    const pendingRajaswoCases = scopedCases.filter(c => {
      if (getCaseStatus(c) !== 'completed') return false;
      if (typeof RajaswoBridge === 'undefined') return true;
      return !RajaswoBridge.findRecordBySource('namsari', c.unique_id, c.officeCode);
    });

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
          <button type="button" onclick="if(window.NamsariOCRScanner) NamsariOCRScanner.open()" class="btn btn-dark" style="width:auto; margin:0; padding:9px 16px; font-size:14px; background:#0d9488;">📷 फोटो / PDF स्क्यान</button>
          <button type="button" id="dashEditBtn" class="btn btn-green" style="width:auto; margin:0; padding:8px 16px; font-size:14px;">✏️ सक्रिय फाइल</button>
          <button type="button" id="dashPendingRajaswoBtn" class="btn btn-amber" style="width:auto; margin:0; padding:8px 14px; font-size:14px;">💰 राजस्व ईन्ट्री बाँकी (${NepaliUtils.toNepNum(pendingRajaswoCases.length)})</button>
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

        const rajaswoRec = (typeof RajaswoBridge !== 'undefined')
          ? RajaswoBridge.findRecordBySource('namsari', c.unique_id, c.officeCode)
          : null;
        const rajaswoBtn = (stKey === 'completed')
          ? `<button type="button" class="btn ${rajaswoRec ? 'btn-green' : 'btn-amber'} dash-rajaswo-btn" data-uid="${c.unique_id}" style="width:auto; margin:0 0 0 4px; padding:4px 8px;" title="राजस्व भौचर/रसिद">${rajaswoRec ? '💰✔' : '💰'}</button>`
          : '';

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
              ${rajaswoBtn}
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
      preview.querySelectorAll('.dash-rajaswo-btn').forEach(b => {
        b.onclick = () => {
          const recObj = scopedCases.find(x => x.unique_id === b.dataset.uid);
          if (recObj) openNamsariRajaswoModal(recObj);
        };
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

    const pendRajBtn = document.getElementById('dashPendingRajaswoBtn');
    if (pendRajBtn) {
      pendRajBtn.onclick = () => {
        try { openPendingRajaswoQueueModal(pendingRajaswoCases); }
        catch (err) { alert('त्रुटि: ' + err.message); }
      };
    }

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
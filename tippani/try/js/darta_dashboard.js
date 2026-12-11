// File: tippani/namsari_tippani/templates/01_darta_dashboard.js
(function (global) {
  global.NamsariTabRenderers = global.NamsariTabRenderers || {};

  function daysBetweenBS(bsFrom, bsTo) {
    if (!bsFrom || !bsTo || !global.NepaliDateTool) return null;
    const p1 = NepaliUtils.toEngStr(bsFrom).split(/[।/.\-]/).map(Number);
    const p2 = NepaliUtils.toEngStr(bsTo).split(/[।/.\-]/).map(Number);
    if (p1.length < 3 || p2.length < 3) return null;
    const a1 = NepaliDateTool.bsToAd(p1[0], p1[1], p1[2]);
    const a2 = NepaliDateTool.bsToAd(p2[0], p2[1], p2[2]);
    if (!a1 || !a2) return null;
    return Math.floor((Date.UTC(a2.year, a2.month - 1, a2.day) - Date.UTC(a1.year, a1.month - 1, a1.day)) / 86400000);
  }

  global.NamsariTabRenderers.darta = function (s, off) {
    const cases = CaseStore.listSavedCases();
    const todayBS = NepaliDateTool.getTodayBS();
    const todayStr = todayBS ? todayBS.formatted : '';
    const curYearMonth = todayStr ? NepaliUtils.toEngStr(todayStr).split('।').slice(0, 2).join('-') : '';
    const ns = todayBS ? NepaliDateTool.getNepalSambatFromBS(todayStr) : null;

    let monthCount = 0, misilIssued = 0, pendingMisil = 0;
    const suchanaAlerts = [], tipotAlerts = [];

    cases.forEach(c => {
      const dm = NepaliUtils.toEngStr(c.darta_date || '').split(/[।/.\-]/).slice(0, 2).join('-');
      if (dm && dm === curYearMonth) monthCount++;
      if (c.misil_no) misilIssued++; else pendingMisil++;

      const sDate = c.payload?.suchanaMeta?.dt || c.payload?.tabMeta?.suchana_dt || '';
      if (sDate && todayStr) {
        const diff = daysBetweenBS(sDate, todayStr);
        if (diff !== null && diff >= 0) {
          suchanaAlerts.push({ uid: c.unique_id, app: c.applicant_main, sDate, diff });
        }
      }
      const docs = (c.payload?.tipot?.missingDocs || []).filter(d => !d.done);
      const notes = (c.payload?.tipot?.notes || '').trim();
      if (docs.length || notes) {
        tipotAlerts.push({ uid: c.unique_id, app: c.applicant_main, docCount: docs.length, hasNote: !!notes });
      }
    });

    const preview = document.getElementById('preview');
    preview.innerHTML = `
      <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:10px; margin-bottom:14px;">
        <div>
          <h2 style="margin:0; color:#0f172a;">🏛️ नामसारी दर्ता तथा कार्य ड्यासबोर्ड</h2>
          <div style="font-size:13px; color:#475569;">
            ${off.office}, ${off.addr} | आजको मिति: <b>${todayStr} ${todayBS ? todayBS.weekday : ''}</b>
            ${ns ? `<span style="color:#1e40af; font-weight:600;"> (${ns.formatted.replace('ने.सं.', 'नेपाल संवत्')})</span>` : ''}
          </div>
        </div>
        <div style="display:flex; gap:8px; flex-wrap:wrap;">
          <button type="button" id="dashNewBtn" class="btn btn-blue" style="width:auto; margin:0; padding:8px 14px;">➕ नयाँ दर्ता (Popup)</button>
          <button type="button" id="dashEditBtn" class="btn btn-green" style="width:auto; margin:0; padding:8px 14px;">✏️ सक्रिय फाइल सच्याउनुहोस्</button>
          <button type="button" id="dashExportJsonBtn" class="btn btn-dark" style="width:auto; margin:0; padding:8px 12px;">⬇️ Backup JSON</button>
        </div>
      </div>

      <!-- KPI Cards -->
      <div class="dash-grid">
        <div class="dash-kpi" style="border-left:4px solid #2563eb;">
          <div class="dash-kpi-lbl">जम्मा दर्ता फाइल</div>
          <div class="dash-kpi-num">${NepaliUtils.toNepNum(cases.length)}</div>
        </div>
        <div class="dash-kpi" style="border-left:4px solid #16a34a;">
          <div class="dash-kpi-lbl">यस महिनाको दर्ता (${todayBS ? todayBS.monthName : ''})</div>
          <div class="dash-kpi-num">${NepaliUtils.toNepNum(monthCount)}</div>
        </div>
        <div class="dash-kpi" style="border-left:4px solid #d97706;">
          <div class="dash-kpi-lbl">मि.नं. जारी भएको / बाँकी</div>
          <div class="dash-kpi-num">${NepaliUtils.toNepNum(misilIssued)} / <span style="color:#dc2626;">${NepaliUtils.toNepNum(pendingMisil)}</span></div>
        </div>
        <div class="dash-kpi" style="border-left:4px solid #7c3aed;">
          <div class="dash-kpi-lbl">कागजात / टिपोट बाँकी फाइल</div>
          <div class="dash-kpi-num">${NepaliUtils.toNepNum(tipotAlerts.length)}</div>
        </div>
      </div>

      <!-- Search & Filter -->
      <div class="dash-panel">
        <div class="dash-panel-title">🔍 फाइल खोज्नुहोस् (Unique ID, निवेदक, जग्गाधनी, कि.नं. वा मि.नं.)</div>
        <input type="text" id="dashSearchInput" class="input-box no-nepali" placeholder="खोज्न यहाँ टाइप गर्नुहोस् (उदा: 105-8384 वा राम बहादुर)..." style="margin-bottom:8px;">
        <div style="overflow-x:auto;">
          <table class="doc-table" style="font-size:13px;">
            <thead>
              <tr style="background:#f1f5f9;">
                <th>Unique ID</th><th>द.नं. / मिति</th><th>मि.नं.</th><th>निवेदक</th><th>जग्गाधनी</th><th>कार्य</th>
              </tr>
            </thead>
            <tbody id="dashCasesTbody"></tbody>
          </table>
        </div>
      </div>

      <!-- 35-Day Notice Tracker & Tipot Alerts -->
      <div class="row-2">
        <div class="dash-panel">
          <div class="dash-panel-title">⏳ ३५ दिने सूचना म्याद ट्र्याकर</div>
          ${suchanaAlerts.slice(0, 6).map(a => `
            <div class="item-list" style="background:${a.diff >= 35 ? '#dcfce7' : '#fef9c3'};">
              <span><b>${NepaliUtils.toNepNum(a.uid)}</b> (${a.app || '-'}) — सूचना: ${a.sDate}</span>
              <span style="font-weight:bold; color:${a.diff >= 35 ? '#166534' : '#92400e'};">
                ${a.diff >= 35 ? '✅ ३५ दिन पूरा भयो' : `बाँकी ${NepaliUtils.toNepNum(35 - a.diff)} दिन`}
              </span>
            </div>
          `).join('') || '<div style="color:#64748b; font-size:12.5px;">सूचना मिति भरिएका फाइल छैनन् ।</div>'}
        </div>

        <div class="dash-panel">
          <div class="dash-panel-title">📝 कागजात थप्न / टिपोट बाँकी फाइलहरू</div>
          ${tipotAlerts.slice(0, 6).map(t => `
            <div class="item-list" style="background:#fff7ed;">
              <span><b>${NepaliUtils.toNepNum(t.uid)}</b> (${t.app || '-'})</span>
              <span>कागजात: ${NepaliUtils.toNepNum(t.docCount)} ${t.hasNote ? '| 📝 टिपोट छ' : ''}</span>
            </div>
          `).join('') || '<div style="color:#64748b; font-size:12.5px;">टिपोट बाँकी फाइल छैनन् ।</div>'}
        </div>
      </div>
    `;

    const renderTable = (q = '') => {
      const ql = q.trim().toLowerCase();
      const filtered = cases.filter(c => {
        if (!ql) return true;
        const blob = `${c.unique_id} ${c.darta_no} ${c.misil_no} ${c.applicant_main} ${c.landowner_main} ${JSON.stringify(c.payload?.lands || [])}`.toLowerCase();
        return blob.includes(ql);
      });
      document.getElementById('dashCasesTbody').innerHTML = filtered.slice(0, 25).map(c => `
        <tr>
          <td><b>${NepaliUtils.toNepNum(c.unique_id)}</b></td>
          <td>${c.darta_no || '-'} / ${c.darta_date || '-'}</td>
          <td>${c.misil_no || '<small style="color:#94a3b8;">बाँकी</small>'}</td>
          <td>${c.applicant_main || '-'}</td>
          <td>${c.landowner_main || '-'}</td>
          <td>
            <button type="button" class="btn btn-blue dash-open-btn" data-uid="${c.unique_id}" style="width:auto; margin:0; padding:3px 10px;">खोल्नुहोस् / Edit</button>
          </td>
        </tr>
      `).join('') || '<tr><td colspan="6">कुनै फाइल भेटिएन ।</td></tr>';

      document.querySelectorAll('.dash-open-btn').forEach(b => {
        b.onclick = () => {
          if (CaseStore.loadCaseByUniqueId(b.dataset.uid)) DataEntryModal.open('nivedak');
        };
      });
    };

    renderTable();
    document.getElementById('dashSearchInput').oninput = e => renderTable(e.target.value);
    document.getElementById('dashNewBtn').onclick = () => { CaseStore.startNewCase(); DataEntryModal.open('nivedak'); };
    document.getElementById('dashEditBtn').onclick = () => DataEntryModal.open('nivedak');
    document.getElementById('dashExportJsonBtn').onclick = () => {
      const blob = new Blob([JSON.stringify(cases, null, 2)], { type: 'application/json' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = `namsari_backup_${todayStr || 'all'}.json`;
      a.click();
    };
  };
})(window);
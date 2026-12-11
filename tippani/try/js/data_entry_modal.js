// File: tippani/namsari_tippani/js/data_entry_modal.js
(function (global) {
  const SUBTABS = [
    { key: 'nivedak', label: '१. निवेदक विवरण', url: '../../reuse/components/nivedak_bibaran.html' },
    { key: 'mritak', label: '२. मृतक र जग्गाधनी', url: '../../reuse/components/mritak_jaggadhani.html' },
    { key: 'jagga', label: '३. जग्गा विवरण', url: '../../reuse/components/jagga_bibaran.html' },
    { key: 'sifaris', label: '४. सिफारिस विवरण', url: '../../reuse/components/sifaris_bibaran.html' },
    { key: 'mulyankan', label: '५. न्युनत्तम मुल्याङ्कन', url: '../../reuse/components/mulyankan_bibaran.html' },
    { key: 'anya', label: '६. अन्य विवरण', url: '../../reuse/components/anya_bibaran.html' },
    { key: 'preview', label: '७. प्रिभ्यु (सारांश)', url: null }
  ];

  let activeSubTab = 'nivedak';

  function refreshHeaderMeta() {
    const s = CaseStore.get();
    document.getElementById('de_darta_no').value = s.meta.darta_no || '';
    document.getElementById('de_darta_date').value = s.meta.darta_date || '';
    // पुरानो फाइलमा मि.नं. generate भएको भए मात्र देखाउने, नत्र खाली रहने
    document.getElementById('de_misil_no').value = s.meta.misil_generated ? (s.meta.misil_no || '') : (s.meta.misil_no || '');
    document.getElementById('de_misil_date').value = s.meta.misil_generated ? (s.meta.misil_date || '') : (s.meta.misil_date || '');

    const { uidNep, aaba } = CaseStore.getUniqueInfo();
    document.getElementById('de_unique_id_badge').textContent = uidNep || '-';
    document.getElementById('de_aaba_badge').textContent = aaba ? NepaliUtils.toNepNum(aaba) : '-';
  }

  function populateOldCasesDropdown() {
    const sel = document.getElementById('de_old_case_select');
    if (!sel) return;
    const list = CaseStore.listSavedCases();
    sel.innerHTML = `<option value="">-- पुरानो फाइल छान्नुहोस् (${NepaliUtils.toNepNum(list.length)}) --</option>` +
      list.map(c => `<option value="${c.unique_id}">${NepaliUtils.toNepNum(c.unique_id)} | ${c.applicant_main || '-'} (${c.landowner_main || '-'})</option>`).join('');
  }

  function renderSubTabButtons() {
    const bar = document.getElementById('de_subtabs_bar');
    bar.innerHTML = SUBTABS.map(t =>
      `<button type="button" class="subtab-btn ${t.key === activeSubTab ? 'active' : ''}" data-st="${t.key}">${t.label}</button>`
    ).join('');
    bar.querySelectorAll('.subtab-btn').forEach(b => {
      b.onclick = () => switchSubTab(b.dataset.st);
    });
  }

  function renderSummaryPreview(bodyEl) {
    const s = CaseStore.get(), { uidNep, aaba } = CaseStore.getUniqueInfo();
    const appsHtml = s.apps.map((a, i) => `<tr><td>${NepaliUtils.toNepNum(i + 1)}</td><td>${a.name}</td><td>${a.type === 'wife' ? 'पति: ' : 'बाबु: '}${a.f || '-'}</td><td>${a.gf || '-'}</td><td>${a.renounce ? 'हक छोडेको' : 'लिने'}</td></tr>`).join('') || '<tr><td colspan="5">निवेदक थपिएको छैन</td></tr>';
    const mrtkHtml = s.mrtks.map(m => `<li><b>${m.name}</b> (${m.rel || '-'}, मृत्यु: ${m.dt || '-'})</li>`).join('') || '<li>मृतक थपिएको छैन</li>';
    const loHtml = s.landowners.map(l => `<li><b>${l.name}</b> ${l.note ? `(${l.note})` : ''}</li>`).join('') || '<li>जग्गाधनी थपिएको छैन</li>';
    const landHtml = s.lands.map(l => `<li>साविक <b>${l.vdc}</b> वडा नं. <b>${l.ward}</b> — कि.नं.: ${l.ks.join(', ')}</li>`).join('') || '<li>जग्गा थपिएको छैन</li>';
    const namRecs = s.namsari_recs.filter(r => r.loc || r.sc).map(r => `<li>${r.loc} - ${r.ward} (च.नं. ${r.sc || '-'}, मिति ${r.sd || '-'})</li>`).join('') || '<li>छैन</li>';
    const diffRecs = (s.flags.rec_name_diff ? s.name_diff_recs : []).map(r => `<li>${r.loc} - ${r.ward} (च.नं. ${r.sc || '-'}, मिति ${r.sd || '-'}) — <i>${r.diff_text || ''}</i></li>`).join('') || '<li>छैन</li>';

    bodyEl.innerHTML = `
      <div style="border:1px solid #cbd5e1; border-radius:8px; padding:14px; background:#f8fafc;">
        <h3 style="margin:0 0 10px 0; color:#0f172a;">७. सम्पूर्ण प्रविष्ट विवरण प्रिभ्यु</h3>
        <div class="row-3" style="background:#eff6ff; padding:8px; border-radius:6px; margin-bottom:10px;">
          <div><b>Unique ID:</b> ${uidNep || '-'} (आ.व. ${aaba ? NepaliUtils.toNepNum(aaba) : '-'})</div>
          <div><b>द.नं. / दर्ता मिति:</b> ${s.meta.darta_no || '-'} / ${s.meta.darta_date || '-'}</div>
          <div><b>मि.नं. / मिति:</b> ${s.meta.misil_no || '(प्रिन्टमा जेनेरेट हुने)'} / ${s.meta.misil_date || '-'}</div>
        </div>
        <table class="doc-table">
          <tr><th>सि.नं.</th><th>निवेदक</th><th>बाबु/पति</th><th>बाजे/ससुरा</th><th>स्थिति</th></tr>
          ${appsHtml}
        </table>
        <div class="row-2">
          <div class="comp-card"><b>मृतक विवरण:</b><ul>${mrtkHtml}</ul></div>
          <div class="comp-card"><b>जग्गाधनी विवरण:</b><ul>${loHtml}</ul></div>
        </div>
        <div class="comp-card"><b>जग्गा विवरण:</b><ul>${landHtml}</ul></div>
        <div class="row-2">
          <div class="comp-card"><b>नामसारी सिफारिस:</b><ul>${namRecs}</ul></div>
          <div class="comp-card"><b>नाम फरक परेको सिफारिस:</b><ul>${diffRecs}</ul></div>
        </div>
      </div>
    `;
  }

  async function switchSubTab(tabKey) {
    activeSubTab = tabKey;
    renderSubTabButtons();
    const bodyEl = document.getElementById('de_modal_body');
    const tabDef = SUBTABS.find(t => t.key === tabKey);
    if (!tabDef) return;

    if (tabKey === 'preview') {
      renderSummaryPreview(bodyEl);
      return;
    }

    bodyEl.innerHTML = '<div style="padding:20px; text-align:center; color:#64748b;">लोड हुँदैछ...</div>';
    try {
      await ComponentLoader.mount(tabKey, tabDef.url, bodyEl, CaseStore);
    } catch (e) {
      bodyEl.innerHTML = `<div style="color:#dc2626; padding:16px;">त्रुटि: ${e.message}</div>`;
    }
  }

  function open(initialTab = 'nivedak') {
    document.getElementById('dataEntryOverlay').style.display = 'block';
    document.getElementById('dataEntryModal').style.display = 'flex';
    populateOldCasesDropdown();
    refreshHeaderMeta();
    switchSubTab(initialTab);
  }

  function close() {
    document.getElementById('dataEntryOverlay').style.display = 'none';
    document.getElementById('dataEntryModal').style.display = 'none';
  }

  function bindEvents() {
    document.getElementById('de_darta_no').oninput = e => {
      CaseStore.get().meta.darta_no = e.target.value;
      CaseStore.notifyChange();
      refreshHeaderMeta();
    };
    document.getElementById('de_darta_date').oninput = e => {
      CaseStore.get().meta.darta_date = e.target.value;
      CaseStore.notifyChange();
      refreshHeaderMeta();
    };
    document.getElementById('de_misil_no').oninput = e => {
      const m = CaseStore.get().meta;
      m.misil_no = e.target.value;
      m.misil_generated = !!m.misil_no.trim();
      CaseStore.notifyChange();
    };
    document.getElementById('de_misil_date').oninput = e => {
      CaseStore.get().meta.misil_date = e.target.value;
      CaseStore.notifyChange();
    };
    document.getElementById('de_old_case_select').onchange = e => {
      if (!e.target.value) return;
      if (CaseStore.loadCaseByUniqueId(e.target.value)) {
        refreshHeaderMeta();
        switchSubTab(activeSubTab);
      }
    };
    document.getElementById('de_new_case_btn').onclick = () => {
      CaseStore.startNewCase();
      refreshHeaderMeta();
      switchSubTab('nivedak');
    };
    document.getElementById('de_save_btn').onclick = () => {
      const uid = CaseStore.saveCurrentCase();
      if (uid) {
        populateOldCasesDropdown();
        alert(`✅ फाइल सुरक्षित सेभ भयो ! Unique ID: ${NepaliUtils.toNepNum(uid)}`);
      }
    };
    document.getElementById('de_next_btn').onclick = () => {
      const idx = SUBTABS.findIndex(t => t.key === activeSubTab);
      if (idx >= 0 && idx < SUBTABS.length - 1) switchSubTab(SUBTABS[idx + 1].key);
      else close();
    };
    document.getElementById('de_prev_btn').onclick = () => {
      const idx = SUBTABS.findIndex(t => t.key === activeSubTab);
      if (idx > 0) switchSubTab(SUBTABS[idx - 1].key);
    };
  }

  global.DataEntryModal = { open, close, bindEvents, switchSubTab, refreshHeaderMeta };
})(window);
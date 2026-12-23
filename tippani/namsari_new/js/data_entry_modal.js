// File: tippani/namsari_tippani/js/data_entry_modal.js
(function (global) {
  const SUBTABS = [
    { key: 'nivedak', label: '१. दर्ता र निवेदक', url: '../../reuse/components/nivedak_bibaran.html' },
    { key: 'mritak', label: '२. मृतक र जग्गाधनी', url: '../../reuse/components/mritak_jaggadhani.html' },
    { key: 'jagga', label: '३. जग्गा र क्षेत्रफल', url: '../../reuse/components/jagga_bibaran.html' },
    { key: 'sifaris', label: '४. सिफारिस विवरण', url: '../../reuse/components/sifaris_bibaran.html' },
    { key: 'mulyankan', label: '५. न्युनत्तम मुल्याङ्कन', url: '../../reuse/components/mulyankan_bibaran.html' },
    { key: 'anya', label: '६. अन्य विवरण', url: '../../reuse/components/anya_bibaran.html' },
    { key: 'preview', label: '७. प्रिभ्यु (सारांश)', url: null }
  ];

  let activeSubTab = 'nivedak';
  let isSubscribed = false;

function commitActiveComponentPending() {
    const comp = global.ReuseComponents && global.ReuseComponents[activeSubTab];
    if (comp && typeof comp.commitPending === 'function') {
      try { comp.commitPending(); } catch (e) { console.warn('commitPending:', e); }
    }
  }

function autoSaveSilent() {
    commitActiveComponentPending();
    if (typeof CaseStore !== 'undefined') {
      const s = CaseStore.get();
      if (CaseStore.getUniqueInfo().uid || s.apps.length || s.lands.length || s.mrtks.length) {
        CaseStore.saveCurrentCase(true);
      }
    }
  }


function refreshHeaderMeta() {
    const s = CaseStore.get();
    const { uidNep, aaba } = CaseStore.getUniqueInfo();
    const uidEl = document.getElementById('de_hdr_uid');
    const misEl = document.getElementById('de_hdr_misil');
    const appEl = document.getElementById('de_hdr_app');

    if (uidEl) uidEl.textContent = uidNep || (s._localDraftId ? NepaliUtils.toNepNum(s._localDraftId) : '-');
    if (misEl) {
      misEl.textContent = (s.meta.misil_generated && s.meta.misil_no)
        ? `मि.नं. ${s.meta.misil_no}/${aaba ? NepaliUtils.toNepNum(aaba) : ''}`
        : '';
    }
    if (appEl) appEl.textContent = s.apps[0]?.name || '-';
  }

function populateOldCasesDropdown() {
    const sel = document.getElementById('de_old_case_select');
    if (!sel) return;
    const isGV = !!(typeof DualCloudSync !== 'undefined' && DualCloudSync.isGroupViewer && DualCloudSync.isGroupViewer());
    const list = CaseStore.listSavedCases();
    const lbl = isGV ? '-- स्थानीय ड्राफ्ट छान्नुहोस्' : '-- पुरानो फाइल छान्नुहोस्';
    sel.innerHTML = `<option value="">${lbl} (${NepaliUtils.toNepNum(list.length)}) --</option>` +
      list.map(c => `<option value="${c.unique_id}">${NepaliUtils.toNepNum(c.unique_id)} | ${c.applicant_main || '-'} (${c.landowner_main || '-'})</option>`).join('');
  }

  function renderSubTabButtons() {
    const bar = document.getElementById('de_subtabs_bar');
    if (!bar) return;
    bar.innerHTML = SUBTABS.map(t =>
      `<button type="button" class="subtab-btn ${t.key === activeSubTab ? 'active' : ''}" data-st="${t.key}">${t.label}</button>`
    ).join('');
    bar.querySelectorAll('.subtab-btn').forEach(b => {
      b.onclick = () => { autoSaveSilent(); switchSubTab(b.dataset.st); };
    });

    const nextBtn = document.getElementById('de_next_btn');
    const prevBtn = document.getElementById('de_prev_btn');
    const idx = SUBTABS.findIndex(t => t.key === activeSubTab);
    if (prevBtn) prevBtn.style.visibility = idx > 0 ? 'visible' : 'hidden';
    if (nextBtn) {
      nextBtn.textContent = (idx === SUBTABS.length - 1) ? '✅ सेभ गरी बन्द गर्नुहोस्' : 'अर्को ➡';
      nextBtn.className = (idx === SUBTABS.length - 1) ? 'btn btn-green' : 'btn btn-blue';
    }
    // renderSubTabButtons() भित्र राख्ने:
    const smartBtn = document.getElementById('de_smart_action_btn');
    if (smartBtn) {
      if (idx === SUBTABS.length - 1) {

const isOnline = !!(typeof DualCloudSync !== 'undefined' && DualCloudSync.getCurrentUser());
        const isGV = !!(typeof DualCloudSync !== 'undefined' && DualCloudSync.isGroupViewer && DualCloudSync.isGroupViewer());
        const s = CaseStore.get();
        let label = '', actionType = 'tippani';

        if (!isOnline || isGV) {
          label = '📤 कार्यालयमा पेश गर्नुहोस्';
          actionType = 'public_submit';
          smartBtn.className = 'btn btn-amber';
        } else {          const suchanaDone = !!(s.meta?.suchana_issued || (s.suchanaMeta?.cn || '').trim());
          const sarjaminDone = !!(s.meta?.sarjamin_issued || (s.tabMeta?.sarj_cn || '').trim());
          if (s.flags?.issue_suchana && !suchanaDone) {
            label = '📢 सुचना आदेशमा जानुहोस्';
            actionType = 'suchana_aadesh';
            smartBtn.className = 'btn btn-amber';
          } else if (s.flags?.issue_sarjamin && !sarjaminDone) {
            label = '👥 सर्जमिन आदेशमा जानुहोस्';
            actionType = 'sarjamin_aadesh';
            smartBtn.className = 'btn btn-amber';
          } else {
            label = '📜 टिप्पणीमा जानुहोस्';
            actionType = 'tippani';
            smartBtn.className = 'btn btn-blue';
          }
        }
        smartBtn.textContent = label;
        smartBtn.dataset.action = actionType;
        smartBtn.style.display = 'inline-block';
      } else {
        smartBtn.style.display = 'none';
      }
    }
  }

  function renderSummaryPreview(bodyEl) {
    const s = CaseStore.get(), { uidNep, aaba } = CaseStore.getUniqueInfo();
    const appsHtml = s.apps.map((a, i) => `<tr><td>${NepaliUtils.toNepNum(i + 1)}</td><td>${a.name}</td><td>${a.type === 'wife' ? 'पति: ' : 'बाबु: '}${a.f || '-'}</td><td>${a.gf || '-'}</td><td>${a.addr || '-'}</td><td>${a.renounce ? 'हक छोडेको' : 'लिने'}</td></tr>`).join('') || '<tr><td colspan="6">निवेदक थपिएको छैन</td></tr>';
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
          <div><b>मि.नं. / मिति:</b> ${s.meta.misil_generated ? (s.meta.misil_no || '-') : '(प्रिन्टमा जेनेरेट हुने)'} ${s.meta.misil_date ? '/ ' + s.meta.misil_date : ''}</div>
        </div>
        <table class="doc-table">
          <tr><th>सि.नं.</th><th>निवेदक</th><th>बाबु/पति</th><th>बाजे/ससुरा</th><th>ठेगाना</th><th>स्थिति</th></tr>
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
      </div>`;
  }

  async function switchSubTab(tabKey) {
    activeSubTab = tabKey;
    renderSubTabButtons();
    const bodyEl = document.getElementById('de_modal_body');
    const tabDef = SUBTABS.find(t => t.key === tabKey);
    if (!bodyEl || !tabDef) return;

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
    const ov = document.getElementById('dataEntryOverlay');
    const md = document.getElementById('dataEntryModal');
    if (ov) ov.style.display = 'block';
    if (md) md.style.display = 'flex';
    populateOldCasesDropdown();
    refreshHeaderMeta();
    switchSubTab(initialTab);
  }

  function close() {
    autoSaveSilent();
    const ov = document.getElementById('dataEntryOverlay');
    const md = document.getElementById('dataEntryModal');
    if (ov) ov.style.display = 'none';
    if (md) md.style.display = 'none';
    if (typeof global.renderActiveTab === 'function') global.renderActiveTab(true);
  }

  function bindEvents() {
    if (!isSubscribed && typeof CaseStore !== 'undefined') {
      CaseStore.subscribe(() => refreshHeaderMeta());
      isSubscribed = true;
    }

    const oldSel = document.getElementById('de_old_case_select');
    if (oldSel) {
      oldSel.onchange = e => {
        if (!e.target.value) return;
        if (CaseStore.loadCaseByUniqueId(e.target.value)) {
          refreshHeaderMeta();
          switchSubTab(activeSubTab);
        }
      };
    }

    const newBtn = document.getElementById('de_new_case_btn');
    if (newBtn) {
      newBtn.onclick = () => {
        CaseStore.startNewCase();
        refreshHeaderMeta();
        switchSubTab('nivedak');
      };
    }

    const nextBtn = document.getElementById('de_next_btn');
    if (nextBtn) {
      nextBtn.onclick = () => {
        autoSaveSilent();
        const idx = SUBTABS.findIndex(t => t.key === activeSubTab);
        if (idx >= 0 && idx < SUBTABS.length - 1) switchSubTab(SUBTABS[idx + 1].key);
        else close();
      };
    }

    const prevBtn = document.getElementById('de_prev_btn');
    if (prevBtn) {
      prevBtn.onclick = () => {
        autoSaveSilent();
        const idx = SUBTABS.findIndex(t => t.key === activeSubTab);
        if (idx > 0) switchSubTab(SUBTABS[idx - 1].key);
      };
    }
    const smartBtn = document.getElementById('de_smart_action_btn');
    if (smartBtn) {
      smartBtn.onclick = () => {
        autoSaveSilent();
        const act = smartBtn.dataset.action;
        close();
        if (act === 'public_submit') {
          if (typeof global.openPublicSubmitModal === 'function') global.openPublicSubmitModal();
        } else if (act && typeof global.switchMainTab === 'function') {
          global.switchMainTab(act);
        }
      };
    }
  }

  global.DataEntryModal = { open, close, bindEvents, switchSubTab, refreshHeaderMeta };
})(window);
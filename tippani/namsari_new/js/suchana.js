// File: tippani/namsari_tippani/js/suchana.js
(function (global) {
  global.NamsariTabRenderers = global.NamsariTabRenderers || {};

  const DEFAULT_AADESH_FINAL = 'भूमि प्रशासन निर्देशिका, २०८१ को दफा १९९ को उपदफा १ख बमोजिम थप प्रमाण बुझ्नुपर्ने देखियो । अतः उल्लिखित कित्ता जग्गाको हकभोग कसले गरेको छ ? निवेदकको माग बमोजिम नामसारी गरिदिँदा कोही कसैको हकभोगमा प्रतिकूल असर पर्छ/पर्दैन? यस अघि कोही कसैले नामसारी सम्बन्धमा यस कार्यालयबाट कार्यवाही चलाएको छ/छैन? लगायतका उल्लिखित सम्पूर्ण व्यहोरा खुलाई हकदावी सम्बन्धमा ३५ दिने सार्वजानिक सूचना मुलुकी देवानी कार्यविधि संहिता, २०७४ को दफा २८२ बमोजिम राष्ट्रिय दैनिकमा समेत प्रकाशित गर्नू । सूचनाको म्यादभित्र दावि परे मिसिल सामेल गरि र नपरे म्याद भुक्तान भएपछि सूचना प्रकाशित भएको पत्रिका र सूचना टाँसको जानकारी समेत मिसिल सामेल गरी पेश गर्नू ।';
  const DEFAULT_SUCHANA_FINAL = 'यो सुचना प्रकाशित गरिएको छ । अतः मृतक ज.ध.को स्याहार सम्भार काजकिरिया गर्ने कोही व्यक्ति वा अरू कानूनी हकवाला भए यो सूचना प्रकाशित भएको मितिले ३५ दिनभित्र आफूसँग भएको सबुत प्रमाणहरू संलग्न राखी आफैं वा वारेस मार्फत दावी/उजुरी गर्न आउनुहोला/हकदावी गर्नुहोला । म्याद नाघी आएको दावी/उजुरी उपर कुनै कार्यवाही नहुने र नियमानुसार भई जाने व्यहोरा समेत यसै सूचनाद्वारा जानकारी गराइन्छ ।';

  const escHtml = t => String(t || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/\n/g, '<br>');

  function buildSuchanaTexts(s, off) {
    const sm = s.suchanaMeta || {};
    const grouped = {};
    let district = off.def_dist || 'सिन्धुपाल्चोक', address = '.......';

    if (s.apps.length) {
      district = s.apps[0].dist || district;
      address = s.apps[0].addr || '.......';
      s.apps.forEach(a => {
        let key = '';
        if (a.type === 'wife') key = `${a.gf || '.......'}को बुहारी ${a.f || '.......'}को पत्नी`;
        else if (a.type === 'daughter') key = `${a.gf || '.......'}को नातिनी ${a.f || '.......'}को छोरी`;
        else key = `${a.gf || '.......'}को नाति ${a.f || '.......'}को छोरा`;
        if (!grouped[key]) grouped[key] = [];
        grouped[key].push(a.name);
      });
    } else {
      grouped['.......को नाति .......को छोरा'] = ['.......'];
    }

    const applicantFullDesc = NepaliUtils.nepJoin(Object.entries(grouped).map(([k, names]) => `${k} ${NepaliUtils.nepJoin(names)}`));
    const applicantNamesOnly = s.apps.length ? NepaliUtils.nepJoin(s.apps.map(a => a.name)) : '.......';

    let deathReason = 'आफ्नो ....... को मिति ....... मा मृत्यु भएकोले';
    let deceasedNames = '.......';
    let ownerGrammar = 'निज जग्गाधनीको';
    if (s.mrtks.length) {
      const dp = s.mrtks.map(m => `${m.rel || ''} ${m.name}को मिति ${m.dt || '.......'} मा`);
      deathReason = 'आफ्नो ' + NepaliUtils.nepJoin(dp) + ' मृत्यु भएकोले';
      deceasedNames = NepaliUtils.nepJoin(s.mrtks.map(m => m.name));
      if (s.mrtks.length > 1) ownerGrammar = 'निज जग्गाधनीहरूको';
    }

    let totalK = 0;
    s.lands.forEach(l => totalK += l.ks.length);
    const landGrammar = totalK === 1 ? 'को जग्गा' : 'का जग्गाहरू';

    // सूचनामा क्षेत्रफल ढाँचा: कि.नं. १२० (१-२-१-१), १२१ (२४० व.मि.) — नभरेकोमा केही नआउने
    const formatSuchanaKitta = (l, k) => {
      const a = (s.areas || {})[`${l.vdc}_${l.ward}_${k}`];
      if (!a) return k;
      if ((a.sqm || '').trim()) return `${k} (${NepaliUtils.toNepNum(a.sqm)} व.मि.)`;
      if ((a.r || '').trim() || (a.a || '').trim() || (a.p || '').trim() || (a.d || '').trim()) {
        return `${k} (${NepaliUtils.toNepNum(a.r || '०')}-${NepaliUtils.toNepNum(a.a || '०')}-${NepaliUtils.toNepNum(a.p || '०')}-${NepaliUtils.toNepNum(a.d || '०')})`;
      }
      return k;
    };

    const landText = s.lands.length
      ? s.lands.map(l => `साविक ${l.vdc} वडा नं. ${NepaliUtils.toNepNum(l.ward)} को कि.नं. ${NepaliUtils.nepJoin(l.ks.map(k => formatSuchanaKitta(l, k)))}`).join(', ')
      : 'साविक ....... वडा नं. ....... को कि.नं. .......';

    const validRecs = (s.namsari_recs || []).filter(r => r.loc || r.ward || r.sc || r.sd);
    const recText = validRecs.length
      ? NepaliUtils.nepJoin(validRecs.map(r => `${r.loc || '.......'} ${r.ward || '.......'} नं. वडा कार्यालयको च.नं. ${r.sc || '.......'} मिति ${r.sd || '.......'}`)) + ' को सिफारिसबाट लेखि आएकोमा'
      : '....... ....... नं. वडा कार्यालयको च.नं. ....... मिति ....... को सिफारिसबाट लेखि आएकोमा';

    const firstRec = validRecs[0] || { loc: '.......', ward: '.......' };
    const frk = sm.frk ? ' ' + sm.frk : '';

    const autoCommonBody = `यसमा ${district} जिल्ला ${address} बस्ने ${applicantFullDesc}ले ${deathReason} ${ownerGrammar} नाममा दर्ता रहेको ${off.def_dist} जिल्ला ${landText} ${landGrammar} नामसारी गरिपाउन निवेदन गरेकोमा ${ownerGrammar} शेषपछिका हकवाला ${applicantNamesOnly}को नाममा नामसारी गरिदिन ${recText}${frk}`;
    const autoChithiBody = `प्रस्तुत विषयमा यस कार्यालयबाट प्रकाशित ${district} जिल्ला ${address} बस्ने ${applicantNamesOnly}ले मृतक ज.ध. ${deceasedNames}को नाममा रहेको जग्गा नामसारी गर्ने सम्बन्धमा प्रकाशित दिन ३५ (पैंतीस) को हकदावी/उजुरी सम्बन्धी सार्वजनीक सूचना थान-१ (एक) यसैसाथ संलग्न छ । उक्त सूचना तहाँ कार्यालयको सूचना पाटीमा टाँस गरी सोको जानकारी पठाइदिनुहुन अनुरोध गरिन्छ ।`;

    const ov = s.docOverrides || {};
    const commonBody = (ov.suchana_common !== null && ov.suchana_common !== undefined) ? ov.suchana_common : autoCommonBody;
    const chithiBody = (ov.suchana_chithi_body !== null && ov.suchana_chithi_body !== undefined) ? ov.suchana_chithi_body : autoChithiBody;

    return {
      district, address, applicantNamesOnly, deceasedNames,
      autoCommonBody, commonBody,
      autoChithiBody, chithiBody,
      firstRec, sm
    };
  }

  function processOfficesForChithi(firstRec, paperInput) {
    const offices = CaseStore.getOffices();
    const main = offices.find(o => o.type === 'main' && o.checked) || { name: '.......', addr: '.......' };
    const ccs = offices.filter(o => o.type === 'cc' && o.checked).sort((a, b) => a.sn - b.sn);
    const processedCC = ccs.map(o => {
      let name = o.name;
      if (o.name.includes('पत्रिका')) {
        if (o.name === 'पत्रिका' || o.name === 'राष्ट्रिय दैनिक पत्रिका') {
          name = `श्री ${paperInput === 'राष्ट्रिय दैनिक' ? '............................ राष्ट्रिय दैनिक' : paperInput},`;
        } else name = `श्री ${o.name},`;
      }
      if (o.name.includes('स्थानीय तह') || o.name.includes('पालिका')) name = `श्री ${firstRec.loc || '.......'},`;
      if (o.name.includes('वडा कार्यालय')) name = `श्री ${firstRec.loc || '.......'} ${firstRec.ward || '.......'} नं. वडा कार्यालय,`;
      return `${name} ${o.addr}${o.desc ? ': ' : ''}${o.desc}`;
    });
    return { main, processedCC };
  }

  function openOfficeManagerModal() {
    let modal = document.getElementById('suchanaOfficeModal');
    if (!modal) {
      modal = document.createElement('div');
      modal.id = 'suchanaOfficeModal';
      modal.className = 'modal-overlay';
      modal.style.zIndex = '1600';
      modal.innerHTML = `
        <div style="background:#fff; width:94vw; max-width:1050px; height:85vh; margin:5vh auto; border-radius:10px; display:flex; flex-direction:column; overflow:hidden;">
          <div style="background:#0f172a; color:#fff; padding:10px 16px; display:flex; justify-content:space-between; align-items:center;">
            <b>⚙️ कार्यालय व्यवस्थापन (चिठ्ठी र बोधार्थ)</b>
            <div style="display:flex; gap:8px;">
              <button type="button" id="omAddBtn" class="btn btn-blue" style="width:auto; margin:0;">+ नयाँ कार्यालय</button>
              <button type="button" id="omCloseBtn" class="btn btn-green" style="width:auto; margin:0;">💾 सेभ गरी बन्द</button>
            </div>
          </div>
          <div style="flex:1; overflow-y:auto; padding:14px;">
            <table class="doc-table">
              <thead><tr style="background:#f1f5f9;"><th>टिक</th><th>क्रम</th><th>प्रकार</th><th>कार्यालयको नाम</th><th>ठेगाना</th><th>व्यहोरा</th><th>हटाउने</th></tr></thead>
              <tbody id="omTbody"></tbody>
            </table>
          </div>
        </div>`;
      document.body.appendChild(modal);
    }

    const renderRows = () => {
      const offices = CaseStore.getOffices().sort((a, b) => a.sn - b.sn);
      modal.querySelector('#omTbody').innerHTML = offices.map(o => `
        <tr>
          <td><input type="checkbox" class="om-chk" data-id="${o.id}" ${o.checked ? 'checked' : ''}></td>
          <td><input type="number" class="input-box om-sn no-nepali" data-id="${o.id}" value="${o.sn}" style="width:55px; margin:0;"></td>
          <td><select class="input-box om-type" data-id="${o.id}" style="margin:0;"><option value="main" ${o.type==='main'?'selected':''}>मुख्य पत्र</option><option value="cc" ${o.type==='cc'?'selected':''}>बोधार्थ</option></select></td>
          <td><input type="text" class="input-box om-in" data-id="${o.id}" data-f="name" value="${o.name}" style="margin:0;"></td>
          <td><input type="text" class="input-box om-in" data-id="${o.id}" data-f="addr" value="${o.addr}" style="margin:0;"></td>
          <td><textarea class="input-box om-in" data-id="${o.id}" data-f="desc" style="margin:0; height:44px;">${o.desc}</textarea></td>
          <td><button type="button" class="btn btn-red om-del" data-id="${o.id}" style="width:auto; margin:0;">🗑️</button></td>
        </tr>`).join('');

      modal.querySelectorAll('.om-chk').forEach(el => { el.onchange = () => { const list = CaseStore.getOffices(); list.find(x => x.id == el.dataset.id).checked = el.checked; CaseStore.saveOffices(list); }; });
      modal.querySelectorAll('.om-type').forEach(el => { el.onchange = () => { const list = CaseStore.getOffices(); list.find(x => x.id == el.dataset.id).type = el.value; CaseStore.saveOffices(list); }; });
      modal.querySelectorAll('.om-sn').forEach(el => { el.onchange = () => { const list = CaseStore.getOffices(); list.find(x => x.id == el.dataset.id).sn = Number(el.value); CaseStore.saveOffices(list); renderRows(); }; });
      modal.querySelectorAll('.om-in').forEach(el => { el.oninput = () => { const list = CaseStore.getOffices(); list.find(x => x.id == el.dataset.id)[el.dataset.f] = el.value; CaseStore.saveOffices(list); }; });
      modal.querySelectorAll('.om-del').forEach(el => { el.onclick = () => { CaseStore.saveOffices(CaseStore.getOffices().filter(x => x.id != el.dataset.id)); renderRows(); }; });
    };

    modal.querySelector('#omAddBtn').onclick = () => {
      const list = CaseStore.getOffices();
      list.push({ id: Date.now(), sn: list.length + 1, type: 'cc', name: 'नयाँ कार्यालय', addr: CaseStore.getOfficeSettings().def_dist, desc: 'सूचना टाँस गरी जानकारी पठाइदिनुहुन ।', checked: true });
      CaseStore.saveOffices(list); renderRows();
    };
    modal.querySelector('#omCloseBtn').onclick = () => { modal.style.display = 'none'; CaseStore.refreshAll(); };
    renderRows();
    modal.style.display = 'block';
  }

  function renderPanel(s, off, mode) {
    s.docOverrides = s.docOverrides || {};
    const sm = s.suchanaMeta;
    const t = buildSuchanaTexts(s, off);
    const panel = document.getElementById('tabEditorPanel');
    const selectedOffs = CaseStore.getOffices().filter(o => o.checked).map(o => o.name.replace('श्री ', '')).join(', ');
    const titleLabel = mode === 'suchana_aadesh' ? 'सूचना आदेश' : (mode === 'suchana' ? '३५ दिने सूचना' : 'सूचना चिठी');

    panel.innerHTML = `
      <div class="input-group" style="background:#eff6ff; border-color:#93c5fd;">
        <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:6px;">
          <b>${titleLabel} विवरण</b>
          <button type="button" onclick="DataEntryModal.open('nivedak')" class="btn btn-blue" style="width:auto; margin:0; padding:3px 9px;">📝 मुख्य डाटा Popup</button>
        </div>
        <div class="row-2">
          <div><label>मिति (BS):</label><input type="text" id="sm_dt" class="input-box bs-date-input" maxlength="10" value="${sm.dt || ''}"></div>
          <div><label>अधिकृत पद:</label><input type="text" id="sm_off" class="input-box" value="${sm.officer || ''}"></div>
        </div>
        ${mode === 'suchana_chithi' ? `
          <div class="row-2">
            <div><label>पत्र संख्या:</label><input type="text" id="sm_ps" class="input-box" value="${sm.ps || ''}"></div>
            <div><label>चलानी नं.:</label><input type="text" id="sm_cn" class="input-box" value="${sm.cn || ''}"></div>
          </div>
          <div><label>पत्रिकाको नाम:</label><input type="text" id="sm_paper" class="input-box" value="${sm.paper || 'राष्ट्रिय दैनिक'}"></div>
        ` : mode === 'suchana_aadesh' ? `
          <div class="row-3">
            <div><label>मि.नं.:</label><input type="text" id="sm_mis" class="input-box" value="${s.meta.misil_no || ''}" placeholder="प्रिन्टमा"></div>
            <div><label>उपदफा:</label><input type="text" id="sm_upa" class="input-box" value="${sm.upadafa || '१ख'}"></div>
            <div><label>पत्रिका:</label><input type="text" id="sm_paper" class="input-box" value="${sm.paper || 'राष्ट्रिय दैनिक'}"></div>
          </div>
        ` : ''}
      </div>

      ${(mode === 'suchana_aadesh' || mode === 'suchana') ? `
        <div class="input-group" style="background:#fffbeb; border-color:#fcd34d;">
          <label>नाम फरक / थप विवरण (अटो-व्यहोरामा जोडिने):</label>
          <textarea id="sm_frk" class="input-box" style="height:56px; font-size:13.5px !important;">${sm.frk || ''}</textarea>

          <div style="display:flex; justify-content:space-between; align-items:center; margin-top:6px;">
            <label style="color:#92400e;">१. साझा मुख्य व्यहोरा (आदेश र सूचना दुवैमा सिङ्क हुने):</label>
            <span id="sm_common_reset" style="font-size:11.5px; color:#2563eb; cursor:pointer;">🔄 अटो</span>
          </div>
          <textarea id="sm_common_body" class="input-box" style="height:105px; font-size:13.5px !important;">${t.commonBody}</textarea>
        </div>
      ` : ''}

      ${mode === 'suchana_aadesh' ? `
        <div class="input-group" style="background:#f0f9ff; border-color:#bae6fd;">
          <div style="display:flex; justify-content:space-between; align-items:center;">
            <label style="color:#0369a1;">२. आदेशको अन्तिम व्यहोरा:</label>
            <span id="sm_af_reset" style="font-size:11.5px; color:#2563eb; cursor:pointer;">🔄 अटो</span>
          </div>
          <textarea id="sm_af" class="input-box" style="height:105px; font-size:13.5px !important;">${sm.aadeshFinal || DEFAULT_AADESH_FINAL}</textarea>
        </div>
      ` : mode === 'suchana' ? `
        <div class="input-group" style="background:#f0f9ff; border-color:#bae6fd;">
          <div style="display:flex; justify-content:space-between; align-items:center;">
            <label style="color:#0369a1;">२. सूचनाको अन्तिम व्यहोरा:</label>
            <span id="sm_sf_reset" style="font-size:11.5px; color:#2563eb; cursor:pointer;">🔄 अटो</span>
          </div>
          <textarea id="sm_sf" class="input-box" style="height:95px; font-size:13.5px !important;">${sm.suchanaFinal || DEFAULT_SUCHANA_FINAL}</textarea>
        </div>
      ` : `
        <div class="input-group" style="background:#f0f9ff; border-color:#bae6fd;">
          <div style="display:flex; justify-content:space-between; align-items:center;">
            <label style="color:#0369a1;">चिठीको मुख्य व्यहोरा:</label>
            <span id="sm_chithi_reset" style="font-size:11.5px; color:#2563eb; cursor:pointer;">🔄 अटो</span>
          </div>
          <textarea id="sm_chithi_body" class="input-box" style="height:110px; font-size:13.5px !important;">${t.chithiBody}</textarea>
        </div>
        <div class="input-group">
          <div style="display:flex; justify-content:space-between; align-items:center;">
            <b>पत्र पठाउने कार्यालय र बोधार्थ</b>
            <button type="button" id="sm_office_btn" class="btn btn-dark" style="width:auto; margin:0; padding:4px 10px;">⚙️ कार्यालय मिलाउनुहोस्</button>
          </div>
          <div style="font-size:12px; color:#475569; margin-top:6px;">${selectedOffs || 'कुनै छानिएको छैन'}</div>
        </div>
      `}

      <button type="button" id="sm_word_all_btn" class="btn btn-green">📄 आदेश + सूचना + चिठी (३ वटै Word डाउनलोड)</button>
    `;

    const bind = (id, fn) => {
      const el = panel.querySelector('#' + id);
      if (el) el.oninput = e => { fn(e.target.value); CaseStore.notifyChange(); };
    };

    bind('sm_dt', v => { sm.dt = v; s.tabMeta.suchana_dt = v; });
    bind('sm_off', v => sm.officer = v);
    bind('sm_ps', v => sm.ps = v);
    bind('sm_cn', v => sm.cn = v);
    bind('sm_paper', v => sm.paper = v);
    bind('sm_mis', v => { s.meta.misil_no = v; s.meta.misil_generated = !!v.trim(); });
    bind('sm_upa', v => sm.upadafa = v);

    bind('sm_frk', v => {
      sm.frk = v; sm.frk_manual = true;
      if (s.docOverrides.suchana_common === null || s.docOverrides.suchana_common === undefined) {
        const cb = panel.querySelector('#sm_common_body');
        if (cb) cb.value = buildSuchanaTexts(s, CaseStore.getOfficeSettings()).autoCommonBody;
      }
    });

    bind('sm_common_body', v => { s.docOverrides.suchana_common = v; });
    const commReset = panel.querySelector('#sm_common_reset');
    if (commReset) commReset.onclick = () => {
      s.docOverrides.suchana_common = null;
      panel.querySelector('#sm_common_body').value = buildSuchanaTexts(s, CaseStore.getOfficeSettings()).autoCommonBody;
      CaseStore.notifyChange();
    };

    bind('sm_af', v => sm.aadeshFinal = v);
    const afReset = panel.querySelector('#sm_af_reset');
    if (afReset) afReset.onclick = () => {
      sm.aadeshFinal = DEFAULT_AADESH_FINAL;
      panel.querySelector('#sm_af').value = DEFAULT_AADESH_FINAL;
      CaseStore.notifyChange();
    };

    bind('sm_sf', v => sm.suchanaFinal = v);
    const sfReset = panel.querySelector('#sm_sf_reset');
    if (sfReset) sfReset.onclick = () => {
      sm.suchanaFinal = DEFAULT_SUCHANA_FINAL;
      panel.querySelector('#sm_sf').value = DEFAULT_SUCHANA_FINAL;
      CaseStore.notifyChange();
    };

    bind('sm_chithi_body', v => { s.docOverrides.suchana_chithi_body = v; });
    const chReset = panel.querySelector('#sm_chithi_reset');
    if (chReset) chReset.onclick = () => {
      s.docOverrides.suchana_chithi_body = null;
      panel.querySelector('#sm_chithi_body').value = buildSuchanaTexts(s, CaseStore.getOfficeSettings()).autoChithiBody;
      CaseStore.notifyChange();
    };

    const offBtn = panel.querySelector('#sm_office_btn');
    if (offBtn) offBtn.onclick = openOfficeManagerModal;

    panel.querySelector('#sm_word_all_btn').onclick = () => exportAllThreeSuchanaWord(s);
  }

  function renderViewHtml(s, off, viewMode) {
    const t = buildSuchanaTexts(s, off);
    const sm = t.sm;
    const commonFormatted = escHtml(t.commonBody);
    const processedAadesh = escHtml((sm.aadeshFinal || DEFAULT_AADESH_FINAL)
      .replace(/१ख/g, sm.upadafa || '१ख')
      .replace(/राष्ट्रिय दैनिक/g, sm.paper || 'राष्ट्रिय दैनिक'));

    if (viewMode === 'suchana_aadesh') {
      return `
        <div id="docLetterhead"></div>
        <div style="text-align:center; font-weight:bold; text-decoration:underline; font-size:16pt; margin:14px 0;">${sm.officer}बाट जारी भएको हकदावी सम्बन्धी आदेश</div>
        <table class="doc-table" style="margin-top:10px;">
          <tr>
            <td style="width:26%; text-align:left; vertical-align:top; padding:10px;">
              <b>निवेदक:</b><br>${t.applicantNamesOnly}<br><br>
              <b>मिति:</b> ${sm.dt || '.......'}<br>
              <b>मि.नं.:</b> ${s.meta.misil_no || ''}
            </td>
            <td style="text-align:justify; vertical-align:top; padding:10px;">${commonFormatted} ${processedAadesh}</td>
          </tr>
        </table>`;
    }

    if (viewMode === 'suchana') {
      return `
        <div id="docLetterhead"></div>
        <div style="text-align:center; font-weight:bold; text-decoration:underline; font-size:16pt; margin:14px 0 8px 0;">हकदावी सम्बन्धी ३५ दिने सार्वजनिक सूचना</div>
        <div style="text-align:center; font-weight:bold; font-size:14pt; margin-bottom:14px;">मितिः ${sm.dt || '.......'}</div>
        <p style="text-indent:50px; text-align:justify;">${commonFormatted} ${escHtml(sm.suchanaFinal || DEFAULT_SUCHANA_FINAL)}</p>`;
    }

    const { main, processedCC } = processOfficesForChithi(t.firstRec, sm.paper || 'राष्ट्रिय दैनिक');
    const cc1 = processedCC.length ? `१. ${processedCC[0]}` : '';
    const ccRest = processedCC.slice(1).map((txt, i) => `${NepaliUtils.toNepNum(i + 2)}. ${txt}<br>`).join('');

    return `
      <div id="docLetterhead"></div>
      <div style="display:flex; justify-content:space-between; margin-bottom:10px; font-size:14pt;">
        <div>पत्र सङ्ख्या: ${sm.ps || '०८३।८४'}<br>चलानी नं: ${sm.cn || '.......'}</div>
        <div style="padding-top:18px;">मिति: ${sm.dt || '.......'}</div>
      </div>
      <div style="text-align:center; font-weight:bold; margin-bottom:14px; font-size:16pt;">विषय: सूचना टाँस गरी जानकारी पठाइदिनुहुन सम्बन्धमा ।</div>
      <div style="font-weight:bold; margin-bottom:16px; font-size:14pt;">${main.name}<br>${main.addr} ।</div>
      <p style="text-indent:50px; text-align:justify; margin-bottom:20px;">${escHtml(t.chithiBody)}</p>
      <table style="width:100%; border:none; border-collapse:collapse; font-size:14pt;">
        <tr>
          <td style="width:65%; vertical-align:top; border:none; line-height:1.5; text-align:left;"><b><u>बोधार्थ:</u></b><br>${cc1}</td>
          <td style="width:35%; vertical-align:top; text-align:center; border:none; padding-top:24px;">..................................<br><b>${sm.officer}</b></td>
        </tr>
      </table>
      <div style="font-size:14pt; line-height:1.6; text-align:justify; margin-top:4px;">${ccRest}</div>`;
  }

  function doExportAllThreeSuchanaWord(s) {
    s.meta.suchana_issued = true; CaseStore.saveCurrentCase(true);
    const off = CaseStore.getOfficeSettings();
    const aHtml = renderViewHtml(s, off, 'suchana_aadesh').replace('<div id="docLetterhead"></div>', '');
    const sHtml = renderViewHtml(s, off, 'suchana').replace('<div id="docLetterhead"></div>', '');
    const cHtml = renderViewHtml(s, off, 'suchana_chithi').replace('<div id="docLetterhead"></div>', '');
    const lh = CaseStore.getKeepLetterhead() ? (document.getElementById('docLetterhead')?.innerHTML || '') : '<div style="height:90pt;">&nbsp;</div>';
    const brk = "<br clear=all style='mso-special-character:line-break; page-break-before:always'>";
    const full = `<html xmlns:o='urn:schemas-microsoft-com:office:office' xmlns:w='urn:schemas-microsoft-com:office:word' xmlns='http://www.w3.org/TR/REC-html40'><head><meta charset='utf-8'><style>@page Section1{size:A4; margin:1in 0.5in 0.5in 1in; mso-header:h1;} div.Section1{page:Section1;} body{font-family:'Mukta',sans-serif; font-size:14pt;} table{border-collapse:collapse; width:100%;} .doc-table th,.doc-table td{border:1pt solid black; padding:6px;}</style></head><body><div class="Section1"><div style='mso-element:header' id="h1">${lh}</div>${aHtml}${brk}${sHtml}${brk}${cHtml}</div></body></html>`;
    const blob = new Blob(['\ufeff', full], { type: 'application/msword' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `नामसारी_सूचना_${s.apps[0]?.name || 'विवरण'}.doc`;
    a.click();
  }

  function exportAllThreeSuchanaWord(s) {
    if ((!s.meta.misil_generated || !s.meta.misil_no) && typeof window.openSuchanaMisilPrompt === 'function') {
      window.openSuchanaMisilPrompt(() => doExportAllThreeSuchanaWord(s));
      return;
    }
    doExportAllThreeSuchanaWord(s);
  }

  ['suchana_aadesh', 'suchana', 'suchana_chithi'].forEach(mode => {
    global.NamsariTabRenderers[mode] = {
      renderPanel: (s, off) => renderPanel(s, off, mode),
      renderPreview: (s, off) => {
        document.getElementById('preview').innerHTML = renderViewHtml(s, off, mode);
      }
    };
  });
})(window);
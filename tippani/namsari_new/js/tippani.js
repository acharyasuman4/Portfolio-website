// File: tippani/namsari_tippani/js/tippani.js
(function (global) {
  global.NamsariTabRenderers = global.NamsariTabRenderers || {};

  function renderPanel(s) {
    const fin = CaseStore.computeFinancials();
    const panel = document.getElementById('tabEditorPanel');
    panel.innerHTML = `
      <div class="input-group" style="background:#eff6ff; border-color:#93c5fd;">
        <div style="display:flex; justify-content:space-between; align-items:center;">
          <b>९. टिप्पणी सम्पादन</b>
          <button type="button" onclick="DataEntryModal.open('anya')" class="btn btn-blue" style="width:auto; margin:0; padding:4px 10px;">📝 पूरा डाटा Popup</button>
        </div>
        <div class="row-2" style="margin-top:6px;">
          <div><label>मि.नं. (प्रिन्ट पछि/Edit):</label><input type="text" id="tp_mn" class="input-box" value="${s.meta.misil_no || ''}" placeholder="प्रिन्टमा आउने"></div>
          <div><label>मि. मिति:</label><input type="text" id="tp_md" class="input-box bs-date-input" maxlength="10" value="${s.meta.misil_date || ''}" placeholder="प्रिन्टमा आउने"></div>
        </div>
        <div class="row-3">
          <div><label>सेवा शुल्क (रू.):</label><input type="text" id="tp_fs" class="input-box" value="${s.extra.fee_s || ''}"></div>
          <div><label>विलम्ब शुल्क:</label><input type="text" id="tp_fl" class="input-box" value="${s.extra.fee_l || ''}"></div>
          <div style="padding-top:18px; font-size:13px;"><label><input type="checkbox" id="tp_late" ${s.flags.late ? 'checked' : ''}> विलम्ब</label></div>
        </div>
        <div id="tp_fin_summary" style="font-size:13px; color:#1e40af;">
          कायम थैली: <b>रू. ${NepaliUtils.toNepNum(fin.finalThaili)}</b> | लाभकर: <b>रू. ${NepaliUtils.toNepNum(fin.labhakarAmount)}</b>
        </div>
      </div>

      <div class="input-group">
        <label>मोठ / रोक्का विवरण (भिडी आएको व्यहोरा):</label>
        <textarea id="tp_moth" class="input-box" style="height:72px;">${s.extra.moth_status || ''}</textarea>
        <label>सनाखतपछिको व्यहोरा ('साथै' पछि):</label>
        <textarea id="tp_extra" class="input-box" style="height:64px;">${s.extra.sanakhat_extra || ''}</textarea>
        <label>थप निर्णय (नामसारी पछि):</label>
        <textarea id="tp_dec" class="input-box" style="height:58px;">${s.extra.extra_decision || ''}</textarea>
      </div>`;

    panel.querySelector('#tp_mn').oninput = e => { s.meta.misil_no = e.target.value; s.meta.misil_generated = !!e.target.value.trim(); CaseStore.notifyChange(); };
    panel.querySelector('#tp_md').oninput = e => { s.meta.misil_date = e.target.value; CaseStore.notifyChange(); };
    panel.querySelector('#tp_fs').oninput = e => { s.extra.fee_s = e.target.value; s.extra.fee_s_manual = true; CaseStore.notifyChange(); };
    panel.querySelector('#tp_fl').oninput = e => { s.extra.fee_l = e.target.value; CaseStore.notifyChange(); };
    panel.querySelector('#tp_late').onchange = e => { s.flags.late = e.target.checked; CaseStore.notifyChange(); };
    panel.querySelector('#tp_moth').oninput = e => { s.manualMoth = true; s.extra.moth_status = e.target.value; CaseStore.notifyChange(); };
    panel.querySelector('#tp_extra').oninput = e => { s.extra.sanakhat_extra = e.target.value; CaseStore.notifyChange(); };
    panel.querySelector('#tp_dec').oninput = e => { s.extra.extra_decision = e.target.value; CaseStore.notifyChange(); };
  }

  function renderPreview(s, off) {
    const fin = CaseStore.computeFinancials();
    const finEl = document.getElementById('tp_fin_summary');
    if (finEl) finEl.innerHTML = `कायम थैली: <b>रू. ${NepaliUtils.toNepNum(fin.finalThaili)}</b> | लाभकर: <b>रू. ${NepaliUtils.toNepNum(fin.labhakarAmount)}</b>`;

    const sons = s.apps.filter(x => x.type !== 'wife');
    const wives = s.apps.filter(x => x.type === 'wife');
    const appTable = `
      <table class="doc-table">
        ${sons.length ? `<tr><th>सि.नं.</th><th>निवेदकको नाम थर</th><th>बाबुको नाम</th><th>बाजेको नाम</th></tr>` : ''}
        ${sons.map((x, i) => `<tr><td>${NepaliUtils.toNepNum(i + 1)}</td><td>${x.name}</td><td>${x.f || '-'}</td><td>${x.gf || '-'}</td></tr>`).join('')}
        ${wives.length ? `<tr><th>सि.नं.</th><th>निवेदकको नाम थर</th><th>पतिको नाम</th><th>ससुराको नाम</th></tr>` : ''}
        ${wives.map((x, i) => `<tr><td>${NepaliUtils.toNepNum(sons.length + i + 1)}</td><td>${x.name}</td><td>${x.f || '-'}</td><td>${x.gf || '-'}</td></tr>`).join('')}
      </table>`;

    const mrtkTable = `
      <table class="doc-table">
        <tr><th>मृतकको नाम</th><th>नाता</th><th>मृत्यु मिति</th></tr>
        ${s.mrtks.map(m => `<tr><td>${m.name}</td><td>${m.rel || '-'}</td><td>${m.dt || '-'}</td></tr>`).join('') || '<tr><td colspan="3">-</td></tr>'}
      </table>`;

    const landownerNames = NepaliUtils.nepJoin(s.landowners.map(l => `<b>${l.name}</b>`)) || '.......';
    const decDts = s.mrtks.map(m => `<b>${m.rel || ''} ${m.name}</b>को मिति <b>${m.dt || '.......'}</b>`).join(' र ') || '.......';
    const nijaText = s.mrtks.length > 1 ? 'निजहरू' : 'निज';

    const formatTippaniKittaInline = (vdc, ward, k) => {
      if (s.flags.show_table) return `<b>${k}</b>`;
      const a = (s.areas || {})[`${vdc}_${ward}_${k}`];
      if (!a) return `<b>${k}</b>`;
      if ((a.sqm || '').trim()) return `<b>${k}</b> (${NepaliUtils.toNepNum(a.sqm)} व.मि.)`;
      if ((a.r || '').trim() || (a.a || '').trim() || (a.p || '').trim() || (a.d || '').trim()) {
        return `<b>${k}</b> (${NepaliUtils.toNepNum(a.r||'०')}-${NepaliUtils.toNepNum(a.a||'०')}-${NepaliUtils.toNepNum(a.p||'०')}-${NepaliUtils.toNepNum(a.d||'०')} रोपनी आना)`;
      }
      return `<b>${k}</b>`;
    };

    const landFinal = NepaliUtils.nepJoin(s.lands.map(l =>
      `साविक <b>${l.vdc}</b> वडा नं. <b>${NepaliUtils.toNepNum(l.ward)}</b> को कि.नं. ${NepaliUtils.nepJoin(l.ks.map(k => formatTippaniKittaInline(l.vdc, l.ward, k)))}`
    )) || '.......';

    let namsariLandFinal = landFinal;
    if (s.flags.filter_kitta && s.extra.namsari_kittas?.length) {
      const grp = {};
      s.extra.namsari_kittas.forEach(key => {
        const [vdc, ward, k] = key.split('_');
        const gk = `${vdc}_${ward}`;
        if (!grp[gk]) grp[gk] = { vdc, ward, ks: [] };
        grp[gk].ks.push(formatTippaniKittaInline(vdc, ward, k));
      });
      namsariLandFinal = NepaliUtils.nepJoin(Object.values(grp).map(g =>
        `साविक <b>${g.vdc}</b> वडा नं. <b>${NepaliUtils.toNepNum(g.ward)}</b> को कि.नं. ${NepaliUtils.nepJoin(g.ks)}`
      ));
    }

    const activeNamesOnly = NepaliUtils.nepJoin(s.apps.filter(a => !a.renounce).map(a => `<b>${a.name}</b>`)) || '.......';
    const nivedakKa = s.apps.length > 1 ? 'निवेदकहरूले' : 'निवेदकले';

    const recParts = [];
    if (s.flags.rec_namsari) {
      const validN = (s.namsari_recs || []).filter(r => r.loc || r.sc || r.sd);
      if (validN.length) {
        let lastL = '';
        const np = validN.map(r => {
          const cl = (r.loc || '').trim(), lp = (cl && cl === lastL) ? 'ऐ.' : (cl || '.......');
          lastL = cl;
          return `<b>${lp} ${r.ward || '.......'}</b> नं. वडा कार्यालयको च.नं. <b>${r.sc || '.......'}</b> मिति <b>${r.sd || '.......'}</b>`;
        });
        recParts.push(NepaliUtils.nepJoin(np) + ' को नामसारी सिफारिस');
      }
    }
    if (s.flags.rec_name_diff && s.name_diff_recs?.length) {
      const dp = s.name_diff_recs.map(r =>
        `<b>${r.loc || '.......'} ${r.ward || '.......'}</b> नं. वडा कार्यालयको च.नं. <b>${r.sc || '.......'}</b> मिति <b>${r.sd || '.......'}</b> को नाम फरक परेको सिफारिस (${r.diff_text || ''})`
      );
      recParts.push(NepaliUtils.nepJoin(dp));
    }

    const regPhaatNote = s.flags.reg_fant ? 'भनी रजिष्ट्रेशन फाँटबाट भिडी आएको' : '';
    const hrDetail = (() => {
      if (!s.hr_recs?.length) return '....... ....... नं. वडा कार्यालयको च.नं. ....... मिति ....... को घरबाटो सिफारिस';
      let lastL = '';
      const hp = s.hr_recs.map(r => {
        const cl = (r.loc || '').trim(), lp = (cl && cl === lastL) ? 'ऐ.' : (cl || '.......');
        lastL = cl;
        return `<b>${lp} ${r.ward || '.......'}</b> नं. वडा कार्यालयको च.नं. <b>${r.sc || '.......'}</b> मिति <b>${r.sd || '.......'}</b>`;
      });
      return NepaliUtils.nepJoin(hp) + ' को घरबाटो सिफारिस';
    })();

    if (s.flags.rec_house && !s.flags.show_table) recParts.push(hrDetail);
    const recText = NepaliUtils.nepJoin(recParts);

    // टिप्पणी तालिका: एउटै स्तम्भ 'थैली अङ्क' + मर्ज गरिएको घरको मुल्य + कुल थैली (अक्षेरेपी ...)
    let hrTableHtml = '';
    if (s.flags.rec_house && s.flags.show_table && !s.flags.reg_fant) {
      let sn = 1, rows = '';
      s.lands.forEach(l => l.ks.forEach(k => {
        const a = s.areas[`${l.vdc}_${l.ward}_${k}`]; if (!a) return;
        const fa = a.sqm ? `${NepaliUtils.toNepNum(a.sqm)} व.मि.` : `${NepaliUtils.toNepNum(a.r || '०')}-${NepaliUtils.toNepNum(a.a || '०')}-${NepaliUtils.toNepNum(a.p || '०')}-${NepaliUtils.toNepNum(a.d || '०')}`;
        const rowThaili = CaseStore.calcRowKayamThaili ? CaseStore.calcRowKayamThaili(l, k) : CaseStore.calcRowMinVal(a);
        rows += `<tr><td>${NepaliUtils.toNepNum(sn++)}</td><td>${l.vdc}-${l.ward}</td><td>${k}</td><td>${fa}</td><td>${a.path || '-'}/${a.cat || '-'}</td><td style="text-align:right;">${NepaliUtils.toNepNum(rowThaili)}</td></tr>`;
      }));

      let houseMergeRow = '';
      if (s.flags.add_house && s.houseEntries?.length) {
        const hParts = s.houseEntries.map(h => {
          const kl = h.ks.join(', ');
          if (s.houseEntries.length === 1 && h.count === '१') return `कि.नं. ${kl}`;
          return `कि.नं. ${kl} मा ${h.count === '१' ? 'एउटा' : h.count + ' वटा'}`;
        });
        houseMergeRow = `<tr><td colspan="5" style="text-align:right; font-weight:bold;">घरको मुल्य रू. (${hParts.join(', ')})</td><td style="text-align:right; font-weight:bold;">${NepaliUtils.toNepNum(fin.houseValTotal)}</td></tr>`;
      }

      const grandTotalRow = `<tr style="font-weight:bold; background:#fefce8;"><td colspan="5" style="text-align:right;">कुल थैली (अक्षेरेपी ${NepaliUtils.numberToNepaliWords(fin.finalThaili)} रूपैयाँ)</td><td style="text-align:right;">${NepaliUtils.toNepNum(fin.finalThaili)}</td></tr>`;

      hrTableHtml = `<p style="margin:2px 0;">${hrDetail}को आधारमा देहाय बमोजिम थैली अङ्क कायम हुने ${regPhaatNote} ।</p>
        <table class="doc-table">
          <tr style="background:#f2f2f2;"><th>क्र.सं.</th><th>गा.वि.स.</th><th>कि.नं.</th><th>क्षेत्रफल</th><th>बाटो / वर्गिकरण</th><th>थैली अङ्क</th></tr>
          ${rows}${houseMergeRow}${grandTotalRow}
        </table>`;
    } else if (s.flags.reg_fant) {
      hrTableHtml = `<p style="margin:2px 0;">रजिष्ट्रेशन फाँटबाट प्राप्त विवरण अनुसार कुल थैली अङ्क रू. <b>${NepaliUtils.toNepNum(fin.finalThaili)}</b> कायम हुने ${regPhaatNote} ।</p>`;
    }

    const houseText = (s.flags.add_house && s.houseEntries?.length)
      ? NepaliUtils.nepJoin(s.houseEntries.map(h => `कि.नं. ${NepaliUtils.nepJoin(h.ks.map(k => `<b>${k}</b>`))} मा भएको ${h.count} घरको मूल्य रू. <b>${h.price}</b> समेतको आधारमा `))
      : '';
    const thailiPrefix = s.flags.no_total ? '' : `${houseText}कायम भएको कुल थैली अंक रू. <b>${NepaliUtils.toNepNum(fin.finalThaili)}</b> अक्षेरेपी <b>${NepaliUtils.numberToNepaliWords(fin.finalThaili)}</b> रूपैयाँको `;

    const province = s.extra.province || 'बागमती प्रदेश';
    const feeParts = [`${province}को आर्थिक ऐन बमोजिमको सेवा शुल्क रू. <b>${s.extra.fee_s || '०'}</b>`];
    if (s.flags.late) feeParts.push(`विलम्ब शुल्क रू. <b>${s.extra.fee_l || '१००'}</b>`);
    if (fin.labhakarAmount > 0) feeParts.push(`पुँजीगत लाभकर रू. <b>${NepaliUtils.toNepNum(fin.labhakarAmount)}</b>`);
    const feeText = ((s.flags.rec_house || s.flags.reg_fant) && !s.flags.no_total) ? (thailiPrefix + NepaliUtils.nepJoin(feeParts)) : NepaliUtils.nepJoin(feeParts);

    const haqParts = (s.haq_groups || []).map(g => `<b>${NepaliUtils.nepJoin(g.names)}ले द.नं. ${g.reg} मिति ${g.dt} को</b>`);
    const haqNote = haqParts.length ? `, हकदारहरू मध्येका ${NepaliUtils.nepJoin(haqParts)} निवेदनबाट दिएको मञ्जुरी` : '';
    const extrainfo = s.extra.sanakhat_extra?.trim() ? ` साथै ${s.extra.sanakhat_extra.trim()}` : '';

    let mohiText = '';
    if (s.flags.mohi && s.mohis?.length) {
      mohiText = ' ' + NepaliUtils.nepJoin(s.mohis.map(m => {
        const kl = NepaliUtils.nepJoin(m.kittas.map(k => `<b>${NepaliUtils.toNepNum(k)}</b>`));
        return m.name.trim() === '' ? `कि.नं. ${kl} मा मोही यथावत कायम राखी` : `कि.नं. ${kl} मा मोही <b>${m.name}</b> कायमै राखी`;
      })) + ' ';
    }

    let vargText = '';
    if (s.flags.vargikaran && s.extra.varg_kittas?.length) {
      const cm = {};
      s.extra.varg_kittas.forEach(kn => {
        let cat = '.......';
        for (const k in s.areas) { if (k.endsWith('_' + kn)) { cat = s.areas[k].cat || '.......'; break; } }
        if (!cm[cat]) cm[cat] = [];
        cm[cat].push(`<b>${NepaliUtils.toNepNum(kn)}</b>`);
      });
      vargText = ` र ${s.extra.varg_source || 'मोठ फाँटबाट भिडीआए बमोजिम'} श्रेस्ता पुर्जामा ${NepaliUtils.nepJoin(Object.keys(cm).map(c => `कि.नं. ${NepaliUtils.nepJoin(cm[c])} लाई <b>${c}</b> क्षेत्र`))} जनाउन`;
    }

    const hissaText = s.flags.hissa ? ' को हकहिस्सा मात्र' : '';
    const guthiText = s.flags.guthi ? ' <b>गुठी यथावत कायम राखी</b> ' : '';
    const extraDec = s.extra.extra_decision?.trim() ? ` साथै ${s.extra.extra_decision.trim()}` : '';

    document.getElementById('preview').innerHTML = `
      <div id="docLetterhead"></div>
      <div style="text-align:center; font-weight:bold; font-size:16pt; text-decoration:underline; margin:5px 0;">टिप्पणी र आदेश</div>
      <table style="width:100%; font-weight:bold; font-size:13pt; border:none;">
        <tr><td>मि.नं.: ${s.meta.misil_no || ''}</td><td style="text-align:right;">मिति: ${s.meta.misil_date || ''}</td></tr>
      </table>
      <table style="width:100%; border:none; border-collapse:collapse; margin-bottom:10px;">
        <tr>
          <td style="width:65%; vertical-align:top; padding-right:10px;">${appTable}</td>
          <td style="width:35%; vertical-align:top;">${mrtkTable}</td>
        </tr>
      </table>
      <p style="text-indent:10px; margin:2px;">श्रीमान्,</p>
      <p style="text-indent:50px; margin:2px;">
        ${off.def_dist} जिल्ला ${landFinal} जग्गाधनी ${landownerNames}को नाममा दर्ता रही आएकोमा ${decDts} मा मृत्यु भएकोले ${nijaText}को शेषपछिको हक खाने नजिकको ${s.apps.length > 1 ? 'हकदारहरू हामी मात्र भएकोले हाम्रो' : 'हकदार म मात्र भएकोले मेरो'} नाममा नामसारी गरिपाउँ भनी ${nivedakKa} द.नं. <b>${s.meta.darta_no || '.......'}</b> मिति <b>${s.meta.darta_date || '.......'}</b> को माग निवेदन दिनुभएको ।
      </p>
      <p style="text-indent:50px; margin:2px;">
        ${s.extra.moth_status || ''} ${hrTableHtml} माग दावी अनुसारका जग्गा निवेदकको नाममा नामसारी गरिदिनका लागि अनुरोध गर्दै ${recText}, मृतक र निवेदकहरू बीचको नाता प्रमाणपत्र, मृत्युदर्ता, निवेदकको नागरिकता र सनाखत${haqNote}${extrainfo} लगायतका प्रमाणहरूको आधारमा ${feeText} असुली भई मुलुकी देवानी संहिता ऐन, २०७४ को दफा २३९(१) बमोजिमको हकदार ${activeNamesOnly}को नाममा ${namsariLandFinal}${hissaText}${guthiText}${mohiText} मालपोत ऐन, २०३४ को दफा ८(१) बमोजिम नामसारी हुन${vargText}${extraDec} आवश्यक निर्णयार्थ पेश ।
      </p>`;
  }

  global.NamsariTabRenderers.tippani = { renderPanel, renderPreview };
})(window);
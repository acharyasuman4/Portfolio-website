// File: tippani/namsari_tippani/js/tippani.js
(function (global) {
  global.NamsariTabRenderers = global.NamsariTabRenderers || {};

  const stripTags = h => String(h || '').replace(/<\/?[^>]+(>|$)/g, '').replace(/\s+/g, ' ').trim();
  const escHtml = t => String(t || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/\n/g, '<br>');

  // कित्ता सूची [(vdc, ward, k)] लाई 'साविक ... वडा नं. ... को कि.नं. ...' मा बनाउने हेल्पर
  function formatKittaGroups(items, boldKitta, areaFormatter) {
    if (!items.length) return '';
    const grp = {};
    items.forEach(({ vdc, ward, k }) => {
      const gk = `${vdc}__${ward}`;
      if (!grp[gk]) grp[gk] = { vdc, ward, ks: [] };
      const kTxt = areaFormatter ? areaFormatter(vdc, ward, k) : (boldKitta ? `<b>${k}</b>` : k);
      grp[gk].ks.push(kTxt);
    });
    return NepaliUtils.nepJoin(Object.values(grp).map(g =>
      `साविक ${g.vdc} वडा नं. ${NepaliUtils.toNepNum(g.ward)} को कि.नं. ${NepaliUtils.nepJoin(g.ks)}`
    ));
  }

  function buildTippaniparts(s, off) {
    const fin = CaseStore.computeFinancials();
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

    const formatTippaniKittaInline = (vdc, ward, k, bold = false) => {
      const kDisp = bold ? `<b>${k}</b>` : k;
      if (s.flags.show_table) return kDisp;
      const a = (s.areas || {})[`${vdc}_${ward}_${k}`];
      if (!a) return kDisp;
      if ((a.sqm || '').trim()) return `${kDisp} (${NepaliUtils.toNepNum(a.sqm)} व.मि.)`;
      if ((a.r || '').trim() || (a.a || '').trim() || (a.p || '').trim() || (a.d || '').trim()) {
        return `${kDisp} (${NepaliUtils.toNepNum(a.r||'०')}-${NepaliUtils.toNepNum(a.a||'०')}-${NepaliUtils.toNepNum(a.p||'०')}-${NepaliUtils.toNepNum(a.d||'०')})`;
      }
      return kDisp;
    };

    const allLandItems = [];
    (s.lands || []).forEach(l => (l.ks || []).forEach(k => allLandItems.push({ vdc: l.vdc, ward: l.ward, k })));

    // १. दर्ता रही आएकोमा जग्गा र जग्गाधनी विवरण (लिङ्क गरिएको भए अलग/संयुक्त)
    let landOwnerClause = '';
    if (s.ownerKittaLinks && s.ownerKittaLinks.length > 0 && allLandItems.length > 0) {
      const assignedKeys = new Set();
      const parts = [];
      s.ownerKittaLinks.forEach(g => {
        const items = [];
        (g.kittaKeys || []).forEach(kk => {
          assignedKeys.add(kk);
          const partsKey = kk.split('_');
          if (partsKey.length >= 3) items.push({ vdc: partsKey[0], ward: partsKey[1], k: partsKey.slice(2).join('_') });
        });
        if (!items.length) return;
        const kStr = formatKittaGroups(items, false, (v, w, k) => formatTippaniKittaInline(v, w, k, false));
        const oNames = (g.ownerIndices || []).map(oi => s.landowners[oi]?.name).filter(Boolean);
        const oClause = oNames.length > 1
          ? `जग्गाधनी ${NepaliUtils.nepJoin(oNames)}को संयुक्त नाममा`
          : `जग्गाधनी ${oNames[0] || '.......'}को नाममा`;
        parts.push(`${kStr} ${oClause}`);
      });

const unassigned = allLandItems.filter(it => !assignedKeys.has(`${it.vdc}_${it.ward}_${it.k}`));
      if (unassigned.length) {
        const uStr = formatKittaGroups(unassigned, false, (v, w, k) => formatTippaniKittaInline(v, w, k, false));
        const deceasedOnlyNames = (s.landowners || []).filter(lo =>
          (typeof lo.fromMrtkIndex === 'number' && s.mrtks[lo.fromMrtkIndex]) ||
          (typeof lo.linkedMrtkIndex === 'number' && s.mrtks[lo.linkedMrtkIndex]) ||
          (s.mrtks || []).some(m => (m.name || '').trim() === (lo.name || '').trim())
        ).map(lo => lo.name).filter(Boolean);
        const targetNames = deceasedOnlyNames.length ? deceasedOnlyNames : (s.mrtks || []).map(m => m.name).filter(Boolean);
        const loClause = targetNames.length > 1
          ? `जग्गाधनी (${NepaliUtils.nepJoin(targetNames)})को संयुक्त नाममा`
          : `जग्गाधनी ${targetNames[0] || '.......'}को नाममा`;
        parts.push(`${uStr} ${loClause}`);
      }
            landOwnerClause = NepaliUtils.nepJoin(parts) + ' दर्ता रही आएकोमा';
    } else {
      const landPlain = formatKittaGroups(allLandItems, false, (v, w, k) => formatTippaniKittaInline(v, w, k, false)) || '.......';
      const landownerNames = NepaliUtils.nepJoin(s.landowners.map(l => l.name)) || '.......';
      landOwnerClause = `${landPlain} जग्गाधनी ${landownerNames}को नाममा दर्ता रही आएकोमा`;
    }

    const decDts = s.mrtks.map(m => `${m.rel || ''} ${m.name}को मिति ${m.dt || '.......'}`).join(' र ') || '.......';
    const nijaText = s.mrtks.length > 1 ? 'निजहरू' : 'निज';
    const activeNamesOnly = NepaliUtils.nepJoin(s.apps.filter(a => !a.renounce).map(a => a.name)) || '.......';
    const nivedakKa = s.apps.length > 1 ? 'निवेदकहरूले' : 'निवेदकले';

    // १. निवेदक / माग दावी पार्ट
    const autoNivedakHtml = `${off.def_dist} जिल्ला ${landOwnerClause} ${decDts} मा मृत्यु भएकोले ${nijaText}को शेषपछिको हक खाने नजिकको ${s.apps.length > 1 ? 'हकदारहरू हामी मात्र भएकोले हाम्रो' : 'हकदार म मात्र भएकोले मेरो'} नाममा नामसारी गरिपाउँ भनी ${nivedakKa} द.नं. ${s.meta.darta_no || '.......'} मिति ${s.meta.darta_date || '.......'} को माग निवेदन दिनुभएको ।`;

    // २. मोठ / रोक्का पार्ट
    const autoMothHtml = s.extra.moth_status || '';

// ३. मूल्याङ्कन तालिका + राजस्व पार्ट
    const recParts = [];
    let lastRecLoc = '', lastRecWard = '';

    if (s.flags.rec_namsari) {
      const validN = (s.namsari_recs || []).filter(r => r.loc || r.sc || r.sd);
      if (validN.length) {
        let prevL = '';
        const np = validN.map(r => {
          const cl = (r.loc || '').trim(), cw = (r.ward || '').trim();
          const lp = (cl && cl === prevL) ? 'ऐ.' : (cl || '.......');
          prevL = cl;
          lastRecLoc = cl;
          lastRecWard = cw;
          return `${lp} ${cw || '.......'} नं. वडा कार्यालयको च.नं. ${r.sc || '.......'} मिति ${r.sd || '.......'}`;
        });
        recParts.push(NepaliUtils.nepJoin(np) + ' को नामसारी सिफारिस');
      }
    }

    if (s.flags.rec_name_diff && s.name_diff_recs?.length) {
      s.name_diff_recs.forEach(r => {
        const rl = (r.loc || '').trim(), rw = (r.ward || '').trim();
        let officePhrase = '';
        if (rl && rl === lastRecLoc && rw && rw === lastRecWard) {
          officePhrase = 'ऐ.ऐ.को';
        } else if (rl && rl === lastRecLoc) {
          officePhrase = `ऐ. को ${rw || '.......'} नं. वडा कार्यालयको`;
        } else {
          officePhrase = `${rl || '.......'}को ${rw || '.......'} नं. वडा कार्यालयको`;
        }
        if (rl) { lastRecLoc = rl; lastRecWard = rw; }

        const diffTxt = (r.diff_text || '').trim();
        const diffPrefix = diffTxt
          ? (diffTxt.endsWith('व्यहोराको') ? diffTxt + ' ' : diffTxt + ' व्यहोराको ')
          : '';
        recParts.push(`${diffPrefix}${officePhrase} च.नं. ${r.sc || '.......'} मिति ${r.sd || '.......'} को सिफारिस`);
      });
    }

    const regPhaatNote = s.flags.reg_fant ? 'भनी रजिष्ट्रेशन फाँटबाट भिडी आएको' : '';
    const hrDetail = (() => {
      if (!s.hr_recs?.length) return '....... ....... नं. वडा कार्यालयको च.नं. ....... मिति ....... को घरबाटो सिफारिस';
      let lastL = '';
      const hp = s.hr_recs.map(r => {
        const cl = (r.loc || '').trim(), lp = (cl && cl === lastL) ? 'ऐ.' : (cl || '.......');
        lastL = cl;
        return `${lp} ${r.ward || '.......'} नं. वडा कार्यालयको च.नं. ${r.sc || '.......'} मिति ${r.sd || '.......'}`;
      });
      return NepaliUtils.nepJoin(hp) + ' को घरबाटो सिफारिस';
    })();

    if (!s.flags.show_table && (s.flags.rec_house || (s.flags.reg_fant && s.hr_recs?.some(r => r.sc || r.sd)))) {
      recParts.push(hrDetail);
    }
    const recText = recParts.join(', ');

    // टिप्पणी तालिका: माथि देखिएकै पङ्क्तिहरूको सटीक योग
    let hrTableHtml = '';
    const isTableMode = !!(s.flags.rec_house && s.flags.show_table && !s.flags.reg_fant);
    if (isTableMode) {
      const isHA = !!s.flags.modal_hissa;
      const groups = {};
      let sumRowsDisplayed = 0;

      s.lands.forEach(l => l.ks.forEach(k => {
        const a = s.areas[`${l.vdc}_${l.ward}_${k}`]; if (!a) return;
        const pctNum = isHA ? (NepaliUtils.n2e(a.percent || '१००') || 100) : 100;
        const pk = String(pctNum);
        if (!groups[pk]) groups[pk] = { pctNum, pctNep: NepaliUtils.toNepNum(pctNum), items: [] };
        groups[pk].items.push({ l, k, a });
      }));

      let sn = 1, tableRows = '';
      Object.keys(groups).sort((a, b) => parseFloat(b) - parseFloat(a)).forEach(pk => {
        const g = groups[pk];
        const thailiHdr = (isHA && g.pctNum < 100) ? `थैली अङ्क (${g.pctNep}% हकहिस्साको)` : 'थैली अङ्क';
        tableRows += `<tr style="background:#f2f2f2; font-weight:bold;"><th>क्र.सं.</th><th>गा.वि.स.</th><th>कि.नं.</th><th>क्षेत्रफल</th><th>बाटो / वर्गिकरण</th><th>${thailiHdr}</th></tr>`;
        g.items.forEach(({ l, k, a }) => {
          const fa = a.sqm ? `${NepaliUtils.toNepNum(a.sqm)} व.मि.` : `${NepaliUtils.toNepNum(a.r || '०')}-${NepaliUtils.toNepNum(a.a || '०')}-${NepaliUtils.toNepNum(a.p || '०')}-${NepaliUtils.toNepNum(a.d || '०')}`;
          const rowThaili = CaseStore.calcRowKayamThaili ? CaseStore.calcRowKayamThaili(l, k) : CaseStore.calcRowMinVal(a);
          sumRowsDisplayed += rowThaili;
          tableRows += `<tr><td>${NepaliUtils.toNepNum(sn++)}</td><td>${l.vdc}-${l.ward}</td><td>${k}</td><td>${fa}</td><td>${a.path || '-'}/${a.cat || '-'}</td><td style="text-align:right;">${NepaliUtils.toNepNum(rowThaili)}</td></tr>`;
        });
      });

      let bulkDiff = 0, bulkDiffRow = '';
      if (fin.bulkManual > sumRowsDisplayed) {
        bulkDiff = fin.bulkManual - sumRowsDisplayed;
        bulkDiffRow = `<tr><td colspan="5" style="text-align:right; font-weight:bold;">साविक एकमुष्ठ खरिद मूल्य अनुसार थप कायम थैली</td><td style="text-align:right; font-weight:bold;">${NepaliUtils.toNepNum(bulkDiff)}</td></tr>`;
      }

      let hTotal = 0, houseMergeRow = '';
      if (s.flags.add_house && s.houseEntries?.length) {
        const hParts = s.houseEntries.map(h => {
          const kl = (h.ks || []).join(', ');
          const hv = CaseStore.calcHouseEntryValue ? CaseStore.calcHouseEntryValue(h) : { value: NepaliUtils.n2e(h.price), pct: 100, pctNep: '१००' };
          hTotal += hv.value;
          const pctTxt = (hv.pct < 100) ? ` को ${hv.pctNep}% हिस्सा` : '';
          if (s.houseEntries.length === 1 && h.count === '१') return `कि.नं. ${kl}${pctTxt}`;
          return `कि.नं. ${kl}${pctTxt} मा ${h.count === '१' ? 'एउटा' : h.count + ' वटा'}`;
        });
        houseMergeRow = `<tr><td colspan="5" style="text-align:right; font-weight:bold;">घरको मुल्य रू. (${hParts.join(', ')})</td><td style="text-align:right; font-weight:bold;">${NepaliUtils.toNepNum(hTotal)}</td></tr>`;
      }

      const tableGrandTotal = sumRowsDisplayed + bulkDiff + hTotal;
      const grandTotalRow = `<tr style="font-weight:bold; background:#fefce8;"><td colspan="5" style="text-align:right;">कुल थैली (अक्षेरेपी ${NepaliUtils.numberToNepaliWords(tableGrandTotal)} रूपैयाँ)</td><td style="text-align:right;">${NepaliUtils.toNepNum(tableGrandTotal)}</td></tr>`;
      hrTableHtml = `<p style="margin:2px 0;">${hrDetail}को आधारमा देहाय बमोजिम थैली अङ्क कायम हुने ${regPhaatNote} ।</p>
        <table class="doc-table">${tableRows}${bulkDiffRow}${houseMergeRow}${grandTotalRow}</table>`;
    }

    const province = s.extra.province || 'बागमती प्रदेश';
    const hasHouse = (!isTableMode && s.flags.add_house && s.houseEntries?.length);
    const defaultRegTxt = 'रजिष्ट्रेशन फाँटबाट प्राप्त विवरण अनुसार';
    const rawRegTxt = (s.regFantSourceText !== undefined && s.regFantSourceText !== null) ? s.regFantSourceText.trim() : defaultRegTxt;
    const regPrefix = s.flags.reg_fant
      ? ((hasHouse && rawRegTxt === defaultRegTxt)
          ? 'रजिष्ट्रेशन फाँटबाट भिडी आएको न्युनत्तम मुल्याङ्कन र '
          : (rawRegTxt ? rawRegTxt + (hasHouse ? ' र ' : ' ') : ''))
      : '';

    let feeText = '';
    if (fin.perDeceased && fin.perDeceased.length > 1 && (s.flags.rec_house || s.flags.reg_fant || fin.finalThaili > 0)) {
      const thailiListTxt = NepaliUtils.nepJoin(fin.perDeceased.map(d => `मृतक ${d.name}को थैली रू. ${NepaliUtils.toNepNum(d.thaili)}`));
      const sewaListTxt = NepaliUtils.nepJoin(fin.perDeceased.map(d => `रू. ${NepaliUtils.toNepNum(d.sewa)}`));
      const totSewa = s.extra.fee_s_manual ? NepaliUtils.n2e(s.extra.fee_s || 0) : fin.totalMultiSewa;
      const totLate = s.extra.fee_l_manual ? NepaliUtils.n2e(s.extra.fee_l || 0) : fin.totalMultiLate;
      const totLabh = fin.totalMultiLabhakar;

      feeText = `${regPrefix}${thailiListTxt} को ${province}को आर्थिक ऐन बमोजिमको सेवा शुल्क क्रमशः ${sewaListTxt} गरी <b>कुल रू. ${NepaliUtils.toNepNum(totSewa)} (${NepaliUtils.numberToNepaliWords(totSewa)})</b>`;
      if (totLate > 0) feeText += ` र <b>कुल विलम्ब शुल्क रू. ${NepaliUtils.toNepNum(totLate)}</b>`;
      if (totLabh > 0) feeText += ` तथा <b>पुँजीगत लाभकर रू. ${NepaliUtils.toNepNum(totLabh)}</b>`;
      feeText += ` राजस्व असुली भई`;
    } else {
      const houseText = hasHouse
        ? NepaliUtils.nepJoin(s.houseEntries.map(h => {
            const hv = CaseStore.calcHouseEntryValue ? CaseStore.calcHouseEntryValue(h) : { value: NepaliUtils.n2e(h.price), pct: 100, pctNep: '१००' };
            const pctTxt = (hv.pct < 100) ? `को ${hv.pctNep}% हिस्सा ` : '';
            const suffix = s.flags.reg_fant ? ' सहित ' : ' समेतको आधारमा ';
            return `कि.नं. ${NepaliUtils.nepJoin(h.ks || [])} ${pctTxt}मा भएको ${h.count} घरको मूल्य रू. ${NepaliUtils.toNepNum(hv.value)}${suffix}`;
          }))
        : '';
      const thailiLabel = s.flags.reg_fant ? 'कायम भएको कुल थैली रू.' : 'कायम भएको कुल थैली अंक रू.';
      const thailiPrefix = s.flags.no_total ? '' : `${regPrefix}${houseText}${thailiLabel} ${NepaliUtils.toNepNum(fin.finalThaili)} अक्षेरेपी ${NepaliUtils.numberToNepaliWords(fin.finalThaili)} रूपैयाँको `;
      const feeParts = [`<b>सेवा शुल्क रू. ${s.extra.fee_s || '०'}</b>`];
      if (s.flags.late) feeParts.push(`<b>विलम्ब शुल्क रू. ${s.extra.fee_l || '१००'}</b>`);
      if (fin.labhakarAmount > 0) feeParts.push(`<b>पुँजीगत लाभकर रू. ${NepaliUtils.toNepNum(fin.labhakarAmount)}</b>`);
      const feeSentence = `${province}को आर्थिक ऐन बमोजिमको ` + NepaliUtils.nepJoin(feeParts);
      feeText = (((s.flags.rec_house || s.flags.reg_fant) && !s.flags.no_total) ? (thailiPrefix + feeSentence) : feeSentence) + ' असुली भई';
    }

    const haqParts = (s.haq_groups || []).map(g => `${NepaliUtils.nepJoin(g.names)}ले द.नं. ${g.reg} मिति ${g.dt} को`);
    const haqNote = haqParts.length ? `, हकदारहरू मध्येका ${NepaliUtils.nepJoin(haqParts)} निवेदनबाट दिएको मञ्जुरी` : '';
    const extrainfo = s.extra.sanakhat_extra?.trim() ? ` साथै ${s.extra.sanakhat_extra.trim()}` : '';

    const autoMulyankanHtml = `माग दावी अनुसारका जग्गा निवेदकको नाममा नामसारी गरिदिनका लागि अनुरोध गर्दै ${recText ? recText + ', ' : ''}मृतक र निवेदकहरू बीचको नाता प्रमाणपत्र, मृत्युदर्ता, निवेदकको नागरिकता र सनाखत${haqNote}${extrainfo} लगायतका प्रमाणहरू र ${feeText}`;


    // ४. निर्णय पार्ट (नामसारी हुने कित्ता बोल्ड + १००% पुरै र <१००% हकहिस्सा छुट्याउने)
    let targetItems = allLandItems;
    if (s.flags.filter_kitta && s.extra.namsari_kittas?.length) {
      targetItems = s.extra.namsari_kittas.map(key => {
        const p = key.split('_');
        return { vdc: p[0], ward: p[1], k: p.slice(2).join('_') };
      });
    }

    let namsariTargetClause = '';
    if (s.flags.hissa) {
      const fullItems = [], partialItems = [];
      targetItems.forEach(it => {
        const a = (s.areas || {})[`${it.vdc}_${it.ward}_${it.k}`];
        const pct = s.flags.modal_hissa ? (NepaliUtils.n2e(a?.percent || '१००') || 100) : 100;
        if (pct < 100) partialItems.push(it); else fullItems.push(it);
      });

      if (fullItems.length && partialItems.length) {
        const fStr = formatKittaGroups(fullItems, true, (v, w, k) => formatTippaniKittaInline(v, w, k, true));
        const pStr = formatKittaGroups(partialItems, true, (v, w, k) => formatTippaniKittaInline(v, w, k, true));
        namsariTargetClause = `${fStr} पुरै र ${pStr} को मृतक ज.ध.को हकहिस्सा मात्र`;
      } else {
        const allStr = formatKittaGroups(targetItems, true, (v, w, k) => formatTippaniKittaInline(v, w, k, true)) || '.......';
        namsariTargetClause = `${allStr} को मृतक ज.ध.को हकहिस्सा मात्र`;
      }
    } else {
      namsariTargetClause = formatKittaGroups(targetItems, true, (v, w, k) => formatTippaniKittaInline(v, w, k, true)) || '.......';
    }

    let guthiText = '';
    if (s.flags.guthi) {
      if (s.guthis?.length) {
        const allKittasList = allLandItems.map(x => x.k);
        const selectedGuthiKittas = new Set(s.guthis.flatMap(g => g.kittas || []));
        const allCovered = allKittasList.length > 0 && allKittasList.every(k => selectedGuthiKittas.has(k));
        const distinctNames = Array.from(new Set(s.guthis.map(g => (g.name || '').trim())));

        if (allCovered && distinctNames.length === 1) {
          const onlyName = distinctNames[0];
          guthiText = onlyName ? ` ${onlyName} यथावत राखी ` : ' गुठी यथावत कायम राखी ';
        } else {
          const gParts = s.guthis.map(g => {
            const kl = NepaliUtils.nepJoin(g.kittas || []);
            const gName = (g.name || '').trim();
            return `कि.नं. ${kl} मा ${gName ? gName : 'गुठी'}`;
          });
          guthiText = ' ' + gParts.join(', ') + ' यथावत राखी ';
        }
      } else {
        guthiText = ' गुठी यथावत कायम राखी ';
      }
    }

    let mohiText = '';
    if (s.flags.mohi && s.mohis?.length) {
      mohiText = ' ' + NepaliUtils.nepJoin(s.mohis.map(m => {
        const kl = NepaliUtils.nepJoin((m.kittas || []).map(k => NepaliUtils.toNepNum(k)));
        return m.name.trim() === '' ? `कि.नं. ${kl} मा मोही यथावत कायम राखी` : `कि.नं. ${kl} मा मोही ${m.name} कायमै राखी`;
      })) + ' ';
    }

let vargText = '';
    if (s.flags.vargikaran) {
      const vSrc = (s.extra.varg_source || '').trim();
      const vSrcPrefix = vSrc ? `${vSrc} ` : '';
      if (isTableMode) {
        vargText = ` र ${vSrcPrefix}श्रेस्ता पुर्जामा माथि तालिकाबमोजिम बर्गीकरण जनाउन`;
      } else if (s.extra.varg_kittas?.length) {
        const cm = {};
        s.extra.varg_kittas.forEach(kn => {
          let cat = '.......';
          for (const k in s.areas) { if (k.endsWith('_' + kn)) { cat = s.areas[k].cat || '.......'; break; } }
          if (!cm[cat]) cm[cat] = [];
          cm[cat].push(NepaliUtils.toNepNum(kn));
        });
        vargText = ` र ${vSrcPrefix}श्रेस्ता पुर्जामा ${NepaliUtils.nepJoin(Object.keys(cm).map(c => `कि.नं. ${NepaliUtils.nepJoin(cm[c])} लाई ${c} क्षेत्र`))} जनाउन`;
      }
    }
    const extraDec = s.extra.extra_decision?.trim() ? ` साथै ${s.extra.extra_decision.trim()}` : '';
    const autoNirnayaHtml = `मुलुकी देवानी संहिता ऐन, २०७४ को दफा २३९(१) बमोजिमको हकदार ${activeNamesOnly}को नाममा ${namsariTargetClause}${guthiText}${mohiText} मालपोत ऐन, २०३४ को दफा ८(१) बमोजिम नामसारी हुन${vargText}${extraDec} आवश्यक निर्णयार्थ पेश ।`;

    return { fin, appTable, mrtkTable, hrTableHtml, autoNivedakHtml, autoMothHtml, autoMulyankanHtml, autoNirnayaHtml };
  }

  function renderPanel(s, off) {
    s.docOverrides = s.docOverrides || {};
    s.docOverrides.tippani = s.docOverrides.tippani || { nivedak: null, moth: null, mulyankan: null, nirnaya: null };
    const ov = s.docOverrides.tippani;
    const parts = buildTippaniparts(s, off);

    const panel = document.getElementById('tabEditorPanel');
    panel.innerHTML = `
      <div class="input-group" style="background:#eff6ff; border-color:#93c5fd;">
        <div style="display:flex; justify-content:space-between; align-items:center;">
          <b>९. टिप्पणी सम्पादन (४ खण्ड)</b>
          <button type="button" onclick="DataEntryModal.open('anya')" class="btn btn-blue" style="width:auto; margin:0; padding:4px 10px;">📝 पूरा डाटा Popup</button>
        </div>
        <div class="row-2" style="margin-top:6px;">
          <div><label>मि.नं.:</label><input type="text" id="tp_mn" class="input-box" value="${s.meta.misil_no || ''}" placeholder="प्रिन्टमा आउने"></div>
          <div><label>मि. मिति:</label><input type="text" id="tp_md" class="input-box bs-date-input" maxlength="10" value="${s.meta.misil_date || ''}" placeholder="प्रिन्टमा आउने"></div>
        </div>
        <div id="tp_fin_summary" style="font-size:12.5px; color:#1e40af; background:#fff; padding:5px 8px; border-radius:4px; border:1px solid #bfdbfe;"></div>
      </div>

      <div class="input-group">
        <div style="display:flex; justify-content:space-between; align-items:center;">
          <label>१. निवेदक / माग दावी पार्ट:</label>
          <span class="tp-reset" data-k="nivedak" style="font-size:11.5px; color:#2563eb; cursor:pointer;">🔄 अटो</span>
        </div>
        <textarea id="tp_sec_nivedak" class="input-box" style="height:82px; font-size:13.5px !important;">${ov.nivedak !== null ? ov.nivedak : stripTags(parts.autoNivedakHtml)}</textarea>

        <div style="display:flex; justify-content:space-between; align-items:center;">
          <label>२. मोठ / रोक्का पार्ट:</label>
          <span class="tp-reset" data-k="moth" style="font-size:11.5px; color:#2563eb; cursor:pointer;">🔄 अटो</span>
        </div>
        <textarea id="tp_sec_moth" class="input-box" style="height:64px; font-size:13.5px !important;">${ov.moth !== null ? ov.moth : stripTags(parts.autoMothHtml)}</textarea>

        <div style="display:flex; justify-content:space-between; align-items:center;">
          <label>३. न्युनत्तम मुल्याङ्कन / राजस्व पार्ट:</label>
          <span class="tp-reset" data-k="mulyankan" style="font-size:11.5px; color:#2563eb; cursor:pointer;">🔄 अटो</span>
        </div>
        <textarea id="tp_sec_mulyankan" class="input-box" style="height:90px; font-size:13.5px !important;">${ov.mulyankan !== null ? ov.mulyankan : stripTags(parts.autoMulyankanHtml)}</textarea>

        <div style="display:flex; justify-content:space-between; align-items:center;">
          <label>४. निर्णय पार्ट:</label>
          <span class="tp-reset" data-k="nirnaya" style="font-size:11.5px; color:#2563eb; cursor:pointer;">🔄 अटो</span>
        </div>
        <textarea id="tp_sec_nirnaya" class="input-box" style="height:78px; font-size:13.5px !important;">${ov.nirnaya !== null ? ov.nirnaya : stripTags(parts.autoNirnayaHtml)}</textarea>
      </div>`;

    panel.querySelector('#tp_mn').oninput = e => { s.meta.misil_no = e.target.value; s.meta.misil_generated = !!e.target.value.trim(); CaseStore.notifyChange(); };
    panel.querySelector('#tp_md').oninput = e => { s.meta.misil_date = e.target.value; CaseStore.notifyChange(); };

    ['nivedak', 'moth', 'mulyankan', 'nirnaya'].forEach(k => {
      panel.querySelector('#tp_sec_' + k).oninput = e => {
        s.docOverrides.tippani[k] = e.target.value;
        CaseStore.notifyChange();
      };
    });

    panel.querySelectorAll('.tp-reset').forEach(btn => {
      btn.onclick = () => {
        const k = btn.dataset.k;
        s.docOverrides.tippani[k] = null;
        const fresh = buildTippaniparts(s, off);
        const map = { nivedak: fresh.autoNivedakHtml, moth: fresh.autoMothHtml, mulyankan: fresh.autoMulyankanHtml, nirnaya: fresh.autoNirnayaHtml };
        panel.querySelector('#tp_sec_' + k).value = stripTags(map[k]);
        CaseStore.notifyChange();
      };
    });
  }

  function renderPreview(s, off) {
    s.docOverrides = s.docOverrides || {};
    const ov = s.docOverrides.tippani || {};
    const parts = buildTippaniparts(s, off);
    const fin = parts.fin;

    const finEl = document.getElementById('tp_fin_summary');
    if (finEl) {
      if (fin.perDeceased?.length > 1) {
        finEl.innerHTML = fin.perDeceased.map(d => `<b>${d.name}:</b> थैली ${NepaliUtils.toNepNum(d.thaili)} → सेवा ${NepaliUtils.toNepNum(d.sewa)}, विलम्ब ${NepaliUtils.toNepNum(d.lateFee)}`).join('<br>') +
          `<br><b>कुल सेवा: रू. ${NepaliUtils.toNepNum(fin.totalMultiSewa)} | कुल विलम्ब: रू. ${NepaliUtils.toNepNum(fin.totalMultiLate)}</b>`;
      } else {
        finEl.innerHTML = `कायम थैली: <b>रू. ${NepaliUtils.toNepNum(fin.finalThaili)}</b> | सेवा: <b>रू. ${s.extra.fee_s || '०'}</b> | लाभकर: <b>रू. ${NepaliUtils.toNepNum(fin.labhakarAmount)}</b>`;
      }
    }

    const nivBody = (ov.nivedak !== null && ov.nivedak !== undefined) ? escHtml(ov.nivedak) : parts.autoNivedakHtml;
    const mothBody = (ov.moth !== null && ov.moth !== undefined) ? escHtml(ov.moth) : parts.autoMothHtml;
    const mulBody = (ov.mulyankan !== null && ov.mulyankan !== undefined) ? escHtml(ov.mulyankan) : parts.autoMulyankanHtml;
    const nirBody = (ov.nirnaya !== null && ov.nirnaya !== undefined) ? escHtml(ov.nirnaya) : parts.autoNirnayaHtml;

    document.getElementById('preview').innerHTML = `
      <div id="docLetterhead"></div>
      <div style="text-align:center; font-weight:bold; font-size:16pt; text-decoration:underline; margin:5px 0;">टिप्पणी र आदेश</div>
      <table style="width:100%; font-weight:bold; font-size:13pt; border:none;">
        <tr><td>मि.नं.: ${s.meta.misil_no || ''}</td><td style="text-align:right;">मिति: ${s.meta.misil_date || ''}</td></tr>
      </table>
      <table style="width:100%; border:none; border-collapse:collapse; margin-bottom:10px;">
        <tr>
          <td style="width:65%; vertical-align:top; padding-right:10px;">${parts.appTable}</td>
          <td style="width:35%; vertical-align:top;">${parts.mrtkTable}</td>
        </tr>
      </table>
<p style="text-indent:10px; margin:2px;">श्रीमान्,</p>
      <p style="text-indent:50px; margin:2px;">${nivBody}</p>
      ${mothBody ? `<p style="text-indent:50px; margin:2px;">${mothBody}</p>` : ''}
      ${parts.hrTableHtml}
      <p style="text-indent:50px; margin:2px;">${mulBody} ${nirBody}</p>`;  }

  global.NamsariTabRenderers.tippani = { renderPanel, renderPreview };
})(window);
// File: rajaswo/js/pragati_21_ui.js
(function (global) {
  let uiState = { initialized: false, year: 2083, month: 7, aaba: '8384', curRep: null, previewAll: false, showPrashasan: false };

  const MUDDA_LABELS = [
    { k: 'chhut', lbl: 'छुट जग्गा दर्ता' },
    { k: 'namsari', lbl: 'नामसारी' },
    { k: 'sansodhan', lbl: 'शंसोधन' },
    { k: 'dakha', lbl: 'दा.खा.' },
    { k: 'haksafi', lbl: 'हकसाफी' }
  ];
  const S14_LABELS = [
    ['kayam','मोही कायम'],['namsari','मोही नामसारी'],['bedakhali','मोही बेदखली'],['sansodhan','संशोधन'],
    ['teromero','तेरोमेरो'],['praman','मोही प्रमाण पत्र पाउँ'],['nishkasan','मोही निश्कासन'],['bigo','विगो भराई पाउँ'],
    ['hadbandi','मोही हदबन्दी छानविन'],['anya','अन्य']
  ];
  const S15_LABELS = [
    ['bandfad','वाँडफाड / छोडपत्र'],['bhageko','जग्गा छोडेर भागेको/वेपत्ता'],['ekasangol','एका संगोल परिवार भित्र'],['hakdar','हकदार नभई'],
    ['milapatra','मिलापत्र'],['faisala','अदालतको फैसला'],['chhabbiska','२६ क अनुसार दा.खा'],['nishkasan','निश्कासन भएको'],
    ['jotna','जग्गा जोत्न छाडेको'],['anya','अन्य']
  ];
  const S10_LABELS = [
    ['likhat','लिखत पारित'],['namsari','नामसारी'],['sansodhan','संशोधन'],['halsabik','हाल साविक'],
    ['rokka','रोक्का'],['fukuwa','फुकुवा'],['apartment','अपार्टमेन्टको लिखत पारित'],['jaggadarta','जग्गा दर्ता'],
    ['dakhil','दाखिल खारेज'],['mohikayam','मोही हक कायम'],['mohinamsari','मोहीयानी हक नामसारी'],['mohikatta','मोही लगत कट्टा'],
    ['bandfad','जग्गा बाँडफाँड'],['pratilipi','प्रतिलिपि प्रक्रिया'],['guthilikhat','गुठी अधीनस्थ जग्गाको लिखत पारित'],['guthinamsari','गुठी अधीनस्थ जग्गाको नामसारी'],
    ['guthidakhil','गुठी अधीनस्थ जग्गाको दाखिल खारेज'],['guthisampada','गुठी जग्गा तथा सम्पदा'],['gairghar','गैर घर/जग्गा सम्बन्धी लिखत पारित'],['srestaeki','स्रेस्ता एकीकरण'],
    ['aayojana','आयोजना फिर्ताको लिखत']
  ];
  const CHHUT_LABELS = [
    ['mahila','महिला'],['dalit','दलित तथा जनजाती'],['sahid','सहिद परिवार'],['apanga','अपाङ्ग'],['anya','अन्य']
  ];

  function injectPrintStyles() {
    if (document.getElementById('pragati21PrintStyle')) return;
    const st = document.createElement('style');
    st.id = 'pragati21PrintStyle';
    st.textContent = `
      .p21-block { background:#fff; border:1px solid #cbd5e1; border-radius:8px; padding:12px; margin-bottom:14px; }
      .p21-block h4 { margin:0 0 8px 0; color:#1e3a8a; font-size:15px; border-bottom:1px solid #e2e8f0; padding-bottom:4px; }
      .p21-in { width:100%; border:1px solid #94a3b8; border-radius:4px; padding:3px 5px; font-size:13.5px; font-family:'Mukta',sans-serif; text-align:center; }
      .p21-num { text-align:right; }
      .p21-all-sheet { margin-bottom:14px; page-break-inside:avoid; overflow-x:auto; }
      .p21-all-sheet h4 { margin:0 0 4px 0; font-size:11pt; color:#000; }
      .p21-continuous-wrap [contenteditable="true"]:hover { background:#fefce8; outline:1px dashed #eab308; }
      @media print {
        body.printing-p21 .p21-editor-only { display:none !important; }
        body.printing-p21 .p21-continuous-wrap { display:block !important; border:none !important; box-shadow:none !important; padding:0 !important; }
        body.printing-p21 .doc-table th, body.printing-p21 .doc-table td { font-size:8.5pt !important; padding:2px 3px !important; }
      }
    `;
    document.head.appendChild(st);
  }

  function initDefaults() {
    if (uiState.initialized) return;
    const t = NepaliDateTool.getTodayBS();
    if (t) {
      let y = t.year, m = t.month;
      if (t.day <= 7) { if (m === 1) { m = 12; y -= 1; } else m -= 1; }
      uiState.year = y; uiState.month = m;
      uiState.aaba = NepaliUtils.computeAaba(`${y}।${String(m).padStart(2,'0')}।15`) || '8384';
    }
    uiState.initialized = true;
  }

  function loadCurrentReport(autoPull = true, forceSync = false) {
    const offCode = (typeof RajaswoBridge !== 'undefined') ? RajaswoBridge.getOfficeCode() : 'चौतारा_सिन्धुपाल्चोक';
    let rep = PragatiStore.getOrBuildReport(offCode, uiState.aaba, uiState.year, uiState.month);
    if (autoPull) rep = PragatiStore.autoSyncFromPortals(rep, forceSync);
    uiState.curRep = rep;
    return rep;
  }

  const N = v => NepaliUtils.toNepNum(v ?? 0);
  const E = v => NepaliUtils.n2e(v);

  function getOfficeLabel() {
    const gs = JSON.parse(localStorage.getItem('global_office_settings') || 'null') || { office: 'भूमि प्रशासन कार्यालय', addr: 'सिन्धुपाल्चोक' };
    return {
      office: gs.office || 'भूमि प्रशासन कार्यालय',
      addr: gs.addr || 'सिन्धुपाल्चोक',
      full: gs.addr ? `${gs.office}, ${gs.addr}` : gs.office
    };
  }

  function buildContinuousAllHtml(rep) {
    const gs = getOfficeLabel();
    const mName = PragatiStore.NEP_MONTHS[rep.month - 1] || '';
    const fMonths = PragatiStore.FISCAL_MONTHS.map(m => PragatiStore.NEP_MONTHS[m - 1]);

    const s4oTot = E(rep.s4.ownerPrev) + E(rep.s4.ownerAdd), s4oNet = s4oTot - E(rep.s4.ownerDel);
    const s4kTot = E(rep.s4.kittaPrev) + E(rep.s4.kittaAdd), s4kNet = s4kTot - E(rep.s4.kittaDel);
    const s5Tot = E(rep.s5.asarEnd) + E(rep.s5.curBind) + E(rep.s5.remBind);
    const s6Tot = E(rep.s6.reg)+E(rep.s6.form)+E(rep.s6.nyayik)+E(rep.s6.rokka)+E(rep.s6.sewa)+E(rep.s6.vividh)+E(rep.s6.labh)+E(rep.s6.anya);
    const s9Tot = (rep.s9.months || []).reduce((a,b)=>a+E(b),0);
    const s10Tot = S10_LABELS.reduce((a,[k])=>a+E(rep.s10[k]),0);
    const s12Tot = (rep.s12.months || []).reduce((a,b)=>a+E(b),0);
    const s16cT = E(rep.s16.chhPrev)+E(rep.s16.chhCur), s16jT = E(rep.s16.jafPrev)+E(rep.s16.jafCur);
    const s16All = s16cT + s16jT, s16bT = E(rep.s16.bikriPrev)+E(rep.s16.bikriCur), s16Rem = s16All - s16bT;
    const s17Tot = E(rep.s17.rajaswo)+E(rep.s17.niyamit)+E(rep.s17.praman)+E(rep.s17.asul)+E(rep.s17.peshki);

    const buildChhutTable = (num, title, obj) => {
      let gT=0, sT=0;
      const h1 = CHHUT_LABELS.map(([,l])=>`<th colspan="3">${l}</th>`).join('');
      const h2 = CHHUT_LABELS.map(()=>`<th>ग्रामिण</th><th>शहरी</th><th>कूल</th>`).join('');
      const cells = CHHUT_LABELS.map(([k])=>{
        const g=E(obj[k]?.g), sh=E(obj[k]?.s); gT+=g; sT+=sh;
        return `<td>${N(g)}</td><td>${N(sh)}</td><td><b>${N(g+sh)}</b></td>`;
      }).join('');
      return `<div class="p21-all-sheet"><h4>${num}. ${N(rep.year)} ${mName} महिनाको ${title}</h4><table class="doc-table">
        <tr><th rowspan="2">कार्यालयको नाम</th>${h1}<th colspan="3">कुल जम्मा</th><th rowspan="2">कैफियत</th></tr>
        <tr>${h2}<th>ग्रामिण</th><th>शहरी</th><th>कूल</th></tr>
        <tr><td>${gs.full}</td>${cells}<td>${N(gT)}</td><td>${N(sT)}</td><td><b>${N(gT+sT)}</b></td><td>${obj.rem||''}</td></tr>
      </table></div>`;
    };

    const buildMohiTable = (num, title, obj, labels) => {
      let pT=0, dT=0;
      const h1 = labels.map(([,l])=>`<th colspan="3">${l}</th>`).join('');
      const h2 = labels.map(()=>`<th>गत</th><th>फछ्र्यौट</th><th>बाँकी</th>`).join('');
      const cells = labels.map(([k])=>{
        const p=E(obj[k]?.prev), d=E(obj[k]?.disp); pT+=p; dT+=d;
        return `<td>${N(p)}</td><td>${N(d)}</td><td><b>${N(p-d)}</b></td>`;
      }).join('');
      return `<div class="p21-all-sheet"><h4>${num}. ${title}</h4><table class="doc-table">
        <tr><th rowspan="2">कार्यालयको नाम</th>${h1}<th colspan="3">कूल</th><th rowspan="2">कैफियत</th></tr>
        <tr>${h2}<th>गत</th><th>फछ्र्यौट</th><th>बाँकी</th></tr>
        <tr><td>${gs.full}</td>${cells}<td>${N(pT)}</td><td>${N(dT)}</td><td><b>${N(pT-dT)}</b></td><td>${obj.rem||''}</td></tr>
      </table></div>`;
    };

    const s18Rows = rep.s18.filter(r => r.lessee || r.kittaNo || r.area);
    const s19Rows = rep.s19.filter(r => r.user || r.kittaNo || r.area);
    const s20Rows = rep.s20.filter(r => r.desc || r.area);

    return `
      <div class="p21-editor-only" style="background:#eff6ff; border:1px solid #93c5fd; padding:6px 10px; border-radius:6px; margin-bottom:10px; font-size:13px; color:#1e3a8a;">
        ✏️ <b>Continuous प्रिभ्यु तथा Direct Edit:</b> प्रिन्ट गर्नुअघि यहाँको जुनसुकै शब्द/शीर्षकमा क्लिक गरी सिधै सम्पादन गर्न पनि सक्नुहुन्छ। (स्थायी सेभका लागि एडिट फारम प्रयोग गर्नुहोस्।)
      </div>
      <div contenteditable="true" style="outline:none;">
        <div style="text-align:center; margin-bottom:10px;">
          <h3 style="margin:0;">${gs.office} : ${gs.addr}</h3>
          <div style="font-weight:bold; font-size:13pt;">${N(rep.year)} साल ${mName} महिनाको मासिक प्रगति विवरण (आ.व. ${N(rep.aaba)})</div>
        </div>

        <div class="p21-all-sheet"><h4>१. सरकारी तथा सार्वजनिक जग्गा सम्बन्धी विवरण</h4><table class="doc-table">
          <tr><th rowspan="2">कार्यालयको नाम</th><th colspan="4">सरकारी जग्गा</th><th colspan="4">सार्वजनिक जग्गा</th><th colspan="4">सरकारी निकायका नाउमा रहेको जग्गा</th><th colspan="4">लिजमा दिएको जग्गा</th><th rowspan="2">कैफियत</th></tr>
          <tr><th>कित्ता</th><th>बिगाहा</th><th>रोपनी</th><th>वर्ग मिटर</th><th>कित्ता</th><th>बिगाहा</th><th>रोपनी</th><th>वर्ग मिटर</th><th>कित्ता</th><th>बिगाहा</th><th>रोपनी</th><th>वर्ग मिटर</th><th>कित्ता</th><th>बिगाहा</th><th>रोपनी</th><th>वर्ग मिटर</th></tr>
          <tr><td>${gs.full}</td><td>${rep.s1.gov.k}</td><td>${rep.s1.gov.b}</td><td>${rep.s1.gov.r}</td><td>${rep.s1.gov.s}</td><td>${rep.s1.pub.k}</td><td>${rep.s1.pub.b}</td><td>${rep.s1.pub.r}</td><td>${rep.s1.pub.s}</td><td>${rep.s1.body.k}</td><td>${rep.s1.body.b}</td><td>${rep.s1.body.r}</td><td>${rep.s1.body.s}</td><td>${rep.s1.lease.k}</td><td>${rep.s1.lease.b}</td><td>${rep.s1.lease.r}</td><td>${rep.s1.lease.s}</td><td>${rep.s1.rem||''}</td></tr>
        </table></div>

        <div class="p21-all-sheet"><h4>२. निजी जग्गा सम्बन्धी विवरण</h4><table class="doc-table">
          <tr><th rowspan="2">कार्यालयको नाम</th><th colspan="4">खेत (क्षेत्रफल)</th><th colspan="4">पाखो (क्षेत्रफल)</th><th rowspan="2">पाचौं</th><th rowspan="2">अन्य</th><th rowspan="2">कैफियत</th></tr>
          <tr><th>अब्बल</th><th>दोयम</th><th>सीम</th><th>चाहार</th><th>अब्बल</th><th>दोयम</th><th>सीम</th><th>चाहार</th></tr>
          <tr><td>${gs.full}</td><td>${rep.s2.khet.a}</td><td>${rep.s2.khet.d}</td><td>${rep.s2.khet.s}</td><td>${rep.s2.khet.c}</td><td>${rep.s2.pakho.a}</td><td>${rep.s2.pakho.d}</td><td>${rep.s2.pakho.s}</td><td>${rep.s2.pakho.c}</td><td>${rep.s2.fifth}</td><td>${rep.s2.other}</td><td>${rep.s2.rem||''}</td></tr>
        </table></div>

        <div class="p21-all-sheet"><h4>३. गुठी जग्गा सम्बन्धी विवरण</h4><table class="doc-table">
          <tr><th rowspan="2">कार्यालयको नाम</th><th colspan="4">राजगुठी</th><th colspan="4">निजी गुठी</th><th colspan="2">अन्य गुठी</th><th rowspan="2">कैफियत</th></tr>
          <tr><th>कित्ता</th><th>रोपनी</th><th>विगाहा</th><th>वर्ग मिटर</th><th>कित्ता</th><th>रोपनी</th><th>विगाहा</th><th>वर्ग मिटर</th><th>कित्ता</th><th>रो/वि</th></tr>
          <tr><td>${gs.full}</td><td>${rep.s3.raj.k}</td><td>${rep.s3.raj.r}</td><td>${rep.s3.raj.b}</td><td>${rep.s3.raj.s}</td><td>${rep.s3.niji.k}</td><td>${rep.s3.niji.r}</td><td>${rep.s3.niji.b}</td><td>${rep.s3.niji.s}</td><td>${rep.s3.anya.k}</td><td>${rep.s3.anya.rb}</td><td>${rep.s3.rem||''}</td></tr>
        </table></div>

        <div class="p21-all-sheet"><h4>४. जग्गाधनी तथा कित्ता सम्बन्धी विवरण</h4><table class="doc-table">
          <tr><th rowspan="2">कार्यालयको नाम</th><th colspan="5">जग्गाधनी सङ्ख्या</th><th colspan="5">कित्ता संख्या</th><th rowspan="2">कैफियत</th></tr>
          <tr><th>गत</th><th>थप</th><th>जम्मा</th><th>खारेज</th><th>कुल जम्मा</th><th>गत</th><th>थप</th><th>जम्मा</th><th>खारेज</th><th>कुल जम्मा</th></tr>
          <tr><td>${gs.full}</td><td>${N(rep.s4.ownerPrev)}</td><td>${N(rep.s4.ownerAdd)}</td><td>${N(s4oTot)}</td><td>${N(rep.s4.ownerDel)}</td><td><b>${N(s4oNet)}</b></td><td>${N(rep.s4.kittaPrev)}</td><td>${N(rep.s4.kittaAdd)}</td><td>${N(s4kTot)}</td><td>${N(rep.s4.kittaDel)}</td><td><b>${N(s4kNet)}</b></td><td>${rep.s4.rem||''}</td></tr>
        </table></div>

        <div class="p21-all-sheet"><h4>५. मोठ ठेली सम्बन्धी विवरण</h4><table class="doc-table">
          <tr><th>कार्यालयको नाम</th><th>असार महिना सम्म</th><th>यस महिना (लुज ठेली वाइन्डिङङ्ग)</th><th>वाइन्डिङङ्ग गर्न बांकी</th><th>जम्मा</th><th>मर्मत गर्नुपर्ने</th><th>कैफियत</th></tr>
          <tr><td>${gs.full}</td><td>${N(rep.s5.asarEnd)}</td><td>${N(rep.s5.curBind)}</td><td>${N(rep.s5.remBind)}</td><td><b>${N(s5Tot)}</b></td><td>${N(rep.s5.repair)}</td><td>${rep.s5.rem||''}</td></tr>
        </table></div>

        <div class="p21-all-sheet"><h4>६. ${N(rep.year)} ${mName} महिनाको राजश्व असुलीको विवरण</h4><table class="doc-table">
          <tr><th>कार्यालयको नाम</th><th>रजिष्ट्रेशन दस्तुर</th><th>फारम र पूर्जा विक्री</th><th>न्यायिक दस्तुर, दण्ड, जरिवाना</th><th>रोक्का</th><th>सेवा शुल्क</th><th>विविध</th><th>पुँजीगत लाभकर</th><th>अन्य जम्मा</th><th>कूल जम्मा</th><th>कैफियत</th></tr>
          <tr><td>${gs.full}</td><td>${N(rep.s6.reg)}</td><td>${N(rep.s6.form)}</td><td>${N(rep.s6.nyayik)}</td><td>${N(rep.s6.rokka)}</td><td>${N(rep.s6.sewa)}</td><td>${N(rep.s6.vividh)}</td><td>${N(rep.s6.labh)}</td><td>${N(rep.s6.anya)}</td><td><b>${N(s6Tot)}</b></td><td>${rep.s6.rem||''}</td></tr>
        </table></div>

        ${buildChhutTable('७', 'रजिष्ट्रेशन दस्तुरमा छुट पाउनेको नाममा पारित लिखत संख्या सम्बन्धी विवरण', rep.s7)}
        ${buildChhutTable('८', 'रजिष्ट्रेशन दस्तुरमा छुट पाएको राजश्वको विवरण', rep.s8)}

        <div class="p21-all-sheet"><h4>९. पूँजिगत लाभकर बापत संकलित राजश्वको विवरण</h4><table class="doc-table">
          <tr><th>कार्यालयको नाम</th>${fMonths.map(m=>`<th>${m}</th>`).join('')}<th>कूल</th><th>कैफियत</th></tr>
          <tr><td>${gs.full}</td>${rep.s9.months.map(v=>`<td>${N(v)}</td>`).join('')}<td><b>${N(s9Tot)}</b></td><td>${rep.s9.rem||''}</td></tr>
        </table></div>

        <div class="p21-all-sheet"><h4>१०. ${N(rep.year)} ${mName} महिनाको कारोबार</h4><table class="doc-table">
          <tr><th>कार्यालयको नाम</th>${S10_LABELS.map(([,l])=>`<th>${l}</th>`).join('')}<th>कूल</th></tr>
          <tr><td>${gs.full}</td>${S10_LABELS.map(([k])=>`<td>${N(rep.s10[k])}</td>`).join('')}<td><b>${N(s10Tot)}</b></td></tr>
        </table></div>

        <div class="p21-all-sheet"><h4>११. ${N(rep.year)} ${mName} महिनाको मुद्दा शाखामा भएको कार्य सम्बन्धी विवरण</h4><table class="doc-table">
          <tr><th rowspan="2">कार्यालयको नाम</th>${MUDDA_LABELS.map(m=>`<th colspan="5">${m.lbl}</th>`).join('')}<th rowspan="2">कैफियत</th></tr>
          <tr>${MUDDA_LABELS.map(()=>`<th>गत</th><th>यस</th><th>कूल</th><th>फ.</th><th>बाँकी</th>`).join('')}</tr>
          <tr><td>${gs.full}</td>${MUDDA_LABELS.map(m=>{
            const d=rep.s11[m.k]||{}, c=E(d.prev)+E(d.cur), b=c-E(d.disp);
            return `<td>${N(d.prev)}</td><td>${N(d.cur)}</td><td>${N(c)}</td><td>${N(d.disp)}</td><td><b>${N(b)}</b></td>`;
          }).join('')}<td>${rep.s11.rem||''}</td></tr>
        </table></div>

        <div class="p21-all-sheet"><h4>१२. मासिक राजश्व असुली विवरण</h4><table class="doc-table">
          <tr><th>कार्यालयको नाम</th>${fMonths.map(m=>`<th>${m}</th>`).join('')}<th>कूल</th><th>कैफियत</th></tr>
          <tr><td>${gs.full}</td>${rep.s12.months.map(v=>`<td>${N(v)}</td>`).join('')}<td><b>${N(s12Tot)}</b></td><td>${rep.s12.rem||''}</td></tr>
        </table></div>

        <div class="p21-all-sheet"><h4>१३. ${N(rep.year)} ${mName} महिनाको रजिष्ट्रेशन दस्तुर, असुली तथा बाँडफाँड सम्बन्धी विवरण</h4><table class="doc-table">
          <tr><th>कार्यालयको नाम</th><th>रजिष्ट्रेशन दस्तुर</th><th>प्रदेशमा पठाइएको</th><th>स्थानीयमा पठाइएको</th><th>मालपोत कार्यालयमा प्राप्त</th><th>बाँडफाँड हुन बाँकी</th></tr>
          <tr><td>${gs.full}</td><td>${N(rep.s13.regFee)}</td><td>${N(rep.s13.province)}</td><td>${N(rep.s13.local)}</td><td>${N(rep.s13.malpot)}</td><td>${N(rep.s13.remaining)}</td></tr>
        </table></div>

        ${buildMohiTable('१४', 'मोही सम्बन्धी विवरण', rep.s14, S14_LABELS)}
        ${buildMohiTable('१५', 'मोही लगत कट्टा सम्बन्धी विवरण', rep.s15, S15_LABELS)}

        <div class="p21-all-sheet"><h4>१६. हदवन्दी छानविन सम्बन्धी विवरण</h4><table class="doc-table">
          <tr><th rowspan="2">कार्यालयको नाम</th><th colspan="3">छानविनबाट प्राप्त</th><th colspan="3">जफत भई आएको</th><th rowspan="2">जम्मा क्षेत्रफल</th><th colspan="3">बिक्री वितरण भएको</th><th rowspan="2">बिक्री वितरण गर्न बाँकी</th><th rowspan="2">कैफियत</th></tr>
          <tr><th>गत</th><th>थप</th><th>जम्मा</th><th>गत</th><th>थप</th><th>जम्मा</th><th>गत</th><th>थप</th><th>जम्मा</th></tr>
          <tr><td>${gs.full}</td><td>${N(rep.s16.chhPrev)}</td><td>${N(rep.s16.chhCur)}</td><td>${N(s16cT)}</td><td>${N(rep.s16.jafPrev)}</td><td>${N(rep.s16.jafCur)}</td><td>${N(s16jT)}</td><td><b>${N(s16All)}</b></td><td>${N(rep.s16.bikriPrev)}</td><td>${N(rep.s16.bikriCur)}</td><td>${N(s16bT)}</td><td><b>${N(s16Rem)}</b></td><td>${rep.s16.rem||''}</td></tr>
        </table></div>

        <div class="p21-all-sheet"><h4>१७. वेरुजु विवरण</h4><table class="doc-table">
          <tr><th>कार्यालयको नाम</th><th>राजश्व सम्बन्धि</th><th>नियमित गर्नुपर्ने</th><th>प्रमाण पेश गर्नुपर्ने</th><th>अन्य असुल उपर</th><th>पेश्की</th><th>जम्मा बेरुजु</th></tr>
          <tr><td>${gs.full}</td><td>${N(rep.s17.rajaswo)}</td><td>${N(rep.s17.niyamit)}</td><td>${N(rep.s17.praman)}</td><td>${N(rep.s17.asul)}</td><td>${N(rep.s17.peshki)}</td><td><b>${N(s17Tot)}</b></td></tr>
        </table></div>

        <div class="p21-all-sheet"><h4>१८. सरकारी जग्गा दर्ता उपयोग तथा लिजमा उपलब्ध गराउने कार्यविधि २०७९ अनुसार लिजमा दिइएको जग्गाको विवरण</h4><table class="doc-table">
          <tr><th rowspan="2">कार्यालयको नाम</th><th rowspan="2">लिजमा लिनेको नाम ठेगाना</th><th rowspan="2">लिजमा दिएको मिति</th><th rowspan="2">लिज अवधि</th><th rowspan="2">लिजको उद्देश्य</th><th colspan="5">जग्गाको विवरण</th></tr>
          <tr><th>जिल्ला</th><th>गा.वि.स./न.पा. वडा नं.</th><th>सिट नं.</th><th>कित्ता नं.</th><th>क्षे.फ.</th></tr>
          ${s18Rows.length ? s18Rows.map((r,i)=>`<tr><td>${i===0?gs.full:''}</td><td>${r.lessee}</td><td>${r.date}</td><td>${r.duration}</td><td>${r.purpose}</td><td>${r.dist}</td><td>${r.localWard}</td><td>${r.sheetNo}</td><td>${r.kittaNo}</td><td>${r.area}</td></tr>`).join('') : `<tr><td>${gs.full}</td><td colspan="9">विवरण छैन</td></tr>`}
        </table></div>

        <div class="p21-all-sheet"><h4>१९. सार्वजनिक प्रकृतिको जग्गा प्रयोग गर्न उपलब्ध गराउने सम्बन्धी मापदण्ड २०७७ अनुसार उपयोगमा दिइएको जग्गा विवरण</h4><table class="doc-table">
          <tr><th rowspan="2">कार्यालयको नाम</th><th rowspan="2">क्र.स.</th><th rowspan="2">लिनेको नाम ठेगाना</th><th rowspan="2">दिएको मिति</th><th rowspan="2">अवधि</th><th rowspan="2">उद्देश्य</th><th colspan="5">जग्गाको विवरण</th></tr>
          <tr><th>जिल्ला</th><th>गा.वि.स./न.पा. वडा नं.</th><th>सिट नं.</th><th>कित्ता नं.</th><th>क्षे.फ.</th></tr>
          ${s19Rows.length ? s19Rows.map((r,i)=>`<tr><td>${i===0?gs.full:''}</td><td>${N(i+1)}</td><td>${r.user}</td><td>${r.date}</td><td>${r.duration}</td><td>${r.purpose}</td><td>${r.dist}</td><td>${r.localWard}</td><td>${r.sheetNo}</td><td>${r.kittaNo}</td><td>${r.area}</td></tr>`).join('') : `<tr><td>${gs.full}</td><td>१</td><td colspan="9">विवरण छैन</td></tr>`}
        </table></div>

        <div class="p21-all-sheet"><h4>२०. व्यक्तिको नाममा दर्ता भएको सार्वजनिक/सरकारी जग्गा नेपाल सरकारको नाममा फिर्ता आएको विवरण</h4><table class="doc-table">
          <tr><th>कार्यालयको नाम</th><th>क्र.स.</th><th>विवरण</th><th>जग्गाको क्षेत्रफल</th><th>कैफियत</th></tr>
          ${s20Rows.length ? s20Rows.map((r,i)=>`<tr><td>${i===0?gs.full:''}</td><td>${N(i+1)}</td><td>${r.desc}</td><td>${r.area}</td><td>${r.rem}</td></tr>`).join('') : `<tr><td>${gs.full}</td><td>१</td><td colspan="3">विवरण छैन</td></tr>`}
        </table></div>

        <div class="p21-all-sheet"><h4>२१. जिन्सी निरिक्षण प्रतिवेदन</h4><table class="doc-table">
          <tr><th>कार्यालयको नाम</th><th>निरिक्षण भएको/नभएको</th><th>भएको मिति</th></tr>
          <tr><td>${gs.full}</td><td>${rep.s21.inspected}</td><td>${rep.s21.date}</td></tr>
        </table></div>
      </div>
    `;
  }

  // आधिकारिक Sheet1..Sheet21 संरचना, Header, Merge र Formula अनुसार Export
  function export21SheetExcel(rep) {
    if (typeof XLSX === 'undefined') return alert('XLSX library लोड भएको छैन ।');
    const gs = getOfficeLabel();
    const mName = PragatiStore.NEP_MONTHS[rep.month - 1] || '';
    const hdr = [`${gs.office} : ${gs.addr}`];
    const sub = [`${rep.year} साल ${mName} महिनाको मासिक प्रगति विवरण`];
    const wb = XLSX.utils.book_new();
    const addSh = (name, aoa, merges = []) => {
      const ws = XLSX.utils.aoa_to_sheet(aoa);
      if (merges.length) ws['!merges'] = merges;
      XLSX.utils.book_append_sheet(wb, ws, name);
    };
    const M = (r1,c1,r2,c2) => ({ s:{r:r1,c:c1}, e:{r:r2,c:c2} });

    // Sheet1 (Row 8 = idx 7)
    addSh('Sheet1', [[], hdr, sub, [],
      ['कार्यालयको नाम','1. सरकारी तथा सार्वजनिक जग्गा सम्बन्धी विवरण'],
      ['','सरकारी जग्गा','','','','सार्वजनिक जग्गा','','','','सरकारी निकायका नाउमा रहेको जग्गा','','','','लिजमा दिएको जग्गा','','','','कैफियत'],
      ['','कित्ता संख्या','बिगाहा','रोपनी','वर्ग मिटर','कित्ता संख्या','बिगाहा','रोपनी','वर्ग मिटर','कित्ता संख्या','बिगाहा','रोपनी','वर्ग मिटर','कित्ता संख्या','बिगाहा','रोपनी','वर्ग मिटर',''],
      [gs.full, rep.s1.gov.k, rep.s1.gov.b, rep.s1.gov.r, rep.s1.gov.s, rep.s1.pub.k, rep.s1.pub.b, rep.s1.pub.r, rep.s1.pub.s, rep.s1.body.k, rep.s1.body.b, rep.s1.body.r, rep.s1.body.s, rep.s1.lease.k, rep.s1.lease.b, rep.s1.lease.r, rep.s1.lease.s, rep.s1.rem]
    ], [M(1,0,1,17), M(2,0,2,17), M(4,0,6,0), M(4,1,4,17), M(5,1,5,4), M(5,5,5,8), M(5,9,5,12), M(5,13,5,16)]);

    // Sheet2 (Row 6 = idx 5)
    addSh('Sheet2', [[],[],['२. निजी जग्गा सम्बन्धी विवरण'],
      ['कार्यालयको नाम','खेत (क्षेत्रफल)','','','','पाखो (क्षेत्रफल)','','','','पाचौं','अन्य','कैफियत'],
      ['','अब्बल','दोयम','सीम','चाहार','अब्बल','दोयम','सीम','चाहार','','',''],
      [gs.full, rep.s2.khet.a, rep.s2.khet.d, rep.s2.khet.s, rep.s2.khet.c, rep.s2.pakho.a, rep.s2.pakho.d, rep.s2.pakho.s, rep.s2.pakho.c, rep.s2.fifth, rep.s2.other, rep.s2.rem]
    ], [M(2,0,2,11), M(3,0,4,0), M(3,1,3,4), M(3,5,3,8), M(3,9,4,9), M(3,10,4,10), M(3,11,4,11)]);

    // Sheet3 (Row 6 = idx 5)
    addSh('Sheet3', [[],[],['३. गुठी जग्गा सम्बन्धी विवरण'],
      ['कार्यालयको नाम','राजगुठी','','','','निजी गुठी','','','','अन्य गुठी','','कैफियत'],
      ['','कित्ता संख्या','क्षेत्रफल (रोपनी)','क्षेत्रफल (विगाहा)','क्षेत्रफल (वर्ग मिटर)','कित्ता संख्या','क्षेत्रफल (रोपनी)','क्षेत्रफल (विगाहा)','क्षेत्रफल (वर्ग मिटर)','कित्ता संख्या','क्षेत्रफल (रोपनी/विगाहा)',''],
      [gs.full, rep.s3.raj.k, rep.s3.raj.r, rep.s3.raj.b, rep.s3.raj.s, rep.s3.niji.k, rep.s3.niji.r, rep.s3.niji.b, rep.s3.niji.s, rep.s3.anya.k, rep.s3.anya.rb, rep.s3.rem]
    ], [M(2,0,2,11), M(3,0,4,0), M(3,1,3,4), M(3,5,3,8), M(3,9,3,10)]);

    // Sheet4 (Row 6 = idx 5)
    addSh('Sheet4', [[],[],['कार्यालयको नाम','४. जग्गाधनी तथा कित्ता सम्बन्धी विवरण'],
      ['','जग्गाधनी सङ्ख्या','','','','','कित्ता संख्या','','','','','कैफियत'],
      ['','गत महिनासम्मको','यस महिना थप','जम्मा','यस महिना खारेज','कुल जम्मा','गत महिनासम्मको','यस महिना थप','जम्मा','यस महिना खारेज','कुल जम्मा',''],
      [gs.full, E(rep.s4.ownerPrev), E(rep.s4.ownerAdd), { f:'B6+C6' }, E(rep.s4.ownerDel), { f:'D6-E6' }, E(rep.s4.kittaPrev), E(rep.s4.kittaAdd), { f:'G6+H6' }, E(rep.s4.kittaDel), { f:'I6-J6' }, rep.s4.rem]
    ], [M(2,0,4,0), M(2,1,2,11), M(3,1,3,5), M(3,6,3,10)]);

    // Sheet5 (Row 7 = idx 6)
    addSh('Sheet5', [[],[],['कार्यालयको नाम','५.मोठ ठेली सम्बन्धी विवरण (गत वर्षको मोठ वाइन्डिङङ्ग भएपछी अन्य महिनाको विवरण एउटै हुन्छ)'],
      ['','वाइन्डिङङ्ग भएको मोठ ठेली संख्या'],
      ['','असार महिना सम्म','यस महिना','वाइन्डिङङ्ग गर्न बांकी','जम्मा','मर्मत गर्नुपर्ने','कैफियत'],
      ['','','(लुज ठेली वाइन्डिङङ्ग)','','','',''],
      [gs.full, E(rep.s5.asarEnd), E(rep.s5.curBind), E(rep.s5.remBind), { f:'SUM(B7:D7)' }, E(rep.s5.repair), rep.s5.rem]
    ], [M(2,0,5,0), M(2,1,2,6), M(3,1,3,6), M(4,1,5,1), M(4,3,5,3), M(4,4,5,4), M(4,5,5,5), M(4,6,5,6)]);

    // Sheet6 (Row 6 = idx 5)
    addSh('Sheet6', [[],[],['कार्यालयको नाम',`६. ${rep.year} ${mName} महिनाको राजश्व असुलीको विवरण`],
      ['','रजिष्ट्रेशन दस्तुर (पुँजीगत लाभकर बाहेक)','फारम र पूर्जा विक्री','न्यायिक दस्तुर, दण्ड, जरिवाना','रोक्का','सेवा शुल्क, अन्य प्रशासनिक दस्तुर','विविध','पुँजीगत लाभकर','अन्य जम्मा','कूल जम्मा','कैफियत'],
      ['','','','','','','','','(उल्लेखित शिर्षक बाहेक प्राप्त सबै प्रकारका राजश्व)','',''],
      [gs.full, E(rep.s6.reg), E(rep.s6.form), E(rep.s6.nyayik), E(rep.s6.rokka), E(rep.s6.sewa), E(rep.s6.vividh), E(rep.s6.labh), E(rep.s6.anya), { f:'SUM(B6:I6)' }, rep.s6.rem]
    ], [M(2,0,4,0), M(2,1,2,10), M(3,1,4,1), M(3,2,4,2), M(3,3,4,3), M(3,4,4,4), M(3,5,4,5), M(3,6,4,6), M(3,7,4,7), M(3,9,4,9), M(3,10,4,10)]);

    // Sheet7 & Sheet8 (Row 6 = idx 5)
    const mkChhutAoa = (t, obj) => {
      const r1 = ['','महिला','','','दलित तथा जनजाती','','','सहिद परिवार','','','अपाङ्ग','','','अन्य','','','कुल जम्मा','','','कैफियत'];
      const r2 = ['']; const r3 = [gs.full];
      CHHUT_LABELS.forEach(([k]) => {
        r2.push('ग्रामिण','शहरी','कूल');
        const g = E(obj[k]?.g), s = E(obj[k]?.s);
        r3.push(g, s, g+s);
      });
      r2.push('ग्रामिण','शहरी','कूल','');
      const gSum = CHHUT_LABELS.reduce((a,[k])=>a+E(obj[k]?.g),0);
      const sSum = CHHUT_LABELS.reduce((a,[k])=>a+E(obj[k]?.s),0);
      r3.push(gSum, sSum, gSum+sSum, obj.rem);
      return [[],[],['कार्यालयको नाम', t], r1, r2, r3];
    };
    const chhutM = [M(2,0,4,0), M(2,1,2,19), M(3,1,3,3), M(3,4,3,6), M(3,7,3,9), M(3,10,3,12), M(3,13,3,15), M(3,16,3,18)];
    addSh('Sheet7', mkChhutAoa(`७. ${rep.year} ${mName} महिनाको रजिष्ट्रेशन दस्तुरमा छुट पाउनेको नाममा पारित लिखत संख्या सम्बन्धी विवरण`, rep.s7), chhutM);
    addSh('Sheet8', mkChhutAoa(`8. ${rep.year} ${mName} महिनाको रजिष्ट्रेशन दस्तुरमा छुट पाएको राजश्वको विवरण`, rep.s8), chhutM);

    // Sheet9 (Row 6 = idx 5)
    const fMs = ['श्रावण','भाद्र','आश्विन','कार्तिक','मंसिर','पौष','माघ','फाल्गुन','चैत','वैशाख','जेष्ठ','असार'];
    addSh('Sheet9', [[],[],['कार्यालयको नाम','9. पूँजिगत लाभकर बापत संकलित राजश्वको विवरण (सि.नं. 6 को पुँजिगत लाभकर बराबर यस खण्डको कुल जम्मा रकम हुन्छ)'],
      ['','महिना','','','','','','','','','','','','','कैफियत'],
      ['',...fMs,'कूल',''],
      [gs.full, ...rep.s9.months.map(E), { f:'SUM(B6:M6)' }, rep.s9.rem]
    ], [M(2,0,4,0), M(2,1,2,14), M(3,1,3,13)]);

    // Sheet10 (Row 4 = idx 3)
    addSh('Sheet10', [[],[`10. ${rep.year} ${mName} महिनाको कारोबार`],
      ['कार्यालयको नाम', ...S10_LABELS.map(([,l])=>l), 'कूल'],
      [gs.full, ...S10_LABELS.map(([k])=>E(rep.s10[k])), { f:'SUM(B4:V4)' }]
    ], [M(1,0,1,22)]);

    // Sheet11 (आधिकारिक 28-कोलम A..AB संरचना, Row 6 = idx 5)
    const s11r3 = ['कार्यालयको नाम','छुट जग्गा दर्ता','','','','','नामसारी','','','','','शंसोधन','','','','','दा.खा.','','','','','','हकसाफी','','','','','कैफियत'];
    const s11r4 = ['','परेको','','','फर्छ्यौट','बाँकी','परेको','','','फर्छ्यौट','बाँकी','परेको','','','फर्छ्यौट','बाँकी','परेको','','','फर्छ्यौट','बाँकी','परेको','','','','फर्छ्यौट','बाँकी',''];
    const s11r5 = ['','गत महिनो बाँकी','यस महिनो को','कूल','','','गत महिनो बाँकी','यस महिनो','कूल','','','गत महिनो बाँकी','यस महिनो को','कूल','','','गत महिनो बाँकी','यस महिनो','कूल','','','गत महिनो बाँकी','','यस महिनो','कूल','','',''];
    const d11 = k => rep.s11[k] || {};
    const s11r6 = [
      gs.full,
      E(d11('chhut').prev), E(d11('chhut').cur), {f:'SUM(B6:C6)'}, E(d11('chhut').disp), {f:'D6-E6'},
      E(d11('namsari').prev), E(d11('namsari').cur), {f:'SUM(G6:H6)'}, E(d11('namsari').disp), {f:'I6-J6'},
      E(d11('sansodhan').prev), E(d11('sansodhan').cur), {f:'L6+M6'}, E(d11('sansodhan').disp), {f:'N6-O6'},
      E(d11('dakha').prev), E(d11('dakha').cur), {f:'Q6+R6'}, E(d11('dakha').disp), {f:'S6-T6'},
      E(d11('haksafi').prev), '', E(d11('haksafi').cur), {f:'V6+X6'}, E(d11('haksafi').disp), {f:'Y6-Z6'},
      rep.s11.rem || ''
    ];
    addSh('Sheet11', [[],[`११. ${rep.year} ${mName} महिनाको मालपोत कार्यालयहरुको मुद्दा शाखामा भएको कार्य सम्बन्धी विवरण`], s11r3, s11r4, s11r5, s11r6], [
      M(1,0,1,27), M(2,0,4,0), M(2,1,2,5), M(2,6,2,10), M(2,11,2,15), M(2,16,2,21), M(2,22,2,26),
      M(3,1,3,3), M(3,4,4,4), M(3,5,4,5), M(3,6,3,8), M(3,9,4,9), M(3,10,4,10),
      M(3,11,3,13), M(3,14,4,14), M(3,15,4,15), M(3,16,3,18), M(3,19,4,19), M(3,20,4,20),
      M(3,21,3,24), M(3,25,4,25), M(3,26,4,26), M(4,21,4,22)
    ]);

    // Sheet12 (Row 6 = idx 5)
    addSh('Sheet12', [[],[],['१2. मासिक राजश्व असुली विवरण (रजिष्ट्रेशन दस्तुर, पुँजिगत लाभकर, सेवासुल्क समेत सबै राजश्वको एकिकृत विवरण)'],
      ['कार्यालयको नाम','महिना','','','','','','','','','','','','','कैफियत'],
      ['',...fMs,'कूल',''],
      [gs.full, ...rep.s12.months.map(E), { f:'SUM(B6:M6)' }, rep.s12.rem]
    ], [M(2,0,2,14), M(3,0,4,0), M(3,1,3,13), M(3,14,4,14)]);

    // Sheet13 (Row 4 = idx 3)
    addSh('Sheet13', [[],[`13. ${rep.year} ${mName} महिनाको रजिष्ट्रेशन दस्तुर, असुली तथा बाँडफाँड सम्बन्धी विवरण (पुँजिगत लाभकर बाहेकको राजश्व)`],
      ['कार्यालयको नाम','रजिष्ट्रेशन दस्तुर','प्रदेशमा पठाइएको','स्थानीयमा पठाइएको','मालपोत कार्यालयमा प्राप्त','वाँडफाँड हुन वाँकी'],
      [gs.full, E(rep.s13.regFee), E(rep.s13.province), E(rep.s13.local), E(rep.s13.malpot), E(rep.s13.remaining)]
    ], [M(1,0,1,5)]);

    // Sheet14 & Sheet15 (आधिकारिक Row 5 = idx 4)
    const mkMohiAoa = (t, obj, labels, includeOfficeInRow5 = true) => {
      const r1 = ['कार्यालयको नाम'];
      const r2 = [''];
      const r3 = [includeOfficeInRow5 ? gs.full : ''];
      const merges = [M(1,0,1,34), M(2,0,3,0)];
      let col = 1;
      let pT = 0, dT = 0;
      labels.forEach(([k, l]) => {
        r1.push(l, '', '');
        r2.push('गत महिना सम्मको', 'यस महिना को फछ्र्यौट', 'बाँकी');
        merges.push(M(2, col, 2, col + 2));
        col += 3;
        const p = E(obj[k]?.prev), d = E(obj[k]?.disp);
        pT += p; dT += d;
        r3.push(p, d, p - d);
      });
      r1.push('कूल', '', '', 'कैफियत');
      r2.push('गत महिना सम्मको', 'यस महिना को फछ्र्यौट', 'बाँकी', '');
      merges.push(M(2, col, 2, col + 2));
      r3.push(pT, dT, pT - dT, obj.rem || '');
      return { aoa: [[], [t], r1, r2, r3], merges };
    };
    const sh14 = mkMohiAoa('14 मोही सम्बन्धी विवरण', rep.s14, S14_LABELS, true);
    addSh('Sheet14', sh14.aoa, sh14.merges);
    const sh15 = mkMohiAoa('15. मोही लगत कट्टा सम्बन्धी विवरण', rep.s15, S15_LABELS, true);
    addSh('Sheet15', sh15.aoa, sh15.merges);

    // Sheet16 (Row 5 = idx 4)
    addSh('Sheet16', [[],['16.हदवन्दी छानविन सम्बन्धी विवरण'],
      ['कार्यालयको नाम','छानविनबाट प्राप्त क्षेत्रफल','','','जफत भई आएको क्षेत्रफल','','','प्राप्त तथा जफत जग्गाको जम्मा क्षेत्रफल','प्राप्त तथा जफत भएको मध्ये बाट बिक्री वितरण भएको क्षेत्रफल','','','बिक्री वितरण गर्न बाँकी क्षेत्रफल','कैफियत'],
      ['','गत महिना सम्मको','यस महिना को','जम्मा','गत महिना सम्मको','यस महिना को (वर्ग मि.)','जम्मा','','गत महिना सम्मको','यस महिना को','जम्मा','',''],
      [gs.full, E(rep.s16.chhPrev), E(rep.s16.chhCur), {f:'B5+C5'}, E(rep.s16.jafPrev), E(rep.s16.jafCur), {f:'E5+F5'}, {f:'D5+G5'}, E(rep.s16.bikriPrev), E(rep.s16.bikriCur), {f:'I5+J5'}, {f:'H5-K5'}, rep.s16.rem]
    ], [M(1,0,1,12), M(2,0,3,0), M(2,1,2,3), M(2,4,2,6), M(2,7,3,7), M(2,8,2,10), M(2,11,3,11), M(2,12,3,12)]);

    // Sheet17 (Row 4 = idx 3)
    addSh('Sheet17', [[],['17. वेरुजु विवरण'],
      ['कार्यालयको नाम','राजश्व सम्बन्धि','नियमित गर्नुपर्ने','प्रमाण पेश गर्नुपर्ने','अन्य असुल उपर','पेश्की','जम्मा बेरुजु'],
      [gs.full, E(rep.s17.rajaswo), E(rep.s17.niyamit), E(rep.s17.praman), E(rep.s17.asul), E(rep.s17.peshki), {f:'SUM(B4:F4)'}]
    ], [M(1,0,1,6)]);

    // Sheet18 (Row 5+ = idx 4+, बिना क्र.स.)
    const s18Rows = rep.s18.filter(r => r.lessee || r.kittaNo || r.area);
    addSh('Sheet18', [[],['18. सरकारी जग्गा दर्ता उपयोग तथा लिजमा उपलब्ध गराउने कार्यविधि 2079 अनुसार लिजमा दिइएको जग्गाको विवरण'],
      ['कार्यालयको नाम','लिजमा लिनेको नाम ठेगाना','लिजमा दिएको मिति','लिज अवधि','लिजको उद्देश्य','जग्गाको विवरण','','','',''],
      ['','','','','','जिल्ला','गा.वि.स./न.पा. वडा नं.','सिट नं.','कित्ता नं.','क्षे.फ.'],
      ...(s18Rows.length ? s18Rows : [{lessee:'',date:'',duration:'',purpose:'',dist:'',localWard:'',sheetNo:'',kittaNo:'',area:''}]).map((r,i)=>[i===0?gs.full:'',r.lessee,r.date,r.duration,r.purpose,r.dist,r.localWard,r.sheetNo,r.kittaNo,r.area])
    ], [M(1,0,1,9), M(2,0,3,0), M(2,1,3,1), M(2,2,3,2), M(2,3,3,3), M(2,4,3,4), M(2,5,2,9)]);

    // Sheet19 (Row 5+ = idx 4+, क्र.स. कोलम B मा)
    const s19Rows = rep.s19.filter(r => r.user || r.kittaNo || r.area);
    addSh('Sheet19', [[],['19. सार्वजनिक प्रकृतिको जग्गा प्रयोग गर्न उपलब्ध गराउने सम्बन्धी मापदण्ड 2077 अनुसार उपयोगमा दिइएको जग्गा विवरण'],
      ['कार्यालयको नाम','क्र.स.','लिनेको नाम ठेगाना','दिएको मिति','अवधि','उद्देश्य','जग्गाको विवरण','','','',''],
      ['','','','','','','जिल्ला','गा.वि.स./न.पा. वडा नं.','सिट नं.','कित्ता नं.','क्षे.फ.'],
      ...(s19Rows.length ? s19Rows : [{user:'',date:'',duration:'',purpose:'',dist:'',localWard:'',sheetNo:'',kittaNo:'',area:''}]).map((r,i)=>[i===0?gs.full:'',i+1,r.user,r.date,r.duration,r.purpose,r.dist,r.localWard,r.sheetNo,r.kittaNo,r.area])
    ], [M(1,0,1,10), M(2,0,3,0), M(2,1,3,1), M(2,2,3,2), M(2,3,3,3), M(2,4,3,4), M(2,5,3,5), M(2,6,2,10)]);

    // Sheet20 (Row 4+ = idx 3+, क्र.स. कोलम B मा)
    const s20Rows = rep.s20.filter(r => r.desc || r.area);
    addSh('Sheet20', [[],['20. व्यक्तिको नाममा दर्ता भएको सार्वजनिक/सरकारी जग्गा नेपाल सरकारको नाममा फिर्ता आएको विवरण'],
      ['कार्यालयको नाम','क्र.स.','विवरण','जग्गाको क्षेत्रफल','कैफियत'],
      ...(s20Rows.length ? s20Rows : [{desc:'',area:'',rem:''}]).map((r,i)=>[i===0?gs.full:'',i+1,r.desc,r.area,r.rem])
    ], [M(1,0,1,4)]);

    // Sheet21 (Row 4 = idx 3)
    addSh('Sheet21', [[],['21. जिन्सी निरिक्षण प्रतिवेदन'],
      ['कार्यालयको नाम','निरिक्षण भएको/नभएको','भएको मिति'],
      [gs.full, rep.s21.inspected, rep.s21.date]
    ], [M(1,0,1,2)]);

    XLSX.writeFile(wb, `मासिक_प्रगति_२१_सिट_${rep.year}_${mName}.xlsx`);
  }

  function printContinuousPDF() {
    uiState.previewAll = true;
    const host = document.getElementById('p21_continuous_host');
    if (host && uiState.curRep) {
      host.innerHTML = buildContinuousAllHtml(uiState.curRep);
      host.style.display = 'block';
    }
    document.body.classList.add('printing-p21');
    setTimeout(() => {
      window.print();
      setTimeout(() => document.body.classList.remove('printing-p21'), 300);
    }, 60);
  }

  function renderPrashasanPanel(rep) {
    if (!uiState.showPrashasan) return '';
    const gs = JSON.parse(localStorage.getItem('global_office_settings') || 'null') || { office: 'भूमि प्रशासन कार्यालय', addr: 'सिन्धुपाल्चोक' };
    return `
      <div class="p21-block p21-editor-only" style="background:#f8fafc; border:2px solid #0284c7;">
        <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:8px;">
          <h4 style="margin:0; border:none; color:#0369a1;">⚙️ प्रशासन फाँट सेटिङ, आधारभूत लगत तथा २१-सिट Import</h4>
          <button type="button" id="p21_close_prashasan" class="btn btn-dark" style="padding:3px 10px;">✖ बन्द गर्नुहोस्</button>
        </div>
        <div class="row-2" style="gap:10px; margin-bottom:10px;">
          <div><label>कार्यालयको नाम (शीर्षकमा आउने):</label><input type="text" id="pr_off_name" class="input-box" value="${gs.office || ''}"></div>
          <div><label>ठेगाना / जिल्ला:</label><input type="text" id="pr_off_addr" class="input-box" value="${gs.addr || ''}"></div>
        </div>
        <div style="display:flex; gap:8px; flex-wrap:wrap; align-items:center;">
          <button type="button" id="pr_save_off_btn" class="btn btn-green">💾 कार्यालय सेटिङ सेभ</button>
          <button type="button" id="pr_imp_base_btn" class="btn btn-dark">📥 विद्यमान २१-सिट Excel बाट Base/मासिक Import</button>
          <button type="button" id="pr_carry_prev_btn" class="btn btn-amber">⏮️ अघिल्लो महिनाबाट स्थिर डाटा / बाँकी तान्नुहोस्</button>
          <button type="button" id="pr_cloud_pull_btn" class="btn btn-blue">☁️ क्लाउडबाट ताजा डाटा तान्नुहोस्</button>
        </div>
        <div style="font-size:12.5px; color:#475569; margin-top:6px;">
          ℹ️ <b>नोट:</b> प्रशासन फाँटले अघिल्लो महिनाको <b>२१-सिट Excel Import</b> गरेपछि सोही आ.व. को अर्को महिनामा (भदौ–असार) स्थिर लगत र अघिल्लो बाँकी स्वतः Carry-Forward हुन्छ।
        </div>
      </div>
    `;
  }

  function render(cont) {
    injectPrintStyles();
    initDefaults();
    if (!uiState.curRep || uiState.curRep.year !== uiState.year || uiState.curRep.month !== uiState.month) {
      loadCurrentReport(true);
    }
    const rep = uiState.curRep;
    const curY = NepaliDateTool.getTodayBS()?.year || 2083;
    const mName = PragatiStore.NEP_MONTHS[uiState.month - 1] || '';

    const inp = (path, val, isNum = true) => `<input type="text" class="p21-in ${isNum ? 'p21-num' : ''}" data-p="${path}" value="${isNum ? N(val) : (val ?? '')}">`;

    cont.innerHTML = `
      <div class="panel p21-editor-only">
        <div class="flex-row" style="justify-content:space-between; margin:0;">
          <div class="flex-row" style="margin:0;">
            <div><label>साल:</label><select id="p21_y" class="input-box" style="width:auto;">${[curY-2,curY-1,curY,curY+1].map(y=>`<option value="${y}" ${uiState.year===y?'selected':''}>${N(y)}</option>`).join('')}</select></div>
            <div><label>महिना:</label><select id="p21_m" class="input-box" style="width:auto;">${PragatiStore.NEP_MONTHS.map((m,i)=>`<option value="${i+1}" ${uiState.month===(i+1)?'selected':''}>${m}</option>`).join('')}</select></div>
            <div style="padding-bottom:6px;">आ.व.: <b>${N(uiState.aaba)}</b></div>
          </div>
          <div style="display:flex; gap:6px; flex-wrap:wrap;">
            <button type="button" id="p21_sync_btn" class="btn btn-amber">🔄 राजस्व/नामसारीबाट तान्ने</button>
            <button type="button" id="p21_imp_btn" class="btn btn-dark">📥 २१-सिट Excel Import</button>
            <button type="button" id="p21_prashasan_btn" class="btn btn-dark">⚙️ प्रशासन फाँट सेटिङ / Import</button>
            <button type="button" id="p21_save_btn" class="btn btn-green">💾 सेभ</button>
            <button type="button" id="p21_tog_prev" class="btn btn-blue">${uiState.previewAll ? '✏️ एडिट फारम' : '👁️ Continuous प्रिभ्यु'}</button>
            <button type="button" id="p21_pdf_btn" class="btn btn-blue">🖨️ Continuous PDF / Print</button>
            <button type="button" id="p21_exp_btn" class="btn btn-green">📊 २१-सिट Excel Export</button>
          </div>
        </div>
      </div>

      ${renderPrashasanPanel(rep)}

      <div id="p21_continuous_host" class="panel p21-continuous-wrap" style="display:${uiState.previewAll ? 'block' : 'none'};">
        ${buildContinuousAllHtml(rep)}
      </div>

      <div class="p21-editor-only" style="display:${uiState.previewAll ? 'none' : 'block'};">
        <div class="p21-block">
          <h4>१. सरकारी तथा सार्वजनिक जग्गा, २. निजी जग्गा, ३. गुठी जग्गा</h4>
          <table class="doc-table">
            <tr><th>प्रकार</th><th>कित्ता</th><th>बिगाहा</th><th>रोपनी</th><th>वर्ग मिटर</th><th>कैफियत</th></tr>
            <tr><td>सरकारी</td><td>${inp('s1.gov.k',rep.s1.gov.k,false)}</td><td>${inp('s1.gov.b',rep.s1.gov.b,false)}</td><td>${inp('s1.gov.r',rep.s1.gov.r,false)}</td><td>${inp('s1.gov.s',rep.s1.gov.s,false)}</td><td rowspan="4">${inp('s1.rem',rep.s1.rem,false)}</td></tr>
            <tr><td>सार्वजनिक</td><td>${inp('s1.pub.k',rep.s1.pub.k,false)}</td><td>${inp('s1.pub.b',rep.s1.pub.b,false)}</td><td>${inp('s1.pub.r',rep.s1.pub.r,false)}</td><td>${inp('s1.pub.s',rep.s1.pub.s,false)}</td></tr>
            <tr><td>सरकारी निकाय</td><td>${inp('s1.body.k',rep.s1.body.k,false)}</td><td>${inp('s1.body.b',rep.s1.body.b,false)}</td><td>${inp('s1.body.r',rep.s1.body.r,false)}</td><td>${inp('s1.body.s',rep.s1.body.s,false)}</td></tr>
            <tr><td>लिज</td><td>${inp('s1.lease.k',rep.s1.lease.k,false)}</td><td>${inp('s1.lease.b',rep.s1.lease.b,false)}</td><td>${inp('s1.lease.r',rep.s1.lease.r,false)}</td><td>${inp('s1.lease.s',rep.s1.lease.s,false)}</td></tr>
          </table>
          <table class="doc-table">
            <tr><th>निजी जग्गा</th><th>अब्बल</th><th>दोयम</th><th>सीम</th><th>चाहार</th><th>पाचौं</th><th>अन्य</th><th>कैफियत</th></tr>
            <tr><td>खेत</td><td>${inp('s2.khet.a',rep.s2.khet.a,false)}</td><td>${inp('s2.khet.d',rep.s2.khet.d,false)}</td><td>${inp('s2.khet.s',rep.s2.khet.s,false)}</td><td>${inp('s2.khet.c',rep.s2.khet.c,false)}</td><td rowspan="2">${inp('s2.fifth',rep.s2.fifth,false)}</td><td rowspan="2">${inp('s2.other',rep.s2.other,false)}</td><td rowspan="2">${inp('s2.rem',rep.s2.rem,false)}</td></tr>
            <tr><td>पाखो</td><td>${inp('s2.pakho.a',rep.s2.pakho.a,false)}</td><td>${inp('s2.pakho.d',rep.s2.pakho.d,false)}</td><td>${inp('s2.pakho.s',rep.s2.pakho.s,false)}</td><td>${inp('s2.pakho.c',rep.s2.pakho.c,false)}</td></tr>
          </table>
          <table class="doc-table" style="margin-top:6px;">
            <tr><th>३. गुठी जग्गा</th><th>कित्ता</th><th>रोपनी</th><th>बिगाहा</th><th>वर्गमिटर</th><th>रो/बि</th><th>कैफियत</th></tr>
            <tr><td>राजगुठी</td><td>${inp('s3.raj.k',rep.s3.raj.k,false)}</td><td>${inp('s3.raj.r',rep.s3.raj.r,false)}</td><td>${inp('s3.raj.b',rep.s3.raj.b,false)}</td><td>${inp('s3.raj.s',rep.s3.raj.s,false)}</td><td>-</td><td rowspan="3">${inp('s3.rem',rep.s3.rem,false)}</td></tr>
            <tr><td>निजी गुठी</td><td>${inp('s3.niji.k',rep.s3.niji.k,false)}</td><td>${inp('s3.niji.r',rep.s3.niji.r,false)}</td><td>${inp('s3.niji.b',rep.s3.niji.b,false)}</td><td>${inp('s3.niji.s',rep.s3.niji.s,false)}</td><td>-</td></tr>
            <tr><td>अन्य गुठी</td><td>${inp('s3.anya.k',rep.s3.anya.k,false)}</td><td>-</td><td>-</td><td>-</td><td>${inp('s3.anya.rb',rep.s3.anya.rb,false)}</td></tr>
          </table>
        </div>

        <div class="p21-block">
          <h4>४. जग्गाधनी/कित्ता, ५. मोठ ठेली, ६. राजश्व असुली, ९. लाभकर, १२. मासिक राजश्व, १३. बाँडफाँड</h4>
          <div class="row-2">
            <table class="doc-table">
              <tr><th>विवरण (सिट ४)</th><th>गत</th><th>थप</th><th>खारेज</th><th>कैफियत</th></tr>
              <tr><td>जग्गाधनी</td><td>${inp('s4.ownerPrev',rep.s4.ownerPrev)}</td><td>${inp('s4.ownerAdd',rep.s4.ownerAdd)}</td><td>${inp('s4.ownerDel',rep.s4.ownerDel)}</td><td rowspan="2">${inp('s4.rem',rep.s4.rem,false)}</td></tr>
              <tr><td>कित्ता</td><td>${inp('s4.kittaPrev',rep.s4.kittaPrev)}</td><td>${inp('s4.kittaAdd',rep.s4.kittaAdd)}</td><td>${inp('s4.kittaDel',rep.s4.kittaDel)}</td></tr>
            </table>
            <table class="doc-table">
              <tr><th>मोठ ठेली (सिट ५)</th><th>असार मसान्त</th><th>यस महिना</th><th>वाइन्डिङ बाँकी</th><th>मर्मत</th><th>कैफियत</th></tr>
              <tr><td>संख्या</td><td>${inp('s5.asarEnd',rep.s5.asarEnd)}</td><td>${inp('s5.curBind',rep.s5.curBind)}</td><td>${inp('s5.remBind',rep.s5.remBind)}</td><td>${inp('s5.repair',rep.s5.repair)}</td><td>${inp('s5.rem',rep.s5.rem,false)}</td></tr>
            </table>
          </div>
          <table class="doc-table">
            <tr><th>सिट ६ राजश्व</th><th>रजिष्ट्रेशन</th><th>फारम/पुर्जा</th><th>न्यायिक</th><th>रोक्का</th><th>सेवा शुल्क</th><th>विविध</th><th>लाभकर</th><th>अन्य</th><th>कैफियत</th></tr>
            <tr><td>रकम (रू.)</td><td>${inp('s6.reg',rep.s6.reg)}</td><td>${inp('s6.form',rep.s6.form)}</td><td>${inp('s6.nyayik',rep.s6.nyayik)}</td><td>${inp('s6.rokka',rep.s6.rokka)}</td><td>${inp('s6.sewa',rep.s6.sewa)}</td><td>${inp('s6.vividh',rep.s6.vividh)}</td><td>${inp('s6.labh',rep.s6.labh)}</td><td>${inp('s6.anya',rep.s6.anya)}</td><td>${inp('s6.rem',rep.s6.rem,false)}</td></tr>
          </table>
          <table class="doc-table">
            <tr><th>सिट १३ बाँडफाँड</th><th>रजिष्ट्रेशन दस्तुर</th><th>प्रदेश</th><th>स्थानीय</th><th>मालपोत</th><th>बाँडफाँड बाँकी</th></tr>
            <tr><td>रकम (रू.)</td><td>${inp('s13.regFee',rep.s13.regFee)}</td><td>${inp('s13.province',rep.s13.province)}</td><td>${inp('s13.local',rep.s13.local)}</td><td>${inp('s13.malpot',rep.s13.malpot)}</td><td>${inp('s13.remaining',rep.s13.remaining)}</td></tr>
          </table>
          <table class="doc-table" style="margin-top:6px;">
            <tr><th>सिट ९ / सिट १२</th>${PragatiStore.FISCAL_MONTHS.map(m => `<th>${PragatiStore.NEP_MONTHS[m-1]}</th>`).join('')}<th>कैफियत</th></tr>
            <tr><td>९. लाभकर</td>${rep.s9.months.map((v,i)=>`<td>${inp('s9.months.'+i, v)}</td>`).join('')}<td>${inp('s9.rem', rep.s9.rem, false)}</td></tr>
            <tr><td>१२. मासिक राजस्व</td>${rep.s12.months.map((v,i)=>`<td>${inp('s12.months.'+i, v)}</td>`).join('')}<td>${inp('s12.rem', rep.s12.rem, false)}</td></tr>
          </table>
        </div>

        <div class="p21-block">
          <h4>७ र ८. रजिष्ट्रेशन दस्तुरमा छुट (संख्या र राजस्व)</h4>
          <table class="doc-table">
            <tr><th>वर्ग</th><th>सिट ७ (लिखत: ग्रा)</th><th>सिट ७ (शहरी)</th><th>सिट ८ (राजस्व: ग्रा)</th><th>सिट ८ (शहरी)</th></tr>
            ${CHHUT_LABELS.map(([k,l])=>`<tr><td>${l}</td><td>${inp(`s7.${k}.g`,rep.s7[k].g)}</td><td>${inp(`s7.${k}.s`,rep.s7[k].s)}</td><td>${inp(`s8.${k}.g`,rep.s8[k].g)}</td><td>${inp(`s8.${k}.s`,rep.s8[k].s)}</td></tr>`).join('')}
            <tr><td>कैफियत</td><td colspan="2">${inp('s7.rem',rep.s7.rem,false)}</td><td colspan="2">${inp('s8.rem',rep.s8.rem,false)}</td></tr>
          </table>
        </div>

        <div class="p21-block">
          <h4>१०. महिनाको कारोबार संख्या र ११. मुद्दा शाखा</h4>
          <div style="display:grid; grid-template-columns:repeat(auto-fit, minmax(135px, 1fr)); gap:6px; margin-bottom:10px;">
            ${S10_LABELS.map(([k,l])=>`<div><label>${l}:</label>${inp('s10.'+k, rep.s10[k])}</div>`).join('')}
          </div>
          <table class="doc-table">
            <tr><th>मुद्दा (सिट ११)</th><th>गत बाँकी</th><th>यस महिना परेको</th><th>फर्छ्यौट</th><th>कैफियत</th></tr>
            ${MUDDA_LABELS.map((m, idx)=>`<tr><td>${m.lbl}</td><td>${inp(`s11.${m.k}.prev`,rep.s11[m.k].prev)}</td><td>${inp(`s11.${m.k}.cur`,rep.s11[m.k].cur)}</td><td>${inp(`s11.${m.k}.disp`,rep.s11[m.k].disp)}</td>${idx===0?`<td rowspan="${MUDDA_LABELS.length}">${inp('s11.rem',rep.s11.rem,false)}</td>`:''}</tr>`).join('')}
          </table>
        </div>

        <div class="p21-block">
          <h4>१४ र १५. मोही, १६. हदबन्दी, १७. बेरुजु, १८–२०. लिज/उपयोग/फिर्ता, २१. जिन्सी</h4>
          <div class="row-2">
            <table class="doc-table">
              <tr><th>सिट १४ मोही</th><th>गत</th><th>फछ्र्यौट</th></tr>
              ${S14_LABELS.map(([k,l])=>`<tr><td>${l}</td><td>${inp(`s14.${k}.prev`,rep.s14[k].prev)}</td><td>${inp(`s14.${k}.disp`,rep.s14[k].disp)}</td></tr>`).join('')}
              <tr><td>कैफियत</td><td colspan="2">${inp('s14.rem',rep.s14.rem,false)}</td></tr>
            </table>
            <table class="doc-table">
              <tr><th>सिट १५ मोही कट्टा</th><th>गत</th><th>फछ्र्यौट</th></tr>
              ${S15_LABELS.map(([k,l])=>`<tr><td>${l}</td><td>${inp(`s15.${k}.prev`,rep.s15[k].prev)}</td><td>${inp(`s15.${k}.disp`,rep.s15[k].disp)}</td></tr>`).join('')}
              <tr><td>कैफियत</td><td colspan="2">${inp('s15.rem',rep.s15.rem,false)}</td></tr>
            </table>
          </div>

          <table class="doc-table" style="margin-top:6px;">
            <tr><th colspan="7">सिट १६. हदबन्दी छानविन सम्बन्धी विवरण</th></tr>
            <tr><th>छानविन (गत)</th><th>छानविन (थप)</th><th>जफत (गत)</th><th>जफत (थप)</th><th>बिक्री (गत)</th><th>बिक्री (थप)</th><th>कैफियत</th></tr>
            <tr><td>${inp('s16.chhPrev',rep.s16.chhPrev)}</td><td>${inp('s16.chhCur',rep.s16.chhCur)}</td><td>${inp('s16.jafPrev',rep.s16.jafPrev)}</td><td>${inp('s16.jafCur',rep.s16.jafCur)}</td><td>${inp('s16.bikriPrev',rep.s16.bikriPrev)}</td><td>${inp('s16.bikriCur',rep.s16.bikriCur)}</td><td>${inp('s16.rem',rep.s16.rem,false)}</td></tr>
          </table>

          <table class="doc-table" style="margin-top:6px;">
            <tr><th>सिट १७ बेरुजु</th><th>राजश्व</th><th>नियमित</th><th>प्रमाण पेश</th><th>असुल उपर</th><th>पेश्की</th><th>सिट २१ जिन्सी</th><th>मिति</th></tr>
            <tr><td>रकम</td><td>${inp('s17.rajaswo',rep.s17.rajaswo)}</td><td>${inp('s17.niyamit',rep.s17.niyamit)}</td><td>${inp('s17.praman',rep.s17.praman)}</td><td>${inp('s17.asul',rep.s17.asul)}</td><td>${inp('s17.peshki',rep.s17.peshki)}</td><td>${inp('s21.inspected',rep.s21.inspected,false)}</td><td>${inp('s21.date',rep.s21.date,false)}</td></tr>
          </table>

          <h4 style="margin-top:10px;">१८. सरकारी जग्गा लिज विवरण (२०७९) <button type="button" class="btn btn-blue p21-add-row" data-sec="s18" style="padding:2px 8px; font-size:12px;">➕ पङ्क्ति थप्नुहोस्</button></h4>
          <table class="doc-table">
            <tr><th>लिज लिने</th><th>निर्णय मिति</th><th>अवधि</th><th>प्रयोजन</th><th>जिल्ला</th><th>पालिका/वडा</th><th>सिट नं.</th><th>कित्ता</th><th>क्षेत्रफल</th><th>हटाउने</th></tr>
            ${rep.s18.map((r,i)=>`<tr><td>${inp(`s18.${i}.lessee`,r.lessee,false)}</td><td>${inp(`s18.${i}.date`,r.date,false)}</td><td>${inp(`s18.${i}.duration`,r.duration,false)}</td><td>${inp(`s18.${i}.purpose`,r.purpose,false)}</td><td>${inp(`s18.${i}.dist`,r.dist,false)}</td><td>${inp(`s18.${i}.localWard`,r.localWard,false)}</td><td>${inp(`s18.${i}.sheetNo`,r.sheetNo,false)}</td><td>${inp(`s18.${i}.kittaNo`,r.kittaNo,false)}</td><td>${inp(`s18.${i}.area`,r.area,false)}</td><td><button type="button" class="btn btn-red p21-del-row" data-sec="s18" data-idx="${i}" style="padding:2px 6px;">🗑️</button></td></tr>`).join('')}
          </table>

          <h4 style="margin-top:10px;">१९. सार्वजनिक जग्गा उपयोग विवरण (२०७७) <button type="button" class="btn btn-blue p21-add-row" data-sec="s19" style="padding:2px 8px; font-size:12px;">➕ पङ्क्ति थप्नुहोस्</button></h4>
          <table class="doc-table">
            <tr><th>उपयोग गर्ने</th><th>निर्णय मिति</th><th>अवधि</th><th>प्रयोजन</th><th>जिल्ला</th><th>पालिका/वडा</th><th>सिट नं.</th><th>कित्ता</th><th>क्षेत्रफल</th><th>हटाउने</th></tr>
            ${rep.s19.map((r,i)=>`<tr><td>${inp(`s19.${i}.user`,r.user,false)}</td><td>${inp(`s19.${i}.date`,r.date,false)}</td><td>${inp(`s19.${i}.duration`,r.duration,false)}</td><td>${inp(`s19.${i}.purpose`,r.purpose,false)}</td><td>${inp(`s19.${i}.dist`,r.dist,false)}</td><td>${inp(`s19.${i}.localWard`,r.localWard,false)}</td><td>${inp(`s19.${i}.sheetNo`,r.sheetNo,false)}</td><td>${inp(`s19.${i}.kittaNo`,r.kittaNo,false)}</td><td>${inp(`s19.${i}.area`,r.area,false)}</td><td><button type="button" class="btn btn-red p21-del-row" data-sec="s19" data-idx="${i}" style="padding:2px 6px;">🗑️</button></td></tr>`).join('')}
          </table>

          <h4 style="margin-top:10px;">२०. नेपाल सरकारको नाममा फिर्ता आएको विवरण <button type="button" class="btn btn-blue p21-add-row" data-sec="s20" style="padding:2px 8px; font-size:12px;">➕ पङ्क्ति थप्नुहोस्</button></h4>
          <table class="doc-table">
            <tr><th>विवरण</th><th>क्षेत्रफल</th><th>कैफियत</th><th>हटाउने</th></tr>
            ${rep.s20.map((r,i)=>`<tr><td>${inp(`s20.${i}.desc`,r.desc,false)}</td><td>${inp(`s20.${i}.area`,r.area,false)}</td><td>${inp(`s20.${i}.rem`,r.rem,false)}</td><td><button type="button" class="btn btn-red p21-del-row" data-sec="s20" data-idx="${i}" style="padding:2px 6px;">🗑️</button></td></tr>`).join('')}
          </table>
        </div>
      </div>
      <input type="file" id="p21_import_inp" accept=".xlsx,.xls,.xlsm" style="display:none;">
    `;

    cont.querySelectorAll('.p21-in').forEach(el => {
      el.oninput = () => {
        const parts = el.dataset.p.split('.');
        let obj = rep;
        for (let i = 0; i < parts.length - 1; i++) obj = obj[parts[i]];
        const last = parts[parts.length - 1];
        obj[last] = el.classList.contains('p21-num') ? E(el.value) : el.value;
        rep.manualLocks = rep.manualLocks || {};
        if (parts[0] === 's6') { rep.s6.manualOverride = true; rep.manualLocks.s6 = true; }
        if (['s9', 's10', 's11', 's12'].includes(parts[0])) rep.manualLocks[parts[0]] = true;
      };
    });

    cont.querySelectorAll('.p21-add-row').forEach(btn => {
      btn.onclick = () => {
        const sec = btn.dataset.sec;
        if (sec === 's18') rep.s18.push({ lessee:'', date:'', duration:'', purpose:'', dist:'', localWard:'', sheetNo:'', kittaNo:'', area:'' });
        else if (sec === 's19') rep.s19.push({ user:'', date:'', duration:'', purpose:'', dist:'', localWard:'', sheetNo:'', kittaNo:'', area:'' });
        else if (sec === 's20') rep.s20.push({ desc:'', area:'', rem:'' });
        render(cont);
      };
    });
    cont.querySelectorAll('.p21-del-row').forEach(btn => {
      btn.onclick = () => {
        const sec = btn.dataset.sec, idx = Number(btn.dataset.idx);
        if (Array.isArray(rep[sec]) && rep[sec].length > 1) rep[sec].splice(idx, 1);
        else if (Array.isArray(rep[sec])) Object.keys(rep[sec][0]).forEach(k => rep[sec][0][k] = '');
        render(cont);
      };
    });

    cont.querySelector('#p21_y').onchange = e => {
      uiState.year = Number(e.target.value);
      uiState.aaba = NepaliUtils.computeAaba(`${uiState.year}।${String(uiState.month).padStart(2,'0')}।15`) || uiState.aaba;
      loadCurrentReport(true); render(cont);
    };
    cont.querySelector('#p21_m').onchange = e => {
      uiState.month = Number(e.target.value);
      uiState.aaba = NepaliUtils.computeAaba(`${uiState.year}।${String(uiState.month).padStart(2,'0')}।15`) || uiState.aaba;
      loadCurrentReport(true); render(cont);
    };
    cont.querySelector('#p21_sync_btn').onclick = () => {
      rep.manualLocks = {};
      rep.s6.manualOverride = false;
      uiState.curRep = PragatiStore.autoSyncFromPortals(rep, true);
      render(cont);
    };
    cont.querySelector('#p21_save_btn').onclick = async () => {
      await PragatiStore.saveReport(rep);
      alert(`✅ ${N(uiState.year)} ${mName} को २१-सिट प्रगति विवरण सुरक्षित सेभ भयो !`);
    };
    cont.querySelector('#p21_tog_prev').onclick = () => { uiState.previewAll = !uiState.previewAll; render(cont); };
    cont.querySelector('#p21_pdf_btn').onclick = printContinuousPDF;
    cont.querySelector('#p21_exp_btn').onclick = () => export21SheetExcel(rep);

    const triggerExcelImport = () => {
      const inpF = cont.querySelector('#p21_import_inp');
      inpF.value = '';
      inpF.onchange = async (ev) => {
        const file = ev.target.files?.[0];
        if (!file || typeof XLSX === 'undefined') return;
        const wb = XLSX.read(await file.arrayBuffer());
        const imported = PragatiStore.parse21SheetWorkbook(wb, rep.officeCode, uiState.aaba, uiState.year, uiState.month);
        await PragatiStore.saveReport(imported);
        uiState.curRep = imported;
        alert('✅ विद्यमान २१-सिट Excel सफलतापूर्वक Import भयो !');
        render(cont);
      };
      inpF.click();
    };
    cont.querySelector('#p21_imp_btn').onclick = triggerExcelImport;

    const prBtn = cont.querySelector('#p21_prashasan_btn');
    if (prBtn) prBtn.onclick = () => { uiState.showPrashasan = !uiState.showPrashasan; render(cont); };
    const prClose = cont.querySelector('#p21_close_prashasan');
    if (prClose) prClose.onclick = () => { uiState.showPrashasan = false; render(cont); };
    const prSaveOff = cont.querySelector('#pr_save_off_btn');
    if (prSaveOff) prSaveOff.onclick = () => {
      const old = JSON.parse(localStorage.getItem('global_office_settings') || 'null') || {};
      old.office = cont.querySelector('#pr_off_name').value.trim() || 'भूमि प्रशासन कार्यालय';
      old.addr = cont.querySelector('#pr_off_addr').value.trim() || '';
      localStorage.setItem('global_office_settings', JSON.stringify(old));
      alert('✅ कार्यालय सेटिङ सुरक्षित भयो !');
      render(cont);
    };
    const prImp = cont.querySelector('#pr_imp_base_btn');
    if (prImp) prImp.onclick = triggerExcelImport;
    const prCarry = cont.querySelector('#pr_carry_prev_btn');
    if (prCarry) prCarry.onclick = () => {
      const pYM = PragatiStore.getPrevFiscalYearMonth(uiState.year, uiState.month);
      if (!pYM) return alert('ℹ️ श्रावण नयाँ आ.व. को पहिलो महिना भएकोले पुरानो आ.व. को असारबाट Carry-Forward हुँदैन ।');
      const prevRep = PragatiStore.getOrBuildReport(rep.officeCode, pYM.aaba, pYM.year, pYM.month);
      PragatiStore.applyCarryForward(rep, prevRep);
      alert(`✅ ${N(pYM.year)} ${PragatiStore.NEP_MONTHS[pYM.month - 1]} बाट स्थिर विवरण तथा अघिल्लो बाँकी तानियो !`);
      render(cont);
    };
    const prCloud = cont.querySelector('#pr_cloud_pull_btn');
    if (prCloud) prCloud.onclick = async () => {
      uiState.curRep = await PragatiStore.syncFromCloud(rep.officeCode, uiState.aaba, uiState.year, uiState.month);
      alert('☁️ क्लाउडबाट ताजा प्रगति विवरण लोड भयो !');
      render(cont);
    };
  }

  global.Pragati21UI = { render, printContinuousPDF, export21SheetExcel };
})(window);
// File: rajaswo/js/pragati_21_ui.js
(function (global) {
  let uiState = { initialized: false, year: 2083, month: 7, aaba: '8384', curRep: null, previewAll: false };

  const MUDDA_LABELS = [
    { k: 'chhut', lbl: 'छुट जग्गा दर्ता' },
    { k: 'namsari', lbl: 'नामसारी' },
    { k: 'sansodhan', lbl: 'संशोधन' },
    { k: 'dakha', lbl: 'दा.खा.' },
    { k: 'haksafi', lbl: 'हकसाफी' }
  ];
  const S14_LABELS = [
    ['kayam','मोही कायम'],['namsari','मोही नामसारी'],['bedakhali','बेदखली'],['sansodhan','संशोधन'],
    ['teromero','तेरोमेरो'],['praman','प्रमाण पुर्जा'],['nishkasan','निष्कासन'],['bigo','बिगो भराउने'],
    ['hadbandi','हदबन्दी'],['anya','अन्य']
  ];
  const S15_LABELS = [
    ['bandfad','बांफाँड'],['bhageko','भागेको/मरेको'],['ekasangol','एकसगोल'],['hakdar','हकदार नभएको'],
    ['milapatra','मिलापत्र'],['faisala','अदालत फैसला'],['chhabbiska','छब्बिस क'],['nishkasan','निष्कासन'],
    ['jotna','जोत्न नसकेको'],['anya','अन्य']
  ];
  const S10_LABELS = [
    ['likhat','लिखत पारित'],['namsari','नामसारी'],['sansodhan','संशोधन'],['halsabik','हालसाबिक'],
    ['rokka','रोक्का'],['fukuwa','फुकुवा'],['apartment','अपार्टमेन्ट'],['jaggadarta','जग्गा दर्ता'],
    ['dakhil','दाखिल खारेज'],['mohikayam','मोही कायम'],['mohinamsari','मोही नामसारी'],['mohikatta','मोही लगत कट्टा'],
    ['bandfad','मोही बाँडफाँड'],['pratilipi','प्रतिलिपि प्रक्रिया'],['guthilikhat','गुठी लिखत'],['guthinamsari','गुठी नामसारी'],
    ['guthidakhil','गुठी दा.खा.'],['guthisampada','गुठी सम्पदा'],['gairghar','गैरआवासीय घर'],['srestaeki','स्रेस्ता एकिकरण'],
    ['aayojana','आयोजना अधिग्रहण']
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
      .p21-all-sheet { margin-bottom:16px; page-break-inside:avoid; }
      .p21-all-sheet h4 { margin:0 0 4px 0; font-size:11.5pt; color:#000; }
      @media print {
        body.printing-p21 .p21-editor-only { display:none !important; }
        body.printing-p21 .p21-continuous-wrap { display:block !important; }
        body.printing-p21 .doc-table th, body.printing-p21 .doc-table td { font-size:9.5pt !important; padding:2px 4px !important; }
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

  function loadCurrentReport(autoPull = true) {
    const offCode = (typeof RajaswoBridge !== 'undefined') ? RajaswoBridge.getOfficeCode() : 'चौतारा_सिन्धुपाल्चोक';
    let rep = PragatiStore.getOrBuildReport(offCode, uiState.aaba, uiState.year, uiState.month);
    if (autoPull) rep = PragatiStore.autoSyncFromPortals(rep);
    uiState.curRep = rep;
    return rep;
  }

  const N = v => NepaliUtils.toNepNum(v ?? 0);
  const E = v => NepaliUtils.n2e(v);

  function buildContinuousAllHtml(rep) {
    const gs = JSON.parse(localStorage.getItem('global_office_settings') || 'null') || { office: 'भूमि प्रशासन कार्यालय', addr: 'सिन्धुपाल्चोक' };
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
      const h2 = CHHUT_LABELS.map(()=>`<th>ग्रा</th><th>श</th><th>कूल</th>`).join('');
      const cells = CHHUT_LABELS.map(([k])=>{
        const g=E(obj[k]?.g), sh=E(obj[k]?.s); gT+=g; sT+=sh;
        return `<td>${N(g)}</td><td>${N(sh)}</td><td><b>${N(g+sh)}</b></td>`;
      }).join('');
      return `<div class="p21-all-sheet"><h4>${num}. ${title}</h4><table class="doc-table">
        <tr><th rowspan="2">कार्यालय</th>${h1}<th colspan="3">कुल जम्मा</th><th rowspan="2">कैफियत</th></tr>
        <tr>${h2}<th>ग्रा</th><th>श</th><th>कूल</th></tr>
        <tr><td>${gs.office}</td>${cells}<td>${N(gT)}</td><td>${N(sT)}</td><td><b>${N(gT+sT)}</b></td><td>${obj.rem||''}</td></tr>
      </table></div>`;
    };

    const buildMohiTable = (num, title, obj, labels) => {
      let pT=0, dT=0;
      const h1 = labels.map(([,l])=>`<th colspan="3">${l}</th>`).join('');
      const h2 = labels.map(()=>`<th>गत</th><th>फ.</th><th>बाँकी</th>`).join('');
      const cells = labels.map(([k])=>{
        const p=E(obj[k]?.prev), d=E(obj[k]?.disp); pT+=p; dT+=d;
        return `<td>${N(p)}</td><td>${N(d)}</td><td><b>${N(p-d)}</b></td>`;
      }).join('');
      return `<div class="p21-all-sheet"><h4>${num}. ${title}</h4><table class="doc-table">
        <tr><th rowspan="2">कार्यालय</th>${h1}<th colspan="3">कूल</th><th rowspan="2">कैफियत</th></tr>
        <tr>${h2}<th>गत</th><th>फ.</th><th>बाँकी</th></tr>
        <tr><td>${gs.office}</td>${cells}<td>${N(pT)}</td><td>${N(dT)}</td><td><b>${N(pT-dT)}</b></td><td>${obj.rem||''}</td></tr>
      </table></div>`;
    };

    return `
      <div style="text-align:center; margin-bottom:10px;">
        <h3 style="margin:0;">${gs.office} : ${gs.addr}</h3>
        <div style="font-weight:bold; font-size:13pt;">${N(rep.year)} साल ${mName} महिनाको मासिक प्रगति विवरण (आ.व. ${N(rep.aaba)})</div>
      </div>

      <div class="p21-all-sheet"><h4>१. सरकारी तथा सार्वजनिक जग्गा सम्बन्धी विवरण</h4><table class="doc-table">
        <tr><th rowspan="2">कार्यालय</th><th colspan="4">सरकारी जग्गा</th><th colspan="4">सार्वजनिक जग्गा</th><th colspan="4">सरकारी निकाय</th><th colspan="4">लिज</th><th rowspan="2">कैफियत</th></tr>
        <tr><th>कि.</th><th>बि.</th><th>रो.</th><th>व.मि.</th><th>कि.</th><th>बि.</th><th>रो.</th><th>व.मि.</th><th>कि.</th><th>बि.</th><th>रो.</th><th>व.मि.</th><th>कि.</th><th>बि.</th><th>रो.</th><th>व.मि.</th></tr>
        <tr><td>${gs.office}</td><td>${rep.s1.gov.k}</td><td>${rep.s1.gov.b}</td><td>${rep.s1.gov.r}</td><td>${rep.s1.gov.s}</td><td>${rep.s1.pub.k}</td><td>${rep.s1.pub.b}</td><td>${rep.s1.pub.r}</td><td>${rep.s1.pub.s}</td><td>${rep.s1.body.k}</td><td>${rep.s1.body.b}</td><td>${rep.s1.body.r}</td><td>${rep.s1.body.s}</td><td>${rep.s1.lease.k}</td><td>${rep.s1.lease.b}</td><td>${rep.s1.lease.r}</td><td>${rep.s1.lease.s}</td><td>${rep.s1.rem||''}</td></tr>
      </table></div>

      <div class="p21-all-sheet"><h4>२. निजी जग्गा सम्बन्धी विवरण</h4><table class="doc-table">
        <tr><th rowspan="2">कार्यालय</th><th colspan="4">खेत</th><th colspan="4">पाखो</th><th rowspan="2">पाचौं</th><th rowspan="2">अन्य</th><th rowspan="2">कैफियत</th></tr>
        <tr><th>अब्बल</th><th>दोयम</th><th>सीम</th><th>चाहार</th><th>अब्बल</th><th>दोयम</th><th>सीम</th><th>चाहार</th></tr>
        <tr><td>${gs.office}</td><td>${rep.s2.khet.a}</td><td>${rep.s2.khet.d}</td><td>${rep.s2.khet.s}</td><td>${rep.s2.khet.c}</td><td>${rep.s2.pakho.a}</td><td>${rep.s2.pakho.d}</td><td>${rep.s2.pakho.s}</td><td>${rep.s2.pakho.c}</td><td>${rep.s2.fifth}</td><td>${rep.s2.other}</td><td>${rep.s2.rem||''}</td></tr>
      </table></div>

      <div class="p21-all-sheet"><h4>३. गुठी जग्गा सम्बन्धी विवरण</h4><table class="doc-table">
        <tr><th rowspan="2">कार्यालय</th><th colspan="4">राजगुठी</th><th colspan="4">निजी गुठी</th><th colspan="2">अन्य गुठी</th><th rowspan="2">कैफियत</th></tr>
        <tr><th>कि.</th><th>रो.</th><th>बि.</th><th>व.मि.</th><th>कि.</th><th>रो.</th><th>बि.</th><th>व.मि.</th><th>कि.</th><th>रो/बि</th></tr>
        <tr><td>${gs.office}</td><td>${rep.s3.raj.k}</td><td>${rep.s3.raj.r}</td><td>${rep.s3.raj.b}</td><td>${rep.s3.raj.s}</td><td>${rep.s3.niji.k}</td><td>${rep.s3.niji.r}</td><td>${rep.s3.niji.b}</td><td>${rep.s3.niji.s}</td><td>${rep.s3.anya.k}</td><td>${rep.s3.anya.rb}</td><td>${rep.s3.rem||''}</td></tr>
      </table></div>

      <div class="p21-all-sheet"><h4>४. जग्गाधनी तथा कित्ता सम्बन्धी विवरण</h4><table class="doc-table">
        <tr><th rowspan="2">कार्यालय</th><th colspan="5">जग्गाधनी संख्या</th><th colspan="5">कित्ता संख्या</th><th rowspan="2">कैफियत</th></tr>
        <tr><th>गत</th><th>थप</th><th>जम्मा</th><th>खारेज</th><th>कुल जम्मा</th><th>गत</th><th>थप</th><th>जम्मा</th><th>खारेज</th><th>कुल जम्मा</th></tr>
        <tr><td>${gs.office}</td><td>${N(rep.s4.ownerPrev)}</td><td>${N(rep.s4.ownerAdd)}</td><td>${N(s4oTot)}</td><td>${N(rep.s4.ownerDel)}</td><td><b>${N(s4oNet)}</b></td><td>${N(rep.s4.kittaPrev)}</td><td>${N(rep.s4.kittaAdd)}</td><td>${N(s4kTot)}</td><td>${N(rep.s4.kittaDel)}</td><td><b>${N(s4kNet)}</b></td><td>${rep.s4.rem||''}</td></tr>
      </table></div>

      <div class="p21-all-sheet"><h4>५. मोठ ठेली सम्बन्धी विवरण</h4><table class="doc-table">
        <tr><th>कार्यालय</th><th>असार मसान्त</th><th>यस महिना</th><th>वाइन्डिङ बाँकी</th><th>जम्मा</th><th>मर्मत गर्नुपर्ने</th><th>कैफियत</th></tr>
        <tr><td>${gs.office}</td><td>${N(rep.s5.asarEnd)}</td><td>${N(rep.s5.curBind)}</td><td>${N(rep.s5.remBind)}</td><td><b>${N(s5Tot)}</b></td><td>${N(rep.s5.repair)}</td><td>${rep.s5.rem||''}</td></tr>
      </table></div>

      <div class="p21-all-sheet"><h4>६. राजश्व असुलीको विवरण</h4><table class="doc-table">
        <tr><th>कार्यालय</th><th>रजिष्ट्रेशन</th><th>फारम/पुर्जा</th><th>न्यायिक</th><th>रोक्का</th><th>सेवा शुल्क</th><th>विविध</th><th>लाभकर</th><th>अन्य</th><th>कूल जम्मा</th><th>कैफियत</th></tr>
        <tr><td>${gs.office}</td><td>${N(rep.s6.reg)}</td><td>${N(rep.s6.form)}</td><td>${N(rep.s6.nyayik)}</td><td>${N(rep.s6.rokka)}</td><td>${N(rep.s6.sewa)}</td><td>${N(rep.s6.vividh)}</td><td>${N(rep.s6.labh)}</td><td>${N(rep.s6.anya)}</td><td><b>${N(s6Tot)}</b></td><td>${rep.s6.rem||''}</td></tr>
      </table></div>

      ${buildChhutTable('७', 'रजिष्ट्रेशन दस्तुरमा छुट पाउने पारित लिखत संख्या', rep.s7)}
      ${buildChhutTable('८', 'रजिष्ट्रेशन दस्तुरमा छुट पाएको राजश्व', rep.s8)}

      <div class="p21-all-sheet"><h4>९. पूँजिगत लाभकर बापत संकलित राजश्वको विवरण</h4><table class="doc-table">
        <tr><th>कार्यालय</th>${fMonths.map(m=>`<th>${m}</th>`).join('')}<th>कूल जम्मा</th><th>कैफियत</th></tr>
        <tr><td>${gs.office}</td>${rep.s9.months.map(v=>`<td>${N(v)}</td>`).join('')}<td><b>${N(s9Tot)}</b></td><td>${rep.s9.rem||''}</td></tr>
      </table></div>

      <div class="p21-all-sheet"><h4>१०. महिनाको कारोबार</h4><table class="doc-table">
        <tr><th>कार्यालय</th>${S10_LABELS.map(([,l])=>`<th>${l}</th>`).join('')}<th>कूल</th></tr>
        <tr><td>${gs.office}</td>${S10_LABELS.map(([k])=>`<td>${N(rep.s10[k])}</td>`).join('')}<td><b>${N(s10Tot)}</b></td></tr>
      </table></div>

      <div class="p21-all-sheet"><h4>११. मुद्दा शाखामा भएको कार्य सम्बन्धी विवरण</h4><table class="doc-table">
        <tr><th rowspan="2">कार्यालय</th>${MUDDA_LABELS.map(m=>`<th colspan="5">${m.lbl}</th>`).join('')}<th rowspan="2">कैफियत</th></tr>
        <tr>${MUDDA_LABELS.map(()=>`<th>गत</th><th>थप</th><th>कूल</th><th>फ.</th><th>बाँकी</th>`).join('')}</tr>
        <tr><td>${gs.office}</td>${MUDDA_LABELS.map(m=>{
          const d=rep.s11[m.k]||{}, c=E(d.prev)+E(d.cur), b=c-E(d.disp);
          return `<td>${N(d.prev)}</td><td>${N(d.cur)}</td><td>${N(c)}</td><td>${N(d.disp)}</td><td><b>${N(b)}</b></td>`;
        }).join('')}<td>${rep.s11.rem||''}</td></tr>
      </table></div>

      <div class="p21-all-sheet"><h4>१२. मासिक राजश्व असुली विवरण</h4><table class="doc-table">
        <tr><th>कार्यालय</th>${fMonths.map(m=>`<th>${m}</th>`).join('')}<th>कूल जम्मा</th><th>कैफियत</th></tr>
        <tr><td>${gs.office}</td>${rep.s12.months.map(v=>`<td>${N(v)}</td>`).join('')}<td><b>${N(s12Tot)}</b></td><td>${rep.s12.rem||''}</td></tr>
      </table></div>

      <div class="p21-all-sheet"><h4>१३. रजिष्ट्रेशन दस्तुर असुली तथा बाँडफाँड सम्बन्धी विवरण</h4><table class="doc-table">
        <tr><th>कार्यालय</th><th>रजिष्ट्रेशन दस्तुर</th><th>प्रदेशमा पठाएको</th><th>स्थानीयमा पठाएको</th><th>मालपोतमा प्राप्त</th><th>बाँडफाँड बाँकी</th></tr>
        <tr><td>${gs.office}</td><td>${N(rep.s13.regFee)}</td><td>${N(rep.s13.province)}</td><td>${N(rep.s13.local)}</td><td>${N(rep.s13.malpot)}</td><td>${N(rep.s13.remaining)}</td></tr>
      </table></div>

      ${buildMohiTable('१४', 'मोही सम्बन्धी विवरण', rep.s14, S14_LABELS)}
      ${buildMohiTable('१५', 'मोही लगत कट्टा सम्बन्धी विवरण', rep.s15, S15_LABELS)}

      <div class="p21-all-sheet"><h4>१६. हदबन्दी छानविन सम्बन्धी विवरण</h4><table class="doc-table">
        <tr><th rowspan="2">कार्यालय</th><th colspan="3">छानविनबाट प्राप्त</th><th colspan="3">जफत भई प्राप्त</th><th rowspan="2">कुल जम्मा</th><th colspan="3">बिक्री वितरण</th><th rowspan="2">बाँकी</th><th rowspan="2">कैफियत</th></tr>
        <tr><th>गत</th><th>थप</th><th>जम्मा</th><th>गत</th><th>थप</th><th>जम्मा</th><th>गत</th><th>थप</th><th>जम्मा</th></tr>
        <tr><td>${gs.office}</td><td>${N(rep.s16.chhPrev)}</td><td>${N(rep.s16.chhCur)}</td><td>${N(s16cT)}</td><td>${N(rep.s16.jafPrev)}</td><td>${N(rep.s16.jafCur)}</td><td>${N(s16jT)}</td><td><b>${N(s16All)}</b></td><td>${N(rep.s16.bikriPrev)}</td><td>${N(rep.s16.bikriCur)}</td><td>${N(s16bT)}</td><td><b>${N(s16Rem)}</b></td><td>${rep.s16.rem||''}</td></tr>
      </table></div>

      <div class="p21-all-sheet"><h4>१७. बेरुजु विवरण</h4><table class="doc-table">
        <tr><th>कार्यालय</th><th>राजश्व</th><th>नियमित</th><th>प्रमाण पेश</th><th>असुल उपर</th><th>पेश्की</th><th>जम्मा बेरुजु</th></tr>
        <tr><td>${gs.office}</td><td>${N(rep.s17.rajaswo)}</td><td>${N(rep.s17.niyamit)}</td><td>${N(rep.s17.praman)}</td><td>${N(rep.s17.asul)}</td><td>${N(rep.s17.peshki)}</td><td><b>${N(s17Tot)}</b></td></tr>
      </table></div>

      <div class="p21-all-sheet"><h4>१८. सरकारी जग्गा लिज विवरण (२०७९)</h4><table class="doc-table">
        <tr><th>सि.नं.</th><th>लिज लिने</th><th>निर्णय मिति</th><th>अवधि</th><th>प्रयोजन</th><th>जिल्ला</th><th>पालिका/वडा</th><th>सिट नं.</th><th>कित्ता</th><th>क्षेत्रफल</th></tr>
        ${rep.s18.map((r,i)=>`<tr><td>${N(i+1)}</td><td>${r.lessee}</td><td>${r.date}</td><td>${r.duration}</td><td>${r.purpose}</td><td>${r.dist}</td><td>${r.localWard}</td><td>${r.sheetNo}</td><td>${r.kittaNo}</td><td>${r.area}</td></tr>`).join('')}
      </table></div>

      <div class="p21-all-sheet"><h4>१९. सार्वजनिक जग्गा उपयोग विवरण (२०७७)</h4><table class="doc-table">
        <tr><th>सि.नं.</th><th>उपयोग गर्ने</th><th>निर्णय मिति</th><th>अवधि</th><th>प्रयोजन</th><th>जिल्ला</th><th>पालिका/वडा</th><th>सिट नं.</th><th>कित्ता</th><th>क्षेत्रफल</th></tr>
        ${rep.s19.map((r,i)=>`<tr><td>${N(i+1)}</td><td>${r.user}</td><td>${r.date}</td><td>${r.duration}</td><td>${r.purpose}</td><td>${r.dist}</td><td>${r.localWard}</td><td>${r.sheetNo}</td><td>${r.kittaNo}</td><td>${r.area}</td></tr>`).join('')}
      </table></div>

      <div class="p21-all-sheet"><h4>२०. नेपाल सरकारको नाममा फिर्ता आएको विवरण</h4><table class="doc-table">
        <tr><th>सि.नं.</th><th>विवरण</th><th>क्षेत्रफल</th><th>कैफियत</th></tr>
        ${rep.s20.map((r,i)=>`<tr><td>${N(i+1)}</td><td>${r.desc}</td><td>${r.area}</td><td>${r.rem}</td></tr>`).join('')}
      </table></div>

      <div class="p21-all-sheet"><h4>२१. जिन्सी निरीक्षण प्रतिवेदन</h4><table class="doc-table">
        <tr><th>कार्यालय</th><th>भएको / नभएको</th><th>भएको मिति</th></tr>
        <tr><td>${gs.office}</td><td>${rep.s21.inspected}</td><td>${rep.s21.date}</td></tr>
      </table></div>
    `;
  }

  function export21SheetExcel(rep) {
    if (typeof XLSX === 'undefined') return alert('XLSX library लोड भएको छैन ।');
    const gs = JSON.parse(localStorage.getItem('global_office_settings') || 'null') || { office: 'भूमि प्रशासन कार्यालय', addr: 'सिन्धुपाल्चोक' };
    const mName = PragatiStore.NEP_MONTHS[rep.month - 1] || '';
    const hdr = [`${gs.office} : ${gs.addr}`];
    const sub = [`${rep.year} साल ${mName} महिनाको मासिक प्रगति विवरण`];
    const wb = XLSX.utils.book_new();
    const addSh = (name, aoa, merges = []) => {
      const ws = XLSX.utils.aoa_to_sheet(aoa);
      if (merges.length) ws['!merges'] = merges;
      XLSX.utils.book_append_sheet(wb, ws, name);
    };

    // Sheet1
    addSh('Sheet1', [[], hdr, sub, [], ['कार्यालयको नाम','1. सरकारी तथा सार्वजनिक जग्गा सम्बन्धी विवरण'],
      ['','सरकारी जग्गा','','','','सार्वजनिक जग्गा','','','','सरकारी निकायका नाउमा रहेको जग्गा','','','','लिजमा दिएको जग्गा','','','','कैफियत'],
      ['','कित्ता संख्या','बिगाहा','रोपनी','वर्ग मिटर','कित्ता संख्या','बिगाहा','रोपनी','वर्ग मिटर','कित्ता संख्या','बिगाहा','रोपनी','वर्ग मिटर','कित्ता संख्या','बिगाहा','रोपनी','वर्ग मिटर',''],
      [gs.office, rep.s1.gov.k, rep.s1.gov.b, rep.s1.gov.r, rep.s1.gov.s, rep.s1.pub.k, rep.s1.pub.b, rep.s1.pub.r, rep.s1.pub.s, rep.s1.body.k, rep.s1.body.b, rep.s1.body.r, rep.s1.body.s, rep.s1.lease.k, rep.s1.lease.b, rep.s1.lease.r, rep.s1.lease.s, rep.s1.rem]
    ]);
    // Sheet2
    addSh('Sheet2', [[],['2. निजी जग्गा सम्बन्धी विवरण'],[],
      ['कार्यालयको नाम','खेत','','','','पाखो','','','','पाचौं','अन्य','कैफियत'],
      ['','अब्बल','दोयम','सीम','चाहार','अब्बल','दोयम','सीम','चाहार','','',''],
      [gs.office, rep.s2.khet.a, rep.s2.khet.d, rep.s2.khet.s, rep.s2.khet.c, rep.s2.pakho.a, rep.s2.pakho.d, rep.s2.pakho.s, rep.s2.pakho.c, rep.s2.fifth, rep.s2.other, rep.s2.rem]
    ]);
    // Sheet3
    addSh('Sheet3', [[],['3. गुठी जग्गा सम्बन्धी विवरण'],[],
      ['कार्यालयको नाम','राजगुठी','','','','निजी गुठी','','','','अन्य गुठी','','कैफियत'],
      ['','कित्ता','रोपनी','बिगाहा','वर्गमिटर','कित्ता','रोपनी','बिगाहा','वर्गमिटर','कित्ता','रोपनी/बिगाहा',''],
      [gs.office, rep.s3.raj.k, rep.s3.raj.r, rep.s3.raj.b, rep.s3.raj.s, rep.s3.niji.k, rep.s3.niji.r, rep.s3.niji.b, rep.s3.niji.s, rep.s3.anya.k, rep.s3.anya.rb, rep.s3.rem]
    ]);
    // Sheet4
    addSh('Sheet4', [[],['4. जग्गाधनी तथा कित्ता सम्बन्धी विवरण'],[],
      ['कार्यालयको नाम','जग्गाधनी संख्या','','','','','कित्ता संख्या','','','','','कैफियत'],
      ['','गत महिनासम्मको','यस महिना थप','जम्मा','यस महिना खारेज','कुल जम्मा','गत महिनासम्मको','यस महिना थप','जम्मा','यस महिना खारेज','कुल जम्मा',''],
      [gs.office, E(rep.s4.ownerPrev), E(rep.s4.ownerAdd), { f:'B6+C6' }, E(rep.s4.ownerDel), { f:'D6-E6' }, E(rep.s4.kittaPrev), E(rep.s4.kittaAdd), { f:'G6+H6' }, E(rep.s4.kittaDel), { f:'I6-J6' }, rep.s4.rem]
    ]);
    // Sheet5
    addSh('Sheet5', [[],['5. मोठ ठेली सम्बन्धी विवरण'],[],['','','','','','',''],['','','','','','',''],
      ['कार्यालयको नाम','असार मसान्त','यस महिना','वाइन्डिङ बाँकी','जम्मा','मर्मत गर्नुपर्ने','कैफियत'],
      [gs.office, E(rep.s5.asarEnd), E(rep.s5.curBind), E(rep.s5.remBind), { f:'B7+C7+D7' }, E(rep.s5.repair), rep.s5.rem]
    ]);
    // Sheet6
    addSh('Sheet6', [[],['6. राजश्व असुलीको विवरण'],[],
      ['कार्यालयको नाम','रजिष्ट्रेशन दस्तुर','फारम र पूर्जा','न्यायिक दस्तुर','रोक्का','सेवा शुल्क','विविध','पुँजिगत लाभकर','अन्य जम्मा','कूल जम्मा','कैफियत'],[],
      [gs.office, E(rep.s6.reg), E(rep.s6.form), E(rep.s6.nyayik), E(rep.s6.rokka), E(rep.s6.sewa), E(rep.s6.vividh), E(rep.s6.labh), E(rep.s6.anya), { f:'SUM(B6:I6)' }, rep.s6.rem]
    ]);
    // Sheet7 & Sheet8
    const mkChhutAoa = (t, obj) => {
      const r1 = ['कार्यालय'], r2 = [''], r3 = [gs.office];
      CHHUT_LABELS.forEach(([,l]) => { r1.push(l,'',''); r2.push('ग्रामिण','शहरी','कूल'); });
      r1.push('कुल','','','कैफियत'); r2.push('ग्रामिण','शहरी','कूल','');
      CHHUT_LABELS.forEach(([k], i) => {
        const g = E(obj[k]?.g), s = E(obj[k]?.s);
        r3.push(g, s, g+s);
      });
      const gSum = CHHUT_LABELS.reduce((a,[k])=>a+E(obj[k]?.g),0);
      const sSum = CHHUT_LABELS.reduce((a,[k])=>a+E(obj[k]?.s),0);
      r3.push(gSum, sSum, gSum+sSum, obj.rem);
      return [[],[t],[],r1,r2,r3];
    };
    addSh('Sheet7', mkChhutAoa('7. रजिष्ट्रेशन दस्तुरमा छुट पारित लिखत संख्या', rep.s7));
    addSh('Sheet8', mkChhutAoa('8. रजिष्ट्रेशन दस्तुरमा छुट पाएको राजश्व', rep.s8));
    // Sheet9
    const fMs = PragatiStore.FISCAL_MONTHS.map(m => PragatiStore.NEP_MONTHS[m - 1]);
    addSh('Sheet9', [[],['9. पूँजिगत लाभकर बापत संकलित राजश्वको विवरण'],[],['कार्यालय',...fMs,'कूल जम्मा','कैफियत'],[],
      [gs.office, ...rep.s9.months.map(E), { f:'SUM(B6:M6)' }, rep.s9.rem]
    ]);
    // Sheet10
    addSh('Sheet10', [[],['10. महिनाको कारोबार'],
      ['कार्यालय', ...S10_LABELS.map(([,l])=>l), 'कूल'],
      [gs.office, ...S10_LABELS.map(([k])=>E(rep.s10[k])), { f:'SUM(B4:V4)' }]
    ]);
    // Sheet11
    const s11r3 = ['कार्यालय'], s11r4 = [''], s11r5 = [gs.office];
    MUDDA_LABELS.forEach(m => {
      s11r3.push(m.lbl,'','','',''); s11r4.push('गत','यस','कूल','फर्छ्यौट','बाँकी');
      const d = rep.s11[m.k]||{}, c = E(d.prev)+E(d.cur);
      s11r5.push(E(d.prev), E(d.cur), c, E(d.disp), c - E(d.disp));
    });
    s11r3.push('कैफियत'); s11r4.push(''); s11r5.push(rep.s11.rem);
    addSh('Sheet11', [[],['11. मुद्दा शाखामा भएको कार्य सम्बन्धी विवरण'],[],s11r3,s11r4,s11r5]);
    // Sheet12
    addSh('Sheet12', [[],['12. मासिक राजश्व असुली विवरण'],[],['कार्यालय',...fMs,'कूल जम्मा','कैफियत'],[],
      [gs.office, ...rep.s12.months.map(E), { f:'SUM(B6:M6)' }, rep.s12.rem]
    ]);
    // Sheet13
    addSh('Sheet13', [[],['13. रजिष्ट्रेशन दस्तुर असुली तथा बाँडफाँड'],
      ['कार्यालय','रजिष्ट्रेशन दस्तुर','प्रदेश','स्थानीय','मालपोत','बाँकी'],
      [gs.office, E(rep.s13.regFee), E(rep.s13.province), E(rep.s13.local), E(rep.s13.malpot), E(rep.s13.remaining)]
    ]);
    // Sheet14 & Sheet15
    const mkMohiAoa = (t, obj, labels) => {
      const r1 = ['कार्यालय'], r2 = [''], r3 = [gs.office];
      let pT=0, dT=0;
      labels.forEach(([k,l]) => {
        r1.push(l,'',''); r2.push('गत','फछ्र्यौट','बाँकी');
        const p=E(obj[k]?.prev), d=E(obj[k]?.disp); pT+=p; dT+=d;
        r3.push(p, d, p-d);
      });
      r1.push('कूल','','','कैफियत'); r2.push('गत','फछ्र्यौट','बाँकी','');
      r3.push(pT, dT, pT-dT, obj.rem);
      return [[],[t],[],r1,r2,r3];
    };
    addSh('Sheet14', mkMohiAoa('14. मोही सम्बन्धी विवरण', rep.s14, S14_LABELS));
    addSh('Sheet15', mkMohiAoa('15. मोही लगत कट्टा सम्बन्धी विवरण', rep.s15, S15_LABELS));
    // Sheet16
    addSh('Sheet16', [[],['16. हदबन्दी छानविन सम्बन्धी विवरण'],
      ['कार्यालय','छानविन प्राप्त','','','जफत भई प्राप्त','','','कुल जम्मा','बिक्री वितरण','','','बाँकी','कैफियत'],
      ['','गत','थप','जम्मा','गत','थप','जम्मा','','गत','थप','जम्मा','',''],
      [gs.office, E(rep.s16.chhPrev), E(rep.s16.chhCur), {f:'B5+C5'}, E(rep.s16.jafPrev), E(rep.s16.jafCur), {f:'E5+F5'}, {f:'D5+G5'}, E(rep.s16.bikriPrev), E(rep.s16.bikriCur), {f:'I5+J5'}, {f:'H5-K5'}, rep.s16.rem]
    ]);
    // Sheet17
    addSh('Sheet17', [[],['17. बेरुजु विवरण'],
      ['कार्यालय','राजश्व','नियमित','प्रमाण पेश','असुल उपर','पेश्की','जम्मा बेरुजु'],
      [gs.office, E(rep.s17.rajaswo), E(rep.s17.niyamit), E(rep.s17.praman), E(rep.s17.asul), E(rep.s17.peshki), {f:'SUM(B4:F4)'}]
    ]);
    // Sheet18, 19, 20, 21
    addSh('Sheet18', [[],['18. सरकारी जग्गा लिज विवरण (२०७९)'],[],['सि.नं.','लिज लिने','निर्णय मिति','अवधि','प्रयोजन','जिल्ला','पालिका/वडा','सिट नं.','कित्ता','क्षेत्रफल'],
      ...rep.s18.map((r,i)=>[i+1,r.lessee,r.date,r.duration,r.purpose,r.dist,r.localWard,r.sheetNo,r.kittaNo,r.area])
    ]);
    addSh('Sheet19', [[],['19. सार्वजनिक जग्गा उपयोग विवरण (२०७७)'],[],['सि.नं.','उपयोग गर्ने','निर्णय मिति','अवधि','प्रयोजन','जिल्ला','पालिका/वडा','सिट नं.','कित्ता','क्षेत्रफल'],
      ...rep.s19.map((r,i)=>[i+1,r.user,r.date,r.duration,r.purpose,r.dist,r.localWard,r.sheetNo,r.kittaNo,r.area])
    ]);
    addSh('Sheet20', [[],['20. नेपाल सरकारको नाममा फिर्ता आएको विवरण'],[],['सि.नं.','विवरण','क्षेत्रफल','कैफियत'],
      ...rep.s20.map((r,i)=>[i+1,r.desc,r.area,r.rem])
    ]);
    addSh('Sheet21', [[],['21. जिन्सी निरीक्षण प्रतिवेदन'],
      ['कार्यालय','भएको/नभएको','भएको मिति'],
      [gs.office, rep.s21.inspected, rep.s21.date]
    ]);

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
            <button type="button" id="p21_save_btn" class="btn btn-green">💾 सेभ</button>
            <button type="button" id="p21_tog_prev" class="btn btn-blue">${uiState.previewAll ? '✏️ एडिट फारम' : '👁️ Continuous प्रिभ्यु'}</button>
            <button type="button" id="p21_pdf_btn" class="btn btn-blue">🖨️ Continuous PDF / Print</button>
            <button type="button" id="p21_exp_btn" class="btn btn-green">📊 २१-सिट Excel Export</button>
          </div>
        </div>
      </div>

      <div id="p21_continuous_host" class="panel p21-continuous-wrap" style="display:${uiState.previewAll ? 'block' : 'none'};">
        ${buildContinuousAllHtml(rep)}
      </div>

      <div class="p21-editor-only" style="display:${uiState.previewAll ? 'none' : 'block'};">
        <!-- सिट १, २, ३ -->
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
            <tr><th>निजी जग्गा</th><th>अब्बल</th><th>दोयम</th><th>सीम</th><th>चाहार</th><th>पाचौं</th><th>अन्य</th></tr>
            <tr><td>खेत</td><td>${inp('s2.khet.a',rep.s2.khet.a,false)}</td><td>${inp('s2.khet.d',rep.s2.khet.d,false)}</td><td>${inp('s2.khet.s',rep.s2.khet.s,false)}</td><td>${inp('s2.khet.c',rep.s2.khet.c,false)}</td><td rowspan="2">${inp('s2.fifth',rep.s2.fifth,false)}</td><td rowspan="2">${inp('s2.other',rep.s2.other,false)}</td></tr>
            <tr><td>पाखो</td><td>${inp('s2.pakho.a',rep.s2.pakho.a,false)}</td><td>${inp('s2.pakho.d',rep.s2.pakho.d,false)}</td><td>${inp('s2.pakho.s',rep.s2.pakho.s,false)}</td><td>${inp('s2.pakho.c',rep.s2.pakho.c,false)}</td></tr>
          </table>
        </div>

        <!-- सिट ४, ५, ६, १३ -->
        <div class="p21-block">
          <h4>४. जग्गाधनी/कित्ता, ५. मोठ ठेली, ६. राजश्व असुली (स्वतः + इडिट), १३. रजिष्ट्रेशन बाँडफाँड</h4>
          <div class="row-2">
            <table class="doc-table">
              <tr><th>विवरण (सिट ४)</th><th>गत</th><th>थप</th><th>खारेज</th></tr>
              <tr><td>जग्गाधनी</td><td>${inp('s4.ownerPrev',rep.s4.ownerPrev)}</td><td>${inp('s4.ownerAdd',rep.s4.ownerAdd)}</td><td>${inp('s4.ownerDel',rep.s4.ownerDel)}</td></tr>
              <tr><td>कित्ता</td><td>${inp('s4.kittaPrev',rep.s4.kittaPrev)}</td><td>${inp('s4.kittaAdd',rep.s4.kittaAdd)}</td><td>${inp('s4.kittaDel',rep.s4.kittaDel)}</td></tr>
            </table>
            <table class="doc-table">
              <tr><th>मोठ ठेली (सिट ५)</th><th>असार मसान्त</th><th>यस महिना</th><th>वाइन्डिङ बाँकी</th><th>मर्मत</th></tr>
              <tr><td>संख्या</td><td>${inp('s5.asarEnd',rep.s5.asarEnd)}</td><td>${inp('s5.curBind',rep.s5.curBind)}</td><td>${inp('s5.remBind',rep.s5.remBind)}</td><td>${inp('s5.repair',rep.s5.repair)}</td></tr>
            </table>
          </div>
          <table class="doc-table">
            <tr><th>सिट ६ राजश्व</th><th>रजिष्ट्रेशन</th><th>फारम/पुर्जा</th><th>न्यायिक</th><th>रोक्का</th><th>सेवा शुल्क</th><th>विविध</th><th>लाभकर</th><th>अन्य</th></tr>
            <tr><td>रकम (रू.)</td><td>${inp('s6.reg',rep.s6.reg)}</td><td>${inp('s6.form',rep.s6.form)}</td><td>${inp('s6.nyayik',rep.s6.nyayik)}</td><td>${inp('s6.rokka',rep.s6.rokka)}</td><td>${inp('s6.sewa',rep.s6.sewa)}</td><td>${inp('s6.vividh',rep.s6.vividh)}</td><td>${inp('s6.labh',rep.s6.labh)}</td><td>${inp('s6.anya',rep.s6.anya)}</td></tr>
          </table>
          <table class="doc-table">
            <tr><th>सिट १३ बाँडफाँड</th><th>रजिष्ट्रेशन दस्तुर</th><th>प्रदेश</th><th>स्थानीय</th><th>मालपोत</th><th>बाँडफाँड बाँकी</th></tr>
            <tr><td>रकम (रू.)</td><td>${inp('s13.regFee',rep.s13.regFee)}</td><td>${inp('s13.province',rep.s13.province)}</td><td>${inp('s13.local',rep.s13.local)}</td><td>${inp('s13.malpot',rep.s13.malpot)}</td><td>${inp('s13.remaining',rep.s13.remaining)}</td></tr>
          </table>
        </div>

        <!-- सिट ७, ८ -->
        <div class="p21-block">
          <h4>७ र ८. रजिष्ट्रेशन दस्तुरमा छुट (संख्या र राजस्व)</h4>
          <table class="doc-table">
            <tr><th>वर्ग</th><th>सिट ७ (लिखत: ग्रा)</th><th>सिट ७ (शहरी)</th><th>सिट ८ (राजस्व: ग्रा)</th><th>सिट ८ (शहरी)</th></tr>
            ${CHHUT_LABELS.map(([k,l])=>`<tr><td>${l}</td><td>${inp(`s7.${k}.g`,rep.s7[k].g)}</td><td>${inp(`s7.${k}.s`,rep.s7[k].s)}</td><td>${inp(`s8.${k}.g`,rep.s8[k].g)}</td><td>${inp(`s8.${k}.s`,rep.s8[k].s)}</td></tr>`).join('')}
          </table>
        </div>

        <!-- सिट १०, ११ -->
        <div class="p21-block">
          <h4>१०. महिनाको कारोबार संख्या र ११. मुद्दा शाखा</h4>
          <div style="display:grid; grid-template-columns:repeat(auto-fit, minmax(135px, 1fr)); gap:6px; margin-bottom:10px;">
            ${S10_LABELS.map(([k,l])=>`<div><label>${l}:</label>${inp('s10.'+k, rep.s10[k])}</div>`).join('')}
          </div>
          <table class="doc-table">
            <tr><th>मुद्दा (सिट ११)</th><th>गत बाँकी</th><th>यस महिना परेको</th><th>फर्छ्यौट</th></tr>
            ${MUDDA_LABELS.map(m=>`<tr><td>${m.lbl}</td><td>${inp(`s11.${m.k}.prev`,rep.s11[m.k].prev)}</td><td>${inp(`s11.${m.k}.cur`,rep.s11[m.k].cur)}</td><td>${inp(`s11.${m.k}.disp`,rep.s11[m.k].disp)}</td></tr>`).join('')}
          </table>
        </div>

        <!-- सिट १४, १५, १६, १७, २१ -->
        <div class="p21-block">
          <h4>१४ र १५. मोही, १६. हदबन्दी, १७. बेरुजु, २१. जिन्सी</h4>
          <div class="row-2">
            <table class="doc-table">
              <tr><th>सिट १४ मोही</th><th>गत</th><th>फछ्र्यौट</th></tr>
              ${S14_LABELS.map(([k,l])=>`<tr><td>${l}</td><td>${inp(`s14.${k}.prev`,rep.s14[k].prev)}</td><td>${inp(`s14.${k}.disp`,rep.s14[k].disp)}</td></tr>`).join('')}
            </table>
            <table class="doc-table">
              <tr><th>सिट १५ मोही कट्टा</th><th>गत</th><th>फछ्र्यौट</th></tr>
              ${S15_LABELS.map(([k,l])=>`<tr><td>${l}</td><td>${inp(`s15.${k}.prev`,rep.s15[k].prev)}</td><td>${inp(`s15.${k}.disp`,rep.s15[k].disp)}</td></tr>`).join('')}
            </table>
          </div>
          <table class="doc-table">
            <tr><th>सिट १७ बेरुजु</th><th>राजश्व</th><th>नियमित</th><th>प्रमाण पेश</th><th>असुल उपर</th><th>पेश्की</th><th>सिट २१ जिन्सी</th><th>मिति</th></tr>
            <tr><td>रकम</td><td>${inp('s17.rajaswo',rep.s17.rajaswo)}</td><td>${inp('s17.niyamit',rep.s17.niyamit)}</td><td>${inp('s17.praman',rep.s17.praman)}</td><td>${inp('s17.asul',rep.s17.asul)}</td><td>${inp('s17.peshki',rep.s17.peshki)}</td><td>${inp('s21.inspected',rep.s21.inspected,false)}</td><td>${inp('s21.date',rep.s21.date,false)}</td></tr>
          </table>
        </div>
      </div>
      <input type="file" id="p21_import_inp" accept=".xlsx,.xls" style="display:none;">
    `;

    // सबै इनपुट बाइन्डिङ
    cont.querySelectorAll('.p21-in').forEach(el => {
      el.oninput = () => {
        const parts = el.dataset.p.split('.');
        let obj = rep;
        for (let i = 0; i < parts.length - 1; i++) obj = obj[parts[i]];
        const last = parts[parts.length - 1];
        obj[last] = el.classList.contains('p21-num') ? E(el.value) : el.value;
        if (parts[0] === 's6') rep.s6.manualOverride = true;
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
      rep.s6.manualOverride = false;
      uiState.curRep = PragatiStore.autoSyncFromPortals(rep);
      render(cont);
    };
    cont.querySelector('#p21_save_btn').onclick = async () => {
      await PragatiStore.saveReport(rep);
      alert(`✅ ${N(uiState.year)} ${mName} को २१-सिट प्रगति विवरण सुरक्षित सेभ भयो !`);
    };
    cont.querySelector('#p21_tog_prev').onclick = () => { uiState.previewAll = !uiState.previewAll; render(cont); };
    cont.querySelector('#p21_pdf_btn').onclick = printContinuousPDF;
    cont.querySelector('#p21_exp_btn').onclick = () => export21SheetExcel(rep);
    cont.querySelector('#p21_imp_btn').onclick = () => {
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
  }

  global.Pragati21UI = { render, printContinuousPDF, export21SheetExcel };
})(window);
// File: reuse/namsari_ocr_scanner.js
(function (global) {
  const DEFAULT_APPS_SCRIPT_URL = 'https://script.google.com/macros/s/AKfycbwR6nnXjLrbyFU9NwH7kdb3EcTTEnxrd-BMOzVmVQBz-F8Mt7Gc3sfraNIxSgitA005/exec';
  let pages = []; // [{ dataUrl, b64, name }]
  let extracted = null;

  const OCR_PROMPT = `तपाईं नेपालको मालपोत/भूमि प्रशासन कार्यालयको नामसारी निवेदन स्क्यानर हुनुहुन्छ। दिइएका सबै पेज (घुमेको वा सिधा, हातले लेखेको वा प्रिन्ट भएको) ध्यानपूर्वक पढेर तलको शुद्ध JSON फर्म्याटमा मात्र उत्तर दिनुहोस्:
{
  "darta_no": "पेज १ को माथि हातले लेखेको द.नं. (नेपाली अंकमा, नभए खाली)",
  "darta_date": "दर्ता मिति वा पेज ६ को निवेदन मिति YYYY।MM।DD फर्म्याटमा (नेपाली अंकमा)",
  "mrtks": [
    { "name": "मृतकको पूरा नाम (पेज १ को अनुच्छेदमा भएको)", "dt": "मृत्यु मिति YYYY।MM।DD (नामकै क्रमअनुसार)", "rel": "नाता (भए)" }
  ],
  "landowners": [
    { "name": "जग्गाधनीको पूरा नाम (३. जग्गाधनीको विवरण बाट, दोहोरिएको भए एकपटक मात्र)" }
  ],
  "lands": [
    { "dist": "जिल्लाको नाम", "vdc": "साविक गा.वि.स./न.पा. नाम", "ward": "वडा नं. (नेपाली अंक)", "kitta": "कित्ता नं. (नेपाली अंक)", "r": "रोपनी", "a": "आना", "p": "पैसा", "d": "दाम", "sqm": "वर्ग मिटर" }
  ],
  "apps": [
    { "name": "निवेदकको नाम थर (४. निवेदकको विवरण बाट)", "gender": "पुरुष वा महिला", "husband": "पतिको नाम (भए)", "f": "बाबु/आमा वा पतिको नाम", "gf": "बाजे वा ससुराको नाम", "dist": "जिल्ला", "addr": "पालिका र वडा नं. (जस्तै: त्रिपुरासुन्दरी ३ वा धुस्कुन ५)" }
  ]
}
नियम:
1. मृतक र जग्गाधनीमा एउटै नाम (जस्तै मान बहादुर तामाङ / मान वहादुर तामाङ) दोहोरिएको भए एकपटक मात्र राख्नुहोस्। मृत्यु मिति १ भन्दा बढी भए नामकै क्रमअनुसार राख्नुहोस्।
2. जग्गाको क्षेत्रफलमा "२-८-३-२ (१२९९.६७)" जस्तो भए r="२", a="८", p="३", d="२", sqm="" राख्नुहोस्। रोपनी सबै ० भए वा वर्ग मि. मात्र भए मात्र sqm मा राख्नुहोस्।
3. सबै अङ्क नेपाली देवनागरी (०-९) मा र मिति YYYY।MM।DD (। चिह्न) मा दिनुहोस्।`;

  function normName(s) {
    return String(s || '').trim().replace(/\s+/g, ' ').replace(/व/g, 'ब');
  }

  function normDateBS(s) {
    const eng = NepaliUtils.toEngStr(String(s || '')).replace(/[\/\-.\s]+/g, '।').replace(/^।|।$/g, '');
    const p = eng.split('।').filter(Boolean);
    if (p.length >= 3) {
      return NepaliUtils.toNep(`${p[0].padStart(4, '0')}।${p[1].padStart(2, '0')}।${p[2].padStart(2, '0')}`);
    }
    return s ? NepaliUtils.toNep(String(s)) : '';
  }

  function fuzzyMatchVdc(rawVdc) {
    const clean = String(rawVdc || '').trim();
    const dl = document.getElementById('vdc_list');
    if (!clean || !dl) return clean;
    const opts = Array.from(dl.options).map(o => o.value).filter(Boolean);
    if (opts.includes(clean)) return clean;
    const nClean = normName(clean);
    return opts.find(o => normName(o) === nClean) ||
           opts.find(o => normName(o).includes(nClean) || nClean.includes(normName(o))) ||
           clean;
  }

  function resizeCanvasToPage(canvas, name) {
    const maxDim = 1600;
    let w = canvas.width, h = canvas.height;
    if (w > maxDim || h > maxDim) {
      const ratio = Math.min(maxDim / w, maxDim / h);
      const out = document.createElement('canvas');
      out.width = Math.round(w * ratio);
      out.height = Math.round(h * ratio);
      out.getContext('2d').drawImage(canvas, 0, 0, out.width, out.height);
      canvas = out;
    }
    const dataUrl = canvas.toDataURL('image/jpeg', 0.82);
    return { dataUrl, b64: dataUrl.split(',')[1], name };
  }

  async function processFiles(fileList) {
    for (const file of Array.from(fileList || [])) {
      if (file.type === 'application/pdf' || /\.pdf$/i.test(file.name)) {
        if (typeof pdfjsLib === 'undefined') {
          alert('PDF.js लोड भएको छैन । कृपया इन्टरनेट जाँच्नुहोस् ।');
          continue;
        }
        const buf = await file.arrayBuffer();
        const pdf = await pdfjsLib.getDocument({ data: buf }).promise;
        for (let p = 1; p <= pdf.numPages; p++) {
          const page = await pdf.getPage(p);
          const vp = page.getViewport({ scale: 1.8 });
          const c = document.createElement('canvas');
          c.width = vp.width; c.height = vp.height;
          await page.render({ canvasContext: c.getContext('2d'), viewport: vp }).promise;
          pages.push(resizeCanvasToPage(c, `${file.name} (पेज ${NepaliUtils.toNepNum(p)})`));
        }
      } else if (file.type.startsWith('image/')) {
        await new Promise((resolve) => {
          const img = new Image();
          img.onload = () => {
            const c = document.createElement('canvas');
            c.width = img.width; c.height = img.height;
            c.getContext('2d').drawImage(img, 0, 0);
            pages.push(resizeCanvasToPage(c, file.name));
            URL.revokeObjectURL(img.src);
            resolve();
          };
          img.onerror = resolve;
          img.src = URL.createObjectURL(file);
        });
      }
    }
  }

  async function rotatePage(idx) {
    const pg = pages[idx];
    if (!pg) return;
    await new Promise((resolve) => {
      const img = new Image();
      img.onload = () => {
        const c = document.createElement('canvas');
        c.width = img.height; c.height = img.width;
        const ctx = c.getContext('2d');
        ctx.translate(c.width / 2, c.height / 2);
        ctx.rotate(Math.PI / 2);
        ctx.drawImage(img, -img.width / 2, -img.height / 2);
        pages[idx] = resizeCanvasToPage(c, pg.name);
        resolve();
      };
      img.onerror = resolve;
      img.src = pg.dataUrl;
    });
  }

  async function runVisionOCR() {
    if (!pages.length) throw new Error('कम्तिमा १ पेज फोटो वा PDF छान्नुहोस् ।');
    if (!DEFAULT_APPS_SCRIPT_URL || !DEFAULT_APPS_SCRIPT_URL.startsWith('https://script.google.com/')) {
      throw new Error('कोडमा सही Apps Script Web App URL (https://script.google.com/macros/s/.../exec) राखिएको छैन ।');
    }
    const images = pages.map(p => p.b64);
    const res = await fetch(DEFAULT_APPS_SCRIPT_URL, {
      method: 'POST',
      body: JSON.stringify({ action: 'ocr_namsari', prompt: OCR_PROMPT, images })
    });
    const rawResp = await res.text();
    if (rawResp.trim().startsWith('<')) {
      throw new Error('Apps Script बाट HTML आयो — Deploy गर्दा "Who has access: Anyone" छ कि जाँच्नुहोस् ।');
    }
    const data = JSON.parse(rawResp);
    if (data.error) throw new Error(data.error.message || JSON.stringify(data.error));
    const rawJsonText = data?.candidates?.[0]?.content?.parts?.[0]?.text || '';
    const cleaned = rawJsonText.replace(/```json|```/gi, '').trim();
    return normalizeExtracted(JSON.parse(cleaned));
  }

  function normalizeExtracted(raw) {
    const mrtks = [];
    const seenM = new Set();
    (raw.mrtks || []).forEach(m => {
      const nm = String(m.name || '').trim();
      const key = normName(nm);
      if (!nm || seenM.has(key)) return;
      seenM.add(key);
      mrtks.push({ name: nm, rel: String(m.rel || '').trim(), dt: normDateBS(m.dt || '') });
    });

    const landowners = [];
    const seenL = new Set();
    (raw.landowners || []).forEach(lo => {
      const nm = String(lo.name || lo || '').replace(/\(एकलौटी\)|\//g, '').trim();
      const key = normName(nm);
      if (!nm || seenL.has(key)) return;
      seenL.add(key);
      const mIdx = mrtks.findIndex(m => normName(m.name) === key);
      landowners.push({
        name: nm,
        note: mIdx >= 0 ? 'मृतक जग्गाधनी' : '',
        fromMrtkIndex: mIdx >= 0 ? mIdx : null,
        linkedMrtkIndex: mIdx >= 0 ? mIdx : null,
        manuallyEdited: mIdx < 0
      });
    });

    // रोपनी र वर्ग मि. नियम: रोपनी > ० भए वर्ग मि. खाली राख्ने
    const landRows = (raw.lands || []).map(l => {
      const rN = NepaliUtils.n2e(l.r), aN = NepaliUtils.n2e(l.a), pN = NepaliUtils.n2e(l.p), dN = NepaliUtils.n2e(l.d);
      const hasRapd = (rN + aN + pN + dN) > 0;
      return {
        vdc: fuzzyMatchVdc(l.vdc),
        ward: NepaliUtils.toNepNum(NepaliUtils.n2e(l.ward || '') || l.ward || ''),
        kitta: NepaliUtils.toNep(String(l.kitta || '').trim()),
        r: hasRapd ? NepaliUtils.toNep(String(l.r ?? '0')) : '',
        a: hasRapd ? NepaliUtils.toNep(String(l.a ?? '0')) : '',
        p: hasRapd ? NepaliUtils.toNep(String(l.p ?? '0')) : '',
        d: hasRapd ? NepaliUtils.toNep(String(l.d ?? '0')) : '',
        sqm: hasRapd ? '' : NepaliUtils.toNep(String(l.sqm ?? ''))
      };
    });

    const apps = (raw.apps || []).map(a => {
      const isFemale = String(a.gender || '').includes('महिला');
      const hasHusband = !!String(a.husband || '').trim();
      const type = isFemale ? (hasHusband ? 'wife' : 'daughter') : 'son';
      return {
        name: String(a.name || '').trim(),
        type,
        f: String((type === 'wife' && hasHusband) ? a.husband : (a.f || '')).trim(),
        gf: String(a.gf || '').trim(),
        dist: String(a.dist || 'सिन्धुपाल्चोक').trim(),
        addr: String(a.addr || '').replace(/गाउँपालिका|नगरपालिका|[\-,]/g, ' ').replace(/\s+/g, ' ').trim(),
        renounce: false
      };
    });

    return {
      darta_no: NepaliUtils.toNep(String(raw.darta_no || '').trim()),
      darta_date: normDateBS(raw.darta_date || ''),
      mrtks,
      landowners,
      landRows,
      apps
    };
  }

  function applyToCaseStore(ex) {
    CaseStore.startNewCase();
    const s = CaseStore.get();
    if (ex.darta_no) s.meta.darta_no = ex.darta_no;
    if (ex.darta_date) s.meta.darta_date = ex.darta_date;

    s.mrtks = JSON.parse(JSON.stringify(ex.mrtks || []));
    s.landowners = JSON.parse(JSON.stringify(ex.landowners || []));
    s.apps = JSON.parse(JSON.stringify(ex.apps || []));

    s.lands = [];
    s.areas = {};
    let hasRapdNonZero = false;

    (ex.landRows || []).forEach(lr => {
      if (!lr.vdc || !lr.kitta) return;
      let grp = s.lands.find(x => x.vdc === lr.vdc && x.ward === lr.ward);
      if (!grp) { grp = { vdc: lr.vdc, ward: lr.ward, ks: [] }; s.lands.push(grp); }
      if (!grp.ks.includes(lr.kitta)) grp.ks.push(lr.kitta);

      const rapdSum = NepaliUtils.n2e(lr.r) + NepaliUtils.n2e(lr.a) + NepaliUtils.n2e(lr.p) + NepaliUtils.n2e(lr.d);
      if (rapdSum > 0) hasRapdNonZero = true;

      s.areas[`${lr.vdc}_${lr.ward}_${lr.kitta}`] = rapdSum > 0
        ? { r: lr.r || '०', a: lr.a || '०', p: lr.p || '०', d: lr.d || '०', sqm: '', rate: 0, path: '', cat: '', percent: '१००' }
        : { r: '', a: '', p: '', d: '', sqm: lr.sqm || '', rate: 0, path: '', cat: '', percent: '१००' };
    });

    s.areaSys = hasRapdNonZero ? 'rapd' : 'sqm';
    if (typeof CaseStore.syncRecsFromLands === 'function') CaseStore.syncRecsFromLands();
    CaseStore.saveCurrentCase(true);
    CaseStore.notifyChange();
  }

  function ensureModalDom() {
    if (document.getElementById('ocrScannerModal')) return;
    const html = `
      <div id="ocrScannerOverlay" style="display:none; position:fixed; inset:0; background:rgba(15,23,42,0.68); z-index:99980;"></div>
      <div id="ocrScannerModal" style="display:none; position:fixed; top:50%; left:50%; transform:translate(-50%,-50%); width:96vw; max-width:960px; max-height:92vh; background:#fff; border-radius:10px; z-index:99981; flex-direction:column; overflow:hidden; box-shadow:0 20px 50px rgba(0,0,0,0.35);">
        <div style="background:#1e3a8a; color:#fff; padding:10px 14px; display:flex; justify-content:space-between; align-items:center;">
          <b style="font-size:16px;">📷 कागजात फोटो / PDF स्क्यानर (Auto Data Fill)</b>
          <button type="button" id="ocr_close_btn" style="background:#ef4444; color:#fff; border:none; border-radius:4px; padding:4px 10px; cursor:pointer; font-weight:bold;">✕</button>
        </div>
        <div id="ocr_body" style="padding:12px; overflow-y:auto; flex:1;"></div>
      </div>
    `;
    document.body.insertAdjacentHTML('beforeend', html);
    document.getElementById('ocr_close_btn').onclick = close;
    document.getElementById('ocrScannerOverlay').onclick = close;
  }

  function renderUI() {
    const body = document.getElementById('ocr_body');
    if (!body) return;
    const isGV = !!(typeof DualCloudSync !== 'undefined' && DualCloudSync.isGroupViewer && DualCloudSync.isGroupViewer());
    const isOffline = !(typeof DualCloudSync !== 'undefined' && DualCloudSync.getCurrentUser());

    body.innerHTML = `
      <div style="display:flex; gap:8px; flex-wrap:wrap; align-items:center; background:#eff6ff; border:1px dashed #3b82f6; padding:10px; border-radius:8px; margin-bottom:10px;">
        <label class="btn btn-blue" style="width:auto; margin:0; padding:8px 14px; cursor:pointer;">
          📷 क्यामेराबाट खिच्नुहोस्
          <input type="file" id="ocr_cam_inp" accept="image/*" capture="environment" multiple style="display:none;">
        </label>
        <label class="btn btn-dark" style="width:auto; margin:0; padding:8px 14px; cursor:pointer;">
          📄 PDF / ग्यालरी अपलोड
          <input type="file" id="ocr_file_inp" accept="application/pdf,image/*" multiple style="display:none;">
        </label>
        <button type="button" id="ocr_run_btn" class="btn btn-green" style="width:auto; margin:0; padding:8px 18px;" ${pages.length ? '' : 'disabled'}>🔍 स्क्यान गरी डाटा निकाल्नुहोस् (${NepaliUtils.toNepNum(pages.length)} पेज)</button>
        ${pages.length ? `<button type="button" id="ocr_clear_btn" class="btn btn-red" style="width:auto; margin:0; padding:8px 12px;">🗑️ सबै हटाउनुहोस्</button>` : ''}
      </div>

      <div id="ocr_status_bar" style="font-size:13.5px; font-weight:700; color:#1e40af; margin-bottom:8px;"></div>

      ${pages.length ? `
        <div style="display:flex; gap:8px; overflow-x:auto; padding-bottom:8px; margin-bottom:10px; border-bottom:1px solid #e2e8f0;">
          ${pages.map((pg, i) => `
            <div style="min-width:115px; border:1px solid #cbd5e1; border-radius:6px; padding:4px; text-align:center; background:#f8fafc;">
              <img src="${pg.dataUrl}" style="width:105px; height:120px; object-fit:cover; border-radius:4px;">
              <div style="font-size:11px; margin:2px 0; overflow:hidden; text-overflow:ellipsis; white-space:nowrap;">${pg.name}</div>
              <div style="display:flex; gap:4px; justify-content:center;">
                <button type="button" class="btn btn-blue ocr-rot" data-i="${i}" style="width:auto; margin:0; padding:2px 6px; font-size:11px;">↻ घुमाउनु</button>
                <button type="button" class="btn btn-red ocr-del" data-i="${i}" style="width:auto; margin:0; padding:2px 6px; font-size:11px;">×</button>
              </div>
            </div>
          `).join('')}
        </div>
      ` : ''}

      ${extracted ? renderEditableReview(extracted, isGV || isOffline) : ''}
    `;

    const onPick = async (ev) => {
      const sb = body.querySelector('#ocr_status_bar');
      if (sb) sb.textContent = '⏳ पेज लोड हुँदैछ...';
      await processFiles(ev.target.files);
      renderUI();
    };
    body.querySelector('#ocr_cam_inp').onchange = onPick;
    body.querySelector('#ocr_file_inp').onchange = onPick;

    body.querySelectorAll('.ocr-rot').forEach(b => {
      b.onclick = async () => { await rotatePage(Number(b.dataset.i)); renderUI(); };
    });
    body.querySelectorAll('.ocr-del').forEach(b => {
      b.onclick = () => { pages.splice(Number(b.dataset.i), 1); renderUI(); };
    });
    const clrBtn = body.querySelector('#ocr_clear_btn');
    if (clrBtn) clrBtn.onclick = () => { pages = []; extracted = null; renderUI(); };

    const runBtn = body.querySelector('#ocr_run_btn');
    if (runBtn) {
      runBtn.onclick = async () => {
        const sb = body.querySelector('#ocr_status_bar');
        runBtn.disabled = true; runBtn.textContent = '⏳ स्क्यान हुँदैछ...';
        if (sb) sb.textContent = '🤖 AI Vision ले नेपाली अक्षर र तालिका पढ्दैछ... (५–१० सेकेन्ड लाग्न सक्छ)';
        try {
          extracted = await runVisionOCR();
          renderUI();
        } catch (err) {
          alert('❌ स्क्यान असफल: ' + (err.message || err));
          renderUI();
        }
      };
    }

    if (extracted) bindReviewEvents(body);
  }

  function renderEditableReview(ex, canPublicSubmit) {
    return `
      <div style="background:#f0fdf4; border:1px solid #86efac; border-radius:8px; padding:10px;">
        <div style="font-weight:700; color:#166534; margin-bottom:8px;">✅ स्क्यान भएको विवरण (पठाउनुअघि यहाँ सच्याउन सकिन्छ):</div>

        <div style="display:grid; grid-template-columns:repeat(auto-fit, minmax(160px, 1fr)); gap:8px; margin-bottom:10px;">
          <div><label>द.नं.:</label><input type="text" id="ex_dno" class="input-box" value="${ex.darta_no || ''}" style="margin:0;"></div>
          <div><label>दर्ता / निवेदन मिति:</label><input type="text" id="ex_ddt" class="input-box bs-date-input" value="${ex.darta_date || ''}" style="margin:0;"></div>
        </div>

        <b>१. मृतक विवरण:</b>
        <div style="margin:4px 0 10px 0;">
          ${ex.mrtks.map((m, i) => `
            <div style="display:grid; grid-template-columns:2fr 1fr 1.2fr auto; gap:6px; margin-bottom:4px;">
              <input type="text" class="input-box ex-m" data-i="${i}" data-f="name" value="${m.name}" placeholder="मृतकको नाम" style="margin:0;">
              <input type="text" class="input-box ex-m" data-i="${i}" data-f="rel" value="${m.rel}" placeholder="नाता" style="margin:0;">
              <input type="text" class="input-box ex-m" data-i="${i}" data-f="dt" value="${m.dt}" placeholder="मृत्यु मिति" style="margin:0;">
              <button type="button" class="btn btn-red ex-del-m" data-i="${i}" style="width:auto; margin:0; padding:4px 8px;">×</button>
            </div>
          `).join('')}
        </div>

        <b>२. जग्गाधनी विवरण:</b>
        <div style="margin:4px 0 10px 0;">
          ${ex.landowners.map((lo, i) => `
            <div style="display:flex; gap:6px; margin-bottom:4px;">
              <input type="text" class="input-box ex-lo" data-i="${i}" value="${lo.name}" style="margin:0;">
              <button type="button" class="btn btn-red ex-del-lo" data-i="${i}" style="width:auto; margin:0; padding:4px 8px;">×</button>
            </div>
          `).join('')}
        </div>

        <b>३ र ४. जग्गा तथा क्षेत्रफल (${NepaliUtils.toNepNum(ex.landRows.length)} कित्ता):</b>
        <div style="overflow-x:auto; margin:4px 0 10px 0;">
          <table class="doc-table" style="font-size:12.5px;">
            <tr><th>गा.वि.स.</th><th>वडा</th><th>कित्ता</th><th>रो</th><th>आ</th><th>पै</th><th>दा</th><th>व.मि.</th><th>×</th></tr>
            ${ex.landRows.map((lr, i) => `
              <tr>
                <td><input type="text" class="input-box ex-lr" data-i="${i}" data-f="vdc" value="${lr.vdc}" style="margin:0; min-width:90px;"></td>
                <td><input type="text" class="input-box ex-lr" data-i="${i}" data-f="ward" value="${lr.ward}" style="margin:0; width:45px;"></td>
                <td><input type="text" class="input-box ex-lr" data-i="${i}" data-f="kitta" value="${lr.kitta}" style="margin:0; width:65px;"></td>
                <td><input type="text" class="input-box ex-lr" data-i="${i}" data-f="r" value="${lr.r}" style="margin:0; width:45px;"></td>
                <td><input type="text" class="input-box ex-lr" data-i="${i}" data-f="a" value="${lr.a}" style="margin:0; width:45px;"></td>
                <td><input type="text" class="input-box ex-lr" data-i="${i}" data-f="p" value="${lr.p}" style="margin:0; width:45px;"></td>
                <td><input type="text" class="input-box ex-lr" data-i="${i}" data-f="d" value="${lr.d}" style="margin:0; width:45px;"></td>
                <td><input type="text" class="input-box ex-lr" data-i="${i}" data-f="sqm" value="${lr.sqm}" style="margin:0; width:75px;"></td>
                <td><button type="button" class="btn btn-red ex-del-lr" data-i="${i}" style="width:auto; margin:0; padding:2px 6px;">×</button></td>
              </tr>
            `).join('')}
          </table>
        </div>

        <b>५. निवेदक विवरण (${NepaliUtils.toNepNum(ex.apps.length)} जना):</b>
        <div style="overflow-x:auto; margin:4px 0 12px 0;">
          <table class="doc-table" style="font-size:12.5px;">
            <tr><th>नाम थर</th><th>नाता</th><th>बाबु / पति</th><th>बाजे / ससुरा</th><th>जिल्ला</th><th>ठेगाना</th><th>×</th></tr>
            ${ex.apps.map((ap, i) => `
              <tr>
                <td><input type="text" class="input-box ex-ap" data-i="${i}" data-f="name" value="${ap.name}" style="margin:0; min-width:120px;"></td>
                <td>
                  <select class="input-box ex-ap" data-i="${i}" data-f="type" style="margin:0; width:auto;">
                    <option value="son" ${ap.type==='son'?'selected':''}>छोरा</option>
                    <option value="daughter" ${ap.type==='daughter'?'selected':''}>छोरी</option>
                    <option value="wife" ${ap.type==='wife'?'selected':''}>पत्नी</option>
                  </select>
                </td>
                <td><input type="text" class="input-box ex-ap" data-i="${i}" data-f="f" value="${ap.f}" style="margin:0; min-width:110px;"></td>
                <td><input type="text" class="input-box ex-ap" data-i="${i}" data-f="gf" value="${ap.gf}" style="margin:0; min-width:110px;"></td>
                <td><input type="text" class="input-box ex-ap" data-i="${i}" data-f="dist" value="${ap.dist}" style="margin:0; width:95px;"></td>
                <td><input type="text" class="input-box ex-ap" data-i="${i}" data-f="addr" value="${ap.addr}" style="margin:0; min-width:110px;"></td>
                <td><button type="button" class="btn btn-red ex-del-ap" data-i="${i}" style="width:auto; margin:0; padding:2px 6px;">×</button></td>
              </tr>
            `).join('')}
          </table>
        </div>

        <div style="display:flex; gap:10px; justify-content:flex-end; flex-wrap:wrap;">
          <button type="button" id="ex_load_form" class="btn btn-blue" style="width:auto; margin:0; padding:9px 18px;">📝 फारममा भर्नुहोस् (Edit & Save)</button>
          ${canPublicSubmit ? `<button type="button" id="ex_send_office" class="btn btn-amber" style="width:auto; margin:0; padding:9px 18px;">📤 सिधै कार्यालयमा पेश गर्नुहोस्</button>` : ''}
        </div>
      </div>
    `;
  }

  function bindReviewEvents(body) {
    body.querySelector('#ex_dno').oninput = e => { extracted.darta_no = e.target.value; };
    body.querySelector('#ex_ddt').oninput = e => { extracted.darta_date = e.target.value; };
    body.querySelectorAll('.ex-m').forEach(el => { el.oninput = () => { extracted.mrtks[Number(el.dataset.i)][el.dataset.f] = el.value; }; });
    body.querySelectorAll('.ex-del-m').forEach(b => { b.onclick = () => { extracted.mrtks.splice(Number(b.dataset.i), 1); renderUI(); }; });
    body.querySelectorAll('.ex-lo').forEach(el => { el.oninput = () => { extracted.landowners[Number(el.dataset.i)].name = el.value; }; });
    body.querySelectorAll('.ex-del-lo').forEach(b => { b.onclick = () => { extracted.landowners.splice(Number(b.dataset.i), 1); renderUI(); }; });
    body.querySelectorAll('.ex-lr').forEach(el => { el.oninput = () => { extracted.landRows[Number(el.dataset.i)][el.dataset.f] = el.value; }; });
    body.querySelectorAll('.ex-del-lr').forEach(b => { b.onclick = () => { extracted.landRows.splice(Number(b.dataset.i), 1); renderUI(); }; });
    body.querySelectorAll('.ex-ap').forEach(el => { el.onchange = el.oninput = () => { extracted.apps[Number(el.dataset.i)][el.dataset.f] = el.value; }; });
    body.querySelectorAll('.ex-del-ap').forEach(b => { b.onclick = () => { extracted.apps.splice(Number(b.dataset.i), 1); renderUI(); }; });

    body.querySelector('#ex_load_form').onclick = () => {
      applyToCaseStore(extracted);
      close();
      if (typeof DataEntryModal !== 'undefined') DataEntryModal.open('nivedak');
    };
    const sendBtn = body.querySelector('#ex_send_office');
    if (sendBtn) {
      sendBtn.onclick = () => {
        applyToCaseStore(extracted);
        close();
        if (typeof global.openPublicSubmitModal === 'function') global.openPublicSubmitModal();
      };
    }
  }

  function open() {
    ensureModalDom();
    renderUI();
    document.getElementById('ocrScannerOverlay').style.display = 'block';
    document.getElementById('ocrScannerModal').style.display = 'flex';
  }

  function close() {
    const ov = document.getElementById('ocrScannerOverlay');
    const md = document.getElementById('ocrScannerModal');
    if (ov) ov.style.display = 'none';
    if (md) md.style.display = 'none';
  }

  global.NamsariOCRScanner = { open, close };
})(window);
// File: reuse/nepali_utils.js
(function (global) {
  const NEP_DIGITS = ['०', '१', '२', '३', '४', '५', '६', '७', '८', '९'];
  const SESSION_ACTIVE_CASE_KEY = 'bhumi_active_session_case_v1';

  function toNep(n) {
    if (n === null || n === undefined || n === "") return "";
    return n.toString().replace(/\d/g, d => NEP_DIGITS[Number(d)]).replace(/\./g, "।");
  }

  function toNepNum(n) {
    if (n === null || n === undefined || n === "") return "";
    return n.toString().replace(/\d/g, d => NEP_DIGITS[Number(d)]);
  }

  function toEngStr(s) {
    return String(s ?? "").replace(/[०-९]/g, d => NEP_DIGITS.indexOf(d));
  }

  function n2e(s) {
    if (s === null || s === undefined || s === "") return 0;
    const cleaned = toEngStr(s).replace(/,/g, '').trim();
    return parseFloat(cleaned) || 0;
  }

  function nepJoin(arr) {
    const a = [...(arr || [])].filter(Boolean);
    if (!a.length) return "";
    if (a.length === 1) return a[0];
    const last = a.pop();
    return a.join(', ') + ' र ' + last;
  }

  function numberToNepaliWords(num) {
    if (!num || Number(num) === 0) return "शुन्य";
    const N = ["", "एक", "दुई", "तीन", "चार", "पाँच", "छ", "सात", "आठ", "नौ", "दस",
      "एघार", "बाह्र", "तेह्र", "चौध", "पन्ध्र", "सोह्र", "सत्र", "अठार", "उन्नाइस", "बीस",
      "एक्काइस", "बाइस", "तेइस", "चौबीस", "पच्चीस", "छब्बीस", "सत्ताइस", "अठ्ठाइस", "उनन्तीस", "तीस",
      "एकतीस", "बत्तीस", "तेत्तीस", "चौँतीस", "पैंतीस", "छत्तीस", "सैंतीस", "अठतीस", "उनन्चालीस", "चालीस",
      "एकचालीस", "बयालीस", "त्रिचालीस", "चवालीस", "पैँतालीस", "छयालीस", "सत्चालीस", "अठचालीस", "उनन्चास", "पचास",
      "एकाउन्न", "बाउन्न", "त्रिपन्न", "चवन्न", "पचपन्न", "छपन्न", "सन्ताउन्न", "अन्ठाउन्न", "उनन्साठी", "साठी",
      "एकसट्ठी", "बैसट्ठी", "त्रिसट्ठी", "चौसट्ठी", "पैंसट्ठी", "छैंसट्ठी", "सडसट्ठी", "अठसट्ठी", "उनन्सत्तरी", "सत्तरी",
      "एकहत्तर", "बहत्तर", "त्रिहत्तर", "चौरहत्तर", "पचहत्तर", "छयहत्तर", "सतहत्तर", "अठहत्तर", "उनासी", "अस्सी",
      "एकासी", "बयासी", "त्रियासी", "चौरासी", "पचासी", "छयासी", "सतासी", "अठासी", "उनान्नब्बे", "नब्बे",
      "एकान्नब्बे", "बयान्नब्बे", "त्रियान्नब्बे", "चौरान्नब्बे", "पन्चान्नब्बे", "छयान्नब्बे", "सन्तानब्बे", "अन्ठाउन्नब्बे", "उनान्सय"];
    N[98] = "अन्ठान्नब्बे";
    let n = Math.floor(Number(num)), w = "";
    const arba = Math.floor(n / 1e9); n %= 1e9;
    const cr = Math.floor(n / 1e7); n %= 1e7;
    const lk = Math.floor(n / 1e5); n %= 1e5;
    const th = Math.floor(n / 1e3); n %= 1e3;
    const hn = Math.floor(n / 100); n %= 100;
    if (arba > 0) w += N[arba] + " अर्ब ";
    if (cr > 0) w += N[cr] + " करोड ";
    if (lk > 0) w += N[lk] + " लाख ";
    if (th > 0) w += N[th] + " हजार ";
    if (hn > 0) w += N[hn] + " सय ";
    if (n > 0) w += N[n];
    return w.trim();
  }

  function computeAaba(bsDateStr) {
    const parts = toEngStr(bsDateStr).split(/[।/.\-]/).filter(Boolean);
    if (parts.length < 2) return "";
    const year = parseInt(parts[0], 10), month = parseInt(parts[1], 10);
    if (isNaN(year) || isNaN(month)) return "";
    const yy = year % 100;
    return month <= 3
      ? String(yy - 1).padStart(2, '0') + String(yy).padStart(2, '0')
      : String(yy).padStart(2, '0') + String(yy + 1).padStart(2, '0');
  }

  function buildUniqueId(dartaNo, dartaDateBS) {
    const d = toEngStr(dartaNo).trim();
    const aaba = computeAaba(dartaDateBS);
    return {
      uid: (d && aaba) ? `${d}-${aaba}` : "",
      uidNep: (d && aaba) ? `${toNepNum(d)}-${toNepNum(aaba)}` : "",
      dartaAscii: d,
      aaba
    };
  }

  // कार्यालयको ठेगानाबाट Office Code (उदा: "चौतारा, सिन्धुपाल्चोक" -> "चौतारा_सिन्धुपाल्चोक")
  function buildOfficeCodeFromAddress(addr) {
    return String(addr || "")
      .trim()
      .replace(/[,\s]+/g, "_")
      .replace(/^_+|_+$/g, "");
  }

  // ========================================================================
  // Bottom-Right Draggable टिपोट बार (निवेदक | टिप्पणी प्रकार | Unique ID)
  // sessionStorage मा मात्र रहने (Reload गर्दा रहने, ब्राउजर बन्द गर्दा रिसेट हुने)
  // ========================================================================
// File: reuse/nepali_utils.js
(function (global) {
  const NEP_DIGITS = ['०', '१', '२', '३', '४', '५', '६', '७', '८', '९'];
  const SESSION_ACTIVE_CASE_KEY = 'bhumi_active_session_case_v1';

  function toNep(n) {
    if (n === null || n === undefined || n === "") return "";
    return n.toString().replace(/\d/g, d => NEP_DIGITS[Number(d)]).replace(/\./g, "।");
  }
  function toNepNum(n) {
    if (n === null || n === undefined || n === "") return "";
    return n.toString().replace(/\d/g, d => NEP_DIGITS[Number(d)]);
  }
  function toEngStr(s) {
    return String(s ?? "").replace(/[०-९]/g, d => NEP_DIGITS.indexOf(d));
  }
  function n2e(s) {
    if (s === null || s === undefined || s === "") return 0;
    const cleaned = toEngStr(s).replace(/,/g, '').trim();
    return parseFloat(cleaned) || 0;
  }
  function nepJoin(arr) {
    const a = [...(arr || [])].filter(Boolean);
    if (!a.length) return "";
    if (a.length === 1) return a[0];
    const last = a.pop();
    return a.join(', ') + ' र ' + last;
  }
  function numberToNepaliWords(num) {
    if (!num || Number(num) === 0) return "शुन्य";
    const N = ["", "एक", "दुई", "तीन", "चार", "पाँच", "छ", "सात", "आठ", "नौ", "दस",
      "एघार", "बाह्र", "तेह्र", "चौध", "पन्ध्र", "सोह्र", "सत्र", "अठार", "उन्नाइस", "बीस",
      "एक्काइस", "बाइस", "तेइस", "चौबीस", "पच्चीस", "छब्बीस", "सत्ताइस", "अठ्ठाइस", "उनन्तीस", "तीस",
      "एकतीस", "बत्तीस", "तेत्तीस", "चौँतीस", "पैंतीस", "छत्तीस", "सैंतीस", "अठतीस", "उनन्चालीस", "चालीस",
      "एकचालीस", "बयालीस", "त्रिचालीस", "चवालीस", "पैँतालीस", "छयालीस", "सत्चालीस", "अठचालीस", "उनन्चास", "पचास",
      "एकाउन्न", "बाउन्न", "त्रिपन्न", "चवन्न", "पचपन्न", "छपन्न", "सन्ताउन्न", "अन्ठाउन्न", "उनन्साठी", "साठी",
      "एकसट्ठी", "बैसट्ठी", "त्रिसट्ठी", "चौसट्ठी", "पैंसट्ठी", "छैंसट्ठी", "सडसट्ठी", "अठसट्ठी", "उनन्सत्तरी", "सत्तरी",
      "एकहत्तर", "बहत्तर", "त्रिहत्तर", "चौरहत्तर", "पचहत्तर", "छयहत्तर", "सतहत्तर", "अठहत्तर", "उनासी", "अस्सी",
      "एकासी", "बयासी", "त्रियासी", "चौरासी", "पचासी", "छयासी", "सतासी", "अठासी", "उनान्नब्बे", "नब्बे",
      "एकान्नब्बे", "बयान्नब्बे", "त्रियान्नब्बे", "चौरान्नब्बे", "पन्चान्नब्बे", "छयान्नब्बे", "सन्तानब्बे", "अन्ठान्नब्बे", "उनान्सय"];
    let n = Math.floor(Number(num)), w = "";
    const arba = Math.floor(n / 1e9); n %= 1e9;
    const cr = Math.floor(n / 1e7); n %= 1e7;
    const lk = Math.floor(n / 1e5); n %= 1e5;
    const th = Math.floor(n / 1e3); n %= 1e3;
    const hn = Math.floor(n / 100); n %= 100;
    if (arba > 0) w += N[arba] + " अर्ब ";
    if (cr > 0) w += N[cr] + " करोड ";
    if (lk > 0) w += N[lk] + " लाख ";
    if (th > 0) w += N[th] + " हजार ";
    if (hn > 0) w += N[hn] + " सय ";
    if (n > 0) w += N[n];
    return w.trim();
  }
  function computeAaba(bsDateStr) {
    const parts = toEngStr(bsDateStr).split(/[।/.\-]/).filter(Boolean);
    if (parts.length < 2) return "";
    const year = parseInt(parts[0], 10), month = parseInt(parts[1], 10);
    if (isNaN(year) || isNaN(month)) return "";
    const yy = year % 100;
    return month <= 3
      ? String(yy - 1).padStart(2, '0') + String(yy).padStart(2, '0')
      : String(yy).padStart(2, '0') + String(yy + 1).padStart(2, '0');
  }
  function buildUniqueId(dartaNo, dartaDateBS) {
    const d = toEngStr(dartaNo).trim();
    const aaba = computeAaba(dartaDateBS);
    return {
      uid: (d && aaba) ? `${d}-${aaba}` : "",
      uidNep: (d && aaba) ? `${toNepNum(d)}-${toNepNum(aaba)}` : "",
      dartaAscii: d,
      aaba
    };
  }
  function buildOfficeCodeFromAddress(addr) {
    return String(addr || "").trim().replace(/[,\s]+/g, "_").replace(/^_+|_+$/g, "");
  }

  // Bottom-Right Draggable टिपोट + क्लिक गर्दा सानो टिपोट Popup
  const FloatingTipot = {
    _getTipotFn: null,
    _onSaveTipotFn: null,

    init: function (tippaniTypeLabel, opts = {}) {
      this.tippaniType = tippaniTypeLabel || "नामसारी";
      this._getTipotFn = opts.getTipot || (() => ({ missingDocs: [], notes: '' }));
      this._onSaveTipotFn = opts.onSaveTipot || (() => {});

      if (!document.getElementById('floatingTipotStyle')) {
        const style = document.createElement('style');
        style.id = 'floatingTipotStyle';
        style.textContent = `
          #floatingTipotBar {
            position: fixed; right: 16px; bottom: 16px; z-index: 1500;
            display: none; align-items: center; gap: 9px;
            background: linear-gradient(135deg, #0f172a, #1e3a8a); color: #fff;
            padding: 7px 12px; border-radius: 999px; border: 1.5px solid #60a5fa;
            box-shadow: 0 8px 24px rgba(15, 23, 42, 0.38); cursor: grab;
            user-select: none; font-family: 'Mukta', sans-serif; font-size: 13px; max-width: 92vw;
          }
          #floatingTipotBar:active { cursor: grabbing; }
          .tipot-left { font-weight: 700; color: #fef08a; max-width: 160px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
          .tipot-mid { background: #2563eb; padding: 1px 8px; border-radius: 12px; font-size: 11px; font-weight: 700; white-space: nowrap; }
          .tipot-right { background: #065f46; border: 1px solid #34d399; padding: 1px 8px; border-radius: 12px; font-size: 12px; font-weight: 700; color: #d1fae5; white-space: nowrap; }
          .tipot-dot { background: #ef4444; color: #fff; font-size: 10px; font-weight: 700; padding: 0 5px; border-radius: 10px; display: none; }

          #floatingTipotPopup {
            position: fixed; right: 16px; bottom: 62px; z-index: 1550;
            width: 390px; max-width: 94vw; max-height: 75vh; overflow-y: auto;
            background: #fff; border: 2px solid #2563eb; border-radius: 10px;
            box-shadow: 0 14px 36px rgba(15, 23, 42, 0.32); display: none;
            font-family: 'Mukta', sans-serif;
          }
          .tp-head { background: #0f172a; color: #fff; padding: 8px 12px; display: flex; justify-content: space-between; align-items: center; font-weight: 700; font-size: 13.5px; }
          .tp-body { padding: 10px 12px; font-size: 12.5px; }
          .tp-sec { background: #f8fafc; border: 1px solid #cbd5e1; border-radius: 7px; padding: 8px; margin-bottom: 8px; }
          @media print { #floatingTipotBar, #floatingTipotPopup { display: none !important; } }
        `;
        document.head.appendChild(style);
      }

      if (!document.getElementById('floatingTipotBar')) {
        const bar = document.createElement('div');
        bar.id = 'floatingTipotBar';
        bar.title = 'सार्न तान्नुहोस् | टिपोट खोल्न क्लिक गर्नुहोस्';
        bar.innerHTML = `
          <span style="opacity:0.75;">⠿</span>
          <span class="tipot-left" id="tipotApplicant">-</span>
          <span class="tipot-mid" id="tipotType">${this.tippaniType}</span>
          <span class="tipot-right" id="tipotUid">-</span>
          <span class="tipot-dot" id="tipotBadgeCount">०</span>
        `;
        document.body.appendChild(bar);

        const pop = document.createElement('div');
        pop.id = 'floatingTipotPopup';
        pop.innerHTML = `
          <div class="tp-head">
            <span>📝 फाइल टिपोट (<span id="tpPopupUid">-</span>)</span>
            <button type="button" id="tpCloseBtn" style="background:#ef4444; color:#fff; border:none; border-radius:4px; padding:2px 8px; cursor:pointer; font-weight:bold;">✕</button>
          </div>
          <div class="tp-body">
            <div class="tp-sec" style="background:#fff7ed; border-color:#fdba74;">
              <div style="font-weight:700; color:#9a3412; margin-bottom:4px;">१. थप्नुपर्ने कागजात विवरण</div>
              <div style="display:grid; grid-template-columns:1fr 1fr auto; gap:5px; margin-bottom:6px;">
                <input type="text" id="tpDocName" class="input-box" placeholder="कागजातको नाम" style="margin:0; font-size:12.5px;">
                <input type="text" id="tpDocRemark" class="input-box" placeholder="कैफियत" style="margin:0; font-size:12.5px;">
                <button type="button" id="tpAddDocBtn" class="btn btn-amber" style="width:auto; margin:0; padding:4px 9px;">+</button>
              </div>
              <div id="tpDocList"></div>
            </div>
            <div class="tp-sec" style="background:#eff6ff; border-color:#bfdbfe; margin-bottom:0;">
              <div style="font-weight:700; color:#1e40af; margin-bottom:4px;">२. अन्य टिपोट</div>
              <textarea id="tpNotes" class="input-box" style="height:70px; margin:0; font-size:12.5px;" placeholder="यस फाइल सम्बन्धी अन्य विशेष टिपोट लेख्नुहोस्..."></textarea>
            </div>
          </div>
        `;
        document.body.appendChild(pop);

        this._bindPopupEvents();
        this._makeDraggableAndClickable(bar, () => this.togglePopup());
      }
    },

    _bindPopupEvents: function () {
      const pop = document.getElementById('floatingTipotPopup');
      pop.querySelector('#tpCloseBtn').onclick = () => { pop.style.display = 'none'; };
      pop.querySelector('#tpAddDocBtn').onclick = () => {
        const name = pop.querySelector('#tpDocName').value.trim();
        const remark = pop.querySelector('#tpDocRemark').value.trim();
        if (!name) return;
        const data = this._getTipotFn();
        data.missingDocs = data.missingDocs || [];
        data.missingDocs.push({ name, remark, done: false });
        pop.querySelector('#tpDocName').value = '';
        pop.querySelector('#tpDocRemark').value = '';
        this._onSaveTipotFn(data);
        this.renderPopup();
      };
      pop.querySelector('#tpNotes').oninput = e => {
        const data = this._getTipotFn();
        data.notes = e.target.value;
        this._onSaveTipotFn(data);
      };
    },

    renderPopup: function () {
      const pop = document.getElementById('floatingTipotPopup');
      if (!pop) return;
      const data = this._getTipotFn();
      const docs = data.missingDocs || [];
      pop.querySelector('#tpNotes').value = data.notes || '';
      pop.querySelector('#tpDocList').innerHTML = docs.map((d, i) => `
        <div class="item-list" style="background:#fff; padding:4px 6px;">
          <label style="display:flex; align-items:center; gap:5px; margin:0; font-weight:normal; cursor:pointer;">
            <input type="checkbox" data-tdone="${i}" ${d.done ? 'checked' : ''}>
            <span style="${d.done ? 'text-decoration:line-through; color:#64748b;' : ''}"><b>${d.name}</b>${d.remark ? ` <small>(${d.remark})</small>` : ''}</span>
          </label>
          <span class="del-btn" data-tdel="${i}">×</span>
        </div>
      `).join('') || '<small style="color:#64748b;">थप्नुपर्ने कागजात छैन ।</small>';

      pop.querySelectorAll('[data-tdone]').forEach(cb => {
        cb.onchange = () => {
          docs[Number(cb.dataset.tdone)].done = cb.checked;
          this._onSaveTipotFn(data);
          this.renderPopup();
        };
      });
      pop.querySelectorAll('[data-tdel]').forEach(btn => {
        btn.onclick = () => {
          docs.splice(Number(btn.dataset.tdel), 1);
          this._onSaveTipotFn(data);
          this.renderPopup();
        };
      });
    },

    togglePopup: function () {
      const pop = document.getElementById('floatingTipotPopup');
      if (!pop) return;
      if (pop.style.display === 'block') { pop.style.display = 'none'; return; }
      this.renderPopup();
      pop.style.display = 'block';
    },

    update: function ({ applicantName, tippaniType, uniqueId, isSelected }) {
      const bar = document.getElementById('floatingTipotBar');
      if (!bar) return;
      if (!isSelected && !uniqueId && !applicantName) {
        bar.style.display = 'none';
        const pop = document.getElementById('floatingTipotPopup');
        if (pop) pop.style.display = 'none';
        return;
      }
      bar.style.display = 'flex';
      document.getElementById('tipotApplicant').innerText = applicantName || "निवेदक खाली";
      document.getElementById('tipotType').innerText = tippaniType || this.tippaniType || "नामसारी";
      document.getElementById('tipotUid').innerText = uniqueId ? toNepNum(uniqueId) : "नयाँ फाइल";
      const popUid = document.getElementById('tpPopupUid');
      if (popUid) popUid.innerText = uniqueId ? toNepNum(uniqueId) : "नयाँ फाइल";

      const data = this._getTipotFn();
      const pendingCount = (data.missingDocs || []).filter(d => !d.done).length + (data.notes?.trim() ? 1 : 0);
      const badge = document.getElementById('tipotBadgeCount');
      if (badge) {
        badge.style.display = pendingCount > 0 ? 'inline-block' : 'none';
        badge.innerText = toNepNum(pendingCount);
      }
    },

    saveSessionCase: function (snapshot) {
      try { sessionStorage.setItem(SESSION_ACTIVE_CASE_KEY, JSON.stringify(snapshot)); } catch {}
    },
    loadSessionCase: function () {
      try { const raw = sessionStorage.getItem(SESSION_ACTIVE_CASE_KEY); return raw ? JSON.parse(raw) : null; }
      catch { return null; }
    },
    clearSessionCase: function () { sessionStorage.removeItem(SESSION_ACTIVE_CASE_KEY); },

    _makeDraggableAndClickable: function (el, onClickCb) {
      let dragging = false, moved = false, startX = 0, startY = 0, origLeft = 0, origTop = 0;

      const onDown = (clientX, clientY) => {
        dragging = true; moved = false;
        const rect = el.getBoundingClientRect();
        el.style.left = rect.left + 'px'; el.style.top = rect.top + 'px';
        el.style.right = 'auto'; el.style.bottom = 'auto';
        startX = clientX; startY = clientY;
        origLeft = rect.left; origTop = rect.top;
      };
      const onMove = (clientX, clientY) => {
        if (!dragging) return;
        if (Math.abs(clientX - startX) > 5 || Math.abs(clientY - startY) > 5) moved = true;
        if (!moved) return;
        const nx = Math.max(4, Math.min(window.innerWidth - el.offsetWidth - 4, origLeft + (clientX - startX)));
        const ny = Math.max(4, Math.min(window.innerHeight - el.offsetHeight - 4, origTop + (clientY - startY)));
        el.style.left = nx + 'px'; el.style.top = ny + 'px';
      };
      const onUp = () => {
        if (dragging && !moved && typeof onClickCb === 'function') onClickCb();
        dragging = false;
      };

      el.addEventListener('mousedown', e => onDown(e.clientX, e.clientY));
      document.addEventListener('mousemove', e => onMove(e.clientX, e.clientY));
      document.addEventListener('mouseup', onUp);

      el.addEventListener('touchstart', e => { if (e.touches[0]) onDown(e.touches[0].clientX, e.touches[0].clientY); }, { passive: true });
      document.addEventListener('touchmove', e => { if (dragging && e.touches[0]) onMove(e.touches[0].clientX, e.touches[0].clientY); }, { passive: true });
      document.addEventListener('touchend', onUp);
    }
  };

  global.NepaliUtils = {
    toNep, toNepNum, toEngStr, n2e, nepJoin, numberToNepaliWords,
    computeAaba, buildUniqueId, buildOfficeCodeFromAddress, FloatingTipot
  };
})(window);
})(window);
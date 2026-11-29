// File: reuse/doc_common.js
// सबै डकुमेन्ट ट्याबहरूमा reuse/letterhead.js, A4 Print (1.2" left, 0.7" other), Mukta 14pt, Word Export र Data Sync साझा रूपमा चलाउने मोड्युल

const DocCommon = (function () {
  const MAIN_RECORDS_KEY = "bhumi_land_records_v1";
  const ACTIVE_RECORD_KEY = "bhumi_active_record_id";
  const NEP_DIGITS = ['०', '१', '२', '३', '४', '५', '६', '७', '८', '९'];

  let _options = {
    letterhead: true,
    letterheadContainerId: "letterhead-container",
    previewId: "print-preview",
    onRecordLoad: null
  };
  let _currentRecord = null;
  let _lhLoadTried = false;

  function toNepaliDigits(str) {
    return String(str || "").replace(/[0-9]/g, d => NEP_DIGITS[Number(d)]);
  }

  function escapeHtml(text) {
    return String(text || "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function joinWithRa(arr) {
    const clean = (arr || []).map(s => String(s || "").trim()).filter(Boolean);
    if (clean.length === 0) return "";
    if (clean.length === 1) return clean[0];
    return clean.slice(0, -1).join(", ") + " र " + clean[clean.length - 1];
  }

  function handleDateInput(el) {
    const val = toNepaliDigits(el.value);
    let digits = "";
    for (const ch of val) {
      if (/[०-९]/.test(ch)) digits += ch;
    }
    digits = digits.slice(0, 8);
    let formatted = "";
    if (digits.length > 4) {
      formatted = digits.slice(0, 4) + "।" + digits.slice(4, 6);
      if (digits.length > 6) formatted += "।" + digits.slice(6, 8);
    } else {
      formatted = digits;
    }
    if (el.value !== formatted) el.value = formatted;
  }

  function convertDomDigitsToNepali(rootEl) {
    if (!rootEl) return;
    const walker = document.createTreeWalker(rootEl, NodeFilter.SHOW_TEXT, null, false);
    let node;
    while ((node = walker.nextNode())) {
      const tag = node.parentNode ? node.parentNode.tagName : "";
      if (tag === "SCRIPT" || tag === "STYLE") continue;
      if (/[0-9]/.test(node.nodeValue)) {
        node.nodeValue = toNepaliDigits(node.nodeValue);
      }
    }
  }

  // १. reuse/letterhead.js बाट लेटरहेड लोड तथा रेन्डर गर्ने
  function renderLetterhead(containerId = _options.letterheadContainerId) {
    const container = document.getElementById(containerId);
    if (!container) return;

    if (typeof CommonHeader !== "undefined" && typeof CommonHeader.render === "function") {
      CommonHeader.render(containerId);
      return;
    }

    // यदि HTML मा <script src="reuse/letterhead.js"> छुट्यो वा पाथ फरक पर्यो भने अटो-लोड गर्ने
    if (!_lhLoadTried) {
      _lhLoadTried = true;
      const paths = ["reuse/letterhead.js", "/reuse/letterhead.js", "../reuse/letterhead.js"];
      let idx = 0;
      function tryNext() {
        if (typeof CommonHeader !== "undefined" || idx >= paths.length) return;
        const sc = document.createElement("script");
        sc.src = paths[idx++];
        sc.onload = () => {
          if (typeof CommonHeader !== "undefined" && typeof CommonHeader.render === "function") {
            CommonHeader.render(containerId);
          }
        };
        sc.onerror = tryNext;
        document.head.appendChild(sc);
      }
      tryNext();
    }
  }

  // २. सबै ट्याबको लागि एकैनासको A4 (1.2" left, 0.7" other) र Mukta 14pt CSS
  function injectBaseCSS() {
    if (document.getElementById("doc-common-base-css")) return;
    const style = document.createElement("style");
    style.id = "doc-common-base-css";
    style.textContent = `
      * { box-sizing: border-box; }
      body, html {
        margin: 0; padding: 0; height: 100%;
        font-family: 'Mukta', 'Kalimati', 'Mangal', sans-serif;
        background: #eef2f5;
      }
      .main-container { display: flex; height: 100vh; overflow: hidden; }
      .form-pane {
        flex: 1; min-width: 280px; overflow-y: auto; background: #fff;
        padding: 16px; border-right: 1px solid #cbd5e1;
        box-shadow: 2px 0 5px rgba(0,0,0,0.06); z-index: 10;
      }
      .preview-pane {
        flex: 0 0 calc(210mm + 24px); background: #525659; padding: 12px;
        overflow-y: auto; overflow-x: auto; display: flex;
        justify-content: center; align-items: flex-start;
      }
      #print-preview {
        background: #fff; width: 210mm; min-width: 210mm; min-height: 297mm;
        padding: 0.7in 0.7in 0.7in 1.2in;
        box-shadow: 0 0 15px rgba(0,0,0,0.45);
        font-family: 'Mukta', 'Kalimati', 'Mangal', sans-serif;
        font-size: 14pt; line-height: 1.65; color: #000;
        margin-bottom: 40px; text-align: justify;
      }
      @media (max-width: 1040px) {
        .main-container { flex-direction: column; height: auto; overflow: visible; }
        .form-pane { min-width: 100%; border-right: none; border-bottom: 2px solid #cbd5e1; }
        .preview-pane { flex: none; width: 100%; }
      }
      .pane-title {
        margin: 0 0 10px 0; font-size: 17px; color: #1e3a8a;
        border-bottom: 2px solid #dbeafe; padding-bottom: 6px;
        display: flex; justify-content: space-between; align-items: center;
      }
      .sync-box {
        background: #eff6ff; border: 1px solid #93c5fd;
        border-radius: 6px; padding: 10px; margin-bottom: 12px;
      }
      .form-group { margin-bottom: 12px; }
      .form-pane label { display: block; font-weight: 600; font-size: 13px; color: #334155; margin-bottom: 4px; }
      .form-pane input[type="text"], .form-pane select, .form-pane textarea {
        width: 100%; padding: 8px 10px; border: 1px solid #cbd5e1; border-radius: 6px;
        font-family: inherit; font-size: 13.5px; color: #0f172a; background: #fff;
      }
      .form-pane input:focus, .form-pane select:focus, .form-pane textarea:focus {
        outline: none; border-color: #1e40af; box-shadow: 0 0 0 3px rgba(30,64,175,0.12);
      }
      .btn {
        padding: 8px 12px; border: none; border-radius: 5px; cursor: pointer;
        font-family: inherit; font-size: 13px; font-weight: 600;
        display: inline-flex; align-items: center; justify-content: center; gap: 6px;
      }
      .btn-primary { background: #1e40af; color: #fff; }
      .btn-success { background: #15803d; color: #fff; }
      .btn-outline { background: #fff; color: #0f172a; border: 1px solid #cbd5e1; }
      .btn-print { background: #334155; color: #fff; width: 100%; padding: 11px; font-size: 15px; margin-top: 10px; }
      .btn-word { background: #1e3a8a; color: #fff; width: 100%; padding: 11px; font-size: 15px; margin-top: 8px; }
      .btn-sm { padding: 5px 10px; font-size: 12px; }
      .doc-table { width: 100%; border-collapse: collapse; font-size: 12pt; margin: 10px 0 14px; }
      .doc-table th, .doc-table td { border: 1px solid #000; padding: 5px; text-align: center; vertical-align: middle; }
      .doc-table th { background: #f3f4f6; font-weight: 700; }
      @media print {
        .form-pane, .no-print { display: none !important; }
        .preview-pane { display: block !important; padding: 0 !important; background: #fff !important; overflow: visible !important; }
        .main-container { display: block !important; height: auto !important; }
        #print-preview { width: 100% !important; min-width: 0 !important; height: auto !important; box-shadow: none !important; margin: 0 !important; padding: 0 !important; }
        @page { size: A4; margin: 0.7in 0.7in 0.7in 1.2in; }
        thead { display: table-header-group; }
        tr { page-break-inside: avoid; }
      }
    `;
    document.head.appendChild(style);
  }

  // ३. Word (.doc) डाउनलोड (Letterhead को लोगो सहित र 14pt Mukta नेपाली फन्टमा)
  function exportToWord(fileNamePrefix = "पत्र") {
    const previewEl = document.getElementById(_options.previewId);
    if (!previewEl) return;
    const clone = previewEl.cloneNode(true);
    convertDomDigitsToNepali(clone);

    const flexHeader = clone.querySelector(".common-office-header");
    if (flexHeader) {
      const logoImg = flexHeader.querySelector("img");
      const logoSrc = logoImg ? logoImg.getAttribute("src") : "";
      const textHtml = flexHeader.querySelector(".common-header-text")?.innerHTML || "";
      const wordHeader = document.createElement("div");
      wordHeader.innerHTML = `
        <table style="width:100%; border:none; border-bottom:2px double #000; margin-bottom:12px;">
          <tr>
            <td style="width:90px; border:none; text-align:left; vertical-align:middle;">
              ${logoSrc ? `<img src="${logoSrc}" width="85" />` : ""}
            </td>
            <td style="border:none; text-align:center; vertical-align:middle; color:#ff0000; line-height:1.25;">
              ${textHtml}
            </td>
            <td style="width:90px; border:none;"></td>
          </tr>
        </table>
      `;
      const oldStyle = clone.querySelector("#letterhead-container style");
      if (oldStyle) oldStyle.remove();
      flexHeader.replaceWith(wordHeader);
    }

    const header = `<html xmlns:o='urn:schemas-microsoft-com:office:office' xmlns:w='urn:schemas-microsoft-com:office:word' xmlns='http://www.w3.org/TR/REC-html40'>
      <head><meta charset='utf-8'><title>${escapeHtml(fileNamePrefix)}</title>
      <style>
        @page { size: 21cm 29.7cm; margin: 0.7in 0.7in 0.7in 1.2in; }
        body, p, div {
          font-family: 'Mukta', 'Kalimati', 'Mangal', sans-serif;
          mso-ascii-font-family: 'Mukta'; mso-hansi-font-family: 'Mukta'; mso-bidi-font-family: 'Mukta';
          font-size: 14pt; mso-bidi-font-size: 14pt; line-height: 1.55; color: #000; text-align: justify;
        }
        .doc-subject, .doc-pub-date { font-size: 16pt; mso-bidi-font-size: 16pt; font-weight: bold; text-align: center; }
        .doc-table { border-collapse: collapse; width: 100%; }
        .doc-table th, .doc-table td { border: 1px solid #000; padding: 5px; text-align: center; vertical-align: middle; font-size: 12pt; mso-bidi-font-size: 12pt; }
        .doc-table th { background-color: #f3f4f6; font-weight: bold; }
        .common-gov { font-size: 10pt; mso-bidi-font-size: 10pt; font-weight: bold; }
        .common-ministry { font-size: 11pt; mso-bidi-font-size: 11pt; font-weight: bold; }
        .common-dept { font-size: 12pt; mso-bidi-font-size: 12pt; font-weight: bold; }
        .common-office { font-size: 16pt; mso-bidi-font-size: 16pt; font-weight: bold; }
        .common-addr { font-size: 11pt; mso-bidi-font-size: 11pt; font-weight: bold; }
      </style></head><body>`;
    const source = "data:application/vnd.ms-word;charset=utf-8," + encodeURIComponent(header + clone.innerHTML + "</body></html>");
    const a = document.createElement("a");
    const appName = (_currentRecord?.applicants?.[0]?.name) || (_currentRecord?.uniqueId) || "कागजात";
    a.href = source;
    a.download = `${fileNamePrefix}_${appName}.doc`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  }

  // ४. Shared डाटा बिल्डरहरू (निबेदक विवरण र Common Part)
  function getRelationWords(relType) {
    const r = String(relType || "");
    if (r.includes("छोरी") || r.includes("नातीनी") || r.includes("नातिनी")) return { grand: "नातिनी", parent: "छोरी" };
    if (r.includes("पत्नी") || r.includes("बुहारी") || r.includes("श्रीमती")) return { grand: "बुहारी", parent: "श्रीमती" };
    return { grand: "नाती", parent: "छोरा" };
  }

  function buildLandSummary(lands) {
    if (!lands || lands.length === 0) return "....... गा.वि.स. वडा नं. ... को कि.नं. ... (क्षे.फ. ...)";
    const groups = [], groupMap = {};
    lands.forEach(l => {
      const sabik = (l.sabik || ".......").trim();
      const ward = (l.ward || "...").trim();
      const kitta = (l.kitta || "...").trim();
      const areaStr = (l.areaUnit === "वर्ग मि.")
        ? `क्षे.फ. ${l.sqm || "०"} वर्ग मि.`
        : `क्षे.फ. ${l.ropani || "०"}-${l.aana || "०"}-${l.paisa || "०"}-${l.dam || "०"}`;
      const key = `${sabik}__${ward}`;
      if (!groupMap[key]) { groupMap[key] = { sabik, ward, items: [] }; groups.push(groupMap[key]); }
      groupMap[key].items.push({ kitta, areaStr });
    });

    let result = "", prevSabik = "";
    groups.forEach((g, gIdx) => {
      const isLastGroup = (gIdx === groups.length - 1);
      let groupPrefix = "";
      if (gIdx === 0) groupPrefix = `${g.sabik} गा.वि.स. वडा नं. ${g.ward} को `;
      else {
        const conn = (isLastGroup && g.items.length === 1) ? " र " : ", ";
        groupPrefix = (g.sabik === prevSabik) ? `${conn}वडा नं. ${g.ward} को ` : `${conn}साविक ${g.sabik} गा.वि.स. वडा नं. ${g.ward} को `;
      }
      prevSabik = g.sabik;
      let kittaStr = "";
      g.items.forEach((item, kIdx) => {
        const isLastAll = isLastGroup && (kIdx === g.items.length - 1);
        kittaStr += (kIdx === 0) ? `कि.नं. ${item.kitta} (${item.areaStr})` : `${isLastAll ? " र " : ", "}${item.kitta} (${item.areaStr})`;
      });
      result += groupPrefix + kittaStr;
    });
    return result;
  }

  function computeNivedakParts(rec) {
    if (rec?.nibedakBibaran?.customEdited) {
      return {
        nivedakBibaran: rec.nibedakBibaran.nivedakBibaran || "",
        nivedakPaxiBibaran: rec.nibedakBibaran.nivedakPaxiBibaran || ""
      };
    }
    const apps = (rec?.applicants?.length) ? rec.applicants : [{}];
    const appPhrases = apps.map(a => {
      const distRaw = (a.permDistrict || "").trim();
      const distPart = distRaw ? (distRaw.includes("जिल्ला") ? distRaw : `${distRaw} जिल्ला`) : "";
      const place = [distPart, (a.address || "").trim()].filter(Boolean).join(" ") || ".......";
      const { grand, parent } = getRelationWords(a.relationType);
      return `${place} बस्ने ${(a.grandFatherName || ".......").trim()}को ${grand} ${(a.fatherName || ".......").trim()}को ${parent} ${(a.name || ".......").trim()}`;
    });
    const fbOwners = Array.from(new Set((rec?.lands || []).map(l => (l.fbOwner || "").trim()).filter(Boolean)));
    const fbOwner = joinWithRa(fbOwners) || rec?.lagat?.ownerName || ".......";
    const landSummary = buildLandSummary(rec?.lands || []);
    const landSuffix = (rec?.lands?.length > 1) ? "का जग्गाहरू" : "को जग्गा";
    const lagatNo = (rec?.lagat?.lagatNo || "").trim();
    const lagatName = (rec?.lagat?.landName || "").trim();
    let lagatPhrase = "साविक लगतबाट";
    if (lagatNo && lagatName) lagatPhrase = `साविक लगत नं. ${lagatNo} को ${lagatName}बाट`;
    else if (lagatNo) lagatPhrase = `साविक लगत नं. ${lagatNo} बाट`;

    const sif = rec?.sifaris?.hak || {};
    const isNamsari = (rec?.darta?.type === "दर्ता नामसारी");
    const nivedakBibaran = `${joinWithRa(appPhrases) || "......."}ले नापीको समयमा ${fbOwner}को नाममा नापनक्सा भई फिल्डबुक कायम भएको साविक ${landSummary} ${landSuffix} हालसम्म पनि दर्ता हुन छुट भएको र हकदार ${apps.length > 1 ? "हामी" : "म"} निवेदक भएको हुँदा ${lagatPhrase} छुट भएको जग्गा छुट दर्ता गरिपाउँ भनि ${sif.local || "......."} वडा नं. ${sif.ward || "..."} को च.नं. ${sif.chNo || "..."} मिति ${sif.date || "......."} को हकभोग${isNamsari ? " र हकदार" : ""} समेत खुली आएको सिफारिस पेश गरि निवेदन माग गर्नुभएको`;

    const docs = (rec?.documents || []).filter(d => d.checked).map(d => d.name);
    const nivedakPaxiBibaran = `मा मिसिल संलग्न ${docs.length ? joinWithRa(docs) : "......."} समेतको आधारमा`;
    return { nivedakBibaran: toNepaliDigits(nivedakBibaran), nivedakPaxiBibaran: toNepaliDigits(nivedakPaxiBibaran) };
  }

  function computeCommonPart(rec) {
    if (rec?.commonPart?.customEdited && rec.commonPart.text) return rec.commonPart.text;
    const parts = [
      "पेश भएको लगतको व्यहोरा समेत भिडी दर्ता हुने जग्गा हो, होईन?",
      "उक्त जग्गा सरकारी, सार्वजानिक, गुठी, ऐलानी, पर्ती, खोला, बगर, बाटो, पार्टी, पौवा, वन बुटेन आदि प्रकृतिको हो, होईन?",
      "नापीका समयमा उक्त प्रकृतिका जग्गा घुसीमिसी नापनक्सा भै नक्सांकन भएको छ, छैन?",
      "आफ्नो जग्गामा उक्त प्रकृतिका जग्गा घुसीमिसी नापनक्सा भएको छ, छैन?",
      "आफ्नो जग्गामा उक्त प्रकृतिका जग्गा समेत घुसाई भोग चलन पो छ कि ?"
    ];
    if (rec?.darta?.type === "दर्ता नामसारी") parts.push("निवेदक बाहेक अन्य हकदार छन्, छैनन्?");
    (rec?.extraQuestions || []).forEach(q => {
      const c = String(q || "").trim().replace(/[।.]+$/, "").trim();
      if (c) parts.push(c.endsWith("?") ? c : c + "?");
    });
    parts.push("उक्त जग्गा यसअघि दर्ता गरेको वा सोका लागि कसैको माग निवेदन गरेको छ, छैन?");
    return toNepaliDigits(parts.join(" "));
  }

  function getMainRecords() {
    try { return JSON.parse(localStorage.getItem(MAIN_RECORDS_KEY) || "[]"); }
    catch { return []; }
  }

  function loadAndBindRecord(rec) {
    _currentRecord = rec;
    const sel = document.getElementById("recordSelect");
    if (sel && rec) sel.value = rec.recordId;
    const statusEl = document.getElementById("syncStatus");
    if (statusEl && rec) statusEl.textContent = `✓ फाइल लोड भयो: ${rec.uniqueId || rec.darta?.startNo || rec.recordId}`;
    if (_options.letterhead) renderLetterhead();
    if (typeof _options.onRecordLoad === "function") _options.onRecordLoad(rec);
  }

  function init(options = {}) {
    _options = { ..._options, ...options };
    injectBaseCSS();

    if (window.self !== window.top) {
      const backBtn = document.getElementById("btnBackMain");
      if (backBtn) backBtn.style.display = "none";
      const syncBox = document.getElementById("syncBox");
      if (syncBox) syncBox.style.display = "none";
    }

    // सबै इनपुटमा अङ्ग्रेजी अङ्क स्वतः नेपाली बनाउने
    document.addEventListener("input", function (e) {
      const el = e.target;
      if (!el || (el.tagName !== "INPUT" && el.tagName !== "TEXTAREA")) return;
      if (/[0-9]/.test(el.value)) {
        const s = el.selectionStart, end = el.selectionEnd;
        el.value = toNepaliDigits(el.value);
        if (el.setSelectionRange && s !== null && end !== null) el.setSelectionRange(s, end);
      }
    });

    // Dropdown भर्ने
    const sel = document.getElementById("recordSelect");
    const list = getMainRecords();
    if (sel) {
      sel.innerHTML = list.length
        ? `<option value="">-- फाइल छान्नुहोस् --</option>` + list.map(r => {
            const uid = r.uniqueId || r.darta?.startNo || r.recordId;
            const apps = (r.applicants || []).map(a => a.name).join(", ") || "निवेदक";
            return `<option value="${r.recordId}">${escapeHtml(uid)} - ${escapeHtml(apps)}</option>`;
          }).join("")
        : `<option value="">(कुनै फाइल सेभ छैन)</option>`;
      sel.onchange = () => {
        const found = getMainRecords().find(r => r.recordId === sel.value);
        if (found) {
          localStorage.setItem(ACTIVE_RECORD_KEY, found.recordId);
          loadAndBindRecord(found);
        }
      };
    }

    // iframe postMessage सुन्ने
    window.addEventListener("message", (event) => {
      if (event.data && event.data.type === "LOAD_RECORD" && event.data.record) {
        loadAndBindRecord(event.data.record);
      }
    });

    if (_options.letterhead) renderLetterhead();

    const params = new URLSearchParams(window.location.search);
    const targetId = params.get("id") || localStorage.getItem(ACTIVE_RECORD_KEY);
    const found = targetId ? list.find(r => r.recordId === targetId) : list[0];
    if (found) {
      loadAndBindRecord(found);
    } else if (typeof _options.onRecordLoad === "function") {
      _options.onRecordLoad(null);
    }
  }

  return {
    init,
    renderLetterhead,
    exportToWord,
    toNepaliDigits,
    escapeHtml,
    joinWithRa,
    handleDateInput,
    convertDomDigitsToNepali,
    computeNivedakParts,
    computeCommonPart,
    getCurrentRecord: () => _currentRecord
  };
})();
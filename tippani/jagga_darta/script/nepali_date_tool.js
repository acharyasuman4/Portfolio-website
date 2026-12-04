// File: jagga_darta/script/nepali_date_tool.js
(function (global) {
  const NEP_DIGITS = ['०', '१', '२', '३', '४', '५', '६', '७', '८', '९'];
  const NEP_MONTHS = ["वैशाख", "जेठ", "असार", "साउन", "भदौ", "असोज", "कार्तिक", "मङ्सिर", "पुस", "माघ", "फागुन", "चैत"];
  const NEP_DAYS = ["आइतबार", "सोमबार", "मंगलबार", "बुधबार", "बिहीबार", "शुक्रबार", "शनिबार"];
  const CUSTOM_CAL_KEY = "bhumi_bs_calendar_custom_v1";

  // प्रमाणित आधिकारिक विक्रम संवत् तालिका (२०८१–२०८५)
  const DEFAULT_BS_DATA = {
    2081: { startAd: "2024-04-13", days: [31, 32, 31, 32, 31, 30, 30, 30, 29, 30, 29, 31] },
    2082: { startAd: "2025-04-14", days: [31, 31, 32, 31, 31, 31, 30, 29, 30, 29, 30, 30] },
    2083: { startAd: "2026-04-14", days: [31, 31, 32, 31, 31, 31, 30, 29, 30, 29, 30, 30] },
    2084: { startAd: "2027-04-14", days: [31, 31, 32, 31, 31, 30, 30, 30, 29, 30, 30, 30] },
    2085: { startAd: "2028-04-13", days: [31, 32, 31, 32, 30, 31, 30, 30, 29, 30, 30, 30] }
  };

  function toNep(str) { return String(str || "").replace(/[0-9]/g, d => NEP_DIGITS[Number(d)]); }
  function toEng(str) { return String(str || "").replace(/[०-९]/g, d => NEP_DIGITS.indexOf(d)); }
  function pad2(n) { return n < 10 ? "0" + n : String(n); }

  function getCalendarMap() {
    let custom = {};
    try { custom = JSON.parse(localStorage.getItem(CUSTOM_CAL_KEY) || "{}"); } catch {}
    return { ...DEFAULT_BS_DATA, ...custom };
  }

  function parseYMDToUTC(ymdStr) {
    const [y, m, d] = ymdStr.split("-").map(Number);
    return Date.UTC(y, m - 1, d);
  }

  function adToBs(adYear, adMonth, adDay) {
    const targetUtc = Date.UTC(adYear, adMonth - 1, adDay);
    const map = getCalendarMap();
    const years = Object.keys(map).map(Number).sort((a, b) => a - b);

    for (let i = 0; i < years.length; i++) {
      const y = years[i];
      const info = map[y];
      const startUtc = parseYMDToUTC(info.startAd);
      const totalDays = info.days.reduce((a, b) => a + b, 0);
      const diffDays = Math.floor((targetUtc - startUtc) / 86400000);

      if (diffDays >= 0 && diffDays < totalDays) {
        let rem = diffDays;
        for (let m = 0; m < 12; m++) {
          if (rem < info.days[m]) {
            const bsDay = rem + 1;
            const bsMonth = m + 1;
            const weekdayIdx = new Date(targetUtc).getUTCDay();
            return {
              year: y,
              month: bsMonth,
              day: bsDay,
              monthName: NEP_MONTHS[m],
              weekday: NEP_DAYS[weekdayIdx],
              formatted: toNep(`${y}।${pad2(bsMonth)}।${pad2(bsDay)}`)
            };
          }
          rem -= info.days[m];
        }
      }
    }
    return null;
  }

  function bsToAd(bsYear, bsMonth, bsDay) {
    const map = getCalendarMap();
    const info = map[Number(bsYear)];
    if (!info) return null;
    const m = Number(bsMonth), d = Number(bsDay);
    if (m < 1 || m > 12 || d < 1 || d > info.days[m - 1]) return null;

    let offset = 0;
    for (let i = 0; i < m - 1; i++) offset += info.days[i];
    offset += (d - 1);

    const startUtc = parseYMDToUTC(info.startAd);
    const targetDate = new Date(startUtc + offset * 86400000);
    return {
      year: targetDate.getUTCFullYear(),
      month: targetDate.getUTCMonth() + 1,
      day: targetDate.getUTCDate(),
      iso: `${targetDate.getUTCFullYear()}-${pad2(targetDate.getUTCMonth() + 1)}-${pad2(targetDate.getUTCDate())}`,
      weekday: NEP_DAYS[targetDate.getUTCDay()]
    };
  }

  function getTodayBS() {
    // नेपाल समय (UTC + 5:45)
    const nepalNow = new Date(Date.now() + (5 * 60 + 45) * 60000);
    return adToBs(nepalNow.getUTCFullYear(), nepalNow.getUTCMonth() + 1, nepalNow.getUTCDate());
  }

  function getWeekdayFromBSString(bsStr) {
    const parts = toEng(bsStr).split(/[।/.\-]/).filter(Boolean).map(Number);
    if (parts.length < 3) return "";
    const ad = bsToAd(parts[0], parts[1], parts[2]);
    return ad ? ad.weekday : "";
  }

  // पात्रो तथा मिति कन्भर्टर मोडल
  function injectModal() {
    if (document.getElementById("nepaliDateToolModal")) return;
    const div = document.createElement("div");
    div.className = "modal-backdrop";
    div.id = "nepaliDateToolModal";
    div.innerHTML = `
      <div class="modal-box" style="max-width:720px;">
        <div class="section-title">
          <span>📅 नेपाली मिति कन्भर्टर तथा पात्रो सेटिङ</span>
          <button type="button" class="btn btn-sm btn-outline" onclick="NepaliDateTool.closeModal()">✕</button>
        </div>

        <div class="sub-panel" style="background:#f0fdf4; border-color:#86efac;">
          <strong>आजको नेपाली मिति (कम्प्युटर समय अनुसार):</strong>
          <span id="ndtTodayDisplay" style="font-size:16px; font-weight:700; color:#166534; margin-left:8px;"></span>
        </div>

        <div class="form-grid">
          <div class="sub-panel">
            <div class="sub-panel-title">AD → BS कन्भर्टर</div>
            <input type="date" id="ndtAdInput" onchange="NepaliDateTool.convertAdToBsUI()" />
            <div id="ndtAdResult" style="margin-top:8px; font-weight:700; color:var(--primary-dark);"></div>
          </div>
          <div class="sub-panel">
            <div class="sub-panel-title">BS → AD कन्भर्टर</div>
            <input type="text" id="ndtBsInput" maxlength="10" placeholder="२०८३।०८।१८" oninput="if(typeof handleDateInput==='function') handleDateInput(this); NepaliDateTool.convertBsToAdUI()" />
            <div id="ndtBsResult" style="margin-top:8px; font-weight:700; color:var(--primary-dark);"></div>
          </div>
        </div>

        <div class="sub-panel">
          <div class="sub-panel-title">नयाँ सालको पात्रो थप्ने / मिलाउने (भविष्यका सालहरू जस्तै २०८६+ को लागि)</div>
          <div class="form-grid" style="margin-bottom:8px;">
            <div class="form-group">
              <label>नेपाली साल (BS)</label>
              <input type="text" id="ndtCalYear" placeholder="2086" />
            </div>
            <div class="form-group">
              <label>वैशाख १ गतेको AD मिति</label>
              <input type="date" id="ndtCalStartAd" />
            </div>
          </div>
          <label>१२ महिनाका दिनहरू (वैशाख देखि चैत सम्म, कमा दिएर):</label>
          <input type="text" id="ndtCalDays" placeholder="31,31,32,31,31,31,30,29,30,29,30,30" style="margin-bottom:8px;" />
          <div style="display:flex; gap:8px; flex-wrap:wrap;">
            <button type="button" class="btn btn-primary btn-sm" onclick="NepaliDateTool.saveCustomYear()">💾 साल सेभ गर्नुहोस्</button>
            <button type="button" class="btn btn-outline btn-sm" onclick="NepaliDateTool.loadYearIntoForm()">🔍 साल लोड गरी हेर्ने</button>
          </div>
        </div>
      </div>
    `;
    document.body.appendChild(div);
  }

  function openModal() {
    injectModal();
    const today = getTodayBS();
    document.getElementById("ndtTodayDisplay").textContent = today
      ? `${today.formatted} (${today.day} ${today.monthName} ${toNep(today.year)}, ${today.weekday})`
      : "उपलब्ध सालको पात्रो थप्नुहोस्";
    document.getElementById("nepaliDateToolModal").classList.add("open");
  }

  function closeModal() {
    document.getElementById("nepaliDateToolModal")?.classList.remove("open");
  }

  function convertAdToBsUI() {
    const val = document.getElementById("ndtAdInput").value;
    if (!val) return;
    const [y, m, d] = val.split("-").map(Number);
    const res = adToBs(y, m, d);
    document.getElementById("ndtAdResult").textContent = res
      ? `${res.formatted} (${res.weekday})`
      : "यो सालको पात्रो तल थप्नुहोस्।";
  }

  function convertBsToAdUI() {
    const val = toEng(document.getElementById("ndtBsInput").value);
    const p = val.split(/[।/.\-]/).filter(Boolean).map(Number);
    if (p.length < 3) { document.getElementById("ndtBsResult").textContent = ""; return; }
    const res = bsToAd(p[0], p[1], p[2]);
    document.getElementById("ndtBsResult").textContent = res
      ? `${res.iso} (${res.weekday})`
      : "मिति मिलेन वा साल थप्नुहोस्।";
  }

  function loadYearIntoForm() {
    const y = Number(toEng(document.getElementById("ndtCalYear").value.trim()));
    const info = getCalendarMap()[y];
    if (!info) { alert("यो सालको डाटा छैन, सिधै तल दिनहरू भरेर सेभ गर्न सक्नुहुन्छ।"); return; }
    document.getElementById("ndtCalStartAd").value = info.startAd;
    document.getElementById("ndtCalDays").value = info.days.join(",");
  }

  function saveCustomYear() {
    const y = Number(toEng(document.getElementById("ndtCalYear").value.trim()));
    const startAd = document.getElementById("ndtCalStartAd").value;
    const days = toEng(document.getElementById("ndtCalDays").value).split(",").map(x => Number(x.trim())).filter(n => n >= 28 && n <= 32);
    if (!y || !startAd || days.length !== 12) {
      alert("कृपया सही साल, वैशाख १ को AD मिति र १२ वटा महिनाको दिन संख्या भर्नुहोस्।");
      return;
    }
    let custom = {};
    try { custom = JSON.parse(localStorage.getItem(CUSTOM_CAL_KEY) || "{}"); } catch {}
    custom[y] = { startAd, days };
    localStorage.setItem(CUSTOM_CAL_KEY, JSON.stringify(custom));
    openModal();
    alert(`साल ${toNep(y)} को पात्रो सुरक्षित सेभ भयो!`);
  }

  global.NepaliDateTool = {
    adToBs,
    bsToAd,
    getTodayBS,
    getWeekdayFromBSString,
    openModal,
    closeModal,
    convertAdToBsUI,
    convertBsToAdUI,
    loadYearIntoForm,
    saveCustomYear,
    NEP_MONTHS
  };
})(window);
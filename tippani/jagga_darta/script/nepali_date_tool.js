// File: tippani/jagga_darta/script/nepali_date_tool.js
(function (global) {
  const NEP_DIGITS = ['०', '१', '२', '३', '४', '५', '६', '७', '८', '९'];
  const NEP_MONTHS = ["वैशाख", "जेठ", "असार", "साउन", "भदौ", "असोज", "कार्तिक", "मङ्सिर", "पुस", "माघ", "फागुन", "चैत"];
  const NEP_DAYS = ["आइतबार", "सोमबार", "मंगलबार", "बुधबार", "बिहीबार", "शुक्रबार", "शनिबार"];
  const CUSTOM_CAL_KEY = "bhumi_bs_calendar_custom_v1";

  const DEFAULT_BS_DATA = {
    2081: { startAd: "2024-04-13", days: [31, 32, 31, 32, 31, 30, 30, 30, 29, 30, 29, 31] },
    2082: { startAd: "2025-04-14", days: [31, 31, 32, 31, 31, 31, 30, 29, 30, 29, 30, 30] },
    2083: { startAd: "2026-04-14", days: [31, 31, 32, 31, 31, 31, 30, 29, 30, 29, 30, 30] },
    2084: { startAd: "2027-04-14", days: [31, 31, 32, 31, 31, 30, 30, 30, 29, 30, 30, 30] },
    2085: { startAd: "2028-04-13", days: [31, 32, 31, 32, 30, 31, 30, 30, 29, 30, 30, 30] }
  };

  function toNep(str) { return String(str ?? "").replace(/[0-9]/g, d => NEP_DIGITS[Number(d)]); }
  function toEng(str) { return String(str ?? "").replace(/[०-९]/g, d => NEP_DIGITS.indexOf(d)); }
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
    const nepalNow = new Date(Date.now() + (5 * 60 + 45) * 60000);
    return adToBs(nepalNow.getUTCFullYear(), nepalNow.getUTCMonth() + 1, nepalNow.getUTCDate());
  }

  function getWeekdayFromBSString(bsStr) {
    const parts = toEng(bsStr).split(/[।/.\-]/).filter(Boolean).map(Number);
    if (parts.length < 3) return "";
    const ad = bsToAd(parts[0], parts[1], parts[2]);
    return ad ? ad.weekday : "";
  }

  function isOwnerUser() {
    if (typeof OfficeAdmin !== "undefined" && typeof OfficeAdmin.isOwner === "function") {
      return OfficeAdmin.isOwner();
    }
    const p = (typeof CloudSync !== "undefined" && CloudSync.getUserProfile) ? CloudSync.getUserProfile() : null;
    return !!(p && p.role === "owner");
  }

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
<div class="sub-panel" id="ndtOwnerCalendarSection" style="display:none;">
          <div class="sub-panel-title">नयाँ सालको पात्रो थप्ने / मिलाउने (Owner मात्र — भविष्यका सालहरू २०८६+ को लागि)</div>
                    <div class="form-grid" style="margin-bottom:8px;">
            <div class="form-group"><label>नेपाली साल (BS)</label><input type="text" id="ndtCalYear" placeholder="2086" /></div>
            <div class="form-group"><label>वैशाख १ गतेको AD मिति</label><input type="date" id="ndtCalStartAd" /></div>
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


  function closeModal() { document.getElementById("nepaliDateToolModal")?.classList.remove("open"); }
  function convertAdToBsUI() {
    const val = document.getElementById("ndtAdInput").value; if (!val) return;
    const [y, m, d] = val.split("-").map(Number);
    const res = adToBs(y, m, d);
    document.getElementById("ndtAdResult").textContent = res ? `${res.formatted} (${res.weekday})` : "यो सालको पात्रो तल थप्नुहोस्।";
  }
  function convertBsToAdUI() {
    const val = toEng(document.getElementById("ndtBsInput").value);
    const p = val.split(/[।/.\-]/).filter(Boolean).map(Number);
    if (p.length < 3) { document.getElementById("ndtBsResult").textContent = ""; return; }
    const res = bsToAd(p[0], p[1], p[2]);
    document.getElementById("ndtBsResult").textContent = res ? `${res.iso} (${res.weekday})` : "मिति मिलेन वा साल थप्नुहोस्।";
  }
function openModal() {
    injectModal();
    const ownerSec = document.getElementById("ndtOwnerCalendarSection");
    if (ownerSec) ownerSec.style.display = isOwnerUser() ? "" : "none";

    const today = getTodayBS();
    document.getElementById("ndtTodayDisplay").textContent = today
      ? `${today.formatted} (${today.day} ${today.monthName} ${toNep(today.year)}, ${today.weekday})`
      : "उपलब्ध सालको पात्रो थप्नुहोस्";
    document.getElementById("nepaliDateToolModal").classList.add("open");
  }

  function loadYearIntoForm() {
    if (!isOwnerUser()) { alert("यो सुविधा केवल Owner को लागि मात्र हो।"); return; }
    const y = Number(toEng(document.getElementById("ndtCalYear").value.trim()));
    const info = getCalendarMap()[y];
    if (!info) { alert("यो सालको डाटा छैन, सिधै तल दिनहरू भरेर सेभ गर्न सक्नुहुन्छ।"); return; }
    document.getElementById("ndtCalStartAd").value = info.startAd;
    document.getElementById("ndtCalDays").value = info.days.join(",");
  }

  async function saveCustomYear() {
    if (!isOwnerUser()) {
      alert("नयाँ साल र महिनाअनुसारका गतेहरू थप्ने/सच्याउने अधिकार केवल Owner सँग मात्र छ।");
      return;
    }
    const y = Number(toEng(document.getElementById("ndtCalYear").value.trim()));
    const startAd = document.getElementById("ndtCalStartAd").value;
    const days = toEng(document.getElementById("ndtCalDays").value).split(",").map(x => Number(x.trim())).filter(n => n >= 28 && n <= 32);
    if (!y || !startAd || days.length !== 12) { alert("कृपया सही साल, वैशाख १ को AD मिति र १२ वटा महिनाको दिन संख्या भर्नुहोस्।"); return; }
    let custom = {};
    try { custom = JSON.parse(localStorage.getItem(CUSTOM_CAL_KEY) || "{}"); } catch {}
    custom[y] = { startAd, days };
    localStorage.setItem(CUSTOM_CAL_KEY, JSON.stringify(custom));

    // Owner ले सेभ गरेको पात्रो क्लाउडमा पठाउने (ताकि अरू युजरले पनि स्वतः पाऊन्)
    try {
      const db = (typeof CloudSync !== "undefined" && CloudSync.getFirestore) ? CloudSync.getFirestore() : null;
      if (db && CloudSync.getCurrentUser()) {
        await db.collection("meta").doc("bs_calendar").set({
          years: custom,
          updatedAtMs: Date.now(),
          updatedBy: CloudSync.getCurrentUser().email
        }, { merge: true });
      }
    } catch (e) { console.warn("Calendar cloud save skipped:", e); }

    openModal();
    if (typeof updateHeaderTodayDate === "function") updateHeaderTodayDate();
    alert(`साल ${toNep(y)} को पात्रो सुरक्षित सेभ भयो!`);
  }

  async function syncFromCloud() {
    try {
      const db = (typeof CloudSync !== "undefined" && CloudSync.getFirestore) ? CloudSync.getFirestore() : null;
      if (!db || !CloudSync.getCurrentUser()) return;
      const snap = await db.collection("meta").doc("bs_calendar").get();
      if (snap.exists && snap.data()?.years) {
        let localCustom = {};
        try { localCustom = JSON.parse(localStorage.getItem(CUSTOM_CAL_KEY) || "{}"); } catch {}
        const merged = { ...localCustom, ...snap.data().years };
        localStorage.setItem(CUSTOM_CAL_KEY, JSON.stringify(merged));
      }
    } catch {}
  }

  // ==================== नेपाल संवत् र अटो-नेपाली इनपुट ====================
  const NS_MONTHS = ["कछला", "थिंला", "पोहेला", "सिल्ला", "चिल्ला", "चौला", "बछला", "तछला", "दिल्ला", "गुँला", "यंला", "कौला"];
  const NS_TITHIS_SHUKLA = ["पारू", "द्वितिया", "तृतिया", "चौथी", "पञ्चमी", "षष्ठी", "सप्तमी", "अष्टमी", "नवमी", "दशमी", "एकादशी", "द्वादशी", "त्रयोदशी", "चतुर्दशी", "पुन्हि"];
  const NS_TITHIS_KRISHNA = ["पारू", "द्वितिया", "तृतिया", "चौथी", "पञ्चमी", "षष्ठी", "सप्तमी", "अष्टमी", "नवमी", "दशमी", "एकादशी", "द्वादशी", "त्रयोदशी", "चतुर्दशी", "आमै"];
  const norm360 = a => ((a % 360) + 360) % 360;
  const rad = d => d * Math.PI / 180;

  function julianDayUTC(y, m, d, hourUTC) {
    if (m <= 2) { y -= 1; m += 12; }
    const A = Math.floor(y / 100), B = 2 - A + Math.floor(A / 4);
    return Math.floor(365.25 * (y + 4716)) + Math.floor(30.6001 * (m + 1)) + d + (hourUTC / 24) + B - 1524.5;
  }

  function sunMoonLon(jd) {
    const T = (jd - 2451545.0) / 36525.0;
    const L0 = norm360(280.46646 + 36000.76983 * T + 0.0003032 * T * T);
    const M = norm360(357.52911 + 35999.05029 * T - 0.0001537 * T * T);
    const C = (1.914602 - 0.004817 * T - 0.000014 * T * T) * Math.sin(rad(M))
            + (0.019993 - 0.000101 * T) * Math.sin(rad(2 * M))
            + 0.000289 * Math.sin(rad(3 * M));
    const omega = 125.04 - 1934.136 * T;
    const sunLon = norm360(L0 + C - 0.00569 - 0.00478 * Math.sin(rad(omega)));

    const Lp = norm360(218.3164477 + 481267.88123421 * T - 0.0015786 * T * T);
    const D  = norm360(297.8501921 + 445267.1114034 * T - 0.0018819 * T * T);
    const Mp = norm360(134.9633964 + 477198.8675055 * T + 0.0087414 * T * T);
    const F  = norm360(93.2720950  + 483202.0175233 * T - 0.0036539 * T * T);

    const dLon =
      6.288774 * Math.sin(rad(Mp)) + 1.274027 * Math.sin(rad(2 * D - Mp))
      + 0.658314 * Math.sin(rad(2 * D)) + 0.213618 * Math.sin(rad(2 * Mp))
      - 0.185116 * Math.sin(rad(M)) - 0.114332 * Math.sin(rad(2 * F))
      + 0.058793 * Math.sin(rad(2 * D - 2 * Mp)) + 0.057066 * Math.sin(rad(2 * D - M - Mp))
      + 0.053322 * Math.sin(rad(2 * D + Mp)) + 0.045758 * Math.sin(rad(2 * D - M))
      - 0.040923 * Math.sin(rad(M - Mp)) - 0.034720 * Math.sin(rad(D))
      - 0.030383 * Math.sin(rad(M + Mp)) + 0.015327 * Math.sin(rad(2 * D - 2 * F))
      - 0.012528 * Math.sin(rad(Mp + 2 * F)) + 0.010980 * Math.sin(rad(Mp - 2 * F));

    const moonLon = norm360(Lp + dLon - 0.00478 * Math.sin(rad(omega)));
    const ayanamsha = 23.853 + 1.3968 * ((jd - 2451545.0) / 36525.0);
    return { sunLon, moonLon, siderealSun: norm360(sunLon - ayanamsha), phase: norm360(moonLon - sunLon) };
  }

  function findNewMoonJD(approxJD) {
    let jd = approxJD;
    for (let i = 0; i < 6; i++) {
      let ph = sunMoonLon(jd).phase;
      if (ph > 180) ph -= 360;
      jd -= ph / 12.190749;
    }
    return jd;
  }

  function jdToGregorianYearMonth(jd) {
    const z = Math.floor(jd + 0.5), a = Math.floor((z - 1867216.25) / 36524.25);
    const A = z + 1 + a - Math.floor(a / 4), B = A + 1524;
    const C = Math.floor((B - 122.1) / 365.25), D = Math.floor(365.25 * C);
    const E = Math.floor((B - D) / 30.6001);
    const month = E < 14 ? E - 1 : E - 13;
    const year = month > 2 ? C - 4716 : C - 4715;
    return { year, month };
  }

  function getNepalSambatFromAD(adYear, adMonth, adDay) {
    const jdSunrise = julianDayUTC(adYear, adMonth, adDay, 0.75);
    const cur = sunMoonLon(jdSunrise);
    const tithiIdx = Math.floor(cur.phase / 12);
    const isKrishna = tithiIdx >= 15;
    const paksha = isKrishna ? "गा" : "थ्व";
    const tithiNum = isKrishna ? (tithiIdx - 14) : (tithiIdx + 1);
    const tithiName = isKrishna ? NS_TITHIS_KRISHNA[tithiNum - 1] : NS_TITHIS_SHUKLA[tithiNum - 1];

    const nmPrevJD = findNewMoonJD(jdSunrise - (cur.phase / 12.190749));
    const nmNextJD = findNewMoonJD(nmPrevJD + 29.530588);
    const signPrev = Math.floor(sunMoonLon(nmPrevJD).siderealSun / 30);
    const signNext = Math.floor(sunMoonLon(nmNextJD).siderealSun / 30);
    const isAdhika = (signPrev === signNext);
    const monthIdx = (signPrev - 6 + 12) % 12;
    const monthName = isAdhika ? ("अनाला (" + NS_MONTHS[monthIdx] + ")") : NS_MONTHS[monthIdx];

    const nmYM = jdToGregorianYearMonth(nmPrevJD + (5.75 / 24));
    const nsYear = (nmYM.month >= 10 && monthIdx <= 3) ? (nmYM.year - 879) : (nmYM.year - 880);

    return {
      year: nsYear, yearNep: toNep(nsYear), monthIndex: monthIdx, monthName,
      paksha, tithiNum, tithiName, isAdhika,
      formatted: `ने.सं. ${toNep(nsYear)} ${monthName}${paksha} ${tithiName}`
    };
  }

  function getNepalSambatFromBS(bsStr) {
    const parts = toEng(bsStr).split(/[।/.\-]/).filter(Boolean).map(Number);
    if (parts.length < 3) return null;
    const ad = bsToAd(parts[0], parts[1], parts[2]);
    return ad ? getNepalSambatFromAD(ad.year, ad.month, ad.day) : null;
  }

  function handleAutoDateInput(el) {
    if (!el) return;
    let raw = toNep(el.value).replace(/[.\-\/]/g, "।");
    let digits = raw.replace(/[^०-९]/g, "").slice(0, 8);
    let out = digits;
    if (digits.length > 6) out = digits.slice(0, 4) + "।" + digits.slice(4, 6) + "।" + digits.slice(6);
    else if (digits.length > 4) out = digits.slice(0, 4) + "।" + digits.slice(4);
    if (el.value !== out) el.value = out;
  }

  function padDateOnBlur(el) {
    if (!el || !el.value.trim()) return;
    const p = toEng(el.value).split(/[।/.\-]/).filter(Boolean);
    if (p.length === 3 && p[0].length === 4) {
      el.value = toNep(`${p[0]}।${p[1].padStart(2, '0')}।${p[2].padStart(2, '0')}`);
    }
  }

  function attachGlobalNepaliInputHandler() {
    if (global.__nepaliGlobalInputAttached) return;
    global.__nepaliGlobalInputAttached = true;

    document.addEventListener('input', function (e) {
      const el = e.target;
      if (!el || (el.tagName !== 'INPUT' && el.tagName !== 'TEXTAREA')) return;
      if (['password', 'email', 'number', 'date', 'hidden', 'checkbox', 'radio', 'file'].includes(el.type)) return;
      if (el.dataset.noNepali === 'true' || el.classList.contains('no-nepali')) return;
      if (/(pass|pwd|email|uid|user_id|search_uid|off_id|staff_id|usr_id|admin)/i.test(el.id || '')) return;

      if (el.classList.contains('bs-date-input') || el.dataset.dateFormat === 'bs') {
        handleAutoDateInput(el);
        return;
      }

      const start = el.selectionStart, end = el.selectionEnd;
      const converted = toNep(el.value);
      if (el.value !== converted) {
        el.value = converted;
        if (typeof start === 'number') el.setSelectionRange(start, end);
      }
    }, true);

    document.addEventListener('blur', function (e) {
      const el = e.target;
      if (el && el.classList && (el.classList.contains('bs-date-input') || (el.dataset && el.dataset.dateFormat === 'bs'))) {
        padDateOnBlur(el);
      }
    }, true);
  }

  global.NepaliDateTool = {
    adToBs, bsToAd, getTodayBS, getWeekdayFromBSString,
    openModal, closeModal, convertAdToBsUI, convertBsToAdUI,
    loadYearIntoForm, saveCustomYear, NEP_MONTHS,
    getNepalSambatFromAD, getNepalSambatFromBS,
    handleAutoDateInput, attachGlobalNepaliInputHandler, syncFromCloud,
  };
})(window);
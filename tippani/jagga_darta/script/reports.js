// File: jagga_darta/script/reports.js
(function () {
  const NEP_DIGITS = ['०', '१', '२', '३', '४', '५', '६', '७', '८', '९'];
  const BS_MONTHS = [
    { num: 1, name: "वैशाख" }, { num: 2, name: "जेठ" }, { num: 3, name: "असार" },
    { num: 4, name: "साउन" }, { num: 5, name: "भदौ" }, { num: 6, name: "असोज" },
    { num: 7, name: "कार्तिक" }, { num: 8, name: "मङ्सिर" }, { num: 9, name: "पुस" },
    { num: 10, name: "माघ" }, { num: 11, name: "फागुन" }, { num: 12, name: "चैत" }
  ];
  const FY_MONTH_ORDER = [4, 5, 6, 7, 8, 9, 10, 11, 12, 1, 2, 3];

  function toNep(str) {
    return String(str || "").replace(/[0-9]/g, d => NEP_DIGITS[Number(d)]);
  }
  function toEng(str) {
    return String(str || "").replace(/[०-९]/g, d => NEP_DIGITS.indexOf(d));
  }
  function esc(t) {
    return String(t || "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  }

  function parseBSDate(dateStr) {
    if (!dateStr) return null;
    const eng = toEng(dateStr).trim();
    const parts = eng.split(/[।/.\-]/).filter(Boolean);
    if (parts.length < 2) return null;
    const y = parseInt(parts[0], 10);
    const m = parseInt(parts[1], 10);
    if (isNaN(y) || isNaN(m) || y < 2000 || m < 1 || m > 12) return null;
    return { year: y, month: m };
  }

  function matchYearMonth(dateStr, targetYear, targetMonth) {
    const p = parseBSDate(dateStr);
    return p && p.year === targetYear && p.month === targetMonth;
  }

  function getOfficeTitle() {
    try {
      const g = JSON.parse(localStorage.getItem("global_office_settings") || "null");
      if (g && g.office) return g.addr ? `${g.office}, ${g.addr}` : g.office;
    } catch {}
    return "भूमि प्रशासन कार्यालय, सिन्धुपाल्चोक";
  }

  function collectAvailableYears(records) {
    const yrs = new Set([2080, 2081, 2082, 2083, 2084]);
    records.forEach(r => {
      [r.darta?.startDate, r.suchanaDate, r.sarjaminDate, r.sarjaminPratibedanDate, r.dartaAadeshDate].forEach(dt => {
        const p = parseBSDate(dt);
        if (p) yrs.add(p.year);
      });
    });
    return Array.from(yrs).sort((a, b) => b - a);
  }

  function injectReportModalIfMissing() {
    if (document.getElementById("reportsModal")) return;
    const div = document.createElement("div");
    div.className = "modal-backdrop";
    div.id = "reportsModal";
    div.innerHTML = `
      <div class="modal-box" style="max-width:1100px; width:96%; max-height:92vh; overflow-y:auto;">
        <div class="section-title no-print">
          <span>📊 मासिक तथा वार्षिक प्रतिवेदन</span>
          <div style="display:flex; gap:8px;">
            <button type="button" class="btn btn-primary btn-sm" onclick="printReportModalArea()">🖨️ प्रिन्ट गर्नुहोस्</button>
            <button type="button" class="btn btn-success btn-sm" onclick="exportReportToExcel()">⬇️ Excel (.xls)</button>
            <button type="button" class="btn btn-outline btn-sm" onclick="closeReportsModal()">✕ बन्द</button>
          </div>
        </div>

        <div class="sub-panel no-print" style="display:flex; gap:12px; flex-wrap:wrap; align-items:end;">
        <div class="form-group" style="min-width:165px;">
         <label>विवरण स्तर</label>
         <select id="repDetailMode" onchange="renderReportsView()">
           <option value="summary">संक्षिप्त (Summary)</option>
           <option value="full">पूर्ण (सबै विवरण सहित)</option>
         </select>
       </div>
          <div class="form-group" style="min-width:170px;">
            <label>प्रतिवेदन प्रकार</label>
            <select id="repTypeSelect" onchange="renderReportsView()">
              <option value="monthly">मासिक प्रतिवेदन</option>
              <option value="annual_fy">वार्षिक प्रतिवेदन (आ.व. श्रावण–असार)</option>
              <option value="annual_bs">वार्षिक प्रतिवेदन (साल वैशाख–चैत)</option>
            </select>
          </div>
          <div class="form-group" style="min-width:130px;">
            <label id="repYearLabel">साल / आ.व. सुरु</label>
            <select id="repYearSelect" onchange="renderReportsView()"></select>
          </div>
          <div class="form-group" id="repMonthGroup" style="min-width:130px;">
            <label>महिना</label>
            <select id="repMonthSelect" onchange="renderReportsView()">
              ${BS_MONTHS.map(m => `<option value="${m.num}">${m.name}</option>`).join("")}
            </select>
          </div>
          <div class="form-group" id="repCatGroup" style="min-width:190px;">
            <label>तलको सूचीमा देखाउने चरण</label>
            <select id="repCatSelect" onchange="renderReportsView()">
              <option value="new_darta">नयाँ दर्ता</option>
              <option value="suchana">सूचना प्रकाशित</option>
              <option value="sarjamin_aadesh">सर्जमिन आदेश</option>
              <option value="sarjamin_aayeko">सर्जमिन भई आएको</option>
              <option value="darta_aadesh">जग्गा दर्ता हुने आदेश भएको</option>
            </select>
          </div>
        </div>

        <div id="reportPrintArea" style="background:#fff; padding:10px;"></div>
      </div>
    `;
    document.body.appendChild(div);
  }

  function getCategoryRecords(records, year, month, catKey) {
    return records.filter(r => {
      if (catKey === "new_darta") return matchYearMonth(r.darta?.startDate, year, month);
      if (catKey === "suchana") return matchYearMonth(r.suchanaDate, year, month);
      if (catKey === "sarjamin_aadesh") return matchYearMonth(r.sarjaminDate, year, month);
      if (catKey === "sarjamin_aayeko") return matchYearMonth(r.sarjaminPratibedanDate, year, month);
      if (catKey === "darta_aadesh") return matchYearMonth(r.dartaAadeshDate, year, month);
      return false;
    });
  }

  function renderReportsView() {
    const records = (typeof getAllRecords === "function") ? getAllRecords() : [];
    const type = document.getElementById("repTypeSelect").value;
    const year = parseInt(document.getElementById("repYearSelect").value, 10);
    const month = parseInt(document.getElementById("repMonthSelect").value, 10);
    const catKey = document.getElementById("repCatSelect").value;

    document.getElementById("repMonthGroup").style.display = (type === "monthly") ? "flex" : "none";
    document.getElementById("repCatGroup").style.display = (type === "monthly") ? "flex" : "none";
    document.getElementById("repYearLabel").textContent = (type === "annual_fy") ? "आ.व. सुरु साल" : "नेपाली साल";

    const area = document.getElementById("reportPrintArea");
    const officeTitle = getOfficeTitle();

    if (type === "monthly") {
      const mName = BS_MONTHS.find(m => m.num === month)?.name || "";
      const cNew = getCategoryRecords(records, year, month, "new_darta");
      const cSuchana = getCategoryRecords(records, year, month, "suchana");
      const cSarjAadesh = getCategoryRecords(records, year, month, "sarjamin_aadesh");
      const cSarjAayeko = getCategoryRecords(records, year, month, "sarjamin_aayeko");
      const cDartaAadesh = getCategoryRecords(records, year, month, "darta_aadesh");

      const detailList = getCategoryRecords(records, year, month, catKey);
      const catTitles = {
        new_darta: "नयाँ दर्ता भएका फाइलहरू",
        suchana: "सूचना प्रकाशित भएका फाइलहरू",
        sarjamin_aadesh: "सर्जमिन आदेश भएका फाइलहरू",
        sarjamin_aayeko: "सर्जमिन भई आएका फाइलहरू",
        darta_aadesh: "जग्गा दर्ता हुने आदेश भएका फाइलहरू"
      };

      const getDateForCat = (r) => {
        if (catKey === "new_darta") return r.darta?.startDate || "-";
        if (catKey === "suchana") return r.suchanaDate || "-";
        if (catKey === "sarjamin_aadesh") return r.sarjaminDate || "-";
        if (catKey === "sarjamin_aayeko") return r.sarjaminPratibedanDate || "-";
        if (catKey === "darta_aadesh") return r.dartaAadeshDate || "-";
        return "-";
      };

      area.innerHTML = `
        <div style="text-align:center; margin-bottom:14px;">
          <h3 style="margin:0; color:#1e3a8a;">${esc(officeTitle)}</h3>
          <h4 style="margin:4px 0;">मासिक कार्य प्रगति प्रतिवेदन — ${toNep(year)} साल ${mName} महिना</h4>
        </div>

        <table style="width:100%; border-collapse:collapse; margin-bottom:18px;">
          <thead>
            <tr>
              <th>नयाँ दर्ता</th>
              <th>सूचना प्रकाशित</th>
              <th>सर्जमिन आदेश</th>
              <th>सर्जमिन भई आएको</th>
              <th>जग्गा दर्ता हुने आदेश भएको</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td style="text-align:center; font-size:18px; font-weight:700; cursor:pointer;" onclick="selectReportCat('new_darta')">${toNep(cNew.length)}</td>
              <td style="text-align:center; font-size:18px; font-weight:700; cursor:pointer;" onclick="selectReportCat('suchana')">${toNep(cSuchana.length)}</td>
              <td style="text-align:center; font-size:18px; font-weight:700; cursor:pointer;" onclick="selectReportCat('sarjamin_aadesh')">${toNep(cSarjAadesh.length)}</td>
              <td style="text-align:center; font-size:18px; font-weight:700; cursor:pointer;" onclick="selectReportCat('sarjamin_aayeko')">${toNep(cSarjAayeko.length)}</td>
              <td style="text-align:center; font-size:18px; font-weight:700; cursor:pointer;" onclick="selectReportCat('darta_aadesh')">${toNep(cDartaAadesh.length)}</td>
            </tr>
          </tbody>
        </table>

        <h4 style="margin:8px 0;">${catTitles[catKey]} (जम्मा ${toNep(detailList.length)} वटा)</h4>
        <table style="width:100%; border-collapse:collapse;">
          <thead>
            <tr>
              <th>क्र.सं.</th>
              <th>युनिक आईडी</th>
              <th>निवेदकको नाम</th>
              <th>स्थायी ठेगाना</th>
              <th>गा.वि.स.</th>
              <th>उक्त कार्यको मिति</th>
            </tr>
          </thead>
          <tbody>
            ${detailList.length ? detailList.map((r, i) => `
              <tr>
                <td>${toNep(i + 1)}</td>
                <td><strong>${esc(r.uniqueId)}</strong></td>
                <td>${esc((r.applicants || []).map(a => a.name).join(", ") || "-")}</td>
                <td>${esc((r.applicants || []).map(a => [a.address, a.permDistrict].filter(Boolean).join(", ")).join(" | ") || "-")}</td>
                <td>${esc(Array.from(new Set((r.lands || []).map(l => l.sabik).filter(Boolean))).join(", ") || "-")}</td>
                <td>${esc(getDateForCat(r))}</td>
              </tr>
            `).join("") : `<tr><td colspan="6" style="text-align:center;">यस महिनामा कुनै रेकर्ड छैन।</td></tr>`}
          </tbody>
        </table>
      `;
    } else {
      const isFy = (type === "annual_fy");
      const monthsOrder = isFy ? FY_MONTH_ORDER : BS_MONTHS.map(m => m.num);
      const heading = isFy
        ? `वार्षिक कार्य प्रगति प्रतिवेदन — आ.व. ${toNep(year)}/${toNep(String(year + 1).slice(-2))} (श्रावण–असार)`
        : `वार्षिक कार्य प्रगति प्रतिवेदन — ${toNep(year)} साल (वैशाख–चैत)`;

      let totNew = 0, totSuchana = 0, totSarjA = 0, totSarjP = 0, totDartaA = 0;

      const rowsHtml = monthsOrder.map(mNum => {
        const yForMonth = (isFy && mNum <= 3) ? (year + 1) : year;
        const mName = BS_MONTHS.find(m => m.num === mNum)?.name || "";

        const c1 = getCategoryRecords(records, yForMonth, mNum, "new_darta").length;
        const c2 = getCategoryRecords(records, yForMonth, mNum, "suchana").length;
        const c3 = getCategoryRecords(records, yForMonth, mNum, "sarjamin_aadesh").length;
        const c4 = getCategoryRecords(records, yForMonth, mNum, "sarjamin_aayeko").length;
        const c5 = getCategoryRecords(records, yForMonth, mNum, "darta_aadesh").length;

        totNew += c1; totSuchana += c2; totSarjA += c3; totSarjP += c4; totDartaA += c5;

        return `
          <tr>
            <td><strong>${mName} (${toNep(yForMonth)})</strong></td>
            <td style="text-align:center;">${toNep(c1)}</td>
            <td style="text-align:center;">${toNep(c2)}</td>
            <td style="text-align:center;">${toNep(c3)}</td>
            <td style="text-align:center;">${toNep(c4)}</td>
            <td style="text-align:center;">${toNep(c5)}</td>
          </tr>
        `;
      }).join("");

      area.innerHTML = `
        <div style="text-align:center; margin-bottom:14px;">
          <h3 style="margin:0; color:#1e3a8a;">${esc(officeTitle)}</h3>
          <h4 style="margin:4px 0;">${heading}</h4>
        </div>

        <table style="width:100%; border-collapse:collapse;">
          <thead>
            <tr>
              <th>महिना</th>
              <th>नयाँ दर्ता</th>
              <th>सूचना प्रकाशित</th>
              <th>सर्जमिन आदेश</th>
              <th>सर्जमिन भई आएको</th>
              <th>जग्गा दर्ता हुने आदेश भएको</th>
            </tr>
          </thead>
          <tbody>
            ${rowsHtml}
            <tr style="background:#f1f5f9; font-weight:700;">
              <td>जम्मा (कुल)</td>
              <td style="text-align:center;">${toNep(totNew)}</td>
              <td style="text-align:center;">${toNep(totSuchana)}</td>
              <td style="text-align:center;">${toNep(totSarjA)}</td>
              <td style="text-align:center;">${toNep(totSarjP)}</td>
              <td style="text-align:center;">${toNep(totDartaA)}</td>
            </tr>
          </tbody>
        </table>
      `;
    }
  }

  window.selectReportCat = function (cat) {
    document.getElementById("repCatSelect").value = cat;
    renderReportsView();
  };

function buildDetailTableHtml(title, list, dateGetter) {
    return `
      <h4 style="margin:14px 0 6px 0; color:#1e3a8a;">${esc(title)} (जम्मा ${toNep(list.length)} वटा)</h4>
      <table style="width:100%; border-collapse:collapse; margin-bottom:12px;">
        <thead>
          <tr>
            <th>क्र.सं.</th><th>युनिक आईडी</th><th>निवेदकको नाम</th>
            <th>स्थायी ठेगाना</th><th>गा.वि.स.</th><th>उक्त कार्यको मिति</th>
          </tr>
        </thead>
        <tbody>
          ${list.length ? list.map((r, i) => `
            <tr>
              <td>${toNep(i + 1)}</td>
              <td><strong>${esc(r.uniqueId)}</strong></td>
              <td>${esc((r.applicants || []).map(a => a.name).join(", ") || "-")}</td>
              <td>${esc((r.applicants || []).map(a => [a.address, a.permDistrict].filter(Boolean).join(", ")).join(" | ") || "-")}</td>
              <td>${esc(Array.from(new Set((r.lands || []).map(l => l.sabik).filter(Boolean))).join(", ") || "-")}</td>
              <td>${esc(dateGetter(r))}</td>
            </tr>
          `).join("") : `<tr><td colspan="6" style="text-align:center;">कुनै रेकर्ड छैन।</td></tr>`}
        </tbody>
      </table>
    `;
  }

  function getRecordsInYearPeriod(records, year, isFy, catKey) {
    const monthsOrder = isFy ? FY_MONTH_ORDER : BS_MONTHS.map(m => m.num);
    let out = [];
    monthsOrder.forEach(mNum => {
      const yForMonth = (isFy && mNum <= 3) ? (year + 1) : year;
      out = out.concat(getCategoryRecords(records, yForMonth, mNum, catKey));
    });
    return out;
  }

  // renderReportsView को अन्तिम भागमा detailMode === "full" हुँदा ५ वटै तालिका देखाउने:
  window.exportReportToExcel = function () {
    const content = document.getElementById("reportPrintArea").innerHTML;
    const html = `<html xmlns:x="urn:schemas-microsoft-com:office:excel"><head><meta charset="utf-8">
      <style>table{border-collapse:collapse;} th,td{border:1px solid #000; padding:5px;}</style>
      </head><body>${content}</body></html>`;
    const blob = new Blob(["\ufeff", html], { type: "application/vnd.ms-excel;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `प्रतिवेदन_${new Date().toISOString().slice(0, 10)}.xls`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  window.openReportsModal = function () {
    injectReportModalIfMissing();
    const records = (typeof getAllRecords === "function") ? getAllRecords() : [];
    const years = collectAvailableYears(records);
    const ySel = document.getElementById("repYearSelect");
    const prevY = ySel.value;
    ySel.innerHTML = years.map(y => `<option value="${y}">${toNep(y)}</option>`).join("");
    if (prevY && years.includes(Number(prevY))) ySel.value = prevY;

    renderReportsView();
    document.getElementById("reportsModal").classList.add("open");
  };

  window.closeReportsModal = function () {
    document.getElementById("reportsModal")?.classList.remove("open");
  };

  window.printReportModalArea = function () {
    const content = document.getElementById("reportPrintArea").innerHTML;
    const win = window.open("", "_blank", "width=900,height=700");
    win.document.write(`
      <html lang="ne"><head><meta charset="utf-8"><title>प्रतिवेदन</title>
      <style>
        @page { size: A4; margin: 0.7in; }
        body { font-family: 'Mukta', 'Kalimati', 'Mangal', sans-serif; font-size: 13px; color: #000; }
        table { width: 100%; border-collapse: collapse; margin-bottom: 14px; }
        th, td { border: 1px solid #000; padding: 6px; text-align: left; }
        th { background: #f1f5f9; }
      </style></head><body>${content}</body></html>
    `);
    win.document.close();
    win.focus();
    setTimeout(() => win.print(), 300);
  };

  window.renderReportsView = renderReportsView;
})();
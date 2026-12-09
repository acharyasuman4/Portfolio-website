// File: jagga_darta/script/sarjamin_schedule.js
(function (global) {
  const EMP_STORAGE_KEY = "sarjamin_karmachari_list_v1";
  const NEP_DIGITS = ['०', '१', '२', '३', '४', '५', '६', '७', '८', '९'];
  const WEEKDAYS_SHORT = ["आइत", "सोम", "मङ्गल", "बुध", "बिही", "शुक्र", "शनि"];

  let selectedCalendarDateKey = "";

  function toNep(str) { return String(str || "").replace(/[0-9]/g, d => NEP_DIGITS[Number(d)]); }
  function toEng(str) { return String(str || "").replace(/[०-९]/g, d => NEP_DIGITS.indexOf(d)); }
  function pad2(n) { return n < 10 ? "0" + n : String(n); }
  function esc(t) {
    return String(t || "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  }

  function normalizeBsDateKey(dateStr) {
    if (!dateStr) return "";
    const parts = toEng(dateStr).trim().split(/[।/.\-]/).filter(Boolean);
    if (parts.length < 3) return "";
    const y = parseInt(parts[0], 10);
    const m = parseInt(parts[1], 10);
    const d = parseInt(parts[2], 10);
    if (isNaN(y) || isNaN(m) || isNaN(d)) return "";
    return `${y}-${pad2(m)}-${pad2(d)}`;
  }

  function loadEmployees() {
    try { return JSON.parse(localStorage.getItem(EMP_STORAGE_KEY) || "[]"); }
    catch { return []; }
  }
  function getDefaultEmpOffice() {
    try {
      const gs = JSON.parse(localStorage.getItem("global_office_settings") || "null");
      if (gs && gs.office) {
        const dist = gs.def_dist || gs.addr || "सिन्धुपाल्चोक";
        return `${gs.office}, ${dist}`;
      }
    } catch {}
    return "भूमि प्रशासन कार्यालय, सिन्धुपाल्चोक";
  }

function getOfficeEmpDocId() {
    const code = (typeof OfficeAdmin !== "undefined") ? OfficeAdmin.getCurrentOfficeCode() : "default";
    return "employees_" + (code || "default");
  }

  function saveEmployees(list) {
    localStorage.setItem(EMP_STORAGE_KEY, JSON.stringify(list));
    if (typeof firebase !== "undefined" && firebase.apps.length && CloudSync?.getCurrentUser()) {
      firebase.firestore().collection("meta").doc(getOfficeEmpDocId()).set({
        list,
        updatedAtMs: Date.now()
      }).catch(() => {});
    }
  }

  async function syncEmployeesFromCloud() {
    if (typeof firebase !== "undefined" && firebase.apps.length && CloudSync?.getCurrentUser()) {
      try {
        const docId = getOfficeEmpDocId();
        let doc = await firebase.firestore().collection("meta").doc(docId).get();
        if (!doc.exists) {
          // पुरानो साझा सूची भए एकपटक मात्र fallback लिने
          doc = await firebase.firestore().collection("meta").doc("employees").get();
        }
        if (doc.exists && Array.isArray(doc.data().list)) {
          localStorage.setItem(EMP_STORAGE_KEY, JSON.stringify(doc.data().list));
        } else {
          localStorage.setItem(EMP_STORAGE_KEY, "[]");
        }
      } catch {}
    }
  }

  function getEmployeeNameByEmail(email) {
    if (!email) return "";
    const low = email.trim().toLowerCase();
    const found = loadEmployees().find(e => (e.email || "").trim().toLowerCase() === low);
    return found ? `${found.name}${found.pad ? " (" + found.pad + ")" : ""}` : email.split("@")[0];
  }

  function isRecordAssignedToMe(rec, curEmail, myEmp) {
    if (!curEmail) return false;
    return (rec.sarjaminChithiEmployees || []).some(e =>
      (e.email && e.email.trim().toLowerCase() === curEmail) ||
      (myEmp && e.name && e.name.trim() === myEmp.name.trim())
    );
  }

  function injectScheduleCSS() {
    if (document.getElementById("sarjamin-schedule-css")) return;
    const st = document.createElement("style");
    st.id = "sarjamin-schedule-css";
    st.textContent = `
      .sch-split-layout {
        display: grid;
        grid-template-columns: 1.55fr 355px;
        gap: 14px;
        align-items: start;
      }
      @media (max-width: 1080px) {
        .sch-split-layout { grid-template-columns: 1fr; }
      }
      .bs-cal-box {
        background: #fff;
        border: 1px solid var(--border);
        border-radius: 8px;
        padding: 12px;
        box-shadow: 0 1px 4px rgba(0,0,0,0.05);
      }
      .bs-cal-header {
        text-align: center;
        font-weight: 700;
        font-size: 15px;
        color: var(--primary-dark);
        margin-bottom: 8px;
        padding-bottom: 6px;
        border-bottom: 2px solid var(--primary-light);
      }
      .bs-cal-grid {
        display: grid;
        grid-template-columns: repeat(7, 1fr);
        gap: 4px;
      }
      .bs-cal-dow {
        text-align: center;
        font-size: 11.5px;
        font-weight: 700;
        color: #475569;
        padding: 4px 0;
        background: #f1f5f9;
        border-radius: 4px;
      }
      .bs-cal-cell {
        min-height: 44px;
        border: 1px solid #e2e8f0;
        border-radius: 5px;
        padding: 3px 4px;
        cursor: pointer;
        background: #fff;
        display: flex;
        flex-direction: column;
        justify-content: space-between;
        transition: all 0.15s;
      }
      .bs-cal-cell:hover { border-color: var(--primary); background: #f8fafc; }
      .bs-cal-cell.empty { border: none; background: transparent; cursor: default; }
      .bs-cal-cell.has-event { background: #fef3c7; border-color: #f59e0b; }
      .bs-cal-cell.has-my-event { background: #fee2e2; border-color: #ef4444; }
      .bs-cal-cell.is-today { box-shadow: inset 0 0 0 2px #1e40af; }
      .bs-cal-cell.is-selected { outline: 2px solid #0f766e; outline-offset: 1px; }
      .bs-cal-top { display: flex; justify-content: space-between; align-items: flex-start; }
      .bs-cal-day { font-size: 13px; font-weight: 700; color: #0f172a; line-height: 1.1; }
      .bs-cal-cnt {
        font-size: 10px;
        font-weight: 700;
        background: #b45309;
        color: #fff;
        border-radius: 10px;
        padding: 0 5px;
        line-height: 15px;
      }
      .bs-cal-cell.has-my-event .bs-cal-cnt { background: #dc2626; }
      .bs-cal-sub { font-size: 9.5px; color: #64748b; line-height: 1.1; }
      .today-tom-card {
        background: #fff;
        border: 1px solid var(--border);
        border-radius: 8px;
        padding: 10px 12px;
        margin-top: 10px;
      }
      .today-tom-item {
        padding: 6px 8px;
        border: 1px solid #e2e8f0;
        border-radius: 5px;
        margin-top: 6px;
        font-size: 12.5px;
        background: #f8fafc;
      }
      .today-tom-item.mine-highlight {
        background: #fee2e2;
        border-color: #f87171;
        border-left: 4px solid #dc2626;
        color: #7f1d1d;
      }
    `;
    document.head.appendChild(st);
  }

  function build30DayCalendarHtml(allRecords, curEmail, myEmp) {
    if (typeof NepaliDateTool === "undefined") {
      return `<div class="bs-cal-box">nepali_date_tool.js लोड भएको छैन।</div>`;
    }

    // नेपाल समय अनुसार आज (UTC+5:45)
    const nepalNow = new Date(Date.now() + (5 * 60 + 45) * 60000);
    const todayUtc = Date.UTC(nepalNow.getUTCFullYear(), nepalNow.getUTCMonth(), nepalNow.getUTCDate());
    const startUtc = todayUtc - 7 * 86400000; // आज भन्दा ७ दिन अगाडी
    const totalDays = 30; // जम्मा ३० दिन

// मिति अनुसार सर्जमिन हुन बाँकी फाइलहरूको मात्र नक्सा बनाउने
    const byDateKey = {};
    allRecords.forEach(r => {
      if (r.sarjaminPratibedanDate && r.sarjaminPratibedanDate.trim() !== "") return;
      const key = normalizeBsDateKey(r.sarjaminScheduledDate);
      if (!key) return;
      if (!byDateKey[key]) byDateKey[key] = [];
      byDateKey[key].push(r);
    });   

    const daysArr = [];
    const monthHeaders = [];
    let todayBsKey = "";
    let tomorrowBsKey = "";

    for (let i = 0; i < totalDays; i++) {
      const dUtc = startUtc + i * 86400000;
      const dt = new Date(dUtc);
      const bs = NepaliDateTool.adToBs(dt.getUTCFullYear(), dt.getUTCMonth() + 1, dt.getUTCDate());
      const bsKey = bs ? `${bs.year}-${pad2(bs.month)}-${pad2(bs.day)}` : "";
      if (bs) {
        const mh = `${bs.monthName}`;
        if (!monthHeaders.includes(mh)) monthHeaders.push(mh);
      }
      if (dUtc === todayUtc) todayBsKey = bsKey;
      if (dUtc === todayUtc + 86400000) tomorrowBsKey = bsKey;

      daysArr.push({
        dUtc,
        dow: dt.getUTCDay(), // 0 = आइतबार
        bs,
        bsKey,
        isToday: dUtc === todayUtc
      });
    }

    if (!selectedCalendarDateKey) selectedCalendarDateKey = todayBsKey;

    const firstDow = daysArr[0].dow; // आइतबार(0) बाट सुरु गर्न अगाडिका खाली बक्स
    const lastBsYear = daysArr[daysArr.length - 1].bs?.year || "";
    const headingText = `${monthHeaders.join(" / ")} ${lastBsYear ? toNep(lastBsYear) : ""}`;

    let gridHtml = WEEKDAYS_SHORT.map(w => `<div class="bs-cal-dow">${w}</div>`).join("");
    for (let p = 0; p < firstDow; p++) {
      gridHtml += `<div class="bs-cal-cell empty"></div>`;
    }

    daysArr.forEach(d => {
      const items = byDateKey[d.bsKey] || [];
      const count = items.length;
      const hasMine = items.some(r => isRecordAssignedToMe(r, curEmail, myEmp));
      const classes = [
        "bs-cal-cell",
        count > 0 ? "has-event" : "",
        hasMine ? "has-my-event" : "",
        d.isToday ? "is-today" : "",
        selectedCalendarDateKey === d.bsKey ? "is-selected" : ""
      ].filter(Boolean).join(" ");

      const dayNum = d.bs ? toNep(d.bs.day) : "-";
      const subLbl = d.isToday ? "आज" : (d.bs ? d.bs.monthName.slice(0, 3) : "");

      gridHtml += `
        <div class="${classes}" onclick="SarjaminSchedule.selectCalDate('${d.bsKey}')">
          <div class="bs-cal-top">
            <span class="bs-cal-day">${dayNum}</span>
            ${count > 0 ? `<span class="bs-cal-cnt">${toNep(count)}</span>` : ""}
          </div>
          <div class="bs-cal-sub">${subLbl}</div>
        </div>
      `;
    });

    // छानिएको दिनको विवरण
    const selItems = byDateKey[selectedCalendarDateKey] || [];
    const selTitle = selectedCalendarDateKey ? toNep(selectedCalendarDateKey.replace(/-/g, "।")) : "-";
    const selHtml = selItems.length
      ? selItems.map(r => {
          const mine = isRecordAssignedToMe(r, curEmail, myEmp);
          const emps = (r.sarjaminChithiEmployees || []).map(e => e.name).join(", ") || "नतोकिएको";
          const apps = (r.applicants || []).map(a => a.name).join(", ") || "-";
          const loc = r.sarjaminLocation || Array.from(new Set((r.lands || []).map(l => l.sabik))).join(", ") || "-";
          return `
            <div class="today-tom-item ${mine ? "mine-highlight" : ""}">
              <div><strong>${esc(r.uniqueId)}</strong> — ${esc(apps)}</div>
              <div>👤 <b>${esc(emps)}</b> | 📍 ${esc(loc)}</div>
            </div>
          `;
        }).join("")
      : `<div style="font-size:12px; color:#64748b; margin-top:4px;">यो मितिमा सर्जमिन तोकिएको छैन।</div>`;

    // आजको र भोलीको सर्जमिन कार्डहरू
    const renderQuickDayCard = (title, key, icon) => {
      const items = byDateKey[key] || [];
      const dispDate = key ? toNep(key.replace(/-/g, "।")) : "-";
      return `
        <div class="today-tom-card">
          <div style="font-weight:700; font-size:13.5px; color:var(--primary-dark); display:flex; justify-content:space-between;">
            <span>${icon} ${title}</span>
            <span style="font-size:12px; color:var(--muted);">${dispDate}</span>
          </div>
          ${items.length ? items.map(r => {
            const mine = isRecordAssignedToMe(r, curEmail, myEmp);
            const emps = (r.sarjaminChithiEmployees || []).map(e => e.name).join(", ") || "नतोकिएको";
            const apps = (r.applicants || []).map(a => a.name).join(", ") || "-";
            const loc = r.sarjaminLocation || Array.from(new Set((r.lands || []).map(l => l.sabik))).join(", ") || "-";
            return `
              <div class="today-tom-item ${mine ? "mine-highlight" : ""}">
                <div><span class="clickable-link" onclick='openFileTipotModal("${r.recordId}")'>${esc(r.uniqueId)}</span> — ${esc(apps)}</div>
                <div>👤 <b>${esc(emps)}</b> | 📍 ${esc(loc)} ${mine ? "<strong>(मेरो)</strong>" : ""}</div>
              </div>
            `;
          }).join("") : `<div style="font-size:12px; color:#64748b; margin-top:4px;">कुनै सर्जमिन छैन।</div>`}
        </div>
      `;
    };

    return `
      <div class="bs-cal-box">
        <div class="bs-cal-header">📅 ३० दिने सर्जमिन पात्रो (${esc(headingText)})</div>
        <div class="bs-cal-grid">${gridHtml}</div>
        <div style="margin-top:10px; padding-top:8px; border-top:1px dashed #cbd5e1;">
          <div style="font-weight:700; font-size:13px; color:#0f172a;">📌 ${selTitle} का सर्जमिन विवरणः</div>
          ${selHtml}
        </div>
      </div>
      ${renderQuickDayCard("आजको सर्जमिन", todayBsKey, "🔴")}
      ${renderQuickDayCard("भोलीको सर्जमिन", tomorrowBsKey, "🟠")}
    `;
  }

  function renderSarjaminScheduleDashboard() {
    injectScheduleCSS();
    const cont = document.getElementById("sarjaminScheduleContainer");
    if (!cont) return;

    const all = (typeof getAllRecords === "function") ? getAllRecords() : [];
    const empList = loadEmployees();
    const curEmail = (CloudSync?.getCurrentUser()?.email || "").trim().toLowerCase();
    const myEmp = empList.find(e => (e.email || "").trim().toLowerCase() === curEmail);
    const ownerCheck = (typeof isOwnerUser === "function") ? isOwnerUser() : false;

    const selEmpEl = document.getElementById("schEmpFilter");
    const selStatusEl = document.getElementById("schStatusFilter");
    const empFilter = selEmpEl ? selEmpEl.value : "all";
const statusFilter = selStatusEl ? selStatusEl.value : "active";

let list = all.filter(r =>
      (r.sarjaminDate && r.sarjaminDate.trim() !== "") ||
      r.sarjaminChithiCreated ||
      (Array.isArray(r.sarjaminChithiEmployees) && r.sarjaminChithiEmployees.length > 0) ||
      (r.sarjaminScheduledDate && r.sarjaminScheduledDate.trim() !== "")
    );
    if (empFilter === "MINE" && myEmp) {
      list = list.filter(r => isRecordAssignedToMe(r, curEmail, myEmp));
    } else if (empFilter !== "all") {
      list = list.filter(r => (r.sarjaminChithiEmployees || []).some(e => e.name === empFilter));
    }

    if (statusFilter === "active") {
      // प्रतिवेदन प्रिन्ट (सर्जमिन भई आएको) भएपछि कार्यतालिकाबाट स्वतः हट्ने
      list = list.filter(r => !r.sarjaminPratibedanDate || r.sarjaminPratibedanDate.trim() === "");
    } else if (statusFilter === "pending_date") {
      list = list.filter(r => !r.sarjaminScheduledDate && (!r.sarjaminPratibedanDate || r.sarjaminPratibedanDate.trim() === ""));
    } else if (statusFilter === "scheduled") {
      list = list.filter(r => r.sarjaminScheduledDate && (!r.sarjaminPratibedanDate || r.sarjaminPratibedanDate.trim() === ""));
    } else if (statusFilter === "done") {
      list = list.filter(r => !!(r.sarjaminPratibedanDate && r.sarjaminPratibedanDate.trim() !== ""));
    }
    const calendarSidebarHtml = build30DayCalendarHtml(all, curEmail, myEmp);

    cont.innerHTML = `
      <div class="sch-split-layout">
        <!-- बायाँ भाग: फिल्टर र सर्जमिन कार्यतालिका तालिका -->
        <div>
          <div class="sub-panel" style="display:flex; gap:10px; flex-wrap:wrap; align-items:end; justify-content:space-between;">
            <div style="display:flex; gap:10px; flex-wrap:wrap; align-items:end;">
              <div class="form-group">
                <label>कर्मचारी छान्नुहोस्</label>
                <select id="schEmpFilter" onchange="SarjaminSchedule.render()">
                  <option value="all" ${empFilter === "all" ? "selected" : ""}>सबै कर्मचारी</option>
                  ${myEmp ? `<option value="MINE" ${empFilter === "MINE" ? "selected" : ""}>⭐ मेरो सर्जमिन (${esc(myEmp.name)})</option>` : ""}
                  ${empList.map(e => `<option value="${esc(e.name)}" ${empFilter === e.name ? "selected" : ""}>${esc(e.name)} (${esc(e.pad || "-")})</option>`).join("")}
                </select>
              </div>
              <div class="form-group">
                <label>अवस्था</label>
<select id="schStatusFilter" onchange="SarjaminSchedule.render()">
                  <option value="active" ${statusFilter === "active" ? "selected" : ""}>सबै बाँकी (सक्रिय कार्यतालिका)</option>
                  <option value="pending_date" ${statusFilter === "pending_date" ? "selected" : ""}>मिति तोक्न बाँकी</option>
                  <option value="scheduled" ${statusFilter === "scheduled" ? "selected" : ""}>मिति तोकिएको (सर्जमिन बाँकी)</option>
                  <option value="done" ${statusFilter === "done" ? "selected" : ""}>सम्पन्न भएका (सर्जमिन भई आएको)</option>
                </select>              </div>
            </div>
            <div style="display:flex; gap:8px; flex-wrap:wrap;">
              ${ownerCheck ? `<button type="button" class="btn btn-outline btn-sm" onclick="SarjaminSchedule.openEmpLinkModal()">👥 कर्मचारी र आईडी मिलाउनुहोस्</button>` : ""}
              <button type="button" class="btn btn-primary btn-sm" onclick="SarjaminSchedule.addManualSchedulePrompt()">+ अन्य फाइल थप्नुहोस्</button>
            </div>
          </div>

          ${list.length === 0 ? `<div style="padding:24px; text-align:center; color:var(--muted); background:#fff; border:1px solid var(--border); border-radius:8px;">कुनै सर्जमिन कार्यतालिका भेटिएन। (सर्जमिनको चिठीमा कर्मचारी छान्दा वा '+ अन्य फाइल थप्नुहोस्' बाट यहाँ देखिनेछ।)</div>` : `
            <div class="table-wrap" style="margin-top:0;">
              <table>
                <thead>
                  <tr>
                    <th>क्र.सं.</th>
                    <th>युनिक आईडी / निवेदक</th>
                    <th>खटिएका कर्मचारी</th>
                    <th>सर्जमिन गरिने मिति</th>
                    <th>स्थान / कैफियत</th>
                    <th>स्थिती / कार्य</th>
                  </tr>
                </thead>
                <tbody>
                  ${list.map((r, i) => {
                    const mine = isRecordAssignedToMe(r, curEmail, myEmp);
                    const apps = (r.applicants || []).map(a => a.name).join(", ") || "-";
                    const emps = (r.sarjaminChithiEmployees || []).map(e => e.name).join(", ") || "नतोकिएको";
                    const defaultLoc = Array.from(new Set((r.lands || []).map(l => `${l.sabik || ""}-${l.ward || ""}`))).join(", ");
                    const stBadge = r.sarjaminPratibedanDate
                      ? `<span class="status-pill st-sarjamin-aayeko">सर्जमिन भई आएको (${esc(r.sarjaminPratibedanDate)})</span>`
                      : (r.sarjaminScheduledDate
                        ? `<span class="status-pill st-sarjamin-aadesh">तोकिएको</span>`
                        : `<span class="status-pill st-suchana">मिति तोक्न बाँकी</span>`);
                    return `
                      <tr style="${mine ? 'background:#fff1f2;' : ''}">
                        <td>${toNep(i + 1)}</td>
                        <td>
                          <div><span class="clickable-link" onclick='openFileTipotModal("${r.recordId}")'>${esc(r.uniqueId)}</span></div>
                          <div style="font-size:12px;"><span class="clickable-link" style="text-decoration:none; color:#334155;" onclick='openFileTipotModal("${r.recordId}")'>${esc(apps)}</span></div>
                        </td>
                        <td><strong>${esc(emps)}</strong> ${mine ? `<span style="color:#dc2626; font-size:11px; font-weight:700;">(तपाईं)</span>` : ""}</td>
                        <td style="min-width:125px;">
                          <input type="text" id="schDate_${r.recordId}" maxlength="10"
                            value="${esc(r.sarjaminScheduledDate || "")}"
                            placeholder="२०८३।०९।..."
                            oninput="if(typeof handleDateInput==='function') handleDateInput(this)" />
                        </td>
                        <td style="min-width:140px;">
                          <input type="text" id="schLoc_${r.recordId}"
                            value="${esc(r.sarjaminLocation || defaultLoc)}"
                            placeholder="सर्जमिन स्थान..." />
                        </td>
                        <td style="white-space:nowrap;">
                          ${stBadge}<br>
                          <button type="button" class="btn btn-success btn-sm" style="margin-top:4px;" onclick='SarjaminSchedule.saveSchedule("${r.recordId}")'>💾 मिति सेभ</button>
                          <button type="button" class="btn btn-outline btn-sm" style="margin-top:4px;" onclick='selectFileForWork("${r.recordId}")'>📂 छान्नुहोस्</button>
                        </td>
                      </tr>
                    `;
                  }).join("")}
                </tbody>
              </table>
            </div>
          `}
        </div>

        <!-- दायाँ भाग: ३० दिने पात्रो + आज र भोलिको सर्जमिन -->
        <div>${calendarSidebarHtml}</div>
      </div>
    `;
  }

  function selectCalDate(bsKey) {
    selectedCalendarDateKey = bsKey;
    renderSarjaminScheduleDashboard();
  }

  async function saveSchedule(recId) {
    const all = (typeof getAllRecords === "function") ? getAllRecords() : [];
    const rec = all.find(r => r.recordId === recId);
    if (!rec) return;
    rec.sarjaminScheduledDate = (document.getElementById(`schDate_${recId}`)?.value || "").trim();
    rec.sarjaminLocation = (document.getElementById(`schLoc_${recId}`)?.value || "").trim();
    rec.sarjaminChithiCreated = true;

    if (typeof setAllRecords === "function") setAllRecords(all);
    if (typeof CloudSync !== "undefined") await CloudSync.saveRecord(rec);
    renderSarjaminScheduleDashboard();
    if (typeof showToast === "function") showToast(`सर्जमिन मिति (${rec.uniqueId}) सेभ गरियो!`);
  }

  async function addManualSchedulePrompt() {
    const uid = prompt("कार्यतालिकामा थप्नुपर्ने फाइलको Unique ID लेख्नुहोस्:");
    if (!uid) return;
    const all = (typeof getAllRecords === "function") ? getAllRecords() : [];
    const rec = all.find(r => toEng(r.uniqueId) === toEng(uid.trim()));
    if (!rec) { alert("उक्त Unique ID को फाइल भेटिएन।"); return; }
    rec.sarjaminChithiCreated = true;
    if (typeof setAllRecords === "function") setAllRecords(all);
    if (typeof CloudSync !== "undefined") await CloudSync.saveRecord(rec);
    renderSarjaminScheduleDashboard();
  }

function openEmpLinkModal() {
    if (typeof isOwnerUser === "function" && !isOwnerUser()) {
      alert("कर्मचारी र आईडी लिङ्क गर्ने अधिकार केवल Owner सँग मात्र छ।");
      return;
    }
    let modal = document.getElementById("empLinkModal");
    if (!modal) {
      modal = document.createElement("div");
      modal.className = "modal-backdrop";
      modal.id = "empLinkModal";
      modal.innerHTML = `
        <div class="modal-box" style="max-width:860px;">
          <div class="section-title">
            <span>👥 कर्मचारी र लगइन आईडी (Email) लिङ्क (Owner Only)</span>
            <button type="button" class="btn btn-sm btn-outline" onclick="document.getElementById('empLinkModal').classList.remove('open')">✕</button>
          </div>
          <div class="form-grid" style="margin-bottom:10px; align-items:end;">
            <div class="form-group"><label>नाम</label><input type="text" id="elName" placeholder="कर्मचारीको नाम" /></div>
            <div class="form-group"><label>पद</label><input type="text" id="elPad" placeholder="ना.सु./खरिदार" /></div>
            <div class="form-group"><label>कार्यालयको नाम</label><input type="text" id="elOffice" /></div>
            <div class="form-group"><label>लगइन Email (ID)</label><input type="email" id="elEmail" placeholder="staff@office.com" /></div>
            <div class="form-group"><button type="button" class="btn btn-primary" onclick="SarjaminSchedule.addEmployeeFromModal()">+ थप्नुहोस्</button></div>
          </div>
          <div id="empLinkTableWrap"></div>
        </div>
      `;
      document.body.appendChild(modal);
    }
    document.getElementById("elOffice").value = getDefaultEmpOffice();
    renderEmpLinkTable();
    modal.classList.add("open");
  }

  function renderEmpLinkTable() {
    const list = loadEmployees();
    const wrap = document.getElementById("empLinkTableWrap");
    if (!wrap) return;
    const defOff = getDefaultEmpOffice();
    wrap.innerHTML = list.length ? `
      <div class="table-wrap">
        <table>
          <thead><tr><th>नाम</th><th>पद</th><th>कार्यालयको नाम</th><th>लिङ्क गरिएको Email (ID)</th><th>कार्य</th></tr></thead>
          <tbody>
            ${list.map((e, i) => `
              <tr>
                <td><input type="text" value="${esc(e.name)}" onchange="SarjaminSchedule.updateEmp(${i},'name',this.value)" /></td>
                <td><input type="text" value="${esc(e.pad)}" onchange="SarjaminSchedule.updateEmp(${i},'pad',this.value)" /></td>
                <td><input type="text" value="${esc(e.office || defOff)}" onchange="SarjaminSchedule.updateEmp(${i},'office',this.value)" /></td>
                <td><input type="email" value="${esc(e.email || "")}" placeholder="email@office.com" onchange="SarjaminSchedule.updateEmp(${i},'email',this.value)" /></td>
                <td><button type="button" class="btn btn-danger btn-sm" onclick="SarjaminSchedule.deleteEmp(${i})">🗑️</button></td>
              </tr>
            `).join("")}
          </tbody>
        </table>
      </div>
    ` : `<p style="color:var(--muted);">कर्मचारी सूची खाली छ।</p>`;
  }

  function addEmployeeFromModal() {
    if (typeof isOwnerUser === "function" && !isOwnerUser()) return;
    const name = document.getElementById("elName").value.trim();
    const pad = document.getElementById("elPad").value.trim();
    const office = document.getElementById("elOffice").value.trim() || getDefaultEmpOffice();
    const email = document.getElementById("elEmail").value.trim();
    if (!name) { alert("कृपया कर्मचारीको नाम भर्नुहोस्।"); return; }
    const list = loadEmployees();
    list.push({ id: "E-" + Date.now(), name, pad, office, email, checked: true });
    saveEmployees(list);
    document.getElementById("elName").value = "";
    document.getElementById("elPad").value = "";
    document.getElementById("elOffice").value = getDefaultEmpOffice();
    document.getElementById("elEmail").value = "";
    renderEmpLinkTable();
    renderSarjaminScheduleDashboard();
  }
  
  function updateEmp(i, field, val) {
    if (typeof isOwnerUser === "function" && !isOwnerUser()) return;
    const list = loadEmployees();
    if (list[i]) { list[i][field] = val.trim(); saveEmployees(list); renderSarjaminScheduleDashboard(); }
  }

  function deleteEmp(i) {
    if (typeof isOwnerUser === "function" && !isOwnerUser()) return;
    const list = loadEmployees();
    list.splice(i, 1);
    saveEmployees(list);
    renderEmpLinkTable();
    renderSarjaminScheduleDashboard();
  }

  global.SarjaminSchedule = {
    render: renderSarjaminScheduleDashboard,
    selectCalDate,
    saveSchedule,
    addManualSchedulePrompt,
    openEmpLinkModal,
    addEmployeeFromModal,
    updateEmp,
    deleteEmp,
    syncEmployeesFromCloud,
    getEmployeeNameByEmail
  };
})(window);
// File: jagga_darta/script/sarjamin_schedule.js
(function (global) {
  const EMP_STORAGE_KEY = "sarjamin_karmachari_list_v1";
  const NEP_DIGITS = ['०', '१', '२', '३', '४', '५', '६', '७', '८', '९'];

  function toNep(str) { return String(str || "").replace(/[0-9]/g, d => NEP_DIGITS[Number(d)]); }
  function esc(t) {
    return String(t || "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  }

  function loadEmployees() {
    try { return JSON.parse(localStorage.getItem(EMP_STORAGE_KEY) || "[]"); }
    catch { return []; }
  }

  function saveEmployees(list) {
    localStorage.setItem(EMP_STORAGE_KEY, JSON.stringify(list));
    // यदि अनलाइन छ भने Firestore meta/employees मा पनि सेभ गर्ने
    if (typeof firebase !== "undefined" && firebase.apps.length && CloudSync?.getCurrentUser()) {
      firebase.firestore().collection("meta").doc("employees").set({
        list,
        updatedAtMs: Date.now()
      }).catch(() => {});
    }
  }

  async function syncEmployeesFromCloud() {
    if (typeof firebase !== "undefined" && firebase.apps.length && CloudSync?.getCurrentUser()) {
      try {
        const doc = await firebase.firestore().collection("meta").doc("employees").get();
        if (doc.exists && Array.isArray(doc.data().list)) {
          localStorage.setItem(EMP_STORAGE_KEY, JSON.stringify(doc.data().list));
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

  // १. सर्जमिन कार्यतालिका ड्यासबोर्ड रेन्डर गर्ने
  function renderSarjaminScheduleDashboard() {
    const cont = document.getElementById("sarjaminScheduleContainer");
    if (!cont) return;

    const all = (typeof getAllRecords === "function") ? getAllRecords() : [];
    const empList = loadEmployees();
    const curEmail = (CloudSync?.getCurrentUser()?.email || "").trim().toLowerCase();
    const myEmp = empList.find(e => (e.email || "").trim().toLowerCase() === curEmail);

    const selEmpEl = document.getElementById("schEmpFilter");
    const selStatusEl = document.getElementById("schStatusFilter");
    const empFilter = selEmpEl ? selEmpEl.value : "all";
    const statusFilter = selStatusEl ? selStatusEl.value : "all";

    // कर्मचारी फिल्टर ड्रपडाउन भर्ने
    if (selEmpEl && selEmpEl.options.length <= 1) {
      selEmpEl.innerHTML = `<option value="all">सबै कर्मचारी</option>`
        + (myEmp ? `<option value="MINE">⭐ मेरो सर्जमिन (${esc(myEmp.name)})</option>` : "")
        + empList.map(e => `<option value="${esc(e.name)}">${esc(e.name)} (${esc(e.pad || "-")})</option>`).join("");
    }

    // सर्जमिन चिठी बनाइएका वा मिति तोकिएका फाइलहरू
    let list = all.filter(r =>
      r.sarjaminChithiCreated ||
      (Array.isArray(r.sarjaminChithiEmployees) && r.sarjaminChithiEmployees.length > 0) ||
      (r.sarjaminScheduledDate && r.sarjaminScheduledDate.trim() !== "")
    );

    if (empFilter === "MINE" && myEmp) {
      list = list.filter(r =>
        (r.sarjaminChithiEmployees || []).some(e =>
          (e.email && e.email.toLowerCase() === curEmail) || e.name === myEmp.name
        )
      );
    } else if (empFilter !== "all") {
      list = list.filter(r => (r.sarjaminChithiEmployees || []).some(e => e.name === empFilter));
    }

    if (statusFilter === "pending_date") {
      list = list.filter(r => !r.sarjaminScheduledDate);
    } else if (statusFilter === "scheduled") {
      list = list.filter(r => r.sarjaminScheduledDate && !r.sarjaminPratibedanDate);
    } else if (statusFilter === "done") {
      list = list.filter(r => !!r.sarjaminPratibedanDate);
    }

    cont.innerHTML = `
      <div class="sub-panel" style="display:flex; gap:10px; flex-wrap:wrap; align-items:end; justify-content:space-between;">
        <div style="display:flex; gap:10px; flex-wrap:wrap; align-items:end;">
          <div class="form-group">
            <label>कर्मचारी छान्नुहोस्</label>
            <select id="schEmpFilter" onchange="SarjaminSchedule.render()">
              <option value="all">सबै कर्मचारी</option>
              ${myEmp ? `<option value="MINE" ${empFilter === "MINE" ? "selected" : ""}>⭐ मेरो सर्जमिन (${esc(myEmp.name)})</option>` : ""}
              ${empList.map(e => `<option value="${esc(e.name)}" ${empFilter === e.name ? "selected" : ""}>${esc(e.name)} (${esc(e.pad || "-")})</option>`).join("")}
            </select>
          </div>
          <div class="form-group">
            <label>अवस्था</label>
            <select id="schStatusFilter" onchange="SarjaminSchedule.render()">
              <option value="all" ${statusFilter === "all" ? "selected" : ""}>सबै</option>
              <option value="pending_date" ${statusFilter === "pending_date" ? "selected" : ""}>मिति तोक्न बाँकी</option>
              <option value="scheduled" ${statusFilter === "scheduled" ? "selected" : ""}>मिति तोकिएको (सर्जमिन बाँकी)</option>
              <option value="done" ${statusFilter === "done" ? "selected" : ""}>सर्जमिन भई आएको</option>
            </select>
          </div>
        </div>
        <div style="display:flex; gap:8px;">
          <button type="button" class="btn btn-outline btn-sm" onclick="SarjaminSchedule.openEmpLinkModal()">👥 कर्मचारी र आईडी मिलाउनुहोस्</button>
          <button type="button" class="btn btn-primary btn-sm" onclick="SarjaminSchedule.addManualSchedulePrompt()">+ अन्य फाइल थप्नुहोस्</button>
        </div>
      </div>

      ${list.length === 0 ? `<div style="padding:20px; text-align:center; color:var(--muted);">कुनै सर्जमिन कार्यतालिका भेटिएन। (सर्जमिनको चिठी बनाएपछि वा '+ अन्य फाइल थप्नुहोस्' बाट यहाँ देखिनेछ।)</div>` : `
        <div class="table-wrap">
          <table>
            <thead>
              <tr>
                <th>क्र.सं.</th>
                <th>युनिक आईडी</th>
                <th>निवेदक</th>
                <th>खटिएका कर्मचारी</th>
                <th>जग्गाको स्थान (गा.वि.स./वडा)</th>
                <th>सर्जमिन गरिने मिति</th>
                <th>स्थान / कैफियत</th>
                <th>स्थिती / कार्य</th>
              </tr>
            </thead>
            <tbody>
              ${list.map((r, i) => {
                const apps = (r.applicants || []).map(a => a.name).join(", ") || "-";
                const emps = (r.sarjaminChithiEmployees || []).map(e => e.name).join(", ") || "नतोकिएको";
                const defaultLoc = Array.from(new Set((r.lands || []).map(l => `${l.sabik || ""}-${l.ward || ""}`))).join(", ");
                const stBadge = r.sarjaminPratibedanDate
                  ? `<span class="status-pill st-sarjamin-aayeko">सम्पन्न (${esc(r.sarjaminPratibedanDate)})</span>`
                  : (r.sarjaminScheduledDate
                    ? `<span class="status-pill st-sarjamin-aadesh">तोकिएको</span>`
                    : `<span class="status-pill st-suchana">मिति बाँकी</span>`);
                return `
                  <tr>
                    <td>${toNep(i + 1)}</td>
                    <td><span class="clickable-link" onclick='openFileTipotModal("${r.recordId}")'>${esc(r.uniqueId)}</span></td>
                    <td><span class="clickable-link" onclick='openFileTipotModal("${r.recordId}")'>${esc(apps)}</span></td>
                    <td><strong>${esc(emps)}</strong></td>
                    <td>${esc(defaultLoc || "-")}</td>
                    <td style="min-width:130px;">
                      <input type="text" id="schDate_${r.recordId}" maxlength="10"
                        value="${esc(r.sarjaminScheduledDate || "")}"
                        placeholder="२०८३।०९।..."
                        oninput="if(typeof handleDateInput==='function') handleDateInput(this)" />
                    </td>
                    <td style="min-width:150px;">
                      <input type="text" id="schLoc_${r.recordId}"
                        value="${esc(r.sarjaminLocation || defaultLoc)}"
                        placeholder="सर्जमिन स्थान..." />
                    </td>
                    <td style="white-space:nowrap;">
                      ${stBadge}<br>
                      <button type="button" class="btn btn-success btn-sm" style="margin-top:4px;" onclick='SarjaminSchedule.saveSchedule("${r.recordId}")'>💾 सेभ</button>
                      <button type="button" class="btn btn-outline btn-sm" style="margin-top:4px;" onclick='selectFileForWork("${r.recordId}")'>📂 छान्नुहोस्</button>
                    </td>
                  </tr>
                `;
              }).join("")}
            </tbody>
          </table>
        </div>
      `}
    `;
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
    const rec = all.find(r => r.uniqueId === uid.trim());
    if (!rec) { alert("उक्त Unique ID को फाइल भेटिएन।"); return; }
    rec.sarjaminChithiCreated = true;
    if (typeof setAllRecords === "function") setAllRecords(all);
    if (typeof CloudSync !== "undefined") await CloudSync.saveRecord(rec);
    renderSarjaminScheduleDashboard();
  }

  // २. कर्मचारी र लगइन इमेल (ID) लिङ्क गर्ने मोडल
  function openEmpLinkModal() {
    let modal = document.getElementById("empLinkModal");
    if (!modal) {
      modal = document.createElement("div");
      modal.className = "modal-backdrop";
      modal.id = "empLinkModal";
      modal.innerHTML = `
        <div class="modal-box" style="max-width:760px;">
          <div class="section-title">
            <span>👥 कर्मचारी र लगइन आईडी (Email) लिङ्क</span>
            <button type="button" class="btn btn-sm btn-outline" onclick="document.getElementById('empLinkModal').classList.remove('open')">✕</button>
          </div>
          <div class="form-grid" style="margin-bottom:10px; align-items:end;">
            <div class="form-group"><label>नाम</label><input type="text" id="elName" placeholder="कर्मचारीको नाम" /></div>
            <div class="form-group"><label>पद</label><input type="text" id="elPad" placeholder="ना.सु./खरिदार" /></div>
            <div class="form-group"><label>लगइन Email (ID)</label><input type="email" id="elEmail" placeholder="staff@office.com" /></div>
            <div class="form-group"><button type="button" class="btn btn-primary" onclick="SarjaminSchedule.addEmployeeFromModal()">+ थप्नुहोस्</button></div>
          </div>
          <div id="empLinkTableWrap"></div>
        </div>
      `;
      document.body.appendChild(modal);
    }
    renderEmpLinkTable();
    modal.classList.add("open");
  }

  function renderEmpLinkTable() {
    const list = loadEmployees();
    const wrap = document.getElementById("empLinkTableWrap");
    if (!wrap) return;
    wrap.innerHTML = list.length ? `
      <div class="table-wrap">
        <table>
          <thead><tr><th>नाम</th><th>पद</th><th>लिङ्क गरिएको Email (ID)</th><th>कार्य</th></tr></thead>
          <tbody>
            ${list.map((e, i) => `
              <tr>
                <td><input type="text" value="${esc(e.name)}" onchange="SarjaminSchedule.updateEmp(${i},'name',this.value)" /></td>
                <td><input type="text" value="${esc(e.pad)}" onchange="SarjaminSchedule.updateEmp(${i},'pad',this.value)" /></td>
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
    const name = document.getElementById("elName").value.trim();
    const pad = document.getElementById("elPad").value.trim();
    const email = document.getElementById("elEmail").value.trim();
    if (!name) return;
    const list = loadEmployees();
    list.push({ id: "E-" + Date.now(), name, pad, office: "भूमि प्रशासन कार्यालय", email, checked: true });
    saveEmployees(list);
    document.getElementById("elName").value = "";
    document.getElementById("elPad").value = "";
    document.getElementById("elEmail").value = "";
    renderEmpLinkTable();
    renderSarjaminScheduleDashboard();
  }

  function updateEmp(i, field, val) {
    const list = loadEmployees();
    if (list[i]) { list[i][field] = val.trim(); saveEmployees(list); renderSarjaminScheduleDashboard(); }
  }

  function deleteEmp(i) {
    const list = loadEmployees();
    list.splice(i, 1);
    saveEmployees(list);
    renderEmpLinkTable();
    renderSarjaminScheduleDashboard();
  }

  global.SarjaminSchedule = {
    render: renderSarjaminScheduleDashboard,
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
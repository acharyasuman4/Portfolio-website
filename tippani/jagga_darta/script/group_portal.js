// File: jagga_darta/script/group_portal.js
(function (global) {
  const NEP_DIGITS = ['०', '१', '२', '३', '४', '५', '६', '७', '८', '९'];
  function toNep(str) { return String(str ?? "").replace(/[0-9]/g, d => NEP_DIGITS[Number(d)]); }
  function toEng(str) { return String(str ?? "").replace(/[०-९]/g, d => NEP_DIGITS.indexOf(d)); }
  function esc(t) {
    return String(t || "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  }

  let cachedOfficeGroups = [];

  function getDaysDiffFromBsToToday(bsDateStr) {
    if (!bsDateStr || typeof NepaliDateTool === "undefined") return null;
    const parts = toEng(bsDateStr).split(/[।/.\-]/).filter(Boolean).map(Number);
    if (parts.length < 3) return null;
    const ad = NepaliDateTool.bsToAd(parts[0], parts[1], parts[2]);
    if (!ad) return null;
    const docUtc = Date.UTC(ad.year, ad.month - 1, ad.day);
    const nepalNow = new Date(Date.now() + (5 * 60 + 45) * 60000);
    const todayUtc = Date.UTC(nepalNow.getUTCFullYear(), nepalNow.getUTCMonth(), nepalNow.getUTCDate());
    return Math.floor((todayUtc - docUtc) / 86400000);
  }

  function isGroupViewer() {
    const p = CloudSync?.getUserProfile ? CloudSync.getUserProfile() : null;
    return !!(p && p.role === "group_viewer");
  }

  // १. कार्यालयका फाइल ग्रुपहरू लोड गरी Step 1 र Tipot ड्रपडाउनमा भर्ने
  async function loadOfficeGroupsForDropdown(selectedGroupId = "") {
    const db = CloudSync?.getFirestore ? CloudSync.getFirestore() : null;
    const p = CloudSync?.getUserProfile ? CloudSync.getUserProfile() : null;
    const sel = document.getElementById("fileGroupSelect");
    const tipotSel = document.getElementById("tipotGroupSelect");
    if (!db || !p) return [];

    try {
      const q = (p.role === "owner")
        ? db.collection("file_groups")
        : db.collection("file_groups").where("officeCode", "==", p.officeCode);
      const snap = await q.get();
      const list = [];
      snap.forEach(d => {
        const g = d.data();
        if (!g.disabled) list.push(g);
      });
      cachedOfficeGroups = list;

      const optionsHtml = `<option value="">-- ग्रुप छैन (व्यक्तिगत) --</option>` +
        list.map(g => `<option value="${esc(g.groupId)}" data-name="${esc(g.groupName)}">${esc(g.groupName)} (${esc(g.officeCode)})</option>`).join("");

      if (sel) {
        sel.innerHTML = optionsHtml;
        sel.dataset.loaded = "1";
        if (selectedGroupId) sel.value = selectedGroupId;
      }
      if (tipotSel) {
        tipotSel.innerHTML = optionsHtml;
        if (selectedGroupId) tipotSel.value = selectedGroupId;
      }
      return list;
    } catch (e) {
      console.warn("Load groups error:", e);
      return [];
    }
  }

  // २. Admin/Owner को लागि फाइल ग्रुप व्यवस्थापन मोडल
  async function openGroupManagerModal() {
    if (typeof isAdminOrOwnerUser === "function" && !isAdminOrOwnerUser()) {
      alert("फाइल ग्रुप बनाउने अधिकार केवल Office Admin वा Owner सँग मात्र छ।");
      return;
    }
    const p = CloudSync?.getUserProfile ? CloudSync.getUserProfile() : null;
    const isOwnerMode = (p && p.role === "owner");
    const db = CloudSync?.getFirestore ? CloudSync.getFirestore() : null;

    let officesList = [];
    if (isOwnerMode && db) {
      try {
        const offSnap = await db.collection("offices").get();
        offSnap.forEach(d => officesList.push(d.data()));
      } catch {}
    }

    let modal = document.getElementById("groupManagerModal");
    if (!modal) {
      modal = document.createElement("div");
      modal.className = "modal-backdrop";
      modal.id = "groupManagerModal";
      modal.innerHTML = `
        <div class="modal-box" style="max-width:900px; width:96%; max-height:90vh; overflow-y:auto;">
          <div class="section-title">
            <span>👥 फाइल ग्रुप (वकिल / लेखापढी) व्यवस्थापन</span>
            <button type="button" class="btn btn-sm btn-outline" onclick="document.getElementById('groupManagerModal').classList.remove('open')">✕</button>
          </div>
          <div class="sub-panel">
            <div class="sub-panel-title">नयाँ फाइल ग्रुप र पासवर्ड बनाउनुहोस्</div>
            <div class="form-grid" style="align-items:end;">
              <div class="form-group" id="gmOfficeWrap"></div>
              <div class="form-group"><label>ग्रुपको नाम (वकिल/फर्म)</label><input type="text" id="gmGroupName" placeholder="जस्तैः अधिवक्ता राम श्रेष्ठ" /></div>
              <div class="form-group"><label>लगइन Email (आईडी)</label><input type="email" id="gmGroupEmail" data-no-nepali="1" placeholder="ram.law@office.com" /></div>
              <div class="form-group"><label>पासवर्ड (६+ अक्षर)</label><input type="text" id="gmGroupPass" data-no-nepali="1" placeholder="Group@123" /></div>
              <div class="form-group"><button type="button" class="btn btn-primary" onclick="GroupPortal.createGroupUI()">+ ग्रुप बनाउनुहोस्</button></div>
            </div>
          </div>
          <div id="groupManagerListWrap">लोड हुँदैछ...</div>
        </div>
      `;
      document.body.appendChild(modal);
    }

    const wrap = document.getElementById("gmOfficeWrap");
    if (wrap) {
      const myCode = OfficeAdmin.getCurrentOfficeCode();
      wrap.innerHTML = isOwnerMode
        ? `<label>कार्यालय छान्नुहोस्</label>
           <select id="gmOfficeSelect">
             ${officesList.map(o => `<option value="${esc(o.officeCode)}">${esc(o.officeCode)} (${esc(o.office)})</option>`).join("")}
             ${!officesList.length ? `<option value="${esc(myCode)}">${esc(myCode)}</option>` : ""}
           </select>`
        : `<label>कार्यालय कोड</label><input type="text" id="gmOfficeSelect" value="${esc(myCode)}" readonly />`;
    }

    modal.classList.add("open");
    await renderGroupManagerTable();
  }

  async function renderGroupManagerTable() {
    const list = await loadOfficeGroupsForDropdown();
    const wrap = document.getElementById("groupManagerListWrap");
    if (!wrap) return;
    if (list.length === 0) {
      wrap.innerHTML = `<p style="color:var(--muted);">कुनै फाइल ग्रुप बनेको छैन।</p>`;
      return;
    }
    wrap.innerHTML = `
      <div class="table-wrap">
        <table>
          <thead><tr><th>ग्रुपको नाम</th><th>लगइन Email</th><th>कार्यालय कोड</th><th>कार्य</th></tr></thead>
          <tbody>
            ${list.map(g => `
              <tr>
                <td><strong>${esc(g.groupName)}</strong></td>
                <td>${esc(g.loginEmail)}</td>
                <td><code>${esc(g.officeCode)}</code></td>
                <td><button type="button" class="btn btn-danger btn-sm" onclick='GroupPortal.deleteGroupUI("${esc(g.groupId)}", "${esc(g.loginEmail)}")'>🗑️ हटाउनुहोस्</button></td>
              </tr>
            `).join("")}
          </tbody>
        </table>
      </div>
    `;
  }

  async function createGroupUI() {
    const groupName = document.getElementById("gmGroupName").value.trim();
    const email = document.getElementById("gmGroupEmail").value.trim().toLowerCase();
    const pass = document.getElementById("gmGroupPass").value.trim();
    const officeCode = document.getElementById("gmOfficeSelect")?.value || OfficeAdmin.getCurrentOfficeCode();

    if (!groupName || !email || pass.length < 6) {
      alert("कृपया ग्रुपको नाम, इमेल र कम्तिमा ६ अक्षरको पासवर्ड भर्नुहोस्।");
      return;
    }

    const db = CloudSync.getFirestore();
    const groupId = "GRP-" + officeCode + "-" + Date.now();

    try {
      let secApp = firebase.apps.find(a => a.name === "SecondaryUserCreator");
      if (!secApp) secApp = firebase.initializeApp(CloudSync.FIREBASE_CONFIG, "SecondaryUserCreator");
      const secAuth = secApp.auth();
      try {
        await secAuth.createUserWithEmailAndPassword(email, pass);
        await secAuth.signOut();
      } catch (e) {
        if (e.code !== "auth/email-already-in-use") throw e;
      }

      await db.collection("app_users").doc(email).set({
        email,
        name: groupName,
        pad: "कार्यालय बाहिर",
        role: "group_viewer",
        officeCode,
        groupId,
        groupName,
        disabled: false,
        createdBy: CloudSync.getCurrentUser().email,
        createdAt: new Date().toLocaleString()
      }, { merge: true });

      await db.collection("file_groups").doc(groupId).set({
        groupId,
        groupName,
        loginEmail: email,
        officeCode,
        disabled: false,
        createdBy: CloudSync.getCurrentUser().email,
        createdAt: new Date().toLocaleString()
      });

      document.getElementById("gmGroupName").value = "";
      document.getElementById("gmGroupEmail").value = "";
      document.getElementById("gmGroupPass").value = "";
      await renderGroupManagerTable();
      await loadOfficeGroupsForDropdown();
      alert(`✓ फाइल ग्रुप "${groupName}" बन्यो!\nकार्यालय: ${officeCode}\nलगइन Email: ${email}\nपासवर्ड: ${pass}`);
    } catch (err) {
      alert("ग्रुप बनाउन समस्या आयो: " + err.message);
    }
  }

  async function deleteGroupUI(groupId, loginEmail) {
    if (!confirm("यो फाइल ग्रुप हटाउने? हटाएपछि उक्त ग्रुपको लगइन बन्द हुनेछ।")) return;
    const db = CloudSync.getFirestore();
    await db.collection("file_groups").doc(groupId).set({ disabled: true }, { merge: true });
    if (loginEmail) {
      await db.collection("app_users").doc(loginEmail.toLowerCase()).set({ disabled: true, role: "removed" }, { merge: true });
    }
    await renderGroupManagerTable();
    await loadOfficeGroupsForDropdown();
  }

  // ३. समय-सीमा अनुसार प्रिन्ट अधिकार जाँच्ने नियम
  function getGroupStagePermissions(r) {
    const suchanaDiff = getDaysDiffFromBsToToday(r.suchanaDate);
    const canSuchana = !!(r.suchanaDate && suchanaDiff !== null && suchanaDiff >= 0 && suchanaDiff <= 7);

    const hasSarjaminOrder = !!(r.sarjaminDate && r.sarjaminDate.trim());
    const hasPratibedan = !!(r.sarjaminPratibedanDate && r.sarjaminPratibedanDate.trim());
    const canSarjamin = hasSarjaminOrder && !hasPratibedan;

    const dartaDiff = getDaysDiffFromBsToToday(r.dartaAadeshDate);
    const canPatra = !!(r.dartaAadeshDate && dartaDiff !== null && dartaDiff >= 0 && dartaDiff <= 7);

    return { canSuchana, suchanaDiff, canSarjamin, hasPratibedan, canPatra, dartaDiff };
  }

  // ४. वकिल/लेखापढी ग्रुप पोर्टल UI
  function renderGroupPortalView() {
    const p = CloudSync.getUserProfile();
    const container = document.getElementById("groupPortalRoot");
    if (!p || p.role !== "group_viewer" || !container) return;

    const all = (typeof getAllRecords === "function") ? getAllRecords() : [];
    const q = toEng((document.getElementById("gpSearchInput")?.value || "").trim()).toLowerCase();
    const filtered = q
      ? all.filter(r =>
          toEng(r.uniqueId || "").toLowerCase().includes(q) ||
          (r.applicants || []).some(a => (a.name || "").toLowerCase().includes(q))
        )
      : all;

    const sarjaminList = all.filter(r =>
      (r.sarjaminDate || r.sarjaminScheduledDate || r.sarjaminChithiCreated) && !r.sarjaminPratibedanDate
    );

    container.innerHTML = `
      <div class="card" style="margin-bottom:14px;">
        <div class="section-title">
          <span>⚖️ फाइल ग्रुप पोर्टल — ${esc(p.groupName || p.name)} (${esc(p.officeCode)})</span>
          <button type="button" class="btn btn-success btn-sm" onclick="PublicInbox.startPublicOrLekhapadhiSubmission()">📝 नयाँ निवेदन पठाउनुहोस्</button>
        </div>

        <div style="display:flex; gap:8px; flex-wrap:wrap; margin-bottom:12px;">
          <input type="text" id="gpSearchInput" value="${esc(document.getElementById("gpSearchInput")?.value || "")}"
            placeholder="Unique ID वा निवेदकको नामबाट खोज्नुहोस्..." style="max-width:340px;" oninput="GroupPortal.renderPortal()" />
        </div>

        ${filtered.length === 0 ? `<div style="padding:18px; text-align:center; color:var(--muted);">तपाईंको ग्रुपमा हाल कुनै दर्ता फाइल छैन।</div>` : `
          <div class="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>क्र.सं.</th>
                  <th>Unique ID</th>
                  <th>निवेदक</th>
                  <th>जग्गा</th>
                  <th>निवेदनको स्थिती</th>
                  <th>टिपोट</th>
                  <th>अन्तिम प्रिन्ट (समय-सीमा भित्र मात्र)</th>
                </tr>
              </thead>
              <tbody>
                ${filtered.map((r, i) => {
                  const st = getRecordStatus(r);
                  const perm = getGroupStagePermissions(r);
                  const apps = (r.applicants || []).map(a => a.name).join(", ") || "-";
                  const lands = Array.from(new Set((r.lands || []).map(l => `${l.sabik || ""}-${l.ward || ""}`))).join(", ") || "-";

                  let printBtns = "";
                  if (perm.canSuchana) {
                    printBtns += `
                      <button class="btn btn-primary btn-sm" onclick='GroupPortal.openDoc("${r.recordId}", "suchana.html", "३५ दिने सूचना")'>🖨️ सूचना</button>
                      <button class="btn btn-primary btn-sm" onclick='GroupPortal.openDoc("${r.recordId}", "suchana_chithi.html", "सूचनाको चिठी")'>🖨️ सूचना चिठी</button>
                    `;
                  } else if (r.suchanaDate) {
                    printBtns += `<span class="status-pill st-initial" style="margin:2px;">सूचना (७ दिन समाप्त)</span> `;
                  }

                  if (perm.canSarjamin) {
                    printBtns += `
                      <button class="btn btn-accent btn-sm" onclick='GroupPortal.openDoc("${r.recordId}", "sarjamin_chithi.html", "सर्जमिनको चिठी")'>🖨️ सर्जमिन चिठी</button>
                      <button class="btn btn-accent btn-sm" onclick='GroupPortal.openDoc("${r.recordId}", "sarjamin_tauko.html", "सर्जमिनको टाउको")'>🖨️ सर्जमिन टाउको</button>
                    `;
                  } else if (perm.hasPratibedan) {
                    printBtns += `<span class="status-pill st-initial" style="margin:2px;">सर्जमिन सम्पन्न</span> `;
                  }

                  if (perm.canPatra) {
                    printBtns += `
                      <button class="btn btn-success btn-sm" onclick='GroupPortal.openDoc("${r.recordId}", "napi_patra.html", "नापीलाई पत्र")'>🖨️ नापी पत्र</button>
                      <button class="btn btn-success btn-sm" onclick='GroupPortal.openDoc("${r.recordId}", "tiro_patra.html", "तिरोको पत्र")'>🖨️ तिरो पत्र</button>
                    `;
                  } else if (r.dartaAadeshDate) {
                    printBtns += `<span class="status-pill st-initial" style="margin:2px;">पत्र (७ दिन समाप्त)</span> `;
                  }

                  if (!printBtns) printBtns = `<span style="color:var(--muted); font-size:12px;">हाल प्रिन्ट चरण खुलेको छैन</span>`;

                  return `
                    <tr>
                      <td>${toNep(i + 1)}</td>
                      <td><strong>${esc(r.uniqueId)}</strong></td>
                      <td>${esc(apps)}</td>
                      <td>${esc(lands)}</td>
                      <td><span class="status-pill ${st.cls}">${esc(st.label)}</span></td>
                      <td><button type="button" class="btn btn-outline btn-sm" onclick='GroupPortal.openGroupTipot("${r.recordId}")'>📝 टिपोट</button></td>
                      <td style="display:flex; flex-wrap:wrap; gap:4px;">${printBtns}</td>
                    </tr>
                  `;
                }).join("")}
              </tbody>
            </table>
          </div>
        `}
      </div>

      <div class="card">
        <div class="section-title"><span>🗓️ तपाईंको ग्रुपको सर्जमिन कार्यतालिका</span></div>
        ${sarjaminList.length === 0 ? `<div style="color:var(--muted);">कुनै सर्जमिन कार्यतालिका बाँकी छैन।</div>` : `
          <div class="table-wrap">
            <table>
              <thead><tr><th>Unique ID</th><th>निवेदक</th><th>खटिएका कर्मचारी</th><th>सर्जमिन मिति</th><th>स्थान</th></tr></thead>
              <tbody>
                ${sarjaminList.map(r => `
                  <tr>
                    <td><strong>${esc(r.uniqueId)}</strong></td>
                    <td>${esc((r.applicants || []).map(a => a.name).join(", ") || "-")}</td>
                    <td>${esc((r.sarjaminChithiEmployees || []).map(e => e.name).join(", ") || "नतोकिएको")}</td>
                    <td><strong>${esc(r.sarjaminScheduledDate || "तोक्न बाँकी")}</strong></td>
                    <td>${esc(r.sarjaminLocation || "-")}</td>
                  </tr>
                `).join("")}
              </tbody>
            </table>
          </div>
        `}
      </div>
    `;
  }

  // ५. कर्मचारी/एडमिनको लागि 'ग्रुपअनुसार फाइलको स्थिती' ट्याब रेन्डर गर्ने
  async function renderStaffGroupStatusTab() {
    const cont = document.getElementById("groupFilesContainer");
    if (!cont) return;

    if (cachedOfficeGroups.length === 0) {
      await loadOfficeGroupsForDropdown();
    }

    const all = (typeof getAllRecords === "function") ? getAllRecords() : [];
    const selEl = document.getElementById("staffGroupFilterSelect");
    const qEl = document.getElementById("staffGroupSearchInput");
    const selectedGroup = selEl ? selEl.value : "all_grouped";
    const q = toEng((qEl ? qEl.value : "").trim()).toLowerCase();

    // ग्रुपहरूको सूची र संख्या बनाउने
    const groupCounts = {};
    let totalGrouped = 0, totalUngrouped = 0;
    all.forEach(r => {
      if (r.groupId) {
        totalGrouped++;
        groupCounts[r.groupId] = (groupCounts[r.groupId] || 0) + 1;
      } else {
        totalUngrouped++;
      }
    });

    // ग्रुप विकल्पहरू (cachedOfficeGroups + रेकर्डमा भएका पुराना groupId)
    const groupOptionsMap = {};
    cachedOfficeGroups.forEach(g => { groupOptionsMap[g.groupId] = g.groupName; });
    all.forEach(r => {
      if (r.groupId && !groupOptionsMap[r.groupId]) {
        groupOptionsMap[r.groupId] = r.groupName || r.groupId;
      }
    });

    let list = all;
    if (selectedGroup === "all_grouped") {
      list = all.filter(r => !!r.groupId);
    } else if (selectedGroup === "ungrouped") {
      list = all.filter(r => !r.groupId);
    } else if (selectedGroup !== "all") {
      list = all.filter(r => r.groupId === selectedGroup);
    }

    if (q) {
      list = list.filter(r =>
        toEng(r.uniqueId || "").toLowerCase().includes(q) ||
        (r.applicants || []).some(a => (a.name || "").toLowerCase().includes(q)) ||
        (r.groupName || "").toLowerCase().includes(q)
      );
    }

    cont.innerHTML = `
      <div class="sub-panel" style="display:flex; gap:10px; flex-wrap:wrap; align-items:end; justify-content:space-between;">
        <div style="display:flex; gap:10px; flex-wrap:wrap; align-items:end; flex:1;">
          <div class="form-group" style="min-width:230px;">
            <label>फाइल ग्रुप छान्नुहोस्ः</label>
            <select id="staffGroupFilterSelect" onchange="GroupPortal.renderStaffGroupStatusTab()">
              <option value="all_grouped" ${selectedGroup === "all_grouped" ? "selected" : ""}>👥 सबै ग्रुप भएका फाइल (${toNep(totalGrouped)})</option>
              <option value="ungrouped" ${selectedGroup === "ungrouped" ? "selected" : ""}>👤 ग्रुप नभएका व्यक्तिगत (${toNep(totalUngrouped)})</option>
              <option value="all" ${selectedGroup === "all" ? "selected" : ""}>📁 सबै फाइल (${toNep(all.length)})</option>
              ${Object.entries(groupOptionsMap).map(([gid, gname]) => `
                <option value="${esc(gid)}" ${selectedGroup === gid ? "selected" : ""}>⚖️ ${esc(gname)} (${toNep(groupCounts[gid] || 0)})</option>
              `).join("")}
            </select>
          </div>
          <div class="form-group" style="min-width:220px; flex:1; max-width:340px;">
            <label>ग्रुप भित्र खोज्नुहोस्ः</label>
            <input type="text" id="staffGroupSearchInput" value="${esc(qEl ? qEl.value : "")}"
              placeholder="Unique ID वा निवेदकको नाम..." oninput="GroupPortal.renderStaffGroupStatusTab()" />
          </div>
        </div>
        <div style="font-size:12.5px; color:var(--muted); font-weight:600;">
          जम्मा नतिजाः ${toNep(list.length)} वटा फाइल
        </div>
      </div>

      ${list.length === 0 ? `<div style="padding:20px; text-align:center; color:var(--muted);">यो ग्रुपमा हाल कुनै फाइल छैन।</div>` : `
        <div class="table-wrap">
          <table>
            <thead>
              <tr>
                <th>क्र.सं.</th>
                <th>युनिक आईडी</th>
                <th>ग्रुपको नाम</th>
                <th>निवेदकको नाम</th>
                <th>जग्गा (गा.वि.स.)</th>
                <th>निवेदनको स्थिती</th>
                <th>कार्य</th>
              </tr>
            </thead>
            <tbody>
              ${list.map((r, i) => {
                const st = getRecordStatus(r);
                const apps = (r.applicants || []).map(a => a.name).filter(Boolean).join(", ") || "-";
                const vdcs = Array.from(new Set((r.lands || []).map(l => l.sabik).filter(Boolean))).join(", ") || "-";
                return `
                  <tr>
                    <td>${toNep(i + 1)}</td>
                    <td><span class="clickable-link" onclick='openFileTipotModal("${r.recordId}")'>${esc(r.uniqueId)}</span></td>
                    <td>${r.groupName ? `<span class="status-pill st-sarjamin-aadesh">⚖️ ${esc(r.groupName)}</span>` : `<span style="color:var(--muted);">छैन</span>`}</td>
                    <td><span class="clickable-link" onclick='openFileTipotModal("${r.recordId}")'>${esc(apps)}</span></td>
                    <td>${esc(vdcs)}</td>
                    <td><span class="status-pill ${st.cls}">${esc(st.label)}</span></td>
                    <td style="white-space:nowrap;">
                      <button type="button" class="btn btn-success btn-sm" onclick='selectFileForWork("${r.recordId}")'>📂 छान्नुहोस्</button>
                      <button type="button" class="btn btn-primary btn-sm" onclick='openWizardForEdit("${r.recordId}")'>✏️ इडिट</button>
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

  function openGroupTipot(recId) {
    const r = getAllRecords().find(x => x.recordId === recId);
    if (!r) return;
    let modal = document.getElementById("groupTipotModal");
    if (!modal) {
      modal = document.createElement("div");
      modal.className = "modal-backdrop";
      modal.id = "groupTipotModal";
      modal.innerHTML = `
        <div class="modal-box" style="max-width:650px;">
          <div class="section-title">
            <span>📝 फाइल टिपोट (<span id="gtUid"></span>)</span>
            <button type="button" class="btn btn-sm btn-outline" onclick="document.getElementById('groupTipotModal').classList.remove('open')">✕</button>
          </div>
          <div id="gtBody"></div>
        </div>
      `;
      document.body.appendChild(modal);
    }
    document.getElementById("gtUid").textContent = r.uniqueId;
    const mDocs = r.missingDocs || [];
    const notes = r.otherNotes || [];
    document.getElementById("gtBody").innerHTML = `
      <div class="sub-panel">
        <div class="sub-panel-title">📄 थप्नुपर्ने कागजातहरूः</div>
        ${mDocs.length ? mDocs.map(d => `<div>• <strong>${esc(d.name)}</strong> ${d.remark ? `(${esc(d.remark)})` : ""} — ${d.received ? "✓ प्राप्त भएको" : "⏳ बाँकी"}</div>`).join("") : "थप्नुपर्ने कागजात छैन।"}
      </div>
      <div class="sub-panel">
        <div class="sub-panel-title">📝 अन्य टिपोटहरूः</div>
        ${notes.length ? notes.map((n, i) => `<div>${toNep(i + 1)}. ${esc(n.text)}</div>`).join("") : "कुनै टिपोट छैन।"}
      </div>
    `;
    modal.classList.add("open");
  }

function applyPrintOnlyModeToIframe(frame) {
    try {
      const doc = frame.contentDocument || frame.contentWindow?.document;
      if (!doc || !doc.head) return;

      if (!doc.getElementById("group-print-only-css")) {
        const st = doc.createElement("style");
        st.id = "group-print-only-css";
        st.textContent = `
          .form-pane, .left-pane, .control-pane, .controls-pane, .editor-pane,
          .sync-box, .modal-backdrop, .btn-word, #btnBackMain, .no-print {
            display: none !important;
          }
          .main-container {
            display: block !important;
            height: auto !important;
            overflow: visible !important;
          }
          .preview-pane {
            flex: none !important;
            width: 100% !important;
            min-height: 100vh !important;
            padding: 16px !important;
            display: flex !important;
            justify-content: center !important;
            align-items: flex-start !important;
            overflow: auto !important;
          }
          #print-preview { margin-bottom: 20px !important; }
          @media print {
            .preview-pane { padding: 0 !important; display: block !important; background: #fff !important; }
            #print-preview { margin: 0 !important; box-shadow: none !important; }
          }
        `;
        doc.head.appendChild(st);
      }

      // कुनै पनि पपअप वा contenteditable इडिट रोक्ने
      doc.querySelectorAll(".modal-backdrop.open").forEach(m => m.classList.remove("open"));
      doc.querySelectorAll("[contenteditable]").forEach(el => el.removeAttribute("contenteditable"));
      doc.querySelectorAll("#print-preview input, #print-preview textarea, #print-preview select").forEach(el => {
        el.setAttribute("readonly", "readonly");
        el.setAttribute("disabled", "disabled");
      });
      if (frame.contentWindow) {
        frame.contentWindow.openDatePopup = function () {};
      }
    } catch (e) {}
  }

  function printOpenedDoc() {
    const frame = document.getElementById("gdIframe");
    if (!frame || !frame.contentWindow) return;
    try {
      frame.contentWindow.focus();
      frame.contentWindow.print();
    } catch (e) {
      alert("प्रिन्ट गर्न समस्या आयो: " + e.message);
    }
  }

  function closeOpenedDoc() {
    const modal = document.getElementById("groupDocPreviewModal");
    if (modal) modal.classList.remove("open");
    const frame = document.getElementById("gdIframe");
    if (frame) frame.src = "about:blank";
  }

  function openDoc(recId, htmlFile, title) {
    const r = getAllRecords().find(x => x.recordId === recId);
    if (!r) return;
    let modal = document.getElementById("groupDocPreviewModal");
    if (!modal) {
      modal = document.createElement("div");
      modal.className = "modal-backdrop";
      modal.id = "groupDocPreviewModal";
      modal.innerHTML = `
        <div class="modal-box" style="max-width:1300px; width:96%; height:92vh; display:flex; flex-direction:column;">
          <div class="section-title">
            <span id="gdTitle">प्रिन्ट</span>
            <div style="display:flex; gap:8px; align-items:center;">
              <button type="button" class="btn btn-primary btn-sm" onclick="GroupPortal.printOpenedDoc()">🖨️ प्रिन्ट / PDF सेभ गर्नुहोस्</button>
              <button type="button" class="btn btn-sm btn-outline" onclick="GroupPortal.closeOpenedDoc()">✕ बन्द</button>
            </div>
          </div>
          <iframe id="gdIframe" src="about:blank" style="flex:1; width:100%; border:1px solid var(--border); border-radius:6px;"></iframe>
        </div>
      `;
      document.body.appendChild(modal);
    }
    document.getElementById("gdTitle").textContent = `${title} — ${r.uniqueId}`;
    localStorage.setItem("bhumi_active_record_id", r.recordId);

    const frame = document.getElementById("gdIframe");
    const sep = htmlFile.includes("?") ? "&" : "?";
    frame.src = `${htmlFile}${sep}id=${encodeURIComponent(r.recordId)}&groupMode=1`;
    frame.onload = () => {
      try {
        frame.contentWindow.postMessage({ type: "LOAD_RECORD", record: JSON.parse(JSON.stringify(r)), groupMode: true }, "*");
      } catch {}
      applyPrintOnlyModeToIframe(frame);
      setTimeout(() => applyPrintOnlyModeToIframe(frame), 200);
    };
    modal.classList.add("open");
  }

  global.GroupPortal = {
    isGroupViewer,
    loadOfficeGroupsForDropdown,
    openGroupManagerModal,
    createGroupUI,
    deleteGroupUI,
    renderPortal: renderGroupPortalView,
    renderStaffGroupStatusTab,
    openGroupTipot,
    openDoc, printOpenedDoc, closeOpenedDoc,
  };
})(window);
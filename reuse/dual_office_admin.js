// File: reuse/dual_office_admin.js
(function (global) {
  function esc(t) {
    return String(t || "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  }

  function generateOfficeCode(addr) {
    const clean = String(addr || "").trim()
      .replace(/[\/\\.#$\[\]]/g, "_")
      .replace(/[,।\s]+/g, "_")
      .replace(/^_+|_+$/g, "");
    return clean || "मुख्य_कार्यालय";
  }

  function getProfile() { return global.DualCloudSync?.getUserProfile ? DualCloudSync.getUserProfile() : null; }
  function isOwner() { const p = getProfile(); return !!(p && p.role === "owner"); }
  function isAdmin() { const p = getProfile(); return !!(p && (p.role === "owner" || p.role === "admin")); }

  function getCurrentOfficeCode() {
    const p = getProfile();
    if (p && p.officeCode) return p.officeCode;
    try {
      const g = JSON.parse(localStorage.getItem("global_office_settings") || "null");
      if (g && g.addr) return generateOfficeCode(g.addr);
    } catch {}
    return "चौतारा_सिन्धुपाल्चोक";
  }

  async function writeBoth(collection, docId, data, merge = true) {
    const tDb = DualCloudSync.getTippaniDb();
    const jDb = DualCloudSync.getJaggaDb();
    const jUser = DualCloudSync.getJaggaAuth()?.currentUser;
    if (tDb) await tDb.collection(collection).doc(docId).set(data, { merge });
    if (jDb && jUser) {
      try { await jDb.collection(collection).doc(docId).set(data, { merge }); }
      catch (e) { console.warn("JaggaDarta sync skip:", e.message); }
    }
  }

  async function syncOfficeLetterheadOnLogin() {
    const tDb = DualCloudSync.getTippaniDb();
    const jDb = DualCloudSync.getJaggaDb();
    const p = getProfile();
    if (!tDb || !p || !p.officeCode) return;

    try {
      let doc = await tDb.collection("offices").doc(p.officeCode).get();
      if (!doc.exists && jDb && DualCloudSync.getJaggaAuth()?.currentUser) {
        const jDoc = await jDb.collection("offices").doc(p.officeCode).get();
        if (jDoc.exists) {
          await tDb.collection("offices").doc(p.officeCode).set(jDoc.data(), { merge: true });
          doc = jDoc;
        }
      }
      if (doc.exists) {
        const d = doc.data();
        const gs = {
          gov: d.gov || "नेपाल सरकार",
          ministry: d.ministry || "भूमि व्यवस्था, सहकारी, सङ्घीय मामिला तथा सामान्य प्रशासन मन्त्रालय",
          dept: d.dept || "भूमि व्यवस्थापन तथा अभिलेख विभाग",
          office: d.office || "भूमि प्रशासन कार्यालय",
          addr: d.addr || "चौतारा, सिन्धुपाल्चोक",
          def_dist: d.def_dist || "सिन्धुपाल्चोक"
        };
        localStorage.setItem("global_office_settings", JSON.stringify(gs));
        if (typeof CaseStore !== "undefined") CaseStore.refreshAll();
      }
    } catch (e) { console.warn("Letterhead fetch:", e); }
  }

  async function saveOfficeLetterheadToBoth(gs, targetOfficeCode) {
    const code = targetOfficeCode || generateOfficeCode(gs.addr);
    const payload = {
      ...gs,
      officeCode: code,
      updatedAtMs: Date.now(),
      updatedBy: DualCloudSync.getCurrentUser()?.email || ""
    };
    await writeBoth("offices", code, payload, true);
    if (code === getCurrentOfficeCode()) {
      localStorage.setItem("global_office_settings", JSON.stringify(gs));
      if (typeof CaseStore !== "undefined") CaseStore.refreshAll();
    }
  }

  async function createUserInBothApps(email, password, name, pad, role, officeCode) {
    const cleanEmail = email.trim().toLowerCase();
    let secT = firebase.apps.find(a => a.name === "SecTippaniCreator") || firebase.initializeApp(DualCloudSync.TIPPANI_CONFIG, "SecTippaniCreator");
    try { await secT.auth().createUserWithEmailAndPassword(cleanEmail, password); await secT.auth().signOut(); }
    catch (err) { if (err.code !== "auth/email-already-in-use") throw err; }

    let secJ = firebase.apps.find(a => a.name === "SecJaggaCreator") || firebase.initializeApp(DualCloudSync.JAGGA_CONFIG, "SecJaggaCreator");
    try { await secJ.auth().createUserWithEmailAndPassword(cleanEmail, password); await secJ.auth().signOut(); }
    catch (err) { if (err.code !== "auth/email-already-in-use") console.warn("Jagga Auth:", err.message); }

    await writeBoth("app_users", cleanEmail, {
      email: cleanEmail, name: name.trim(), pad: pad.trim(), role, officeCode,
      disabled: false, createdBy: DualCloudSync.getCurrentUser()?.email || "", createdAt: new Date().toLocaleString()
    }, true);
  }

  async function pullAllFromJaggaDarta() {
    if (!isOwner()) return;
    const jDb = DualCloudSync.getJaggaDb(), tDb = DualCloudSync.getTippaniDb();
    if (!DualCloudSync.getJaggaAuth()?.currentUser) {
      alert("जग्गा दर्ता सर्भरमा सिङ्क गर्न कृपया लगआउट गरी पुन: Owner लगइन गर्नुहोस्।");
      return;
    }
    const [oSnap, uSnap] = await Promise.all([jDb.collection("offices").get(), jDb.collection("app_users").get()]);
    let cnt = 0;
    for (const d of oSnap.docs) { await tDb.collection("offices").doc(d.id).set(d.data(), { merge: true }); cnt++; }
    for (const d of uSnap.docs) { await tDb.collection("app_users").doc(d.id).set(d.data(), { merge: true }); cnt++; }
    await syncOfficeLetterheadOnLogin();
    alert(`✅ जग्गा दर्ताबाट ${cnt} वटा कार्यालय/युजर सिङ्क भयो !`);
    await renderModalBody();
  }

  async function openModal() {
    if (!isAdmin()) { alert("यो सुविधा केवल Office Admin वा Owner को लागि मात्र हो।"); return; }
    let modal = document.getElementById("dualOfficeAdminModal");
    if (!modal) {
      modal = document.createElement("div");
      modal.id = "dualOfficeAdminModal";
      modal.className = "modal-overlay";
      modal.style.zIndex = "1800";
      modal.innerHTML = `
        <div style="background:#fff; width:96vw; max-width:1020px; max-height:92vh; margin:3vh auto; border-radius:10px; display:flex; flex-direction:column; overflow:hidden; box-shadow:0 15px 50px rgba(0,0,0,0.45);">
          <div style="background:#0f172a; color:#fff; padding:10px 16px; display:flex; justify-content:space-between; align-items:center;">
            <b>🏢 कार्यालय, एडमिन/स्टाफ/लेखापढी, लेटरहेड र मि.नं. व्यवस्थापन (Dual Sync)</b>
            <button type="button" onclick="document.getElementById('dualOfficeAdminModal').style.display='none'" style="background:#ef4444; color:#fff; border:none; border-radius:4px; padding:4px 10px; cursor:pointer; font-weight:bold;">✕</button>
          </div>
          <div id="dualOfficeAdminBody" style="padding:16px; overflow-y:auto;">लोड हुँदैछ...</div>
        </div>`;
      document.body.appendChild(modal);
    }
    modal.style.display = "block";
    await renderModalBody();
  }

  async function renderModalBody() {
    const tDb = DualCloudSync.getTippaniDb();
    const p = getProfile();
    const ownerMode = isOwner();
    const body = document.getElementById("dualOfficeAdminBody");
    if (!tDb || !p || !body) return;

    const myCode = p.officeCode || getCurrentOfficeCode();
    const [offSnap, userSnap] = await Promise.all([
      ownerMode ? tDb.collection("offices").get() : tDb.collection("offices").doc(myCode).get().then(d => ({ docs: d.exists ? [d] : [] })),
      ownerMode ? tDb.collection("app_users").get() : tDb.collection("app_users").where("officeCode", "==", myCode).get()
    ]);

    const offices = offSnap.docs.map(d => d.data());
    const users = userSnap.docs.map(d => d.data()).filter(u => !u.disabled);
    const misilInfo = typeof CaseStore !== "undefined" ? CaseStore.getNextMisilInfo() : { aaba: "8384", nextNo: 1 };
    const gs = typeof CaseStore !== "undefined" ? CaseStore.getOfficeSettings() : {};

    const roleBadge = (r) => {
      if (r === "owner") return "👑 Owner";
      if (r === "admin") return "🛡️ Admin";
      if (r === "group_viewer") return "✍️ लेखापढी (group_viewer)";
      return "👤 Staff";
    };

    body.innerHTML = `
      <div style="background:#eff6ff; border:1px solid #93c5fd; padding:8px 12px; border-radius:6px; margin-bottom:12px; display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:8px;">
        <div><b>रोल:</b> ${ownerMode ? "👑 Owner" : "🛡️ Office Admin"} | <b>कार्यालय कोड:</b> <code>${esc(ownerMode ? "सबै" : myCode)}</code></div>
        ${ownerMode ? `<button type="button" onclick="DualOfficeAdmin.pullAllFromJaggaDarta()" class="btn btn-amber" style="width:auto; margin:0; padding:5px 12px;">🔄 जग्गा दर्ता सर्भरबाट कार्यालय/लेटरहेड सिङ्क</button>` : ""}
      </div>

      <div class="input-group" style="background:#fefce8; border-color:#facc15;">
        <div class="comp-title">१. आर्थिक वर्ष (${NepaliUtils.toNepNum(misilInfo.aaba)}) को सुरुवाती मि.नं. सेटिङ (${esc(myCode)})</div>
        <div style="display:flex; gap:10px; align-items:center;">
          <input type="text" id="doa_start_misil" class="input-box" value="${NepaliUtils.toNepNum(misilInfo.nextNo)}" style="width:120px; margin:0;">
          <button type="button" onclick="DualOfficeAdmin.saveMisilStartUI()" class="btn btn-amber" style="width:auto; margin:0;">💾 मि.नं. सेट (Cloud Sync)</button>
        </div>
      </div>

      <div class="input-group" style="background:#f0fdf4; border-color:#86efac;">
        <div class="comp-title">२. कार्यालय लेटरहेड विवरण ${ownerMode ? "(नयाँ कार्यालय थप्न वा सच्याउन — दुवै सर्भरमा सेभ हुने)" : `(${esc(myCode)} — दुवै सर्भरमा सेभ हुने)`}</div>
        <div class="row-3">
          <div><label>सरकार (लाइन १):</label><input type="text" id="doa_lh_gov" class="input-box" value="${esc(gs.gov || 'नेपाल सरकार')}"></div>
          <div><label>मन्त्रालय (लाइन २):</label><input type="text" id="doa_lh_min" class="input-box" value="${esc(gs.ministry || 'भूमि व्यवस्था, सहकारी, सङ्घीय मामिला तथा सामान्य प्रशासन मन्त्रालय')}"></div>
          <div><label>विभाग (लाइन ३):</label><input type="text" id="doa_lh_dept" class="input-box" value="${esc(gs.dept || 'भूमि व्यवस्थापन तथा अभिलेख विभाग')}"></div>
        </div>
        <div class="row-3">
          <div><label>कार्यालयको नाम (लाइन ४):</label><input type="text" id="doa_lh_office" class="input-box" value="${esc(gs.office || 'भूमि प्रशासन कार्यालय')}"></div>
          <div><label>ठेगाना / कोड (लाइन ५):</label><input type="text" id="doa_lh_addr" class="input-box" value="${esc(gs.addr || 'चौतारा, सिन्धुपाल्चोक')}" ${ownerMode ? '' : 'readonly'}></div>
          <div><label>डिफल्ट जिल्ला:</label><input type="text" id="doa_lh_dist" class="input-box" value="${esc(gs.def_dist || 'सिन्धुपाल्चोक')}"></div>
        </div>
        <button type="button" onclick="DualOfficeAdmin.saveLetterheadFormUI()" class="btn btn-green" style="width:auto;">💾 लेटरहेड / कार्यालय सेभ (दुवै सर्भरमा)</button>
      </div>

      <div class="input-group">
        <div class="comp-title">३. ${ownerMode ? "एडमिन, कर्मचारी वा लेखापढी (group_viewer) आईडी बनाउनुहोस्" : "आफ्नो कार्यालयको कर्मचारी वा लेखापढी (group_viewer) आईडी बनाउनुहोस्"}</div>
        <div class="row-3">
          <input type="text" id="doa_u_name" class="input-box" placeholder="पूरा नाम">
          <input type="text" id="doa_u_pad" class="input-box" placeholder="पद (ना.सु. / लेखापढी)">
          <select id="doa_u_role" class="input-box">
            <option value="staff">Staff (कर्मचारी)</option>
            <option value="group_viewer">लेखापढी / समूह (group_viewer)</option>
            ${ownerMode ? `<option value="admin">Office Admin (कार्यालय एडमिन)</option>` : ""}
          </select>
        </div>
        <div class="row-3">
          ${ownerMode ? `
            <select id="doa_u_off" class="input-box no-nepali">
              ${offices.map(o => `<option value="${esc(o.officeCode)}">${esc(o.officeCode)}</option>`).join("") || `<option value="${esc(myCode)}">${esc(myCode)}</option>`}
            </select>` : `<input type="text" id="doa_u_off" class="input-box no-nepali" value="${esc(myCode)}" readonly>`}
          <input type="email" id="doa_u_email" data-no-nepali="true" class="input-box no-nepali" placeholder="Email (Login ID)">
          <input type="text" id="doa_u_pass" data-no-nepali="true" class="input-box no-nepali" placeholder="Password (६+ अक्षर)">
        </div>
        <button type="button" onclick="DualOfficeAdmin.createUserUI()" class="btn btn-blue" style="width:auto;">+ आईडी बनाउनुहोस् (दुवै सर्भरमा)</button>

        <table class="doc-table" style="margin-top:10px; font-size:12.5px;">
          <thead><tr style="background:#f1f5f9;"><th>नाम (पद)</th><th>Email</th><th>रोल</th><th>कार्यालय कोड</th><th>कार्य</th></tr></thead>
          <tbody>
            ${users.map(u => `
              <tr>
                <td><b>${esc(u.name)}</b> (${esc(u.pad || "-")})</td>
                <td>${esc(u.email)}</td>
                <td>${roleBadge(u.role)}</td>
                <td>${esc(u.officeCode || "-")}</td>
                <td>${u.role !== "owner" && (ownerMode || u.role === "staff" || u.role === "group_viewer") ? `<button type="button" class="btn btn-red" style="width:auto; margin:0; padding:2px 8px;" onclick='DualOfficeAdmin.disableUserUI("${esc(u.email)}")'>🗑️</button>` : "-"}</td>
              </tr>`).join("")}
          </tbody>
        </table>
      </div>
    `;
  }

  async function saveMisilStartUI() {
    const val = document.getElementById("doa_start_misil").value;
    const num = CaseStore.setAdminStartingMisil(val);
    await DualCloudSync.saveMisilCounter(getCurrentOfficeCode(), CaseStore.getCurrentFiscalAaba(), num, true);
    alert(`✅ मि.नं. ${NepaliUtils.toNepNum(num)} बाट सुरु हुने गरी Cloud मा सेभ भयो !`);
  }

  async function saveLetterheadFormUI() {
    const addr = document.getElementById("doa_lh_addr").value.trim();
    if (!addr) return alert("ठेगाना अनिवार्य छ ।");
    const gs = {
      gov: document.getElementById("doa_lh_gov").value.trim() || "नेपाल सरकार",
      ministry: document.getElementById("doa_lh_min").value.trim(),
      dept: document.getElementById("doa_lh_dept").value.trim(),
      office: document.getElementById("doa_lh_office").value.trim() || "भूमि प्रशासन कार्यालय",
      addr,
      def_dist: document.getElementById("doa_lh_dist").value.trim() || addr.split(",").pop().trim()
    };
    const targetCode = isOwner() ? generateOfficeCode(addr) : getCurrentOfficeCode();
    await saveOfficeLetterheadToBoth(gs, targetCode);
    localStorage.setItem("global_office_settings", JSON.stringify(gs));
    if (typeof CaseStore !== "undefined") CaseStore.refreshAll();
    alert(`✅ लेटरहेड दुवै सर्भरमा सेभ भयो ! (कार्यालय कोड: ${targetCode})`);
    await renderModalBody();
  }

  async function createUserUI() {
    const name = document.getElementById("doa_u_name").value.trim(), pad = document.getElementById("doa_u_pad").value.trim();
    const role = document.getElementById("doa_u_role").value, offCode = document.getElementById("doa_u_off").value;
    const email = document.getElementById("doa_u_email").value.trim(), pass = document.getElementById("doa_u_pass").value.trim();
    if (!name || !email || pass.length < 6) return alert("नाम, Email र कम्तिमा ६ अक्षरको Password भर्नुहोस् ।");
    try {
      await createUserInBothApps(email, pass, name, pad, role, offCode);
      alert(`✅ युजर (${email}) दुवै सर्भरमा बन्यो !`);
      await renderModalBody();
    } catch (e) { alert("त्रुटि: " + e.message); }
  }

  async function disableUserUI(email) {
    if (!confirm(`के तपाईं ${email} लाई निष्क्रिय गर्न चाहनुहुन्छ?`)) return;
    await writeBoth("app_users", email.toLowerCase(), { disabled: true, updatedAtMs: Date.now() }, true);
    await renderModalBody();
  }

  global.DualOfficeAdmin = {
    generateOfficeCode, isOwner, isAdmin, getCurrentOfficeCode,
    syncOfficeLetterheadOnLogin, saveOfficeLetterheadToBoth,
    pullAllFromJaggaDarta, openModal,
    saveMisilStartUI, saveLetterheadFormUI, createUserUI, disableUserUI
  };
})(window);
// File: jagga_darta/script/office_admin.js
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

  function getProfile() {
    return CloudSync?.getUserProfile ? CloudSync.getUserProfile() : null;
  }

  function isOwner() {
    const p = getProfile();
    return !!(p && p.role === "owner");
  }

  function isAdmin() {
    const p = getProfile();
    return !!(p && (p.role === "owner" || p.role === "admin"));
  }

  function getCurrentOfficeCode() {
    const p = getProfile();
    if (p && p.officeCode) return p.officeCode;
    try {
      const g = JSON.parse(localStorage.getItem("global_office_settings") || "null");
      if (g && g.addr) return generateOfficeCode(g.addr);
    } catch {}
    return "चौतारा_सिन्धुपाल्चोक";
  }

  async function syncOfficeLetterheadOnLogin() {
    const db = CloudSync.getFirestore();
    const p = getProfile();
    if (!db || !p || !p.officeCode) return;

    try {
      const doc = await db.collection("offices").doc(p.officeCode).get();
      if (doc.exists) {
        const d = doc.data();
const gs = {
          gov: d.gov !== undefined ? d.gov : "नेपाल सरकार",
          ministry: d.ministry !== undefined ? d.ministry : "भूमि व्यवस्था, सहकारी, सङ्घीय मामिला तथा सामान्य प्रशासन मन्त्रालय",
          dept: d.dept !== undefined ? d.dept : "भूमि व्यवस्थापन तथा अभिलेख विभाग",
          office: d.office !== undefined ? d.office : "भूमि प्रशासन कार्यालय",
          addr: d.addr !== undefined ? d.addr : "चौतारा, सिन्धुपाल्चोक",
          def_dist: d.def_dist !== undefined ? d.def_dist : "सिन्धुपाल्चोक"
        };
                localStorage.setItem("global_office_settings", JSON.stringify(gs));
        if (typeof globalOfficeSettings !== "undefined") {
          Object.assign(globalOfficeSettings, gs);
        }
        if (typeof applySettings === "function") applySettings();
      }
    } catch (e) {
      console.warn("Office letterhead fetch error:", e);
    }
  }

  async function saveOfficeLetterheadToCloud(gs, targetOfficeCode) {
    const db = CloudSync.getFirestore();
    if (!db || !CloudSync.getCurrentUser()) return;
    const code = targetOfficeCode || generateOfficeCode(gs.addr);
    await db.collection("offices").doc(code).set({
      ...gs,
      officeCode: code,
      updatedAtMs: Date.now(),
      updatedBy: CloudSync.getCurrentUser().email
    }, { merge: true });
    await db.collection("public_offices").doc(code).set({
      officeCode: code,
      office: gs.office || "भूमि प्रशासन कार्यालय",
      addr: gs.addr || "",
      def_dist: gs.def_dist || ""
    }, { merge: true });
  }

  async function sendLetterheadRequest(proposedSettings) {
    const db = CloudSync.getFirestore();
    const p = getProfile();
    if (!db || !p) {
      alert("अनलाइन लगइन आवश्यक छ।");
      return;
    }
    const reqId = "LR-" + Date.now();
    await db.collection("letterhead_requests").doc(reqId).set({
      reqId,
      officeCode: p.officeCode || getCurrentOfficeCode(),
      requestedByEmail: p.email,
      requestedByName: p.name,
      proposedSettings,
      status: "pending",
      createdAt: new Date().toLocaleString(),
      createdAtMs: Date.now()
    });
    if (typeof showToast === "function") showToast("📨 लेटरहेड परिवर्तनको रिक्वेस्ट एडमिनलाई पठाइयो!");
  }

  // सम्बन्धित कार्यालयको कर्मचारी सूची (meta/employees_<officeCode>) मा युजर थप्ने/हटाउने
  async function syncUserToOfficeEmployeesDoc(officeCode, empObj, removeEmail = "") {
    const db = CloudSync.getFirestore();
    if (!db || !officeCode) return;
    const docId = "employees_" + officeCode;
    const ref = db.collection("meta").doc(docId);

    let list = [];
    try {
      const snap = await ref.get();
      if (snap.exists && Array.isArray(snap.data().list)) {
        list = snap.data().list;
      }
    } catch {}

    if (removeEmail) {
      const low = removeEmail.trim().toLowerCase();
      list = list.filter(e => (e.email || "").trim().toLowerCase() !== low);
    } else if (empObj && empObj.email) {
      const low = empObj.email.trim().toLowerCase();
      const idx = list.findIndex(e => (e.email || "").trim().toLowerCase() === low);
      if (idx >= 0) {
        list[idx] = { ...list[idx], ...empObj };
      } else {
        list.push(empObj);
      }
    }

    await ref.set({ list, updatedAtMs: Date.now() }, { merge: true });

    if (officeCode === getCurrentOfficeCode()) {
      localStorage.setItem("sarjamin_karmachari_list_v1", JSON.stringify(list));
      if (typeof SarjaminSchedule !== "undefined") SarjaminSchedule.render();
    }
  }

  async function createAccountWithoutSignOut(email, password, name, pad, role, officeCode) {
    const db = CloudSync.getFirestore();
    if (!db) throw new Error("Firestore तयार छैन।");

    const cleanEmail = email.trim().toLowerCase();
    let secApp = firebase.apps.find(a => a.name === "SecondaryUserCreator");
    if (!secApp) {
      secApp = firebase.initializeApp(CloudSync.FIREBASE_CONFIG, "SecondaryUserCreator");
    }
    const secAuth = secApp.auth();

    try {
      await secAuth.createUserWithEmailAndPassword(cleanEmail, password);
      await secAuth.signOut();
    } catch (err) {
      if (err.code !== "auth/email-already-in-use") {
        throw err;
      }
    }

    await db.collection("app_users").doc(cleanEmail).set({
      email: cleanEmail,
      name: name.trim(),
      pad: pad.trim(),
      role,
      officeCode,
      disabled: false,
      createdBy: CloudSync.getCurrentUser().email,
      createdAt: new Date().toLocaleString()
    }, { merge: true });

let officeDisplay = officeCode.replace(/_/g, ", ");
    try {
      const offSnap = await db.collection("offices").doc(officeCode).get();
      if (offSnap.exists) {
        const od = offSnap.data();
        officeDisplay = `${od.office || "भूमि प्रशासन कार्यालय"}, ${od.def_dist || od.addr || ""}`.replace(/,\s*$/, "");
      }
    } catch {}

    await syncUserToOfficeEmployeesDoc(officeCode, {
      id: "E-" + Date.now(),
      name: name.trim(),
      pad: pad.trim(),
      office: officeDisplay,
      email: cleanEmail,
      checked: false
    });  }

  async function changeOwnPassword(currentPass, newPass) {
    const user = CloudSync.getCurrentUser();
    if (!user) throw new Error("पहिले लगइन गर्नुहोस्।");
    if (!newPass || newPass.length < 6) throw new Error("नयाँ पासवर्ड कम्तिमा ६ अक्षरको हुनुपर्छ।");
    const cred = firebase.auth.EmailAuthProvider.credential(user.email, currentPass);
    await user.reauthenticateWithCredential(cred);
    await user.updatePassword(newPass);
  }

  async function updateOwnProfile(newName, newPad) {
    const db = CloudSync.getFirestore();
    const p = getProfile();
    if (!db || !p) throw new Error("पहिले लगइन गर्नुहोस्।");
    const cleanName = newName.trim();
    const cleanPad = newPad.trim();
    if (!cleanName) throw new Error("नाम खाली हुन सक्दैन।");

    await db.collection("app_users").doc(p.email).update({
      name: cleanName,
      pad: cleanPad,
      updatedAtMs: Date.now()
    });
    p.name = cleanName;
    p.pad = cleanPad;

    if (p.officeCode) {
      await syncUserToOfficeEmployeesDoc(p.officeCode, {
        id: "E-" + p.email,
        name: cleanName,
        pad: cleanPad,
        email: p.email
      });
    }
  }

  async function updateUserNamePadUI(email, field, val) {
    const db = CloudSync.getFirestore();
    const cleanEmail = email.trim().toLowerCase();
    const cleanVal = val.trim();
    if (!cleanVal && field === "name") return;
    await db.collection("app_users").doc(cleanEmail).update({
      [field]: cleanVal,
      updatedAtMs: Date.now()
    });
    const snap = await db.collection("app_users").doc(cleanEmail).get();
    if (snap.exists && snap.data().officeCode) {
      const u = snap.data();
      await syncUserToOfficeEmployeesDoc(u.officeCode, {
        id: "E-" + cleanEmail,
        name: u.name,
        pad: u.pad || "",
        email: cleanEmail
      });
    }
    if (typeof showToast === "function") showToast("✓ कर्मचारीको विवरण अपडेट गरियो।");
  }

  async function openOfficeAdminModal() {
    if (!isAdmin()) {
      alert("यो सुविधा केवल Office Admin वा Owner को लागि मात्र हो।");
      return;
    }

    let modal = document.getElementById("officeAdminModal");
    if (!modal) {
      modal = document.createElement("div");
      modal.className = "modal-backdrop";
      modal.id = "officeAdminModal";
      modal.innerHTML = `
        <div class="modal-box" style="max-width:980px; width:96%; max-height:90vh; overflow-y:auto;">
          <div class="section-title">
            <span>🏢 कार्यालय, एडमिन/कर्मचारी तथा लेटरहेड व्यवस्थापन</span>
            <button type="button" class="btn btn-sm btn-outline" onclick="document.getElementById('officeAdminModal').classList.remove('open')">✕</button>
          </div>
          <div id="officeAdminModalBody">लोड हुँदैछ...</div>
        </div>
      `;
      document.body.appendChild(modal);
    }
    modal.classList.add("open");
    await renderOfficeAdminModalBody();
  }

async function renderOfficeAdminModalBody() {
    const db = CloudSync.getFirestore();
    const p = getProfile();
    const ownerMode = isOwner();
    const body = document.getElementById("officeAdminModalBody");
    if (!db || !p || !body) return;

    const [offSnap, userSnap, reqSnap] = await Promise.all([
      ownerMode
        ? db.collection("offices").get()
        : db.collection("offices").doc(p.officeCode).get().then(d => ({ forEach: fn => { if (d.exists) fn(d); } })),
      ownerMode
        ? db.collection("app_users").get()
        : db.collection("app_users").where("officeCode", "==", p.officeCode).get(),
      ownerMode
        ? db.collection("letterhead_requests").where("status", "==", "pending").get()
        : db.collection("letterhead_requests").where("officeCode", "==", p.officeCode).where("status", "==", "pending").get()
    ]);

    const offices = [];
    offSnap.forEach(d => offices.push(d.data()));

    // ग्रुपवाला (group_viewer) र हटाइएका युजरलाई कार्यालयको लिस्टमा नदेखाउने
    const users = [];
    userSnap.forEach(d => {
      const u = d.data();
      if (!u.disabled && u.role !== "group_viewer" && u.role !== "removed") {
        users.push(u);
      }
    });

    const requests = [];
    reqSnap.forEach(d => requests.push(d.data()));

    const myOfficeCode = p.officeCode || getCurrentOfficeCode();

    // पहिले नै बनेका एडमिन/स्टाफलाई सम्बन्धित कार्यालयको कर्मचारी सूचीमा सुरक्षित राख्ने
    for (const u of users) {
      if (u.officeCode && u.role !== "owner" && u.role !== "group_viewer") {
        const offObj = offices.find(o => o.officeCode === u.officeCode);
        const offTitle = offObj
          ? `${offObj.office || "भूमि प्रशासन कार्यालय"}, ${offObj.def_dist || offObj.addr || ""}`.replace(/,\s*$/, "")
          : u.officeCode.replace(/_/g, ", ");
        try {
          await syncUserToOfficeEmployeesDoc(u.officeCode, {
            id: "E-" + u.email,
            name: u.name || u.email.split("@")[0],
            pad: u.pad || "",
            office: offTitle,
            email: u.email,
            checked: false
          });
        } catch (e) {
          console.warn("Employee sync skipped:", u.email, e);
        }
      }
    }

    const allRecs = (typeof getAllRecords === "function") ? getAllRecords() : [];
    const legacyNoCodeCount = allRecs.filter(r => !r.officeCode).length;

    body.innerHTML = `
      <div style="background:#eff6ff; border:1px solid #93c5fd; padding:10px 12px; border-radius:6px; margin-bottom:14px;">
        <strong>तपाईंको रोलः</strong> ${ownerMode ? "👑 Owner (सबै कार्यालय)" : "🛡️ Office Admin"} |
        <strong>कार्यालय कोडः</strong> <code>${esc(ownerMode ? "सबै" : myOfficeCode)}</code> |
        <strong>देखिएका फाइलः</strong> ${allRecs.length}
      </div>

      ${ownerMode ? `
        <div class="sub-panel">
          <div class="sub-panel-title">१. नयाँ कार्यालय थप्नुहोस् (ठेगानाबाट कार्यालय कोड बन्ने)</div>
          <div class="form-grid" style="align-items:end;">
            <div class="form-group"><label>कार्यालयको नाम</label><input type="text" id="oaOfficeName" value="भूमि प्रशासन कार्यालय" /></div>
            <div class="form-group"><label>ठेगाना (यहीँबाट कोड बन्छ)</label><input type="text" id="oaOfficeAddr" placeholder="जस्तैः चौतारा, सिन्धुपाल्चोक" /></div>
            <div class="form-group"><label>जिल्ला</label><input type="text" id="oaOfficeDist" placeholder="सिन्धुपाल्चोक" /></div>
            <div class="form-group"><button type="button" class="btn btn-primary" onclick="OfficeAdmin.createNewOfficeUI()">+ कार्यालय सेभ</button></div>
          </div>

          <div style="margin-top:10px; padding:10px; background:#fffbeb; border:1px solid #fcd34d; border-radius:6px;">
            <div style="font-weight:700; font-size:13px; margin-bottom:6px;">
              🏷️ कोड नभएका पुराना फाइलहरूमा कार्यालय कोड असाइन गर्नुहोस् (हाल कोड नभएका फाइलः ${legacyNoCodeCount})
            </div>
            <div style="display:flex; gap:8px; flex-wrap:wrap; align-items:center;">
              <select id="legacyTargetOfficeSelect" style="flex:1; min-width:220px;">
                ${offices.map(o => `<option value="${esc(o.officeCode)}">${esc(o.officeCode)} — ${esc(o.office)}</option>`).join("")}
                ${!offices.length ? `<option value="${esc(myOfficeCode)}">${esc(myOfficeCode)}</option>` : ""}
              </select>
              <button type="button" class="btn btn-primary btn-sm" onclick="OfficeAdmin.assignLegacyFilesUI()">कोड नभएका फाइलमा राख्नुहोस्</button>
              <button type="button" class="btn btn-outline btn-sm" onclick="OfficeAdmin.reassignAllFilesUI()">सबै फाइल यही कोडमा सार्नुहोस्</button>
            </div>
          </div>
        </div>
      ` : ""}

      <div class="sub-panel" style="background:#fffbeb; border-color:#fcd34d;">
        <div class="sub-panel-title">📨 लेटरहेड परिवर्तनका रिक्वेस्टहरू (${requests.length})</div>
        ${requests.length ? `
          <div class="table-wrap">
            <table>
              <thead><tr><th>पठाउने</th><th>कार्यालय कोड</th><th>प्रस्तावित कार्यालय / ठेगाना</th><th>कार्य</th></tr></thead>
              <tbody>
                ${requests.map(r => `
                  <tr>
                    <td>${esc(r.requestedByName)} (${esc(r.requestedByEmail)})</td>
                    <td><code>${esc(r.officeCode)}</code></td>
                    <td>${esc(r.proposedSettings?.office)} — ${esc(r.proposedSettings?.addr)} (${esc(r.proposedSettings?.def_dist)})</td>
                    <td style="white-space:nowrap;">
                      <button type="button" class="btn btn-success btn-sm" onclick='OfficeAdmin.reviewRequest("${r.reqId}", "approved")'>✅ स्वीकृत</button>
                      <button type="button" class="btn btn-danger btn-sm" onclick='OfficeAdmin.reviewRequest("${r.reqId}", "rejected")'>❌ अस्वीकृत</button>
                    </td>
                  </tr>
                `).join("")}
              </tbody>
            </table>
          </div>
        ` : `<div style="color:var(--muted); font-size:13px;">कुनै पेन्डिङ रिक्वेस्ट छैन।</div>`}
      </div>

      <div class="sub-panel">
        <div class="sub-panel-title">${ownerMode ? "२. एडमिन वा कर्मचारी आईडी बनाउनुहोस्" : "आफ्नो कार्यालयको कर्मचारी (Staff) आईडी बनाउनुहोस्"}</div>
        <div class="form-grid" style="align-items:end;">
          <div class="form-group"><label>नाम</label><input type="text" id="nuName" placeholder="कर्मचारीको नाम" /></div>
          <div class="form-group"><label>पद</label><input type="text" id="nuPad" placeholder="ना.सु./खरिदार" /></div>
          <div class="form-group"><label>रोल</label>
            <select id="nuRole">
              <option value="staff">Staff (कर्मचारी)</option>
              ${ownerMode ? `<option value="admin">Office Admin (कार्यालय एडमिन)</option>` : ""}
            </select>
          </div>
          <div class="form-group"><label>कार्यालय कोड</label>
            ${ownerMode ? `
              <select id="nuOfficeCode">
                ${offices.map(o => `<option value="${esc(o.officeCode)}">${esc(o.officeCode)} (${esc(o.office)})</option>`).join("")}
                ${!offices.length ? `<option value="${esc(myOfficeCode)}">${esc(myOfficeCode)}</option>` : ""}
              </select>
            ` : `<input type="text" id="nuOfficeCode" value="${esc(myOfficeCode)}" readonly />`}
          </div>
          <div class="form-group"><label>Email (लगइन आईडी)</label><input type="email" id="nuEmail" data-no-nepali="1" placeholder="staff@office.com" /></div>
          <div class="form-group"><label>सुरुवाती Password (६+ अक्षर)</label><input type="text" id="nuPass" data-no-nepali="1" placeholder="Pass@123" /></div>
          <div class="form-group"><button type="button" class="btn btn-success" onclick="OfficeAdmin.createUserUI()">+ आईडी बनाउनुहोस्</button></div>
        </div>

        <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:8px; margin-top:14px;">
          <input type="text" id="oaUserSearchInput" data-no-nepali="1"
            placeholder="🔍 नाम, पद, Email वा कार्यालय कोडबाट कर्मचारी खोज्नुहोस्..."
            style="flex:1; min-width:240px; max-width:460px;"
            oninput="OfficeAdmin.filterUsersTable(this.value)" />
          <span id="oaVisibleUserCount" style="font-size:12.5px; color:var(--muted); font-weight:600;">
            जम्मा कर्मचारी: ${users.length} जना
          </span>
        </div>

        <div class="table-wrap" style="margin-top:8px;">
          <table>
            <thead><tr><th>नाम / पद</th><th>Email</th><th>रोल</th><th>कार्यालय कोड</th><th>कार्य</th></tr></thead>
            <tbody id="oaUsersTableBody">
              ${users.map(u => {
                const isTargetOwner = (u.role === "owner");
                const canRemove = !isTargetOwner && (ownerMode || u.role === "staff");
                const roleDisplayText = (u.role === "admin")
                  ? "🛡️ Admin"
                  : (isTargetOwner ? "👑 Owner" : "👤 Staff");
                const searchStr = `${u.name || ""} ${u.pad || ""} ${u.email || ""} ${u.role || ""} ${u.officeCode || ""}`.toLowerCase();
                return `
                  <tr class="oa-user-row" data-search="${esc(searchStr)}">
                    <td>
                      <input type="text" value="${esc(u.name)}" style="width:130px;" onchange='OfficeAdmin.updateUserNamePadUI("${esc(u.email)}", "name", this.value)' />
                      <input type="text" value="${esc(u.pad || "")}" placeholder="पद" style="width:95px; margin-top:3px;" onchange='OfficeAdmin.updateUserNamePadUI("${esc(u.email)}", "pad", this.value)' />
                    </td>
                    <td>${esc(u.email)}</td>
                    <td>
                      ${ownerMode && !isTargetOwner ? `
                        <select onchange='OfficeAdmin.changeUserRoleOrOffice("${esc(u.email)}", this.value, null)'>
                          <option value="staff" ${u.role === "staff" ? "selected" : ""}>👤 Staff</option>
                          <option value="admin" ${u.role === "admin" ? "selected" : ""}>🛡️ Admin</option>
                        </select>
                      ` : roleDisplayText}
                    </td>
                    <td>
                      ${ownerMode && !isTargetOwner ? `
                        <select onchange='OfficeAdmin.changeUserRoleOrOffice("${esc(u.email)}", null, this.value)'>
                          ${offices.map(o => `<option value="${esc(o.officeCode)}" ${u.officeCode === o.officeCode ? "selected" : ""}>${esc(o.officeCode)}</option>`).join("")}
                          ${!offices.some(o => o.officeCode === u.officeCode) && u.officeCode ? `<option value="${esc(u.officeCode)}" selected>${esc(u.officeCode)}</option>` : ""}
                        </select>
                      ` : `<code>${esc(u.officeCode || "-")}</code>`}
                    </td>
                    <td style="white-space:nowrap;">
                      ${canRemove ? `<button type="button" class="btn btn-danger btn-sm" onclick='OfficeAdmin.removeUserUI("${esc(u.email)}")'>🗑️ हटाउनुहोस्</button>` : "-"}
                    </td>
                  </tr>
                `;
              }).join("")}
            </tbody>
          </table>
        </div>
      </div>
    `;
  }

  async function createNewOfficeUI() {
    const office = document.getElementById("oaOfficeName").value.trim() || "भूमि प्रशासन कार्यालय";
    const addr = document.getElementById("oaOfficeAddr").value.trim();
    const def_dist = document.getElementById("oaOfficeDist").value.trim();
    if (!addr) { alert("कृपया कार्यालयको ठेगाना भर्नुहोस्।"); return; }
    const officeCode = generateOfficeCode(addr);
    await saveOfficeLetterheadToCloud({
      gov: "नेपाल सरकार",
      ministry: "भूमि व्यवस्था, सहकारी, सङ्घीय मामिला तथा सामान्य प्रशासन मन्त्रालय",
      dept: "भूमि व्यवस्थापन तथा अभिलेख विभाग",
      office,
      addr,
      def_dist: def_dist || addr.split(",").pop().trim()
    }, officeCode);
    alert(`कार्यालय सुरक्षित बन्यो! कोड: ${officeCode}`);
    await renderOfficeAdminModalBody();
  }

  async function createUserUI() {
    const name = document.getElementById("nuName").value.trim();
    const pad = document.getElementById("nuPad").value.trim();
    const role = document.getElementById("nuRole").value;
    const officeCode = document.getElementById("nuOfficeCode").value;
    const email = document.getElementById("nuEmail").value.trim();
    const pass = document.getElementById("nuPass").value.trim();
    if (!name || !email || pass.length < 6) {
      alert("नाम, इमेल र कम्तिमा ६ अक्षरको पासवर्ड भर्नुहोस्।");
      return;
    }
    try {
      await createAccountWithoutSignOut(email, pass, name, pad, role, officeCode);
      alert(`✓ युजर (${email}) सफलतापूर्वक बन्यो!\nपासवर्ड: ${pass}`);
      await renderOfficeAdminModalBody();
    } catch (err) {
      alert("त्रुटि: " + err.message);
    }
  }

  async function changeUserRoleOrOffice(email, newRole, newOfficeCode) {
    if (!isOwner()) return;
    const db = CloudSync.getFirestore();
    const updateObj = { updatedAtMs: Date.now() };
    if (newRole) updateObj.role = newRole;
    if (newOfficeCode) updateObj.officeCode = newOfficeCode;
    await db.collection("app_users").doc(email.toLowerCase()).set(updateObj, { merge: true });
    if (typeof showToast === "function") showToast(`✓ ${email} को विवरण अपडेट गरियो।`);
    await renderOfficeAdminModalBody();
  }

function filterUsersTable(query) {
    const q = String(query || "").trim().toLowerCase();
    const rows = document.querySelectorAll("#oaUsersTableBody .oa-user-row");
    let visible = 0;
    rows.forEach(row => {
      const inputsText = Array.from(row.querySelectorAll("input")).map(i => i.value || "").join(" ").toLowerCase();
      const hay = (row.dataset.search || "") + " " + inputsText;
      const show = !q || hay.includes(q);
      row.style.display = show ? "" : "none";
      if (show) visible++;
    });
    const cntEl = document.getElementById("oaVisibleUserCount");
    if (cntEl) cntEl.textContent = `देखिएको: ${visible} / ${rows.length} जना`;
  }

  async function removeUserUI(email) {
    const cleanEmail = String(email || "").trim().toLowerCase();
    if (!cleanEmail) return;
    const db = CloudSync.getFirestore();
    if (!db) return;

    const targetSnap = await db.collection("app_users").doc(cleanEmail).get();
    if (targetSnap.exists && targetSnap.data()?.role === "owner") {
      alert("Owner लाई हटाउन मिल्दैन।");
      return;
    }

    const myProfile = getProfile();
    if (!isOwner() && targetSnap.exists) {
      const td = targetSnap.data();
      if (td.role !== "staff" || td.officeCode !== myProfile?.officeCode) {
        alert("तपाईंले केवल आफ्नो कार्यालयको कर्मचारी (Staff) मात्र हटाउन सक्नुहुन्छ।");
        return;
      }
    }

    if (!confirm(`के तपाईं कर्मचारी "${cleanEmail}" लाई हटाउन चाहनुहुन्छ? हटाएपछि निजको लगइन बन्द हुनेछ।`)) return;

    const targetOfficeCode = targetSnap.exists ? (targetSnap.data()?.officeCode || "") : "";

    await db.collection("app_users").doc(cleanEmail).set({
      disabled: true,
      role: "removed",
      removedBy: CloudSync.getCurrentUser()?.email || "",
      removedAt: new Date().toLocaleString(),
      updatedAtMs: Date.now()
    }, { merge: true });

    if (targetOfficeCode) {
      try {
        await syncUserToOfficeEmployeesDoc(targetOfficeCode, null, cleanEmail);
      } catch (e) { console.warn(e); }
    }

    try {
      const empKey = "sarjamin_karmachari_list_v1";
      const list = JSON.parse(localStorage.getItem(empKey) || "[]")
        .filter(e => (e.email || "").trim().toLowerCase() !== cleanEmail);
      localStorage.setItem(empKey, JSON.stringify(list));
      if (typeof SarjaminSchedule !== "undefined") SarjaminSchedule.render();
    } catch {}

    await renderOfficeAdminModalBody();
    if (typeof showToast === "function") showToast(`🗑️ युजर (${cleanEmail}) हटाइयो।`);
  }

  async function reviewRequest(reqId, decision) {
    const db = CloudSync.getFirestore();
    const docRef = db.collection("letterhead_requests").doc(reqId);
    const snap = await docRef.get();
    if (!snap.exists) return;
    const req = snap.data();

    await docRef.update({
      status: decision,
      reviewedBy: CloudSync.getCurrentUser().email,
      reviewedAt: new Date().toLocaleString()
    });

    if (decision === "approved" && req.proposedSettings) {
      await saveOfficeLetterheadToCloud(req.proposedSettings, req.officeCode);
      if (req.officeCode === getCurrentOfficeCode()) {
        await syncOfficeLetterheadOnLogin();
      }
    }
    await renderOfficeAdminModalBody();
    if (typeof showToast === "function") showToast(decision === "approved" ? "✅ लेटरहेड स्वीकृत भई लागू भयो!" : "❌ रिक्वेस्ट अस्वीकृत गरियो।");
  }

  async function assignFilesToCode(onlyLegacy) {
    if (!isOwner()) return;
    const code = document.getElementById("legacyTargetOfficeSelect")?.value;
    if (!code) { alert("पहिले कार्यालय छान्नुहोस्।"); return; }

    const all = (typeof getAllRecords === "function") ? getAllRecords() : [];
    const targetList = onlyLegacy ? all.filter(r => !r.officeCode) : all;
    if (targetList.length === 0) { alert("असाइन गर्नुपर्ने फाइल छैन।"); return; }
    if (!confirm(`${targetList.length} वटा फाइलमा कार्यालय कोड '${code}' सेट गर्ने?`)) return;

    const db = CloudSync.getFirestore();
    const nowMs = Date.now();
    for (let i = 0; i < targetList.length; i += 400) {
      const batch = db.batch();
      targetList.slice(i, i + 400).forEach(r => {
        r.officeCode = code;
        r.updatedAtMs = nowMs;
        batch.set(db.collection("records").doc(r.recordId), { officeCode: code, updatedAtMs: nowMs }, { merge: true });
      });
      await batch.commit();
    }

    await CloudSync.putLocalMany(targetList);
    if (typeof refreshFromIDB === "function") await refreshFromIDB();
    await renderOfficeAdminModalBody();
    alert(`✓ ${targetList.length} वटा फाइलमा कार्यालय कोड '${code}' सफलतापूर्वक सेट गरियो!\nअब त्यो कार्यालयको एडमिन र स्टाफले सबै फाइल देख्नेछन्।`);
  }

  async function assignLegacyFilesUI() { return assignFilesToCode(true); }
  async function reassignAllFilesUI() { return assignFilesToCode(false); }

  async function fetchCloudTrashRecords() {
    const db = CloudSync.getFirestore();
    const p = getProfile();
    if (!db || !p) return [];
    let q = isOwner()
      ? db.collection("records").where("_deleted", "==", true)
      : db.collection("records").where("officeCode", "==", p.officeCode);
    const snap = await q.get();
    const list = [];
    snap.forEach(d => {
      const data = d.data();
      if (data._deleted) list.push(data);
    });
    return list;
  }

  global.OfficeAdmin = {
    generateOfficeCode,
    getProfile,
    isOwner,
    isAdmin,
    getCurrentOfficeCode,
    syncOfficeLetterheadOnLogin,
    saveOfficeLetterheadToCloud,
    sendLetterheadRequest,
    changeOwnPassword,
    openOfficeAdminModal,
    createNewOfficeUI,
    createUserUI,
    changeUserRoleOrOffice,
    removeUserUI,
    reviewRequest,
    assignLegacyFilesUI,
    reassignAllFilesUI,
    fetchCloudTrashRecords, updateOwnProfile, updateUserNamePadUI, syncUserToOfficeEmployeesDoc, filterUsersTable,
  };
})(window);
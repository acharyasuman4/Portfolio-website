// File: jagga_darta/script/public_inbox.js
(function (global) {
  const NEP_DIGITS = ['०', '१', '२', '३', '४', '५', '६', '७', '८', '९'];
  function toNep(str) { return String(str ?? "").replace(/[0-9]/g, d => NEP_DIGITS[Number(d)]); }
  function esc(t) {
    return String(t || "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  }

  let isPublicSubmitMode = false;
  let pendingInboxList = [];
  let unsubscribeInbox = null;

  // १. बाहिरबाट वा लेखापढीबाट निवेदन पठाउने मोड सुरु गर्ने (अहिलेकै खण्ड १–७ प्रयोग हुने)
  async function startPublicOrLekhapadhiSubmission() {
    const db = CloudSync?.getFirestore ? CloudSync.getFirestore() : null;
    if (!db) {
      alert("इन्टरनेट / Firebase जडान भएको छैन।");
      return;
    }

    isPublicSubmitMode = true;
    const profile = CloudSync?.getUserProfile ? CloudSync.getUserProfile() : null;
    const isLekhapadhi = !!(profile && profile.role === "group_viewer");

    // नयाँ खाली रेकर्ड तयार गर्ने
    record = createEmptyRecord();
    record._loadedServerMs = 0;
    visitedSteps = new Set([1]);
    resetFormFromRecord();

    // कार्यालय छान्ने प्यानल Step 1 मा देखाउने
    let box = document.getElementById("publicOfficePickerBox");
    if (!box) {
      const step1 = document.getElementById("step-1");
      box = document.createElement("div");
      box.id = "publicOfficePickerBox";
      box.className = "sub-panel";
      box.style.cssText = "background:#ecfdf5; border-color:#6ee7b7; margin-bottom:14px;";
      step1.insertBefore(box, step1.firstChild);
    }

    if (isLekhapadhi) {
      record.officeCode = profile.officeCode;
      record.groupId = profile.groupId || "";
      record.groupName = profile.groupName || "";
      box.innerHTML = `
        <div style="font-weight:700; color:#065f46;">
          📝 लेखापढी निवेदन पेश गर्ने मोड | कार्यालयः <code>${esc(profile.officeCode)}</code> | ग्रुपः <strong>${esc(profile.groupName || profile.name)}</strong>
        </div>
        <div style="font-size:12px; color:#047857;">दर्ता नं. कार्यालयले स्वीकृत गर्दा राख्नेछ। खण्ड १ देखि ७ सम्म विवरण भरेर पठाउनुहोस्।</div>
      `;
    } else {
      let publicOffices = [];
      try {
        const snap = await db.collection("public_offices").get();
        snap.forEach(d => publicOffices.push(d.data()));
      } catch {}

      box.innerHTML = `
        <div class="sub-panel-title" style="color:#065f46;">🏛️ निवेदन पठाउने कार्यालय छान्नुहोस्ः</div>
        <div class="form-grid" style="margin-bottom:0;">
          <div class="form-group">
            <label for="publicTargetOfficeSelect">कार्यालय छान्नुहोस्</label>
            <select id="publicTargetOfficeSelect">
              ${publicOffices.length
                ? publicOffices.map(o => `<option value="${esc(o.officeCode)}">${esc(o.office)}, ${esc(o.addr)}</option>`).join("")
                : `<option value="चौतारा_सिन्धुपाल्चोक">भूमि प्रशासन कार्यालय, चौतारा, सिन्धुपाल्चोक</option>`}
            </select>
          </div>
          <div class="form-group">
            <label for="publicSubmitterPhone">पठाउनेको नाम / सम्पर्क (ऐच्छिक)</label>
            <input type="text" id="publicSubmitterPhone" placeholder="नाम वा फोन नं." />
          </div>
        </div>
      `;
    }
    box.classList.remove("hidden");

    // Step 1 मा दर्ता नं./मिति लुकाउने (कार्यालयले मात्र हाल्ने भएकाले)
    document.getElementById("startDartaNo")?.closest(".form-group")?.classList.add("hidden");
    document.getElementById("startDartaDate")?.closest(".form-group")?.classList.add("hidden");
    document.getElementById("computedUidDisplay")?.closest(".form-group")?.classList.add("hidden");

    // खण्ड ८–१० लुकाउने र पठाउने बटन देखाउने
    document.getElementById("btnSubmitToOfficePublic")?.classList.remove("hidden");
    openWizardModal();
    goToStep(1);
    renderPublicStepTabsOverride();
  }

  function exitPublicSubmitMode() {
    isPublicSubmitMode = false;
    document.getElementById("publicOfficePickerBox")?.classList.add("hidden");
    document.getElementById("startDartaNo")?.closest(".form-group")?.classList.remove("hidden");
    document.getElementById("startDartaDate")?.closest(".form-group")?.classList.remove("hidden");
    document.getElementById("computedUidDisplay")?.closest(".form-group")?.classList.remove("hidden");
    document.getElementById("btnSubmitToOfficePublic")?.classList.add("hidden");
    renderStepTabs();
  }

  function renderPublicStepTabsOverride() {
    if (!isPublicSubmitMode) return;
    const bar = document.getElementById("stepTabsBar");
    if (!bar) return;
    // केवल खण्ड १ देखि ७ (संलग्न कागजात सम्म) मात्र देखाउने
    Array.from(bar.children).forEach((btn, idx) => {
      if (idx >= 7) btn.style.display = "none";
    });
    const nextBtn = document.getElementById("btnNextStep");
    if (nextBtn && currentStep === 7) {
      nextBtn.textContent = "📤 कार्यालयमा पठाउनुहोस्";
      nextBtn.className = "btn btn-success";
      nextBtn.onclick = submitPublicApplication;
    } else if (nextBtn) {
      nextBtn.onclick = nextStep;
    }
  }

  async function submitPublicApplication() {
    if (typeof handlePendingInputsBeforeStepChange === "function") {
      handlePendingInputsBeforeStepChange();
    }
    collectCurrentStepData();

    if (!record.applicants || record.applicants.length === 0) {
      alert("कृपया कम्तिमा एकजना निवेदकको विवरण भर्नुहोस्।");
      goToStep(2);
      return;
    }
    if (!record.lands || record.lands.length === 0) {
      alert("कृपया कम्तिमा एउटा जग्गाको कित्ता विवरण भर्नुहोस्।");
      goToStep(3);
      return;
    }

    const db = CloudSync?.getFirestore ? CloudSync.getFirestore() : null;
    const profile = CloudSync?.getUserProfile ? CloudSync.getUserProfile() : null;
    const isLekhapadhi = !!(profile && profile.role === "group_viewer");

    const officeCode = isLekhapadhi
      ? profile.officeCode
      : (document.getElementById("publicTargetOfficeSelect")?.value || "चौतारा_सिन्धुपाल्चोक");

    if (!officeCode) {
      alert("कृपया कार्यालय छान्नुहोस्।");
      return;
    }

    const submitterContact = isLekhapadhi
      ? (profile.name || profile.email)
      : (document.getElementById("publicSubmitterPhone")?.value.trim() || "बाहिरको युजर");

    const subId = "SUB-" + Date.now() + "-" + Math.random().toString(36).slice(2, 6);
    const cleanPayload = JSON.parse(JSON.stringify(record));
    cleanPayload.officeCode = officeCode;

    const submissionDoc = {
      subId,
      officeCode,
      sourceType: isLekhapadhi ? "lekhapadhi" : "public",
      groupId: isLekhapadhi ? (profile.groupId || "") : "",
      groupName: isLekhapadhi ? (profile.groupName || "") : "",
      submittedByEmail: isLekhapadhi ? profile.email : "",
      submittedByLabel: submitterContact,
      submittedAt: new Date().toLocaleString(),
      submittedAtMs: Date.now(),
      status: "pending",
      payload: cleanPayload
    };

    try {
      await db.collection("pending_submissions").doc(subId).set(submissionDoc);
      alert(`✓ तपाईंको निवेदन सफलतापूर्वक कार्यालयमा पठाइयो!\n\nटोकन नं.: ${subId}\n(यो नं. सुरक्षित राख्नुहोला।)`);
      exitPublicSubmitMode();
      document.getElementById("wizardModal")?.classList.remove("open");
      document.body.classList.remove("modal-open");
    } catch (err) {
      alert("पठाउन असफल भयो: " + err.message);
    }
  }

  // २. कार्यालय कर्मचारीको लागि Inbox सुन्ने र देखाउने
  function watchOfficeInbox() {
    if (unsubscribeInbox) { unsubscribeInbox(); unsubscribeInbox = null; }
    const db = CloudSync?.getFirestore ? CloudSync.getFirestore() : null;
    const profile = CloudSync?.getUserProfile ? CloudSync.getUserProfile() : null;
    const btn = document.getElementById("btnOfficeInbox");
    if (!db || !profile || profile.role === "group_viewer") {
      if (btn) btn.classList.add("hidden");
      return;
    }

    if (btn) btn.classList.remove("hidden");

    const query = (profile.role === "owner")
      ? db.collection("pending_submissions").where("status", "==", "pending")
      : db.collection("pending_submissions").where("officeCode", "==", profile.officeCode);

    unsubscribeInbox = query.onSnapshot(snap => {
      const list = [];
      snap.forEach(d => {
        const item = d.data();
        item.subId = d.id;
        if (item.status === "pending") list.push(item);
      });
      list.sort((a, b) => (b.submittedAtMs || 0) - (a.submittedAtMs || 0));
      pendingInboxList = list;

      const badge = document.getElementById("inboxPendingCount");
      if (badge) badge.textContent = toNep(list.length);
      if (document.getElementById("inboxSubmissionsModal")?.classList.contains("open")) {
        renderInboxModalList();
      }
    }, err => console.warn("Inbox listener:", err));
  }

  function openInboxModal() {
    let modal = document.getElementById("inboxSubmissionsModal");
    if (!modal) {
      modal = document.createElement("div");
      modal.className = "modal-backdrop";
      modal.id = "inboxSubmissionsModal";
      modal.innerHTML = `
        <div class="modal-box" style="max-width:940px; width:96%; max-height:90vh; overflow-y:auto;">
          <div class="section-title">
            <span>📥 कार्यालय बाहिरबाट प्राप्त निवेदन</span>
            <button type="button" class="btn btn-sm btn-outline" onclick="document.getElementById('inboxSubmissionsModal').classList.remove('open')">✕</button>
          </div>
          <div id="inboxListContainer"></div>
        </div>
      `;
      document.body.appendChild(modal);
    }
    renderInboxModalList();
    modal.classList.add("open");
  }

  function renderInboxModalList() {
    const cont = document.getElementById("inboxListContainer");
    if (!cont) return;
    if (pendingInboxList.length === 0) {
      cont.innerHTML = `<p style="color:var(--muted); padding:16px 0; text-align:center;">हाल बाहिरबाट आएको कुनै पेन्डिङ निवेदन छैन।</p>`;
      return;
    }
    cont.innerHTML = `
      <div class="table-wrap">
        <table>
          <thead>
            <tr>
              <th>टोकन नं.</th>
              <th>स्रोत / ग्रुप</th>
              <th>निवेदक</th>
              <th>जग्गा (गा.वि.स./कित्ता)</th>
              <th>पठाएको समय</th>
              <th>कार्य</th>
            </tr>
          </thead>
          <tbody>
            ${pendingInboxList.map((sub, i) => {
              const p = sub.payload || {};
              const apps = (p.applicants || []).map(a => a.name).join(", ") || "-";
              const lands = (p.lands || []).map(l => `${l.sabik || ""}-${l.ward || ""} कि.${l.kitta || ""}`).join(", ") || "-";
              const srcBadge = sub.sourceType === "lekhapadhi"
                ? `<span class="status-pill st-sarjamin-aayeko">लेखापढी: ${esc(sub.groupName || sub.submittedByLabel)}</span>`
                : `<span class="status-pill st-suchana">बाहिर (${esc(sub.submittedByLabel || "-")})</span>`;
              return `
                <tr>
                  <td><strong>${esc(sub.subId)}</strong><br><span style="font-size:11px; color:var(--muted);">🏢 ${esc(sub.officeCode)}</span></td>
                  <td>${srcBadge}</td>
                  <td>${esc(apps)}</td>
                  <td>${esc(lands)}</td>
                  <td>${esc(sub.submittedAt || "-")}</td>
                  <td style="white-space:nowrap;">
                    <button type="button" class="btn btn-primary btn-sm" onclick="PublicInbox.openSubmissionForApproval(${i})">✏️ खोली दर्ता गर्ने</button>
                    <button type="button" class="btn btn-danger btn-sm" onclick="PublicInbox.rejectSubmission(${i})">✕ अस्वीकृत</button>
                  </td>
                </tr>
              `;
            }).join("")}
          </tbody>
        </table>
      </div>
    `;
  }

  function openSubmissionForApproval(idx) {
    const sub = pendingInboxList[idx];
    if (!sub || !sub.payload) return;

    exitPublicSubmitMode();
    record = JSON.parse(JSON.stringify(sub.payload));
    record.recordId = "REC-" + Date.now();
    record._loadedServerMs = 0;
    record._pendingSubId = sub.subId;
    record.officeCode = sub.officeCode;
    if (sub.groupId) record.groupId = sub.groupId;
    if (sub.groupName) record.groupName = sub.groupName;
    if (sub.submittedByEmail) record.submittedByEmail = sub.submittedByEmail;

    visitedSteps = new Set([1,2,3,4,5,6,7]);
    resetFormFromRecord();
    document.getElementById("inboxSubmissionsModal")?.classList.remove("open");
    openWizardModal();
    goToStep(1);
    showToast("निवेदन लोड भयो — कृपया सुरु दर्ता नं. र मिति भरी सेभ गर्नुहोस्!");
  }

  async function markSubmissionApprovedIfNeeded(savedRec) {
    if (!savedRec || !savedRec._pendingSubId) return;
    const subId = savedRec._pendingSubId;
    const db = CloudSync?.getFirestore ? CloudSync.getFirestore() : null;
    if (!db) return;
    try {
      await db.collection("pending_submissions").doc(subId).update({
        status: "approved",
        approvedUniqueId: savedRec.uniqueId || "",
        approvedRecordId: savedRec.recordId,
        approvedBy: CloudSync.getCurrentUser()?.email || "",
        approvedAt: new Date().toLocaleString()
      });
      delete savedRec._pendingSubId;
      delete record._pendingSubId;
    } catch (e) {
      console.warn("Pending mark approved warning:", e);
    }
  }

  async function rejectSubmission(idx) {
    const sub = pendingInboxList[idx];
    if (!sub) return;
    if (!confirm(`के तपाईं निवेदन "${sub.subId}" अस्वीकृत गरी हटाउन चाहनुहुन्छ?`)) return;
    const db = CloudSync?.getFirestore ? CloudSync.getFirestore() : null;
    if (!db) return;
    await db.collection("pending_submissions").doc(sub.subId).update({
      status: "rejected",
      rejectedBy: CloudSync.getCurrentUser()?.email || "",
      rejectedAt: new Date().toLocaleString()
    });
    if (typeof showToast === "function") showToast("निवेदन अस्वीकृत गरियो।");
  }

  global.PublicInbox = {
    isPublicMode: () => isPublicSubmitMode,
    startPublicOrLekhapadhiSubmission,
    exitPublicSubmitMode,
    renderPublicStepTabsOverride,
    submitPublicApplication,
    watchOfficeInbox,
    stopInboxWatch: () => { if (unsubscribeInbox) { unsubscribeInbox(); unsubscribeInbox = null; } },
    openInboxModal,
    openSubmissionForApproval,
    rejectSubmission,
    markSubmissionApprovedIfNeeded
  };
})(window);
let editingHakIdx = -1;

    function syncHakToFarakPreview() {
      const hLocal = document.getElementById("sifHakLocal").value.trim();
      const hWard = document.getElementById("sifHakWard").value.trim();
      const fCh = document.getElementById("sifFarakChNo").value.trim();
      const fDt = document.getElementById("sifFarakDate").value.trim();
      const fDet = document.getElementById("sifFarakDetails").value.trim();
      if (!fCh && !fDt && !fDet) {
        document.getElementById("sifFarakLocal").value = hLocal;
        document.getElementById("sifFarakWard").value = hWard;
      }
    }

    function addOrUpdateHakSifaris(silent = false) {
      if (!record.sifaris.hakList) record.sifaris.hakList = [];
      const item = {
        local: document.getElementById("sifHakLocal").value.trim(),
        ward: document.getElementById("sifHakWard").value.trim(),
        chNo: document.getElementById("sifHakChNo").value.trim(),
        date: document.getElementById("sifHakDate").value.trim()
      };
      if (!item.local && !item.chNo && !item.date) {
        if (!silent) showToast("कृपया हकभोग सिफारिसको विवरण भर्नुहोस्।");
        return false;
      }
      if (editingHakIdx >= 0) {
        record.sifaris.hakList[editingHakIdx] = item;
        editingHakIdx = -1;
        document.getElementById("btnSaveHak").textContent = "+ हकभोगको सिफारिस थप्नुहोस्";
        document.getElementById("btnCancelHakEdit").classList.add("hidden");
        if (!silent) showToast("हकभोग सिफारिस अपडेट भयो।");
      } else {
        record.sifaris.hakList.push(item);
        if (!silent) showToast("हकभोग सिफारिस थपियो।");
      }

      record.sifaris.hak = record.sifaris.hakList[0] || { local: "", ward: "", chNo: "", date: "" };

      // स्थानीय तह र वडा नं. पुरानै रहने (इडिट गर्न मिल्ने), च.नं. र मिति मात्र खाली गर्ने
      document.getElementById("sifHakChNo").value = "";
      document.getElementById("sifHakDate").value = "";
      if (!silent) document.getElementById("sifHakChNo").focus();
      syncHakToFarakPreview();
      renderHakSifarisList();
      return true;
    }

    function editHakSifaris(idx) {
      const h = record.sifaris.hakList[idx];
      if (!h) return;
      editingHakIdx = idx;
      document.getElementById("sifHakLocal").value = h.local || "";
      document.getElementById("sifHakWard").value = h.ward || "";
      document.getElementById("sifHakChNo").value = h.chNo || "";
      document.getElementById("sifHakDate").value = h.date || "";
      document.getElementById("btnSaveHak").textContent = "💾 अपडेट गर्नुहोस्";
      document.getElementById("btnCancelHakEdit").classList.remove("hidden");
    }

    function cancelHakEdit() {
      editingHakIdx = -1;
      document.getElementById("sifHakChNo").value = "";
      document.getElementById("sifHakDate").value = "";
      document.getElementById("btnSaveHak").textContent = "+ हकभोगको सिफारिस थप्नुहोस्";
      document.getElementById("btnCancelHakEdit").classList.add("hidden");
    }

    function deleteHakSifaris(idx) {
      if (editingHakIdx === idx) cancelHakEdit();
      record.sifaris.hakList.splice(idx, 1);
      record.sifaris.hak = record.sifaris.hakList[0] || { local: "", ward: "", chNo: "", date: "" };
      renderHakSifarisList();
    }

    function renderHakSifarisList() {
      const list = record.sifaris?.hakList || [];
      const cont = document.getElementById("hakSifarisListContainer");
      if (!cont) return;
      if (list.length === 0) { cont.innerHTML = ""; return; }
      cont.innerHTML = `
        <div class="table-wrap">
          <table>
            <thead><tr><th>क्र.सं.</th><th>स्थानीय तह / वडा</th><th>च.नं. / मिति</th><th>कार्य</th></tr></thead>
            <tbody>
              ${list.map((h, i) => `
                <tr>
                  <td>${toNepaliDigits(i + 1)}</td>
                  <td>${escapeHtml(h.local || "-")} वडा नं. ${escapeHtml(h.ward || "-")}</td>
                  <td>च.नं. ${escapeHtml(h.chNo || "-")}, मिति ${escapeHtml(h.date || "-")}</td>
                  <td style="white-space:nowrap;">
                    <button type="button" class="btn btn-outline btn-sm" onclick="editHakSifaris(${i})">✏️</button>
                    <button type="button" class="btn btn-danger btn-sm" onclick="deleteHakSifaris(${i})">🗑️</button>
                  </td>
                </tr>
              `).join("")}
            </tbody>
          </table>
        </div>
      `;
    }
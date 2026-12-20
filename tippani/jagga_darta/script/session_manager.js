// File: jagga_darta/script/session_manager.js
(function (global) {
  const SESSION_ID_KEY = "bhumi_device_session_id_v1";
  let unsubscribeSession = null;
  let isRegistering = false;

  function getOrCreateSessionId() {
    let sid = localStorage.getItem(SESSION_ID_KEY);
    if (!sid) {
      sid = "SES-" + Date.now() + "-" + Math.random().toString(36).slice(2, 8);
      localStorage.setItem(SESSION_ID_KEY, sid);
    }
    return sid;
  }

  function detectDeviceInfo() {
    const ua = navigator.userAgent || "";
    const isMobile = /Mobi|Android|iPhone|iPad|iPod/i.test(ua);
    let browser = "Browser";
    if (ua.includes("Edg")) browser = "Edge";
    else if (ua.includes("Chrome")) browser = "Chrome";
    else if (ua.includes("Firefox")) browser = "Firefox";
    else if (ua.includes("Safari")) browser = "Safari";

    let os = isMobile ? "Mobile" : "Desktop";
    if (ua.includes("Windows")) os = "Windows";
    else if (ua.includes("Android")) os = "Android";
    else if (ua.includes("iPhone") || ua.includes("iPad")) os = "iOS";
    else if (ua.includes("Mac")) os = "Mac";

    return {
      deviceType: isMobile ? "mobile" : "desktop",
      label: `${isMobile ? "📱" : "💻"} ${os} (${browser})`
    };
  }

  function stopListener() {
    if (unsubscribeSession) {
      unsubscribeSession();
      unsubscribeSession = null;
    }
  }

  async function registerAndWatchSession(user, profile, onForceLogout) {
    stopListener();
    const db = CloudSync?.getFirestore ? CloudSync.getFirestore() : null;
    if (!db || !user || !profile) return;

    const email = (user.email || "").trim().toLowerCase();
    const sessionId = getOrCreateSessionId();
    const dev = detectDeviceInfo();
    const nowMs = Date.now();
    const nowStr = new Date().toLocaleString();
    const ref = db.collection("user_sessions").doc(email);

    isRegistering = true;
    try {
      const snap = await ref.get();
      const data = snap.exists ? (snap.data() || {}) : {};
      const myEntry = {
        sessionId,
        deviceType: dev.deviceType,
        label: dev.label,
        loginAt: nowStr,
        loginAtMs: nowMs
      };

      if (profile.role === "group_viewer") {
        // लेखापढी: अधिकतम २ वटा डिभाइस मात्र (FIFO)
        let list = Array.isArray(data.groupDevices) ? data.groupDevices : [];
        list = list.filter(x => x && x.sessionId !== sessionId);
        list.push(myEntry);
        if (list.length > 2) list = list.slice(-2);
        await ref.set({ role: profile.role, groupDevices: list, updatedAtMs: nowMs }, { merge: true });
      } else {
        // कर्मचारी / Admin / Owner: १ Desktop + १ Mobile
        const slots = (data.staffSlots && typeof data.staffSlots === "object") ? { ...data.staffSlots } : {};
        slots[dev.deviceType] = myEntry;
        await ref.set({ role: profile.role, staffSlots: slots, updatedAtMs: nowMs }, { merge: true });
      }
    } catch (e) {
      console.warn("Session register warning:", e);
    } finally {
      isRegistering = false;
    }

    // रियल-टाइममा अरू डिभाइसमा लगइन भयो कि जाँच गर्ने
    unsubscribeSession = ref.onSnapshot(async (snap) => {
      if (isRegistering || !snap.exists) return;
      const d = snap.data() || {};
      let stillValid = false;

      if (profile.role === "group_viewer") {
        const list = Array.isArray(d.groupDevices) ? d.groupDevices : [];
        stillValid = list.some(x => x && x.sessionId === sessionId);
      } else {
        const slots = d.staffSlots || {};
        const mySlot = slots[dev.deviceType];
        stillValid = !!(mySlot && mySlot.sessionId === sessionId);
      }

      renderActiveSessionsUI(d, profile);

      if (!stillValid) {
        stopListener();
        alert("⚠️ तपाईंको आईडी अर्को डिभाइसमा लगइन भएकाले (वा अर्को डिभाइसबाट हटाइएकाले) यहाँबाट स्वतः लगआउट गरियो।");
        if (typeof onForceLogout === "function") await onForceLogout();
      }
    }, () => {});
  }

  async function removeCurrentSessionOnLogout(user, profile) {
    stopListener();
    const db = CloudSync?.getFirestore ? CloudSync.getFirestore() : null;
    if (!db || !user) return;
    const email = (user.email || "").trim().toLowerCase();
    const sessionId = getOrCreateSessionId();
    const dev = detectDeviceInfo();
    const ref = db.collection("user_sessions").doc(email);
    try {
      const snap = await ref.get();
      if (!snap.exists) return;
      const d = snap.data() || {};
      if (profile?.role === "group_viewer") {
        const list = (d.groupDevices || []).filter(x => x && x.sessionId !== sessionId);
        await ref.set({ groupDevices: list, updatedAtMs: Date.now() }, { merge: true });
      } else {
        const slots = { ...(d.staffSlots || {}) };
        if (slots[dev.deviceType]?.sessionId === sessionId) {
          delete slots[dev.deviceType];
          await ref.set({ staffSlots: slots, updatedAtMs: Date.now() }, { merge: true });
        }
      }
    } catch {}
  }

  async function kickSession(targetKey) {
    const db = CloudSync?.getFirestore ? CloudSync.getFirestore() : null;
    const user = CloudSync?.getCurrentUser ? CloudSync.getCurrentUser() : null;
    const profile = CloudSync?.getUserProfile ? CloudSync.getUserProfile() : null;
    if (!db || !user || !profile) return;

    const email = user.email.trim().toLowerCase();
    const ref = db.collection("user_sessions").doc(email);
    const snap = await ref.get();
    if (!snap.exists) return;
    const d = snap.data() || {};

    if (profile.role === "group_viewer") {
      const list = (d.groupDevices || []).filter(x => x && x.sessionId !== targetKey);
      await ref.set({ groupDevices: list, updatedAtMs: Date.now() }, { merge: true });
    } else {
      const slots = { ...(d.staffSlots || {}) };
      delete slots[targetKey];
      await ref.set({ staffSlots: slots, updatedAtMs: Date.now() }, { merge: true });
    }
  }

  function renderActiveSessionsUI(data, profile) {
    const box = document.getElementById("activeSessionsListBox");
    if (!box) return;
    const mySid = getOrCreateSessionId();
    const esc = s => String(s || "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

    let items = [];
    if (profile?.role === "group_viewer") {
      items = (data.groupDevices || []).map(x => ({ key: x.sessionId, ...x }));
    } else {
      const slots = data.staffSlots || {};
      if (slots.desktop) items.push({ key: "desktop", ...slots.desktop });
      if (slots.mobile) items.push({ key: "mobile", ...slots.mobile });
    }

    if (items.length === 0) {
      box.innerHTML = `<div style="font-size:12px; color:#64748b;">सक्रिय डिभाइस जानकारी छैन।</div>`;
      return;
    }

    box.innerHTML = items.map(it => {
      const isMe = it.sessionId === mySid;
      return `
        <div style="display:flex; justify-content:space-between; align-items:center; gap:8px; padding:6px 8px; background:#fff; border:1px solid #cbd5e1; border-radius:5px; margin-top:5px; font-size:12px;">
          <div>
            <strong>${esc(it.label)}</strong> ${isMe ? `<span style="color:#15803d; font-weight:700;">(यो डिभाइस)</span>` : ""}
            <div style="color:#64748b; font-size:11px;">समय: ${esc(it.loginAt)}</div>
          </div>
          ${!isMe ? `<button type="button" class="btn btn-danger btn-sm" onclick="SessionManager.kickSession('${esc(it.key)}')">लगआउट</button>` : ""}
        </div>
      `;
    }).join("");
  }

  async function refreshActiveSessionsUI() {
    const db = CloudSync?.getFirestore ? CloudSync.getFirestore() : null;
    const user = CloudSync?.getCurrentUser ? CloudSync.getCurrentUser() : null;
    const profile = CloudSync?.getUserProfile ? CloudSync.getUserProfile() : null;
    if (!db || !user || !profile) return;
    try {
      const snap = await db.collection("user_sessions").doc(user.email.trim().toLowerCase()).get();
      if (snap.exists) renderActiveSessionsUI(snap.data(), profile);
    } catch {}
  }

  global.SessionManager = {
    registerAndWatchSession,
    removeCurrentSessionOnLogout,
    stopListener,
    kickSession,
    refreshActiveSessionsUI
  };
})(window);
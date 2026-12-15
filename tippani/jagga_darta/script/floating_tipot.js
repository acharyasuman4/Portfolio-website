// File: jagga_darta/script/floating_tipot.js
(function (global) {
  const POS_KEY = "bhumi_tipot_btn_pos";

  function injectCursorFixCSS() {
    if (document.getElementById("floating-tipot-fix-css")) return;
    const st = document.createElement("style");
    st.id = "floating-tipot-fix-css";
    st.textContent = `
      .floating-tipot-btn { cursor: pointer !important; }
      .tipot-drag-grip {
        cursor: grab;
        padding-right: 4px;
        opacity: 0.85;
        font-size: 14px;
      }
      .tipot-drag-grip:active { cursor: grabbing; }
    `;
    document.head.appendChild(st);
  }

  function updateFloatingTipotButton() {
    const btn = document.getElementById("floatingTipotBtn");
    const badge = document.getElementById("floatingTipotPendingBadge");
    if (!btn) return;

    const activeRec = (typeof record !== "undefined" && record && record.uniqueId) ? record : null;
    if (!activeRec) {
      btn.classList.add("hidden");
      return;
    }

    btn.classList.remove("hidden");
    const pendingCount = (activeRec.missingDocs || []).filter(d => !d.received).length;
    if (badge) {
      badge.textContent = (typeof toNepaliDigits === "function") ? toNepaliDigits(pendingCount) : String(pendingCount);
      badge.classList.toggle("hidden", pendingCount === 0);
    }
  }

  function openActiveTipotModal() {
    const activeId = (typeof record !== "undefined" && record && record.uniqueId && record.recordId)
      ? record.recordId
      : localStorage.getItem("bhumi_active_record_id");

    if (!activeId) {
      if (typeof showToast === "function") showToast("कृपया पहिले कुनै फाइल छान्नुहोस्।");
      return;
    }
    if (typeof openFileTipotModal === "function") {
      openFileTipotModal(activeId);
    }
  }

  function initDraggableTipotButton() {
    const btn = document.getElementById("floatingTipotBtn");
    if (!btn || btn.dataset.tipotInit === "1") return;
    btn.dataset.tipotInit = "1";

    injectCursorFixCSS();

    // सार्नको लागि अगाडी सानो '⠿' ग्रिप थप्ने (यदि पहिले छैन भने)
    if (!btn.querySelector(".tipot-drag-grip")) {
      const grip = document.createElement("span");
      grip.className = "tipot-drag-grip";
      grip.title = "सार्नको लागि यहाँ समातेर तान्नुहोस्";
      grip.textContent = "⠿";
      btn.insertBefore(grip, btn.firstChild);
    }

    // पहिले सारिएको पोजिसन रिस्टोर गर्ने
    try {
      const pos = JSON.parse(localStorage.getItem(POS_KEY) || "null");
      if (pos && typeof pos.left === "number" && typeof pos.top === "number") {
        btn.style.left = Math.min(Math.max(8, pos.left), window.innerWidth - 130) + "px";
        btn.style.top = Math.min(Math.max(8, pos.top), window.innerHeight - 50) + "px";
        btn.style.right = "auto";
        btn.style.bottom = "auto";
      }
    } catch {}

    let isPointerDown = false;
    let hasMoved = false;
    let suppressClick = false;
    let startX = 0, startY = 0, origLeft = 0, origTop = 0;

    function onStart(clientX, clientY) {
      isPointerDown = true;
      hasMoved = false;
      const rect = btn.getBoundingClientRect();
      startX = clientX;
      startY = clientY;
      origLeft = rect.left;
      origTop = rect.top;
    }

    function onMove(clientX, clientY) {
      if (!isPointerDown) return;
      const dx = clientX - startX;
      const dy = clientY - startY;

      // १०px भन्दा बढी सार्दा मात्र ड्र्याग मान्ने (सामान्य क्लिक नरोकिने)
      if (!hasMoved && Math.hypot(dx, dy) > 10) {
        hasMoved = true;
        document.body.classList.add("is-dragging-tipot");
      }
      if (!hasMoved) return;

      const maxLeft = window.innerWidth - btn.offsetWidth - 6;
      const maxTop = window.innerHeight - btn.offsetHeight - 6;
      const newLeft = Math.min(Math.max(6, origLeft + dx), maxLeft);
      const newTop = Math.min(Math.max(6, origTop + dy), maxTop);

      btn.style.left = newLeft + "px";
      btn.style.top = newTop + "px";
      btn.style.right = "auto";
      btn.style.bottom = "auto";
    }

    function onEnd() {
      if (!isPointerDown) return;
      isPointerDown = false;
      document.body.classList.remove("is-dragging-tipot");

      if (hasMoved) {
        suppressClick = true;
        const rect = btn.getBoundingClientRect();
        localStorage.setItem(POS_KEY, JSON.stringify({ left: rect.left, top: rect.top }));
        setTimeout(() => { suppressClick = false; }, 120);
      }
    }

    // सामान्य क्लिक इभेन्ट (१००% चल्ने)
    btn.addEventListener("click", function (e) {
      if (suppressClick) {
        e.preventDefault();
        return;
      }
      openActiveTipotModal();
    });

    btn.addEventListener("mousedown", function (e) {
      if (e.button !== 0) return;
      onStart(e.clientX, e.clientY);
    });
    window.addEventListener("mousemove", function (e) { onMove(e.clientX, e.clientY); });
    window.addEventListener("mouseup", onEnd);

    btn.addEventListener("touchstart", function (e) {
      if (e.touches[0]) onStart(e.touches[0].clientX, e.touches[0].clientY);
    }, { passive: true });
    window.addEventListener("touchmove", function (e) {
      if (e.touches[0]) onMove(e.touches[0].clientX, e.touches[0].clientY);
    }, { passive: true });
    window.addEventListener("touchend", onEnd);
  }

  global.updateFloatingTipotButton = updateFloatingTipotButton;
  global.initDraggableTipotButton = initDraggableTipotButton;

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", initDraggableTipotButton);
  } else {
    initDraggableTipotButton();
  }
})(window);
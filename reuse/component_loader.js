// File: reuse/component_loader.js
(function (global) {
  const htmlCache = {};
  const registeredScripts = new Set();
  global.ReuseComponents = global.ReuseComponents || {};

  async function mount(componentKey, url, containerEl, store) {
    if (!containerEl) return;
    let rawHtml = htmlCache[url];
    if (!rawHtml) {
      const res = await fetch(url);
      if (!res.ok) throw new Error(`मोड्युल लोड भएन: ${url}`);
      rawHtml = await res.text();
      htmlCache[url] = rawHtml;
    }

    const temp = document.createElement('div');
    temp.innerHTML = rawHtml;

    const scripts = Array.from(temp.querySelectorAll('script'));
    scripts.forEach(s => s.remove());

    containerEl.innerHTML = temp.innerHTML;

    if (!registeredScripts.has(componentKey)) {
      scripts.forEach(s => {
        const fn = new Function(s.textContent);
        fn();
      });
      registeredScripts.add(componentKey);
    }

    const comp = global.ReuseComponents[componentKey];
    if (comp && typeof comp.mount === 'function') {
      comp.mount(containerEl, store);
    }
  }

  // Index मा टिप्पणी ट्याब पछाडि BS + नेपाल संवत् देखाउने हेल्पर
  function renderTodayDateBanner(targetId) {
    const el = document.getElementById(targetId);
    if (!el || !global.NepaliDateTool) return;
    const bs = global.NepaliDateTool.getTodayBS();
    if (!bs) { el.textContent = "मिति उपलब्ध छैन"; return; }
    const ns = global.NepaliDateTool.getNepalSambatFromBS(bs.formatted);
    const nsTxt = ns ? ` (${ns.formatted.replace('ने.सं.', 'नेपाल संवत्')})` : "";
    el.innerHTML = `आजको मितिः <b>${bs.formatted} ${bs.weekday}</b><span style="color:#fde68a;">${nsTxt}</span>`;
  }

  global.ComponentLoader = { mount, renderTodayDateBanner };
})(window);
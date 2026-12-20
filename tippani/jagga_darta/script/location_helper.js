// File: jagga_darta/script/location_helper.js
(function (global) {
  const NEP_DIGITS = ['०', '१', '२', '३', '४', '५', '६', '७', '८', '९'];
  const SQM_PER_ROPANI = 508.73704;
  const DAM_PER_ROPANI = 256; // 16 * 4 * 4

  let _cachedJsonData = null;
  let _loadPromise = null;

  function toNep(str) { return String(str ?? "").replace(/[0-9]/g, d => NEP_DIGITS[Number(d)]); }
  function toEng(str) { return String(str ?? "").replace(/[०-९]/g, d => NEP_DIGITS.indexOf(d)); }

  // नेपाली हिज्जे सामान्यीकरण (कुन्चोक == कुञ्चोक == कून्चोक, बाह्रविसे == वाह्रबिसे == बाह्रबीसे)
function normalizeNepali(str) {
    return toEng(String(str || ""))
      .trim()
      .toLowerCase()
      .replace(/\u200d|\u200c/g, "")
      .replace(/व/g, "ब")
      .replace(/[शष]/g, "स")
      .replace(/ई/g, "इ")
      .replace(/ऊ/g, "उ")
      .replace(/ी/g, "ि")
      .replace(/ू/g, "ु")
      .replace(/ँ/g, "")
      .replace(/[ङञणम]्/g, "न्")
      .replace(/ं/g, "न्")
      .replace(/[\s\-.,।()]/g, "");
  }

  // मात्रा/ह्रस्व-दीर्घ गल्ती भए पनि (जस्तै: बाह्रिविसे == बाह्रविसे, ईर्खु == इर्खु) मिलाउने
  function toConsonantSkeleton(str) {
    return normalizeNepali(str)
      .replace(/[ािुृेैोौ्]/g, "");
  }

  function editDistance(a, b) {
    const m = a.length, n = b.length;
    if (Math.abs(m - n) > 2) return 99;
    const dp = Array.from({ length: m + 1 }, () => Array(n + 1).fill(0));
    for (let i = 0; i <= m; i++) dp[i][0] = i;
    for (let j = 0; j <= n; j++) dp[0][j] = j;
    for (let i = 1; i <= m; i++) {
      for (let j = 1; j <= n; j++) {
        const cost = a[i - 1] === b[j - 1] ? 0 : 1;
        dp[i][j] = Math.min(dp[i - 1][j] + 1, dp[i][j - 1] + 1, dp[i - 1][j - 1] + cost);
      }
    }
    return dp[m][n];
  }

  async function loadLocationData() {
    if (_cachedJsonData) return _cachedJsonData;
    if (_loadPromise) return _loadPromise;

    const paths = [
      "/registration/land_valuation_final.json",
      "../../registration/land_valuation_final.json",
      "../registration/land_valuation_final.json",
      "registration/land_valuation_final.json"
    ];

    _loadPromise = (async () => {
      for (const p of paths) {
        try {
          const res = await fetch(p);
          if (res.ok) {
            const data = await res.json();
            if (data && Array.isArray(data.districts)) {
              _cachedJsonData = data;
              return data;
            }
          }
        } catch {}
      }
      return null;
    })();

    return _loadPromise;
  }

  function findDistrictObj(data, districtName) {
    if (!data || !Array.isArray(data.districts)) return null;
    if (!districtName) return data.districts[0] || null;
    const target = normalizeNepali(districtName);
    return data.districts.find(d => normalizeNepali(d.name) === target) || data.districts[0] || null;
  }

  function wardMatchesOldW(oldWStr, wardNum) {
    if (!wardNum) return true;
    const eng = toEng(oldWStr || "").trim();
    if (!eng) return false;
    const tokens = eng.split(",").map(s => s.trim()).filter(Boolean);
    for (const tok of tokens) {
      if (tok.includes("-")) {
        const [s, e] = tok.split("-").map(x => parseInt(x.trim(), 10));
        if (!isNaN(s) && !isNaN(e) && wardNum >= s && wardNum <= e) return true;
      } else {
        const n = parseInt(tok, 10);
        if (!isNaN(n) && n === wardNum) return true;
      }
    }
    return false;
  }

function findBySabik(sabikName, wardStr, districtName) {
    if (!_cachedJsonData || !sabikName) return [];
    const dist = findDistrictObj(_cachedJsonData, districtName);
    if (!dist) return [];

    const targetVdc = normalizeNepali(sabikName);
    const targetSkel = toConsonantSkeleton(sabikName);
    const wardNum = parseInt(toEng(wardStr || "").replace(/[^0-9]/g, ""), 10);
    const matches = [];

    (dist.locals || []).forEach(loc => {
      (loc.mapping || []).forEach(m => {
        (m.links || []).forEach(lnk => {
          const vNorm = normalizeNepali(lnk.vdc);
          const vSkel = toConsonantSkeleton(lnk.vdc);
          if ((vNorm === targetVdc || (targetSkel && vSkel === targetSkel)) && wardMatchesOldW(lnk.oldW, isNaN(wardNum) ? null : wardNum)) {
            if (!matches.some(x => x.local === loc.name && x.ward === toNep(m.wardNo))) {
              matches.push({ local: loc.name, ward: toNep(m.wardNo), matchedVdc: lnk.vdc, source: "sabik" });
            }
          }
        });
      });
    });

    if (matches.length === 0 && targetSkel.length >= 2) {
      (dist.locals || []).forEach(loc => {
        (loc.mapping || []).forEach(m => {
          (m.links || []).forEach(lnk => {
            const vSkel = toConsonantSkeleton(lnk.vdc);
            if ((vSkel.includes(targetSkel) || targetSkel.includes(vSkel)) && wardMatchesOldW(lnk.oldW, isNaN(wardNum) ? null : wardNum)) {
              if (!matches.some(x => x.local === loc.name && x.ward === toNep(m.wardNo))) {
                matches.push({ local: loc.name, ward: toNep(m.wardNo), matchedVdc: lnk.vdc, source: "sabik_fuzzy" });
              }
            }
          });
        });
      });
    }

    return matches;
  }


  // हालको स्थानीय तह नाम मिलान
  function findByCurrentLocal(localText, wardStr, districtName) {
    if (!_cachedJsonData || !localText) return [];
    const dist = findDistrictObj(_cachedJsonData, districtName);
    if (!dist) return [];

    const cleaned = normalizeNepali(
      localText.replace(/नगरपालिका|न\.पा\.|गाउँपालिका|गा\.पा\.|महानगरपालिका|उपमहानगरपालिका|हाल/g, "")
    );
    const wardNum = parseInt(toEng(wardStr || "").replace(/[^0-9]/g, ""), 10);
    const wardNep = !isNaN(wardNum) ? toNep(wardNum) : "";
    const matches = [];

    (dist.locals || []).forEach(loc => {
      const locCore = normalizeNepali(loc.name.replace(/नगरपालिका|गाउँपालिका/g, ""));
      if (locCore === cleaned || locCore.includes(cleaned) || cleaned.includes(locCore)) {
        matches.push({ local: loc.name, ward: wardNep, source: "current" });
      }
    });
    return matches;
  }

  // ठेगाना टेक्स्ट (जस्तै: "मेलम्ची-४", "साविक कुन्चोक-३", "मेलम्ची नगरपालिका ४") बाट स्मार्ट मिलान
  function resolveAddressToLocalWard(addressText, districtName) {
    const raw = String(addressText || "").trim();
    if (!raw || !_cachedJsonData) return [];

    // अन्त्य वा बीचको वडा नं. निकाल्ने
    const engRaw = toEng(raw);
    const wardMatch = engRaw.match(/(\d+)\s*$/);
    const wardStr = wardMatch ? wardMatch[1] : "";
    const placePart = raw
      .replace(/साविक|हाल|जिल्ला|वडा\s*नं\.?|वडा|[0-9०-९]+\s*$/g, " ")
      .replace(/[-,।]/g, " ")
      .trim();

    const hasCurrentKeyword = /(नगरपालिका|न\.पा\.|गाउँपालिका|गा\.पा\.|महानगर|उपमहानगर|हाल)/i.test(raw);
    const hasSabikKeyword = /साविक/i.test(raw);

    if (hasCurrentKeyword && !hasSabikKeyword) {
      const cur = findByCurrentLocal(placePart, wardStr, districtName);
      if (cur.length > 0) return cur;
    }

    // साविकलाई पहिलो प्राथमिकता
    const sabikRes = findBySabik(placePart, wardStr, districtName);
    if (sabikRes.length > 0) return sabikRes;

    // साविकमा नभेटिए हालको स्थानीय तह नामसँग मिलाउने
    return findByCurrentLocal(placePart, wardStr, districtName);
  }

  function getSabikVdcsForDistrict(districtName) {
    if (!_cachedJsonData) return [];
    const dist = findDistrictObj(_cachedJsonData, districtName);
    if (!dist) return [];
    const set = new Set();
    (dist.locals || []).forEach(loc => {
      (loc.mapping || []).forEach(m => {
        (m.links || []).forEach(lnk => {
          if (lnk.vdc) set.add(lnk.vdc.trim());
        });
      });
    });
    return Array.from(set).sort((a, b) => a.localeCompare(b, "ne"));
  }

  function filterSabikVdcs(query, districtName) {
    const all = getSabikVdcsForDistrict(districtName);
    const qNorm = normalizeNepali(query);
    const qSkel = toConsonantSkeleton(query);
    if (!qNorm && !qSkel) return all;

    const scored = [];
    all.forEach(v => {
      const vNorm = normalizeNepali(v);
      const vSkel = toConsonantSkeleton(v);
      let score = 0;

      if (vNorm.startsWith(qNorm)) score = 100;
      else if (qSkel && vSkel.startsWith(qSkel)) score = 90;
      else if (vNorm.includes(qNorm)) score = 70;
      else if (qSkel && vSkel.includes(qSkel)) score = 60;
      else if (qSkel.length >= 2) {
        const prefixSlice = vSkel.slice(0, Math.min(vSkel.length, qSkel.length + 1));
        if (editDistance(qSkel, prefixSlice) <= 1 || editDistance(qSkel, vSkel) <= 2) {
          score = 40;
        }
      }

      if (score > 0) scored.push({ v, score });
    });

    scored.sort((a, b) => b.score - a.score || a.v.localeCompare(b.v, "ne"));
    return scored.map(x => x.v);
  }


  // कुल क्षेत्रफल गणना (रोपनी र वर्ग मि. दुवै)
  function calculateTotalLandArea(lands) {
    let totalDam = 0;
    let hasRopani = false;
    let hasSqm = false;
    let totalSqm = 0;

    (lands || []).forEach(l => {
      if (l.areaUnit === "वर्ग मि.") {
        const sqm = parseFloat(toEng(l.sqm || "0")) || 0;
        if (sqm > 0) hasSqm = true;
        totalSqm += sqm;
        totalDam += (sqm / SQM_PER_ROPANI) * DAM_PER_ROPANI;
      } else {
        const r = parseFloat(toEng(l.ropani || "0")) || 0;
        const a = parseFloat(toEng(l.aana || "0")) || 0;
        const p = parseFloat(toEng(l.paisa || "0")) || 0;
        const d = parseFloat(toEng(l.dam || "0")) || 0;
        const dams = r * 256 + a * 16 + p * 4 + d;
        if (dams > 0) hasRopani = true;
        totalDam += dams;
        totalSqm += (dams / DAM_PER_ROPANI) * SQM_PER_ROPANI;
      }
    });

    const roundedDam = Math.round(totalDam);
    const ropani = Math.floor(roundedDam / 256);
    const remA = roundedDam % 256;
    const aana = Math.floor(remA / 16);
    const remP = remA % 16;
    const paisa = Math.floor(remP / 4);
    const dam = remP % 4;

    return {
      hasRopani,
      hasSqm,
      ropaniText: toNep(`${ropani}-${aana}-${paisa}-${dam}`),
      sqmText: toNep(totalSqm.toFixed(2))
    };
  }

  global.LocationHelper = {
    loadLocationData,
    normalizeNepali,
    findBySabik,
    findByCurrentLocal,
    resolveAddressToLocalWard,
    getSabikVdcsForDistrict,
    filterSabikVdcs,
    calculateTotalLandArea
  };
})(window);
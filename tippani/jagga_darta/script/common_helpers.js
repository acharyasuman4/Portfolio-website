// File: jagga_darta/script/common_helpers.js
(function (global) {
  const _NEP_DIGITS = ['०', '१', '२', '३', '४', '५', '६', '७', '८', '९'];

  function _toNepaliDigits(str) {
    return String(str || "").replace(/[0-9]/g, d => _NEP_DIGITS[Number(d)]);
  }

  function _joinWithRa(arr) {
    const clean = (arr || []).map(s => String(s || "").trim()).filter(Boolean);
    if (clean.length === 0) return "";
    if (clean.length === 1) return clean[0];
    return clean.slice(0, -1).join(", ") + " र " + clean[clean.length - 1];
  }

  function _getRelationWords(relType) {
    const r = String(relType || "");
    if (r.includes("छोरी") || r.includes("नातीनी") || r.includes("नातिनी")) return { grand: "नातिनी", parent: "छोरी" };
    if (r.includes("पत्नी") || r.includes("बुहारी") || r.includes("श्रीमती")) return { grand: "बुहारी", parent: "श्रीमती" };
    return { grand: "नाती", parent: "छोरा" };
  }


  // २. फरक परेकोमा सिफारिसको प्रत्येक चिठीलाई शर्त अनुसार वाक्य बनाउने
  function buildFarakSifarisPhrases(farakList) {
    const norm = s => String(s || "").trim().replace(/\s+/g, " ");
    const valid = (farakList || []).filter(f => norm(f.details) || norm(f.chNo) || norm(f.date) || norm(f.local));
    let prevLocal = null;
    let prevWard = null;

    return valid.map((f, idx) => {
      const details = norm(f.details) || ".......";
      const local = norm(f.local) || ".......";
      const ward = norm(f.ward) || "...";
      const chNo = norm(f.chNo) || "...";
      const date = norm(f.date) || ".......";

      let officePart = "";
      if (idx === 0) {
        officePart = `${local} को ${ward} नं. वडा कार्यालयको`;
      } else if (local === prevLocal && ward === prevWard) {
        officePart = `ऐ.ऐ. को`;
      } else if (local === prevLocal) {
        officePart = `ऐ. ${ward} नं. वडा कार्यालयको`;
      } else {
        officePart = `${local} को ${ward} नं. वडा कार्यालयको`;
      }

      prevLocal = local;
      prevWard = ward;

      return _toNepaliDigits(`${details} व्यहोराको ${officePart} च.नं. ${chNo} मिति ${date} को सिफारिस`);
    });
  }

  // ३. संलग्न कागजात + फरक परेको सिफारिसलाई सँगै गनेर "," र अन्तिममा "र" ले जोड्ने
  function getDocsAndFarakJoined(rec, customDocs, customFarakList) {
    const docsSource = Array.isArray(customDocs) ? customDocs : (rec?.documents || []);
    const docs = docsSource.filter(d => d.checked).map(d => d.name);

    const farakSource = Array.isArray(customFarakList) ? customFarakList : getFarakSifarisList(rec);
    const farakPhrases = buildFarakSifarisPhrases(farakSource);

    const allItems = [...docs, ...farakPhrases];
    return _toNepaliDigits(allItems.length ? _joinWithRa(allItems) : "");
  }

  // ४. पूर्ण nivedakPaxiBibaran बनाउने
  function buildNivedakPaxiBibaran(rec, customDocs, customFarakList) {
    const joined = getDocsAndFarakJoined(rec, customDocs, customFarakList);
    return `मा मिसिल संलग्न ${joined || "......."} समेतको आधारमा`;
  }

  // ५. निवेदक समूह वाक्यांश (ऐ.ऐ. बस्ने / ऐ. जिल्ला ... बस्ने सहित)
  function buildApplicantsGroupPhrase(apps) {
    const norm = s => String(s || "").trim().replace(/\s+/g, " ");
    const stripJilla = s => norm(s).replace(/\s*जिल्ला$/, "");

    const validApps = (apps && apps.length) ? apps : [{}];
    const groups = [];
    const groupMap = {};

    validApps.forEach(a => {
      const distKey = stripJilla(a.permDistrict || "");
      const addrKey = norm(a.address || "");
      const gfKey = norm(a.grandFatherName || "");
      const fKey = norm(a.fatherName || "");
      const relWords = _getRelationWords(a.relationChoice || a.relationType);
      const relKey = `${relWords.grand}|${relWords.parent}`;

      const fullKey = [distKey, addrKey, gfKey, fKey, relKey].join("||");
      if (!groupMap[fullKey]) {
        groupMap[fullKey] = { dist: distKey, addr: addrKey, gf: gfKey, f: fKey, relWords, names: [] };
        groups.push(groupMap[fullKey]);
      }
      groupMap[fullKey].names.push(norm(a.name) || ".......");
    });

    let prevDist = null, prevAddr = null;
    const groupStrings = groups.map((g, idx) => {
      let placeBasi = "";
      if (idx === 0) {
        const distPart = g.dist ? `${g.dist} जिल्ला` : "";
        const place = [distPart, g.addr].filter(Boolean).join(" ") || ".......";
        placeBasi = `${place} बस्ने`;
      } else if (g.dist === prevDist && g.addr === prevAddr) {
        placeBasi = "ऐ.ऐ. बस्ने";
      } else if (g.dist && g.dist === prevDist) {
        placeBasi = `ऐ. जिल्ला ${g.addr || "......."} बस्ने`;
      } else {
        const distPart = g.dist ? `${g.dist} जिल्ला` : "";
        const place = [distPart, g.addr].filter(Boolean).join(" ") || ".......";
        placeBasi = `${place} बस्ने`;
      }
      prevDist = g.dist;
      prevAddr = g.addr;
      return `${placeBasi} ${g.gf || "......."}को ${g.relWords.grand} ${g.f || "......."}को ${g.relWords.parent} ${_joinWithRa(g.names)}`;
    });

    return _toNepaliDigits(_joinWithRa(groupStrings) || ".......");
  }
  function buildLagatPhrase(rec) {
    const lag = rec?.lagat || {};
    const panchayat = (lag.panchayat || "").trim();
    const lagatNo = (lag.lagatNo || "").trim();
    const ownerName = (lag.ownerName || "").trim();
    const relation = (lag.relation || "").trim();
    const landName = (lag.landName || "").trim();

    const makeTail = () => {
      const pPart = panchayat ? `${panchayat}को ` : "";
      if (lagatNo && landName) return `${pPart}लगत नं. ${lagatNo} को ${landName}बाट`;
      if (lagatNo) return `${pPart}लगत नं. ${lagatNo} बाट`;
      if (landName) return `${pPart}${landName} लगतबाट`;
      return `${pPart}लगतबाट`;
    };

    // यदि खरिद गरि लिएको टिक लागेको वा खरिद विवरण भरिएको छ भने
    const hasPurchaseInfo = lag.isPurchased || lag.buyerName || lag.passOffice || lag.regNo || lag.passDate;
    if (lag.isPurchased && hasPurchaseInfo) {
      const parts = ["साविक"];
      if (ownerName) parts.push(`${ownerName}बाट`);
      if (lag.buyerRelation) {
        parts.push(lag.buyerRelation.trim() === "स्वयम्" ? "निवेदक स्वयम्" : `निवेदकका ${lag.buyerRelation.trim()}`);
      }
      if (lag.buyerName) parts.push(`${lag.buyerName.trim()}ले`);

      const office = (lag.passOffice || "").trim();
      const regNo = (lag.regNo || "").trim();
      const passDate = (lag.passDate || "").trim();
      if (office || regNo || passDate) {
        let passSeg = "";
        if (office) passSeg += `${office}को `;
        if (regNo) passSeg += `र.नं. ${regNo} `;
        if (passDate) passSeg += `मिति ${passDate} को`;
        else if (regNo || office) passSeg = passSeg.trim().replace(/को$/, "") + "को";
        parts.push(passSeg.trim());
      }

      if (lag.buyerName || regNo || passDate || office) {
        const docType = (lag.docType || "राजिनामा").trim();
        parts.push(`${docType}बाट खरिद गरिलिएको`);
      }

      parts.push(makeTail());
      return _toNepaliDigits(parts.join(" "));
    }

    // सामान्य लगत (खरिद नगरिएको)
    if (relation && ownerName && lag.ownerType !== "आफैँ") {
      return _toNepaliDigits(`निवेदकको ${relation} ${ownerName}को साविक ${makeTail()}`);
    }
    if (ownerName) {
      return _toNepaliDigits(`साविक ${ownerName}को ${makeTail()}`);
    }
    if (lagatNo && landName) {
      return _toNepaliDigits(`साविक ${panchayat ? panchayat + "को " : ""}लगत नं. ${lagatNo} को ${landName}बाट`);
    }
    if (lagatNo) {
      return _toNepaliDigits(`साविक ${panchayat ? panchayat + "को " : ""}लगत नं. ${lagatNo} बाट`);
    }
    return "साविक लगतबाट";
  }

  global.getFarakSifarisList = getFarakSifarisList;
  global.buildFarakSifarisPhrases = buildFarakSifarisPhrases;
  global.getDocsAndFarakJoined = getDocsAndFarakJoined;
  global.buildNivedakPaxiBibaran = buildNivedakPaxiBibaran;
  global.buildApplicantsGroupPhrase = buildApplicantsGroupPhrase;
  global.buildLagatPhrase = buildLagatPhrase;

  // हक छोड्ने (मञ्जुरीनामा) सारांश र वाक्य बनाउने
// हक छोड्ने (मञ्जुरीनामा) सारांश र वाक्य बनाउने
  function getHakChhodneSummary(rec) {
    const list = Array.isArray(rec?.hakChhodne) ? rec.hakChhodne : [];
    const norm = s => String(s || "").trim().replace(/\s+/g, " ");

    const allApps = rec?.applicants || [];
    const relinquishedAppSet = new Set();
    const allRelinquishedNames = [];

    const entries = [];
    list.forEach(item => {
      const appNames = (item.applicantNames || []).map(norm).filter(Boolean);
      appNames.forEach(n => relinquishedAppSet.add(n));

      const otherNames = String(item.otherNames || "")
        .split(/[,،]/)
        .map(norm)
        .filter(Boolean);

      const combinedNames = Array.from(new Set([...appNames, ...otherNames]));
      combinedNames.forEach(n => {
        if (!allRelinquishedNames.includes(n)) allRelinquishedNames.push(n);
      });

      if (combinedNames.length > 0) {
        entries.push({
          names: combinedNames,
          dartaNo: norm(item.dartaNo),
          date: norm(item.date)
        });
      }
    });

    if (entries.length === 0) {
      const allAppNames = _toNepaliDigits(_joinWithRa(allApps.map(a => a.name)));
      return {
        hasAny: false,
        phrase: "",
        consent2GhaText: "",
        allRelinquishedNamesText: "",
        hasApplicantRelinquished: false,
        remainingApplicants: allApps,
        remainingNamesText: allAppNames
      };
    }

    // १. एउटै द.नं. र मिति भए नामहरू जोड्ने
    const mergedByDartaDate = [];
    const ddMap = {};
    entries.forEach(e => {
      const ddKey = `${e.dartaNo}||${e.date}`;
      if (!ddMap[ddKey]) {
        ddMap[ddKey] = { names: [...e.names], dartaNo: e.dartaNo, date: e.date };
        mergedByDartaDate.push(ddMap[ddKey]);
      } else {
        e.names.forEach(n => {
          if (!ddMap[ddKey].names.includes(n)) ddMap[ddKey].names.push(n);
        });
      }
    });

    // २. एउटै नाम र मितिमा एकभन्दा बढी द.नं. भए द.नं. कमा ले जोड्ने
    const finalGrouped = [];
    const nameDateMap = {};
    mergedByDartaDate.forEach(g => {
      const ndKey = `${g.names.join("|")}||${g.date}`;
      if (!nameDateMap[ndKey]) {
        nameDateMap[ndKey] = { names: g.names, dartaNos: g.dartaNo ? [g.dartaNo] : [], date: g.date };
        finalGrouped.push(nameDateMap[ndKey]);
      } else if (g.dartaNo && !nameDateMap[ndKey].dartaNos.includes(g.dartaNo)) {
        nameDateMap[ndKey].dartaNos.push(g.dartaNo);
      }
    });

    // ३. आदेश/राय/सिफारिस बुँदा २२ को लागि वाक्य (द.नं. वा मिति खाली भए नराख्ने)
    const clauses = finalGrouped.map(g => {
      const nText = _joinWithRa(g.names);
      const dNoText = g.dartaNos.join(", ");
      const dtText = g.date;
      const metaParts = [];
      if (dNoText) metaParts.push(`द.नं. ${dNoText}`);
      if (dtText) metaParts.push(`मिति ${dtText}`);
      return metaParts.length > 0
        ? `${nText}ले ${metaParts.join(" ")} मा`
        : `${nText}ले`;
    });

    const phrase = _toNepaliDigits(`हकदारमध्येका ${clauses.join(", ")} दिएको मञ्जुरीनामा`);

    // ४. सिफारिस फर्मको २.घ. को लागि विशेष वाक्य
    const ghaClauses = finalGrouped.map(g => {
      const nText = _joinWithRa(g.names);
      const dNoText = g.dartaNos.join(", ");
      const dtText = g.date;
      const metaParts = [];
      if (dNoText) metaParts.push(`द.नं. ${dNoText}`);
      if (dtText) metaParts.push(`मिति ${dtText}`);
      return metaParts.length > 0
        ? `${nText}को ${metaParts.join(" ")} को मञ्जुरीनामा`
        : `${nText}को मञ्जुरीनामा`;
    });
    const consent2GhaText = _toNepaliDigits(`${_joinWithRa(ghaClauses)} मिसिल संलग्न रहेको ।`);

    const remainingApplicants = allApps.filter(a => !relinquishedAppSet.has(norm(a.name)));
    const hasApplicantRelinquished = relinquishedAppSet.size > 0 && remainingApplicants.length < allApps.length;
    const remainingNamesText = _toNepaliDigits(
      _joinWithRa((remainingApplicants.length ? remainingApplicants : allApps).map(a => a.name))
    );

    return {
      hasAny: true,
      phrase,
      consent2GhaText,
      allRelinquishedNamesText: _toNepaliDigits(allRelinquishedNames.join(", ")),
      hasApplicantRelinquished,
      remainingApplicants,
      remainingNamesText
    };
  }
  global.getHakChhodneSummary = getHakChhodneSummary;

  // फरक परेको सिफारिस: च.नं., मिति वा व्यहोरा भरिएको भए मात्र गन्ने (केवल स्थानीय तह/वडा अटो-भरिँदा नगन्ने)
  function getFarakSifarisList(rec) {
    const list = rec?.sifaris?.farakList;
    if (Array.isArray(list) && list.length > 0) {
      return list.filter(f => (f.details && f.details.trim()) || (f.chNo && f.chNo.trim()) || (f.date && f.date.trim()));
    }
    const single = rec?.sifaris?.farak;
    if (single && ((single.details && single.details.trim()) || (single.chNo && single.chNo.trim()) || (single.date && single.date.trim()))) {
      return [single];
    }
    return [];
  }

  // १. एक वा सोभन्दा बढी हकभोगको सिफारिसको सूची र वाक्य बनाउने
  function getHakSifarisList(rec) {
    const list = rec?.sifaris?.hakList;
    if (Array.isArray(list) && list.length > 0) {
      return list.filter(h => (h.local && h.local.trim()) || (h.ward && h.ward.trim()) || (h.chNo && h.chNo.trim()) || (h.date && h.date.trim()));
    }
    const single = rec?.sifaris?.hak;
    if (single && ((single.local && single.local.trim()) || (single.ward && single.ward.trim()) || (single.chNo && single.chNo.trim()) || (single.date && single.date.trim()))) {
      return [single];
    }
    return [];
  }

  function buildHakSifarisPhrase(rec) {
    const norm = s => String(s || "").trim().replace(/\s+/g, " ");
    const list = getHakSifarisList(rec);
    if (list.length === 0) {
      return "....... को ... नं. वडा कार्यालयको च.नं. ... मिति ....... को";
    }

    let prevLocal = null;
    let prevWard = null;

    const parts = list.map((h, idx) => {
      const local = norm(h.local) || ".......";
      const ward = norm(h.ward) || "...";
      const chNo = norm(h.chNo) || "...";
      const date = norm(h.date) || ".......";

      let officePart = "";
      if (idx === 0) {
        officePart = `${local}को ${ward} नं. वडा कार्यालयको`;
      } else if (local === prevLocal && ward === prevWard) {
        officePart = `ऐ.ऐ.को`;
      } else if (local === prevLocal) {
        officePart = `ऐ. ${ward} नं. वडा कार्यालयको`;
      } else {
        officePart = `${local}को ${ward} नं. वडा कार्यालयको`;
      }

      prevLocal = local;
      prevWard = ward;
      return `${officePart} च.नं. ${chNo} मिति ${date}`;
    });

    return _toNepaliDigits(`${_joinWithRa(parts)} को`);
  }

  // २. कित्ता र मोही समूह वाक्य बनाउने (जस्तै: कि.नं. ५२०, ५२१ मा मोही राम र कि.नं. ५२४ मा मोही श्याम)
  function buildMohiKittaGroupsPhrase(rec) {
    const lands = rec?.lands || [];
    const norm = s => String(s || "").trim().replace(/\s+/g, " ");
    const groups = [];
    const mohiMap = {};

    lands.forEach(l => {
      const mohi = norm(l.fbMohi);
      const kitta = norm(l.kitta);
      if (!mohi || mohi === "छैन" || mohi === "-" || !kitta) return;
      if (!mohiMap[mohi]) {
        mohiMap[mohi] = { mohi, kittas: [] };
        groups.push(mohiMap[mohi]);
      }
      if (!mohiMap[mohi].kittas.includes(kitta)) {
        mohiMap[mohi].kittas.push(kitta);
      }
    });

    if (groups.length === 0) return "";

    const clauses = groups.map(g => `कि.नं. ${g.kittas.join(", ")} मा मोही ${g.mohi}`);
    return _toNepaliDigits(_joinWithRa(clauses));
  }

  global.getHakSifarisList = getHakSifarisList;
  global.buildHakSifarisPhrase = buildHakSifarisPhrase;
  global.buildMohiKittaGroupsPhrase = buildMohiKittaGroupsPhrase;

  // नापीको समयमा <आफ्नो / जग्गाधनी / नाता + जग्गाधनी> को नाममा नापनक्सा भई
function buildNapiOwnerPhrase(rec, overrideFbOwner, overrideDartaType, overrideFbRel) {
    const norm = s => String(s || "").trim().replace(/\s+/g, " ");
    const dartaType = norm(overrideDartaType || rec?.darta?.type || "दर्ता");
    const isNamsari = (dartaType === "दर्ता नामसारी" || dartaType === "नामसारी दर्ता");

    let fbOwners = [];
    if (typeof overrideFbOwner === "string") {
      if (overrideFbOwner.trim()) fbOwners = [norm(overrideFbOwner)];
    } else {
      fbOwners = Array.from(new Set((rec?.lands || []).map(l => norm(l.fbOwner)).filter(Boolean)));
    }

    // यदि फिल्डबुकमा जग्गाधनीको नाम खाली छ भने (लगतको नाम नतान्ने!)
    if (fbOwners.length === 0) {
const kaifiyats = Array.from(new Set(
        (rec?.lands || [])
          .map(l => norm(l.fbKaifiyat).replace(/[।.\s]+$/g, ""))
          .filter(k => k && k !== "छैन" && k !== "-")
      ));
      if (kaifiyats.length > 0) {
        return _toNepaliDigits(`फिल्डबुकमा दर्ता खाली भई कैफियतमा ${_joinWithRa(kaifiyats)} उल्लेख भई`);
            }
      return "फिल्डबुकमा दर्ता खाली भई";
    }

    const fbOwnerText = _joinWithRa(fbOwners);

    if (!isNamsari) {
      const apps = (rec?.applicants || []).map(a => norm(a.name)).filter(Boolean);
      const appJoinedRa = _joinWithRa(apps);
      const appJoinedComma = apps.join(", ");
      const splitNames = str => str.split(/[,،]|\s+र\s+/).map(norm).filter(Boolean).sort().join("|");
      const fbTokenKey = splitNames(fbOwnerText);
      const appTokenKey = splitNames(appJoinedComma);

      const isExactSame = apps.length > 0 && (
        fbOwnerText === appJoinedRa ||
        fbOwnerText === appJoinedComma ||
        (fbTokenKey && fbTokenKey === appTokenKey)
      );

      if (isExactSame) return "आफ्नो नाममा";
      return _toNepaliDigits(`${fbOwnerText}को नाममा`);
    }

    const fbRel = norm(overrideFbRel !== undefined ? overrideFbRel : (rec?.fieldbook?.applicantRelation || ""));
    if (fbRel && fbRel !== "आफैँ") {
      return _toNepaliDigits(`${fbRel} ${fbOwnerText}को नाममा`);
    }
    return _toNepaliDigits(`${fbOwnerText}को नाममा`);
  }
  global.buildNapiOwnerPhrase = buildNapiOwnerPhrase;

// सबै पत्र/आदेश ट्याबमा म्यानुअल इडिट सुरक्षित राख्ने र मुख्य डाटा बदलिँदा सूचना देखाउने साझा टुल
  function _simpleHash(str) {
    let h = 0;
    const s = String(str || "");
    for (let i = 0; i < s.length; i++) {
      h = ((h << 5) - h + s.charCodeAt(i)) | 0;
    }
    return String(h);
  }

  let _docSaveTimer = null;

  const DocCustomEditHelper = {
    apply: function (rec, docKey, textareaId, autoText, onResetCallback) {
      const ta = document.getElementById(textareaId);
      if (!ta) return;
      const curHash = _simpleHash(autoText);
      const saved = rec?.customDocs?.[docKey];

      // यदि म्यानुअल इडिट सेभ छ भने त्यही राख्ने
      if (saved && saved.edited && typeof saved.body === "string") {
        ta.value = saved.body;
        const bannerId = `customDocWarn_${docKey}`;
        let banner = document.getElementById(bannerId);
        if (saved.autoHash && saved.autoHash !== curHash) {
          if (!banner) {
            banner = document.createElement("div");
            banner.id = bannerId;
            banner.style.cssText = "background:#fffbeb; border:1px solid #f59e0b; color:#92400e; padding:8px 10px; border-radius:6px; font-size:12.5px; margin-bottom:6px; display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:6px;";
            ta.parentNode.insertBefore(banner, ta);
          }
          banner.innerHTML = `
            <span>⚠️ <strong>मुख्य डाटा बदलिएको छ</strong> — तपाईंको म्यानुअल इडिट सुरक्षित छ। रि-जेनेरेट गर्ने?</span>
            <span style="display:flex; gap:6px;">
              <button type="button" class="btn btn-primary btn-sm" id="${bannerId}_regen">🔄 रि-जेनेरेट गर्नुहोस्</button>
              <button type="button" class="btn btn-outline btn-sm" id="${bannerId}_keep">✕ पुरानै राख्नुहोस्</button>
            </span>
          `;
          banner.style.display = "flex";
          document.getElementById(`${bannerId}_regen`).onclick = () => {
            DocCustomEditHelper.clear(rec, docKey, curHash);
            ta.value = autoText;
            banner.style.display = "none";
            if (typeof onResetCallback === "function") onResetCallback();
          };
          document.getElementById(`${bannerId}_keep`).onclick = () => {
            DocCustomEditHelper.save(rec, docKey, ta.value, curHash, true);
            banner.style.display = "none";
          };
        } else if (banner) {
          banner.style.display = "none";
        }
      } else {
        ta.value = autoText;
        const banner = document.getElementById(`customDocWarn_${docKey}`);
        if (banner) banner.style.display = "none";
      }

      // म्यानुअल टाइप गर्दा डिबाउन्स गरी फाइलमा सेभ गर्ने
if (!ta.dataset.customEditBound) {
        ta.dataset.customEditBound = "1";
        const triggerSave = () => {
          const curRec = ta._boundRecGetter ? ta._boundRecGetter() : rec;
          const curAuto = ta._boundAutoGetter ? ta._boundAutoGetter() : autoText;
          DocCustomEditHelper.save(curRec, docKey, ta.value, _simpleHash(curAuto), true);
        };
        ta.addEventListener("input", () => {
          clearTimeout(_docSaveTimer);
          _docSaveTimer = setTimeout(triggerSave, 100);
        });
        ta.addEventListener("blur", triggerSave);
            }
    },

    save: function (rec, docKey, bodyText, autoHash, isEdited) {
      if (!rec) return;
      if (!rec.customDocs) rec.customDocs = {};
      rec.customDocs[docKey] = { body: bodyText, autoHash, edited: !!isEdited };
      try {
        window.parent.postMessage({
          type: "UPDATE_CUSTOM_DOC",
          recordId: rec.recordId,
          docKey,
          docData: rec.customDocs[docKey]
        }, "*");
      } catch {}
    },

    clear: function (rec, docKey, newAutoHash) {
      if (!rec) return;
      if (!rec.customDocs) rec.customDocs = {};
      delete rec.customDocs[docKey];
      const banner = document.getElementById(`customDocWarn_${docKey}`);
      if (banner) banner.style.display = "none";
      try {
        window.parent.postMessage({
          type: "UPDATE_CUSTOM_DOC",
          recordId: rec.recordId,
          docKey,
          docData: null
        }, "*");
      } catch {}
    }
  };

  global.DocCustomEditHelper = DocCustomEditHelper;

  // ग्रुप मोडमा प्रिन्ट पेजलाई Read-Only / Print-Only बनाउने साझा सुरक्षा
  function enforceGroupPrintOnlyMode() {
    if (document.getElementById("group-print-only-css")) return;
    const st = document.createElement("style");
    st.id = "group-print-only-css";
    st.textContent = `
      .form-pane, .left-pane, .control-pane, .controls-pane, .editor-pane,
      .sync-box, .modal-backdrop, .btn-word, #btnBackMain, .no-print {
        display: none !important;
      }
      .main-container { display: block !important; height: auto !important; overflow: visible !important; }
      .preview-pane {
        flex: none !important; width: 100% !important; min-height: 100vh !important;
        padding: 16px !important; display: flex !important; justify-content: center !important; align-items: flex-start !important;
      }
      @media print {
        .preview-pane { padding: 0 !important; display: block !important; background: #fff !important; }
        #print-preview { margin: 0 !important; box-shadow: none !important; }
      }
    `;
    document.head.appendChild(st);
    global.openDatePopup = function () {};
    document.querySelectorAll(".modal-backdrop.open").forEach(m => m.classList.remove("open"));
    document.querySelectorAll("[contenteditable]").forEach(el => el.removeAttribute("contenteditable"));
  }

  try {
    if (new URLSearchParams(window.location.search).get("groupMode") === "1") {
      if (document.readyState === "loading") {
        document.addEventListener("DOMContentLoaded", enforceGroupPrintOnlyMode);
      } else {
        enforceGroupPrintOnlyMode();
      }
    }
    window.addEventListener("message", function (ev) {
      if (ev.data && ev.data.groupMode) enforceGroupPrintOnlyMode();
    });
  } catch {}


})(window);


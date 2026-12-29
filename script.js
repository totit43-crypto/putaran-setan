(function () {
  "use strict";

  function initApp() {
    const grid = document.getElementById("productGrid");
    const hasLocalProducts = typeof PRODUCTS !== "undefined" && Array.isArray(PRODUCTS);
    const apiUrl = typeof SHEET_API_URL !== "undefined" ? String(SHEET_API_URL).trim() : "";
    const hasValidApi = apiUrl.startsWith("https://script.google.com/macros/s/");

    if (!hasLocalProducts && !hasValidApi) {
      if (grid) {
        grid.innerHTML =
          '<div class="empty-state">File <strong>products.js</strong> belum terbaca dan <strong>SHEET_API_URL</strong> belum diisi. Pastikan keempat file berada dalam satu folder yang sama lalu tekan Ctrl + Shift + R.</div>';
      }
      return;
    }

    // ====== ACTIVE DATA (AWALNYA DARI LOCAL / CACHE, LALU DISINKRON KE GOOGLE SHEETS) ======
    const CACHE_KEY = "putaran_setan_live_cache_v1";
    let activeStore = typeof STORE_NAME !== "undefined" ? STORE_NAME : "PUTARAN SETAN";
    let activeWa = typeof WA_NUMBER !== "undefined" ? WA_NUMBER : "6281234567890";
    let activeDropConfig =
      typeof DROP_CONFIG !== "undefined"
        ? { ...DROP_CONFIG }
        : {
            title: "ISSUE 05 / WEEKLY DROP",
            subtitle: "Workwear & Heavy Fleece — Jumat 20.00 WIB",
            targetISO: "2027-01-01T20:00:00+07:00",
            autoNextFriday: true,
            fridayHour: 20
          };
    let activeProducts = hasLocalProducts ? [...PRODUCTS] : [];
    let isSyncing = false;
    let countdownIntervalId = null;
    let heroItemId = null;

    // ====== HELPERS UMUM ======
    let svgUid = 0;

    function escapeHtml(value) {
      return String(value ?? "").replace(/[&<>"']/g, ch => {
        const map = {
          "&": "&amp;",
          "<": "&lt;",
          ">": "&gt;",
          '"': "&quot;",
          "'": "&#39;"
        };
        return map[ch];
      });
    }

    function formatRupiah(num) {
      return "Rp " + new Intl.NumberFormat("id-ID").format(Number(num) || 0);
    }

    let toastTimer = null;
    function showToast(msg) {
      const el = document.getElementById("toast");
      if (!el) return;
      el.textContent = msg;
      el.classList.add("show");
      if (toastTimer) clearTimeout(toastTimer);
      toastTimer = setTimeout(() => el.classList.remove("show"), 2500);
    }

    function buildWaUrl(text) {
      const cleanWa = String(activeWa || "").replace(/[^\d]/g, "") || "6281234567890";
      return `https://wa.me/${cleanWa}?text=${encodeURIComponent(text)}`;
    }

    function isAvailable(item) {
      return (item.status || "available") === "available";
    }

    function isSold(item) {
      return item.status === "sold";
    }

    function isUpcoming(item) {
      return item.status === "upcoming";
    }

    function getStatusLabel(status) {
      if (status === "sold") return "SOLD OUT";
      if (status === "upcoming") return "UPCOMING";
      return "READY";
    }

    function getDefectClass(level) {
      const s = String(level || "").toLowerCase();
      if (s.includes("minor") || s.includes("minus")) return "minor";
      if (s.includes("fade") || s.includes("vintage")) return "vintage";
      return "mulus";
    }

    function heartSVG(filled) {
      return `
        <svg viewBox="0 0 24 24" width="15" height="15" fill="${filled ? "currentColor" : "none"}" stroke="currentColor" stroke-width="2" aria-hidden="true">
          <path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"></path>
        </svg>
      `;
    }

    document.addEventListener(
      "error",
      e => {
        const target = e.target;
        if (target && target.tagName === "IMG" && target.dataset.fallbackLabel) {
          const box = document.createElement("div");
          box.className = "img-broken";
          box.textContent = "Foto tidak ditemukan: " + target.dataset.fallbackLabel;
          target.replaceWith(box);
        }
      },
      true
    );

    // ====== STATE & LOCALSTORAGE ======
    let activeCategory = "all";
    let searchQuery = "";
    let sortBy = "featured";
    let selectedProductId = null;
    let currentSlideIndex = 0;
    let userBodyProfile = null;

    // Jika pernah sync dari Google Sheets sebelumnya, pakai cache terakhir sambil menunggu fetch baru
    if (hasValidApi) {
      try {
        const cached = JSON.parse(localStorage.getItem(CACHE_KEY) || "null");
        if (cached && Array.isArray(cached.products) && cached.products.length > 0) {
          activeProducts = cached.products;
          if (cached.config) {
            if (cached.config.storeName) activeStore = cached.config.storeName;
            if (cached.config.waNumber) activeWa = cached.config.waNumber;
            if (cached.config.dropConfig) activeDropConfig = { ...activeDropConfig, ...cached.config.dropConfig };
          }
        }
      } catch (err) {
        // Abaikan jika cache rusak
      }
    }

    let cart = [];
    try {
      const savedCart = localStorage.getItem("putaran_setan_cart");
      if (savedCart) {
        cart = JSON.parse(savedCart).filter(id => {
          const p = activeProducts.find(x => x.id === id);
          return p && isAvailable(p);
        });
      }
    } catch (err) {
      cart = [];
    }

    let wishlist = [];
    try {
      const savedWish = localStorage.getItem("putaran_setan_wishlist");
      if (savedWish) {
        wishlist = JSON.parse(savedWish).filter(id => activeProducts.some(x => x.id === id));
      }
    } catch (err) {
      wishlist = [];
    }

    function saveCart() {
      try {
        localStorage.setItem("putaran_setan_cart", JSON.stringify(cart));
      } catch (err) {}
    }

    function saveWishlist() {
      try {
        localStorage.setItem("putaran_setan_wishlist", JSON.stringify(wishlist));
      } catch (err) {}
    }

    // ====== BRAND & FOOTER ======
    function applyStoreMeta() {
      const brandEl = document.querySelector(".brand-name");
      const footerLogo = document.querySelector(".footer-logo");
      const footerWa = document.getElementById("footerWaLink");
      if (brandEl && activeStore) brandEl.textContent = activeStore;
      if (footerLogo && activeStore) footerLogo.textContent = activeStore;
      if (footerWa) {
        footerWa.href = buildWaUrl(`Halo ${activeStore}, mau tanya stok thrift yang ready.`);
      }
    }

    // ====== COUNTDOWN WEEKLY DROP (ZONA WIB / UTC+7) ======
    function getNextFridayTargetWib(hour) {
      const targetHour = Number.isFinite(hour) ? hour : 20;
      const nowUtc = Date.now();
      const wibOffsetMs = 7 * 60 * 60 * 1000;
      const wibNow = new Date(nowUtc + wibOffsetMs);
      const year = wibNow.getUTCFullYear();
      const month = wibNow.getUTCMonth();
      const date = wibNow.getUTCDate();
      const day = wibNow.getUTCDay();

      const daysUntilFriday = (5 - day + 7) % 7;
      let targetUtc = Date.UTC(year, month, date + daysUntilFriday, targetHour - 7, 0, 0);
      if (targetUtc <= nowUtc) {
        targetUtc += 7 * 24 * 60 * 60 * 1000;
      }
      return targetUtc;
    }

    function applyCountdown() {
      const bar = document.getElementById("countdownBar");
      if (!bar || !activeDropConfig) return;

      if (countdownIntervalId) {
        clearInterval(countdownIntervalId);
        countdownIntervalId = null;
      }

      bar.classList.remove("is-live");
      const titleEl = document.getElementById("dropTitle");
      const subEl = document.getElementById("dropSubtitle");
      const timerEl = document.getElementById("dropTimer");

      if (titleEl) titleEl.textContent = activeDropConfig.title;
      if (subEl) subEl.textContent = activeDropConfig.subtitle;

      if (timerEl && !document.getElementById("cdDays")) {
        timerEl.innerHTML = `
          <div class="time-box"><span class="time-num" id="cdDays">00</span><span class="time-unit">Hari</span></div>
          <span class="time-sep">:</span>
          <div class="time-box"><span class="time-num" id="cdHours">00</span><span class="time-unit">Jam</span></div>
          <span class="time-sep">:</span>
          <div class="time-box"><span class="time-num" id="cdMins">00</span><span class="time-unit">Mnt</span></div>
          <span class="time-sep">:</span>
          <div class="time-box"><span class="time-num" id="cdSecs">00</span><span class="time-unit">Dtk</span></div>
        `;
      }

      const dEl = document.getElementById("cdDays");
      const hEl = document.getElementById("cdHours");
      const mEl = document.getElementById("cdMins");
      const sEl = document.getElementById("cdSecs");

      let targetMs = Date.parse(activeDropConfig.targetISO);
      if (Number.isNaN(targetMs) || (targetMs <= Date.now() && activeDropConfig.autoNextFriday)) {
        targetMs = getNextFridayTargetWib(Number(activeDropConfig.fridayHour));
      }

      const pad = n => String(Math.max(0, n)).padStart(2, "0");

      function tick() {
        const diff = targetMs - Date.now();
        if (diff <= 0) {
          bar.classList.add("is-live");
          if (titleEl) titleEl.textContent = "DROP SEDANG LIVE";
          if (timerEl) {
            timerEl.innerHTML = '<span class="drop-live-text">CHECK CATALOG NOW &rarr;</span>';
          }
          if (countdownIntervalId) {
            clearInterval(countdownIntervalId);
            countdownIntervalId = null;
          }
          return;
        }

        const days = Math.floor(diff / (1000 * 60 * 60 * 24));
        const hours = Math.floor((diff / (1000 * 60 * 60)) % 24);
        const mins = Math.floor((diff / (1000 * 60)) % 60);
        const secs = Math.floor((diff / 1000) % 60);

        if (dEl) dEl.textContent = pad(days);
        if (hEl) hEl.textContent = pad(hours);
        if (mEl) mEl.textContent = pad(mins);
        if (sEl) sEl.textContent = pad(secs);
      }

      tick();
      countdownIntervalId = setInterval(tick, 1000);
    }

    // ====== AI FIT ENGINE ======
    function estimateBodyDimensions(height, weight, fitPref) {
      const bmi = +(weight / Math.pow(height / 100, 2)).toFixed(1);
      const chestCirc = 54 + 0.56 * weight + 0.08 * (height - 170);
      const halfChest = chestCirc / 2;

      const easeMap = {
        regular: { topW: 11, topL: 0, outerW: 15, outerL: 0, waistEase: 2 },
        boxy: { topW: 14, topL: -1.5, outerW: 18, outerL: -1, waistEase: 4 },
        oversized: { topW: 17.5, topL: 2.5, outerW: 21.5, outerL: 2, waistEase: 6 }
      };
      const ease = easeMap[fitPref] || easeMap.boxy;

      const idealTopP2P = Math.round(halfChest + ease.topW);
      const idealTopLen = Math.round(0.405 * height + ease.topL);
      const idealOuterP2P = Math.round(halfChest + ease.outerW);
      const idealOuterLen = Math.round(0.39 * height + ease.outerL);
      const idealWaist = Math.round(44 + 0.56 * weight - 0.14 * (height - 170) + ease.waistEase);
      const idealPantLen = Math.round(0.595 * height);

      let estUsSize = "M";
      if (idealTopP2P < 55) estUsSize = "S";
      else if (idealTopP2P <= 58) estUsSize = "M";
      else if (idealTopP2P <= 62) estUsSize = "L";
      else estUsSize = "XL";

      return {
        height,
        weight,
        fitPref,
        bmi,
        estUsSize,
        idealTopP2P,
        idealTopLen,
        idealOuterP2P,
        idealOuterLen,
        idealWaist,
        idealPantLen
      };
    }

    function evaluateProductFit(item, profile) {
      if (!profile) return null;

      let targetW, actualW, targetL, actualL, widthLabel;
      if (item.category === "bottoms") {
        targetW = profile.idealWaist;
        actualW = Number(item.waist) || targetW;
        targetL = profile.idealPantLen;
        actualL = Number(item.len) || targetL;
        widthLabel = "lingkar pinggang";
      } else if (item.category === "outerwear") {
        targetW = profile.idealOuterP2P;
        actualW = Number(item.p2p) || targetW;
        targetL = profile.idealOuterLen;
        actualL = Number(item.len) || targetL;
        widthLabel = "lebar dada";
      } else {
        targetW = profile.idealTopP2P;
        actualW = Number(item.p2p) || targetW;
        targetL = profile.idealTopLen;
        actualL = Number(item.len) || targetL;
        widthLabel = "lebar dada";
      }

      const diffW = actualW - targetW;
      const diffL = actualL - targetL;
      const penaltyW = diffW < 0 ? Math.abs(diffW) * 5.2 : Math.max(0, diffW - 1.5) * 3.1;
      const penaltyL = Math.abs(diffL) * 1.6;
      const score = Math.max(52, Math.min(99, Math.round(99 - penaltyW - penaltyL)));

      let tier = "off";
      let badgeText = `${score}% KURANG PAS`;
      if (score >= 92) {
        tier = "exact";
        badgeText = `${score}% PAS BANGET`;
      } else if (score >= 84) {
        tier = "good";
        badgeText = diffW >= 0 ? `${score}% RELAXED FIT` : `${score}% MENDEKATI`;
      } else if (score >= 75) {
        tier = "close";
        badgeText = `${score}% MENDEKATI`;
      }

      let widthNote = "";
      if (Math.abs(diffW) <= 1.5) {
        widthNote = `${widthLabel} ${actualW} cm pas presisi di posturmu (target ~${targetW} cm)`;
      } else if (diffW > 1.5 && diffW <= 4.5) {
        widthNote = `${widthLabel} ${actualW} cm ngasih ruang lega +${diffW} cm (siluet boxy nyaman)`;
      } else if (diffW > 4.5) {
        widthNote = `${widthLabel} ${actualW} cm jatuh oversized (+${diffW} cm dari target ${targetW} cm)`;
      } else if (diffW >= -2.5) {
        widthNote = `${widthLabel} ${actualW} cm sedikit ngepas (${diffW} cm dari target ${targetW} cm)`;
      } else {
        widthNote = `${widthLabel} ${actualW} cm cenderung sempit (${diffW} cm dari target ${targetW} cm)`;
      }

      let lenNote = "";
      if (Math.abs(diffL) <= 2) {
        lenNote = `panjang ${actualL} cm jatuhnya pas.`;
      } else if (diffL < -2) {
        lenNote = `potongan sedikit cropped (${Math.abs(diffL)} cm lebih pendek).`;
      } else {
        lenNote = `panjang ${actualL} cm sedikit lebih turun (+${diffL} cm).`;
      }

      return { score, tier, badgeText, reason: `${widthNote}, ${lenNote}`, diffW, diffL };
    }

    // ====== SVG ILUSTRASI & MULTI-SLIDE ======
    function renderGarmentSVG(item) {
      const c = escapeHtml(item.color || "#222426");
      const a = escapeHtml(item.accent || "#efeae0");
      const stroke = "#141414";
      const clipId = `ox-${escapeHtml(item.id)}-${++svgUid}`;

      const stripes = [];
      for (let i = 0; i < 18; i++) {
        stripes.push(
          `<line x1="${20 + i * 10}" y1="30" x2="${20 + i * 10}" y2="190" stroke="${a}" stroke-width="2.2"/>`
        );
      }

      const shapes = {
        jacket: `
          <svg viewBox="0 0 200 210" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
            <path d="M58 46 L26 70 L18 148 L44 152 L54 96 L54 176 L146 176 L146 96 L156 152 L182 148 L174 70 L142 46 L120 38 L80 38 Z" fill="${c}" stroke="${stroke}" stroke-width="2.5" stroke-linejoin="round"/>
            <path d="M80 38 L66 64 L100 56 L134 64 L120 38 Z" fill="${a}" stroke="${stroke}" stroke-width="2.2" stroke-linejoin="round"/>
            <line x1="100" y1="56" x2="100" y2="176" stroke="#c8a96e" stroke-width="2.5"/>
            <rect x="64" y="84" width="24" height="6" rx="1" fill="${stroke}" opacity="0.45"/>
            <line x1="65" y1="128" x2="72" y2="154" stroke="#8a867e" stroke-width="2.5" stroke-linecap="round"/>
            <line x1="135" y1="128" x2="128" y2="154" stroke="#8a867e" stroke-width="2.5" stroke-linecap="round"/>
            <rect x="54" y="166" width="92" height="10" fill="#000" opacity="0.22"/>
            <rect x="114" y="83" width="11" height="9" fill="#d8cfc0" stroke="${stroke}" stroke-width="1"/>
          </svg>`,
        crewneck: `
          <svg viewBox="0 0 200 210" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
            <path d="M62 46 L24 72 L16 152 L42 154 L54 96 L54 176 L146 176 L146 96 L158 154 L184 152 L176 72 L138 46 L122 38 C110 50 90 50 78 38 Z" fill="${c}" stroke="${stroke}" stroke-width="2.5" stroke-linejoin="round"/>
            <path d="M78 38 C90 54 110 54 122 38" stroke="${stroke}" stroke-width="2.5"/>
            <path d="M73 43 C88 60 112 60 127 43" stroke="${stroke}" stroke-width="1.4" opacity="0.5"/>
            <rect x="54" y="162" width="92" height="14" fill="#000" opacity="0.1"/>
            <rect x="54" y="96" width="8" height="66" fill="#000" opacity="0.06"/>
            <rect x="138" y="96" width="8" height="66" fill="#000" opacity="0.06"/>
            <text x="100" y="98" text-anchor="middle" font-family="Oswald, sans-serif" font-size="16" font-weight="700" fill="${a}" letter-spacing="1.5">ATHLETIC</text>
            <text x="100" y="111" text-anchor="middle" font-family="IBM Plex Mono, monospace" font-size="7" fill="${a}" letter-spacing="2">DEPT. 1994</text>
          </svg>`,
        denim: `
          <svg viewBox="0 0 200 210" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
            <path d="M56 26 L144 26 L152 186 L112 186 L100 84 L88 186 L48 186 Z" fill="${c}" stroke="${stroke}" stroke-width="2.5" stroke-linejoin="round"/>
            <line x1="56" y1="40" x2="144" y2="40" stroke="${stroke}" stroke-width="2"/>
            <line x1="100" y1="40" x2="100" y2="84" stroke="${stroke}" stroke-width="2"/>
            <circle cx="100" cy="33" r="3" fill="#c8a96e" stroke="${stroke}" stroke-width="1.2"/>
            <path d="M56 54 Q76 58 76 40" stroke="${stroke}" stroke-width="1.8"/>
            <path d="M144 54 Q124 58 124 40" stroke="${stroke}" stroke-width="1.8"/>
            <rect x="64" y="102" width="18" height="36" rx="8" fill="#ffffff" opacity="0.16"/>
            <rect x="118" y="102" width="18" height="36" rx="8" fill="#ffffff" opacity="0.16"/>
            <line x1="50" y1="172" x2="89" y2="172" stroke="#c8a96e" stroke-width="1.8" stroke-dasharray="3 2"/>
            <line x1="111" y1="172" x2="150" y2="172" stroke="#c8a96e" stroke-width="1.8" stroke-dasharray="3 2"/>
          </svg>`,
        varsity: `
          <svg viewBox="0 0 200 210" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
            <path d="M58 46 L24 72 L16 148 L42 152 L54 96 L54 176 L146 176 L146 96 L158 152 L184 148 L176 72 L142 46 Z" fill="${a}" stroke="${stroke}" stroke-width="2.5" stroke-linejoin="round"/>
            <path d="M56 46 L144 46 L146 176 L54 176 Z" fill="${c}" stroke="${stroke}" stroke-width="2.5" stroke-linejoin="round"/>
            <path d="M78 38 C90 50 110 50 122 38 L128 46 L72 46 Z" fill="${c}" stroke="${stroke}" stroke-width="2"/>
            <line x1="100" y1="49" x2="100" y2="165" stroke="${stroke}" stroke-width="1.6"/>
            <circle cx="100" cy="66" r="2.6" fill="#efeae0"/>
            <circle cx="100" cy="88" r="2.6" fill="#efeae0"/>
            <circle cx="100" cy="110" r="2.6" fill="#efeae0"/>
            <circle cx="100" cy="132" r="2.6" fill="#efeae0"/>
            <circle cx="100" cy="154" r="2.6" fill="#efeae0"/>
            <rect x="54" y="164" width="92" height="12" fill="${a}" stroke="${stroke}" stroke-width="1.8"/>
            <line x1="54" y1="170" x2="146" y2="170" stroke="#a62c2b" stroke-width="2"/>
            <rect x="112" y="72" width="22" height="26" rx="2" fill="#a62c2b" stroke="${a}" stroke-width="1.5"/>
            <text x="123" y="92" text-anchor="middle" font-family="Oswald, sans-serif" font-size="18" font-weight="700" fill="${a}">P</text>
          </svg>`,
        pants: `
          <svg viewBox="0 0 200 210" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
            <path d="M56 26 L144 26 L154 186 L112 186 L100 84 L88 186 L46 186 Z" fill="${c}" stroke="${stroke}" stroke-width="2.5" stroke-linejoin="round"/>
            <line x1="56" y1="40" x2="144" y2="40" stroke="${stroke}" stroke-width="2"/>
            <line x1="72" y1="26" x2="72" y2="43" stroke="${stroke}" stroke-width="2.2"/>
            <line x1="128" y1="26" x2="128" y2="43" stroke="${stroke}" stroke-width="2.2"/>
            <line x1="100" y1="40" x2="100" y2="84" stroke="${stroke}" stroke-width="1.8"/>
            <line x1="72" y1="48" x2="67" y2="184" stroke="${a}" stroke-width="1.4" opacity="0.7"/>
            <line x1="128" y1="48" x2="133" y2="184" stroke="${a}" stroke-width="1.4" opacity="0.7"/>
            <line x1="60" y1="44" x2="66" y2="70" stroke="${stroke}" stroke-width="1.8"/>
            <line x1="140" y1="44" x2="134" y2="70" stroke="${stroke}" stroke-width="1.8"/>
          </svg>`,
        tee: `
          <svg viewBox="0 0 200 210" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
            <path d="M62 42 L24 64 L32 104 L54 96 L54 176 L146 176 L146 96 L168 104 L176 64 L138 42 L122 36 C110 48 90 48 78 36 Z" fill="${c}" stroke="${stroke}" stroke-width="2.5" stroke-linejoin="round"/>
            <path d="M78 36 C90 52 110 52 122 36" stroke="${stroke}" stroke-width="2.5"/>
            <rect x="74" y="76" width="52" height="50" fill="${a}" opacity="0.92" stroke="${stroke}" stroke-width="1.2"/>
            <rect x="79" y="82" width="42" height="26" fill="#a62c2b"/>
            <text x="100" y="99" text-anchor="middle" font-family="Oswald, sans-serif" font-size="11" font-weight="700" fill="#efeae0" letter-spacing="1">USA '94</text>
            <text x="100" y="119" text-anchor="middle" font-family="IBM Plex Mono, monospace" font-size="6.5" fill="#141414" letter-spacing="1">PUTARAN SETAN</text>
          </svg>`,
        shirt: `
          <svg viewBox="0 0 200 210" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
            <defs>
              <clipPath id="${clipId}">
                <path d="M60 44 L24 72 L18 152 L44 154 L54 96 L54 174 Q100 184 146 174 L146 96 L156 154 L182 152 L176 72 L140 44 L120 34 L80 34 Z"/>
              </clipPath>
            </defs>
            <path d="M60 44 L24 72 L18 152 L44 154 L54 96 L54 174 Q100 184 146 174 L146 96 L156 154 L182 152 L176 72 L140 44 L120 34 L80 34 Z" fill="${c}" stroke="${stroke}" stroke-width="2.5" stroke-linejoin="round"/>
            <g clip-path="url(#${clipId})" opacity="0.45">${stripes.join("")}</g>
            <path d="M60 44 L24 72 L18 152 L44 154 L54 96 L54 174 Q100 184 146 174 L146 96 L156 154 L182 152 L176 72 L140 44 L120 34 L80 34 Z" fill="none" stroke="${stroke}" stroke-width="2.5" stroke-linejoin="round"/>
            <rect x="95" y="42" width="10" height="134" fill="${c}" stroke="${stroke}" stroke-width="1.2"/>
            <path d="M80 34 L72 60 L100 48 L128 60 L120 34 Z" fill="${c}" stroke="${stroke}" stroke-width="2"/>
            <rect x="114" y="80" width="20" height="22" fill="${c}" stroke="${stroke}" stroke-width="1.2"/>
            <circle cx="100" cy="64" r="1.8" fill="${stroke}"/>
            <circle cx="100" cy="84" r="1.8" fill="${stroke}"/>
            <circle cx="100" cy="104" r="1.8" fill="${stroke}"/>
            <circle cx="100" cy="124" r="1.8" fill="${stroke}"/>
            <circle cx="100" cy="144" r="1.8" fill="${stroke}"/>
          </svg>`,
        fleece: `
          <svg viewBox="0 0 200 210" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
            <path d="M60 46 L24 72 L18 152 L44 154 L54 96 L54 176 L146 176 L146 96 L156 154 L182 152 L176 72 L140 46 L124 38 L124 24 L76 24 L76 38 Z" fill="${c}" stroke="${stroke}" stroke-width="2.5" stroke-linejoin="round"/>
            <rect x="92" y="24" width="16" height="58" fill="${a}" stroke="${stroke}" stroke-width="2"/>
            <circle cx="100" cy="36" r="2.2" fill="#efeae0"/>
            <circle cx="100" cy="50" r="2.2" fill="#efeae0"/>
            <circle cx="100" cy="64" r="2.2" fill="#efeae0"/>
            <circle cx="100" cy="76" r="2.2" fill="#efeae0"/>
            <rect x="112" y="76" width="24" height="28" rx="1" fill="${a}" stroke="${stroke}" stroke-width="1.8"/>
            <path d="M112 76 L136 76 L136 88 L112 88 Z" fill="#a62c2b" stroke="${stroke}" stroke-width="1.5"/>
          </svg>`
      };

      return shapes[item.type] || shapes.tee;
    }

    function renderTagSVG(item) {
      return `
        <svg viewBox="0 0 220 180" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
          <rect x="18" y="26" width="184" height="128" fill="#f6f4ef" stroke="#141414" stroke-width="3"/>
          <rect x="26" y="34" width="168" height="112" fill="none" stroke="#a62c2b" stroke-width="1.5" stroke-dasharray="4 3"/>
          <text x="110" y="64" text-anchor="middle" font-family="Oswald, sans-serif" font-size="24" font-weight="700" fill="#1d2d44" letter-spacing="2">${escapeHtml(String(item.brand).toUpperCase())}</text>
          <line x1="46" y1="74" x2="174" y2="74" stroke="#141414" stroke-width="1.5"/>
          <text x="110" y="96" text-anchor="middle" font-family="IBM Plex Mono, monospace" font-size="11" fill="#141414" letter-spacing="1.5">${escapeHtml(String(item.era).toUpperCase())} &middot; ${escapeHtml(item.lot)}</text>
          <text x="110" y="116" text-anchor="middle" font-family="IBM Plex Mono, monospace" font-size="13" font-weight="600" fill="#a62c2b" letter-spacing="1">SIZE ${escapeHtml(item.size)}</text>
          <text x="110" y="135" text-anchor="middle" font-family="IBM Plex Mono, monospace" font-size="8.5" fill="#5b5851" letter-spacing="1">CURATED BY ${escapeHtml(String(activeStore).toUpperCase())}</text>
        </svg>
      `;
    }

    function renderFlatLaySVG(item) {
      const isBottom = item.category === "bottoms";
      const wLabel = isBottom
        ? `LP ${escapeHtml(item.waist || "-")} CM`
        : `P2P ${escapeHtml(item.p2p || "-")} CM`;
      const lLabel = `P ${escapeHtml(item.len || "-")} CM`;
      const fillCol = escapeHtml(item.color || "#222426");
      return `
        <svg viewBox="0 0 220 200" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
          <rect x="14" y="14" width="192" height="172" fill="#ffffff" stroke="#d6d0c4" stroke-width="1.5"/>
          <text x="110" y="34" text-anchor="middle" font-family="IBM Plex Mono, monospace" font-size="9" font-weight="600" fill="#5b5851" letter-spacing="1.5">SKEMA FLAT-LAY (CM)</text>
          <rect x="64" y="56" width="92" height="98" fill="${fillCol}" opacity="0.22" stroke="#141414" stroke-width="2"/>
          <line x1="64" y1="98" x2="156" y2="98" stroke="#a62c2b" stroke-width="2" stroke-dasharray="4 3"/>
          <rect x="74" y="88" width="72" height="18" fill="#f6f4ef" stroke="#a62c2b" stroke-width="1"/>
          <text x="110" y="101" text-anchor="middle" font-family="IBM Plex Mono, monospace" font-size="9" font-weight="600" fill="#a62c2b">${wLabel}</text>
          <line x1="172" y1="56" x2="172" y2="154" stroke="#1d2d44" stroke-width="2" stroke-dasharray="4 3"/>
          <line x1="166" y1="56" x2="178" y2="56" stroke="#1d2d44" stroke-width="2"/>
          <line x1="166" y1="154" x2="178" y2="154" stroke="#1d2d44" stroke-width="2"/>
          <text x="172" y="170" text-anchor="middle" font-family="IBM Plex Mono, monospace" font-size="9" font-weight="600" fill="#1d2d44">${lLabel}</text>
          <text x="110" y="172" text-anchor="middle" font-family="IBM Plex Mono, monospace" font-size="8" fill="#5b5851">${escapeHtml(item.material)}</text>
        </svg>
      `;
    }

    function getProductSlides(item) {
      if (Array.isArray(item.images) && item.images.length > 0) {
        return item.images.map((entry, idx) => {
          if (typeof entry === "string") {
            return { isImage: true, src: entry, label: `Foto ${idx + 1}` };
          }
          return {
            isImage: true,
            src: entry.src,
            label: entry.label || `Foto ${idx + 1}`
          };
        });
      }

      return [
        { isImage: false, html: renderGarmentSVG(item), label: "Depan" },
        { isImage: false, html: renderTagSVG(item), label: "Label" },
        { isImage: false, html: renderFlatLaySVG(item), label: "Ukuran" }
      ];
    }

    function renderSlideContent(slide, item) {
      if (slide.isImage) {
        const alt = `${item.brand} ${item.name} - ${slide.label}`;
        return `<img src="${escapeHtml(slide.src)}" alt="${escapeHtml(alt)}" data-fallback-label="${escapeHtml(slide.label)}" loading="lazy" />`;
      }
      return slide.html;
    }

    function renderCoverMedia(item) {
      const slides = getProductSlides(item);
      return renderSlideContent(slides[0], item);
    }

    function syncSoldTabCount() {
      const soldCount = activeProducts.filter(isSold).length;
      const el = document.getElementById("soldTabCount");
      if (el) el.textContent = `(${soldCount})`;
    }

    // ====== RENDER AI RECOMMENDATIONS ======
    function renderAiRecommendations(targetCat) {
      const category = targetCat || "all";
      const resultsBox = document.getElementById("aiResults");
      const summaryEl = document.getElementById("aiProfileSummary");
      const recGrid = document.getElementById("aiRecGrid");
      if (!resultsBox || !summaryEl || !recGrid) return;

      if (!userBodyProfile) {
        resultsBox.classList.remove("visible");
        return;
      }

      const p = userBodyProfile;
      summaryEl.innerHTML = `
        <span class="metric-chip">Postur: <strong>${p.height} cm / ${p.weight} kg</strong> (BMI ${p.bmi})</span>
        <span class="metric-chip">Estimasi US Size: <strong>${escapeHtml(p.estUsSize)}</strong></span>
        <span class="metric-chip">Ideal Atasan: <strong>${p.idealTopP2P} &times; ${p.idealTopLen} cm</strong></span>
        <span class="metric-chip">Ideal Jaket: <strong>${p.idealOuterP2P} &times; ${p.idealOuterLen} cm</strong></span>
        <span class="metric-chip">Ideal Celana: <strong>LP ${p.idealWaist} cm</strong></span>
      `;

      const candidates = activeProducts
        .filter(item => isAvailable(item) && (category === "all" || item.category === category))
        .map(item => ({ item, fit: evaluateProductFit(item, p) }))
        .sort((a, b) => b.fit.score - a.fit.score)
        .slice(0, 3);

      if (candidates.length === 0) {
        recGrid.innerHTML = '<div class="empty-state">Belum ada stok ready di kategori ini.</div>';
        resultsBox.classList.add("visible");
        return;
      }

      recGrid.innerHTML = candidates
        .map(({ item, fit }) => {
          const inBag = cart.includes(item.id);
          const wished = wishlist.includes(item.id);
          const safeId = escapeHtml(item.id);
          return `
            <div class="rec-card">
              <div class="rec-top">
                <span class="match-pill ${fit.tier}">${escapeHtml(fit.badgeText)}</span>
                <span class="rec-price">${formatRupiah(item.price)}</span>
              </div>
              <div class="rec-main" data-open="${safeId}">
                <div class="rec-thumb">${renderCoverMedia(item)}</div>
                <div>
                  <div class="rec-meta">${escapeHtml(item.brand)} &middot; ${escapeHtml(item.lot)}</div>
                  <div class="rec-title">${escapeHtml(item.name)}</div>
                  <div class="rec-dims">Tag ${escapeHtml(item.size)} &middot; ${escapeHtml(item.dims)}</div>
                </div>
              </div>
              <div class="rec-reason">${escapeHtml(fit.reason)}</div>
              <div class="rec-actions">
                <button type="button" class="btn btn-outline btn-sm" data-open="${safeId}">Detail</button>
                <button type="button" class="btn ${inBag ? "btn-navy" : "btn-primary"} btn-sm" data-add="${safeId}">
                  ${inBag ? "In Bag" : "+ Bag"}
                </button>
                <button type="button" class="btn btn-outline btn-sm btn-wish-sm ${wished ? "active" : ""}" data-wish="${safeId}" aria-label="Simpan ke wishlist">
                  ${heartSVG(wished)}
                </button>
              </div>
            </div>
          `;
        })
        .join("");

      resultsBox.classList.add("visible");
    }

    // ====== RENDER HERO FEATURE ======
    function applyHeroFeature() {
      const heroItem = activeProducts.find(isAvailable) || activeProducts[0];
      if (!heroItem) return;
      heroItemId = heroItem.id;

      document.getElementById("heroLot").textContent = `${heroItem.lot} · ${heroItem.era}`;
      document.getElementById("heroTitle").textContent = `${heroItem.brand} ${heroItem.name}`;
      document.getElementById("heroSub").textContent = `Size ${heroItem.size} · ${heroItem.dims} · Cond ${heroItem.condition}`;
      document.getElementById("heroPrice").textContent = formatRupiah(heroItem.price);
      document.getElementById("heroVisual").innerHTML = renderCoverMedia(heroItem);
    }

    // ====== RENDER PRODUCTS ======
    function getFilteredProducts() {
      const q = searchQuery.trim().toLowerCase();
      let list = activeProducts.filter(p => {
        const matchQuery =
          !q ||
          String(p.name).toLowerCase().includes(q) ||
          String(p.brand).toLowerCase().includes(q) ||
          String(p.size).toLowerCase().includes(q) ||
          String(p.era).toLowerCase().includes(q);

        if (activeCategory === "sold") {
          return isSold(p) && matchQuery;
        }
        if (isSold(p)) return false;

        const matchCat = activeCategory === "all" || p.category === activeCategory;
        return matchCat && matchQuery;
      });

      if (activeCategory !== "sold") {
        list = [...list].sort((a, b) => {
          const statusDiff = Number(isUpcoming(a)) - Number(isUpcoming(b));
          if (statusDiff !== 0) return statusDiff;
          if (sortBy === "fit" && userBodyProfile) {
            return evaluateProductFit(b, userBodyProfile).score - evaluateProductFit(a, userBodyProfile).score;
          }
          if (sortBy === "low") return a.price - b.price;
          if (sortBy === "high") return b.price - a.price;
          return 0;
        });
      } else if (sortBy === "low") {
        list = [...list].sort((a, b) => a.price - b.price);
      } else if (sortBy === "high") {
        list = [...list].sort((a, b) => b.price - a.price);
      }

      return list;
    }

    function renderProducts() {
      const heading = document.getElementById("catalogHeading");
      const countEl = document.getElementById("resultCount");
      const list = getFilteredProducts();
      const syncSuffix = isSyncing ? " · Menyinkronkan..." : "";

      if (heading) heading.textContent = activeCategory === "sold" ? "Archive Sold" : "Latest Drop";
      if (countEl) {
        countEl.textContent =
          (activeCategory === "sold"
            ? `${list.length} arsip terjual`
            : `Menampilkan ${list.length} item`) + syncSuffix;
      }

      if (list.length === 0) {
        grid.innerHTML = `<div class="empty-state">${
          isSyncing
            ? "Memuat katalog terbaru dari server..."
            : activeCategory === "sold"
              ? "Belum ada barang terjual yang cocok dengan pencarianmu."
              : "Belum ada barang yang cocok dengan filter atau pencarianmu."
        }</div>`;
        return;
      }

      grid.innerHTML = list
        .map(item => {
          const safeId = escapeHtml(item.id);
          const inBag = cart.includes(item.id);
          const wished = wishlist.includes(item.id);
          const sold = isSold(item);
          const upcoming = isUpcoming(item);
          const fit = evaluateProductFit(item, userBodyProfile);
          const slideCount = getProductSlides(item).length;

          let quickBtnHtml = `<button class="quick-add ${inBag ? "in-bag" : ""}" data-add="${safeId}" type="button">${inBag ? "In Bag (1/1)" : "+ Add To Bag"}</button>`;
          if (sold) {
            quickBtnHtml = `<button class="quick-add is-sold-btn" data-open="${safeId}" type="button">Lihat Arsip</button>`;
          } else if (upcoming) {
            quickBtnHtml = `<button class="quick-add is-upcoming-btn" data-remind="${safeId}" type="button">Ingatkan Via WA</button>`;
          }

          return `
            <article class="card ${sold ? "is-sold" : ""} ${upcoming ? "is-upcoming" : ""}">
              <div class="card-media" data-open="${safeId}">
                ${item.badge ? `<span class="tag-top-left ${escapeHtml(item.badgeColor || "")}">${escapeHtml(item.badge)}</span>` : ""}
                ${fit && !sold ? `<span class="tag-ai-fit ${fit.tier}">${escapeHtml(fit.badgeText)}</span>` : ""}
                <button
                  class="card-wish-btn ${wished ? "active" : ""}"
                  data-wish="${safeId}"
                  type="button"
                  aria-label="${wished ? "Hapus dari wishlist" : "Simpan ke wishlist"}"
                >
                  ${heartSVG(wished)}
                </button>
                ${sold ? '<div class="sold-stamp">SOLD OUT</div>' : ""}
                ${upcoming ? '<div class="upcoming-overlay">Sneak Peek &middot; Drop Berikutnya</div>' : ""}
                ${renderCoverMedia(item)}
                ${slideCount > 1 && !sold && !upcoming ? `<span class="photo-count-pill">${slideCount} FOTO</span>` : ""}
                ${quickBtnHtml}
              </div>
              <div class="card-body">
                <div class="card-meta">
                  <span>${escapeHtml(item.brand)} &middot; ${escapeHtml(item.era)}</span>
                  <span>COND ${escapeHtml(item.condition)}</span>
                </div>
                <h3 class="card-title" data-open="${safeId}">${escapeHtml(item.name)}</h3>
                <div class="card-size">SIZE ${escapeHtml(item.size)} &middot; ${escapeHtml(item.dims)}</div>
                <div class="card-defect-mini">Inspeksi: ${escapeHtml(item.defectLevel || "Cek Detail")}</div>
                <div class="card-bottom">
                  <span class="card-price">${formatRupiah(item.price)}</span>
                  <span class="card-lot">${escapeHtml(item.lot)}</span>
                </div>
              </div>
            </article>
          `;
        })
        .join("");
    }

    // ====== WISHLIST OPERATIONS ======
    function toggleWishlist(id) {
      const item = activeProducts.find(p => p.id === id);
      if (!item) return;

      if (wishlist.includes(id)) {
        wishlist = wishlist.filter(x => x !== id);
        showToast(`${item.brand} dihapus dari Saved`);
      } else {
        wishlist.push(id);
        showToast(`${item.brand} disimpan ke Wishlist`);
      }

      saveWishlist();
      renderProducts();
      renderAiRecommendations(document.getElementById("aiCategory").value);
      renderWishlist();
      syncModalWishlistButton();
    }

    function renderWishlist() {
      const countEl = document.getElementById("wishlistCount");
      const navBtn = document.getElementById("openWishlistBtn");
      const container = document.getElementById("wishlistItems");
      const moveBtn = document.getElementById("moveWishlistBtn");
      const clearBtn = document.getElementById("clearWishlistBtn");

      if (countEl) countEl.textContent = `(${wishlist.length})`;
      if (navBtn) navBtn.classList.toggle("has-items", wishlist.length > 0);
      if (!container) return;

      const items = wishlist.map(id => activeProducts.find(p => p.id === id)).filter(Boolean);
      if (items.length === 0) {
        container.innerHTML =
          '<div class="cart-empty">Belum ada barang yang disimpan.<br />Klik ikon hati di katalog untuk menandai incaranmu.</div>';
        if (moveBtn) moveBtn.disabled = true;
        if (clearBtn) clearBtn.style.display = "none";
        return;
      }

      const readyNotInBag = items.filter(p => isAvailable(p) && !cart.includes(p.id));
      if (moveBtn) moveBtn.disabled = readyNotInBag.length === 0;
      if (clearBtn) clearBtn.style.display = "inline-block";

      container.innerHTML = items
        .map(item => {
          const safeId = escapeHtml(item.id);
          const sold = isSold(item);
          const upcoming = isUpcoming(item);
          const inBag = cart.includes(item.id);
          const statusCls = sold ? "sold" : upcoming ? "upcoming" : "";

          let actionBtn = `<button class="btn ${inBag ? "btn-navy" : "btn-primary"} btn-sm" data-add="${safeId}" type="button">${inBag ? "In Bag" : "+ Bag"}</button>`;
          if (sold) {
            actionBtn = `<button class="btn btn-outline btn-sm" data-open="${safeId}" type="button">Arsip</button>`;
          } else if (upcoming) {
            actionBtn = `<button class="btn btn-navy btn-sm" data-remind="${safeId}" type="button">WA Drop</button>`;
          }

          return `
            <div class="cart-item ${sold ? "is-sold" : ""}">
              <div class="cart-thumb" data-open="${safeId}">${renderCoverMedia(item)}</div>
              <div>
                <div class="cart-name" data-open="${safeId}">${escapeHtml(item.brand)} ${escapeHtml(item.name)}</div>
                <div class="cart-sub">${escapeHtml(item.lot)} &middot; Size ${escapeHtml(item.size)}</div>
                <div class="cart-sub cart-sub-price">${formatRupiah(item.price)}</div>
                <span class="mini-status ${statusCls}">${getStatusLabel(item.status)}</span>
              </div>
              <div class="wish-item-actions">
                ${actionBtn}
                <button class="remove-btn" data-wish-remove="${safeId}" type="button">Hapus</button>
              </div>
            </div>
          `;
        })
        .join("");
    }

    // ====== CART OPERATIONS ======
    function openReminderWa(item) {
      const url = buildWaUrl(
        `Halo ${activeStore}, tolong ingatkan aku saat ${item.lot} ${item.brand} ${item.name} (Size ${item.size}) rilis di drop berikutnya ya.`
      );
      window.open(url, "_blank", "noopener");
    }

    function toggleCartItem(id) {
      const item = activeProducts.find(p => p.id === id);
      if (!item) return;

      if (isSold(item)) {
        showToast("Item ini sudah terjual (Arsip)");
        return;
      }
      if (isUpcoming(item)) {
        openReminderWa(item);
        return;
      }
      if (cart.includes(id)) {
        openBag();
        return;
      }

      cart.push(id);
      saveCart();
      renderProducts();
      renderAiRecommendations(document.getElementById("aiCategory").value);
      renderWishlist();
      renderCart();
      syncModalButton();
      showToast(`${item.brand} ditambahkan ke bag`);
    }

    function removeFromCart(id) {
      cart = cart.filter(x => x !== id);
      saveCart();
      renderProducts();
      renderAiRecommendations(document.getElementById("aiCategory").value);
      renderWishlist();
      renderCart();
      syncModalButton();
      showToast("Item dihapus dari bag");
    }

    function renderCart() {
      const countEl = document.getElementById("bagCount");
      const container = document.getElementById("cartItems");
      const subtotalEl = document.getElementById("cartSubtotal");
      if (countEl) countEl.textContent = `(${cart.length})`;
      if (!container) return;

      const items = cart.map(id => activeProducts.find(p => p.id === id)).filter(p => p && isAvailable(p));
      if (items.length === 0) {
        container.innerHTML =
          '<div class="cart-empty">Bag kamu masih kosong.<br />Pilih barang 1-of-1 ready favoritmu dulu.</div>';
        if (subtotalEl) subtotalEl.textContent = "Rp 0";
        return;
      }

      const total = items.reduce((sum, p) => sum + p.price, 0);
      container.innerHTML = items
        .map(item => {
          const safeId = escapeHtml(item.id);
          return `
            <div class="cart-item">
              <div class="cart-thumb" data-open="${safeId}">${renderCoverMedia(item)}</div>
              <div>
                <div class="cart-name" data-open="${safeId}">${escapeHtml(item.brand)} ${escapeHtml(item.name)}</div>
                <div class="cart-sub">${escapeHtml(item.lot)} &middot; Size ${escapeHtml(item.size)}</div>
                <div class="cart-sub cart-sub-price">${formatRupiah(item.price)}</div>
              </div>
              <button class="remove-btn" data-remove="${safeId}" type="button">Hapus</button>
            </div>
          `;
        })
        .join("");

      if (subtotalEl) subtotalEl.textContent = formatRupiah(total);
    }

    // ====== MODAL MULTI-FOTO, ZOOM & DEFECT LOG ======
    function setModalSlide(index) {
      const item = activeProducts.find(p => p.id === selectedProductId);
      if (!item) return;

      const slides = getProductSlides(item);
      currentSlideIndex = (index + slides.length) % slides.length;

      const stage = document.getElementById("modalMediaStage");
      const inner = document.getElementById("modalMedia");
      stage.classList.remove("is-zoomed");
      inner.style.transformOrigin = "50% 50%";
      inner.innerHTML = renderSlideContent(slides[currentSlideIndex], item);

      document.getElementById("modalImgCount").textContent =
        `${currentSlideIndex + 1} / ${slides.length} · ${slides[currentSlideIndex].label}`;

      document.querySelectorAll(".thumb-btn").forEach((btn, idx) => {
        btn.classList.toggle("active", idx === currentSlideIndex);
      });

      const showArrows = slides.length > 1;
      document.getElementById("modalPrevBtn").style.display = showArrows ? "grid" : "none";
      document.getElementById("modalNextBtn").style.display = showArrows ? "grid" : "none";
    }

    function syncModalButton() {
      if (!selectedProductId) return;
      const item = activeProducts.find(p => p.id === selectedProductId);
      const btn = document.getElementById("modalAddBtn");
      if (!item || !btn) return;

      if (isSold(item)) {
        btn.textContent = "Sudah Terjual (Arsip)";
        btn.disabled = true;
        return;
      }
      if (isUpcoming(item)) {
        btn.textContent = "Ingatkan Saat Drop Live";
        btn.disabled = false;
        return;
      }

      btn.disabled = false;
      btn.textContent = cart.includes(item.id) ? "Sudah Di Bag — Lihat Bag" : "Add To Bag";
    }

    function syncModalWishlistButton() {
      if (!selectedProductId) return;
      const wished = wishlist.includes(selectedProductId);
      const btn = document.getElementById("modalWishlistBtn");
      const label = document.getElementById("modalWishLabel");
      if (btn) btn.classList.toggle("active", wished);
      if (label) label.textContent = wished ? "Tersimpan" : "Simpan";
    }

    function openModal(id) {
      const item = activeProducts.find(p => p.id === id);
      if (!item) return;
      selectedProductId = id;
      currentSlideIndex = 0;

      const sold = isSold(item);
      const upcoming = isUpcoming(item);
      const slides = getProductSlides(item);

      document.getElementById("modalThumbs").innerHTML = slides
        .map(
          (slide, idx) => `
            <button class="thumb-btn ${idx === 0 ? "active" : ""}" data-slide="${idx}" type="button">
              <div class="thumb-preview">${renderSlideContent(slide, item)}</div>
              <span class="thumb-label">${escapeHtml(slide.label)}</span>
            </button>
          `
        )
        .join("");

      document.getElementById("modalSoldStamp").classList.toggle("visible", sold);
      setModalSlide(0);

      document.getElementById("modalBrand").textContent = `${item.brand} · ${item.era} · ${item.lot}`;
      const statusBadge = document.getElementById("modalStatusBadge");
      statusBadge.textContent = getStatusLabel(item.status);
      statusBadge.className = `status-pill ${sold ? "sold" : upcoming ? "upcoming" : ""}`;

      document.getElementById("modalTitle").textContent = item.name;
      document.getElementById("modalPrice").textContent = formatRupiah(item.price);
      document.getElementById("modalDesc").textContent = item.desc;

      const aiNoteEl = document.getElementById("modalAiNote");
      const fit = evaluateProductFit(item, userBodyProfile);
      if (fit) {
        const contextPrefix = sold ? "Referensi Arsip — " : upcoming ? "Sneak Peek — " : "";
        aiNoteEl.innerHTML = `<strong>${contextPrefix}AI Fit (${escapeHtml(fit.badgeText)}):</strong> ${escapeHtml(fit.reason)}`;
        aiNoteEl.className = `modal-ai-note visible ${fit.tier}`;
      } else {
        aiNoteEl.className = "modal-ai-note";
      }

      const defectLevel = item.defectLevel || "Mulus";
      const defectPill = document.getElementById("modalDefectLevel");
      defectPill.textContent = defectLevel;
      defectPill.className = `defect-pill ${getDefectClass(defectLevel)}`;

      const logs =
        Array.isArray(item.defectLog) && item.defectLog.length > 0
          ? item.defectLog
          : ["Tidak ada catatan minus tambahan. Tanya via WhatsApp untuk video detail."];
      document.getElementById("modalDefectList").innerHTML = logs
        .map(line => `<li>${escapeHtml(line)}</li>`)
        .join("");

      document.getElementById("modalSpecs").innerHTML = `
        <div class="spec-row"><span class="spec-key">Size</span><span>${escapeHtml(item.size)}</span></div>
        <div class="spec-row"><span class="spec-key">Ukuran Flat-Lay</span><span>${escapeHtml(item.dims)}</span></div>
        <div class="spec-row"><span class="spec-key">Kondisi</span><span>${escapeHtml(item.condition)}</span></div>
        <div class="spec-row"><span class="spec-key">Material</span><span>${escapeHtml(item.material)}</span></div>
        <div class="spec-row"><span class="spec-key">Status</span><span>${getStatusLabel(item.status)} (1/1)</span></div>
      `;

      const waBtn = document.getElementById("modalWaBtn");
      if (sold) {
        waBtn.textContent = "Cari Item Serupa Via WhatsApp";
        waBtn.href = buildWaUrl(
          `Halo ${activeStore}, aku lihat arsip ${item.lot} ${item.brand} ${item.name} (Size ${item.size}) sudah terjual. Kalau restock barang mirip info ya.`
        );
      } else if (upcoming) {
        waBtn.textContent = "Ingatkan Saat Rilis Via WhatsApp";
        waBtn.href = buildWaUrl(
          `Halo ${activeStore}, tolong ingatkan aku saat ${item.lot} ${item.brand} ${item.name} rilis di drop berikutnya ya.`
        );
      } else {
        waBtn.textContent = "Tanya / Order Via WhatsApp";
        waBtn.href = buildWaUrl(
          `Halo ${activeStore}, aku tertarik sama:\n- ${item.lot} ${item.brand} ${item.name} (Size ${item.size})\nHarga: ${formatRupiah(item.price)}\nApakah masih tersedia?`
        );
      }

      syncModalButton();
      syncModalWishlistButton();

      document.getElementById("wishlistDrawer").classList.remove("open");
      document.getElementById("cartDrawer").classList.remove("open");
      document.getElementById("backdrop").classList.add("open");
      document.getElementById("productModal").classList.add("open");
    }

    function closeAll() {
      document.getElementById("backdrop").classList.remove("open");
      document.getElementById("productModal").classList.remove("open");
      document.getElementById("cartDrawer").classList.remove("open");
      document.getElementById("wishlistDrawer").classList.remove("open");
      document.getElementById("modalMediaStage").classList.remove("is-zoomed");
      selectedProductId = null;
    }

    function openBag() {
      document.getElementById("productModal").classList.remove("open");
      document.getElementById("wishlistDrawer").classList.remove("open");
      document.getElementById("backdrop").classList.add("open");
      document.getElementById("cartDrawer").classList.add("open");
    }

    function openWishlist() {
      document.getElementById("productModal").classList.remove("open");
      document.getElementById("cartDrawer").classList.remove("open");
      document.getElementById("backdrop").classList.add("open");
      document.getElementById("wishlistDrawer").classList.add("open");
    }

    // ====== SINKRONISASI GOOGLE SHEETS ======
   // ====== SINKRONISASI GOOGLE SHEETS (JSONP BEBAS CORS) ======
 function loadSheetJsonp(url, timeoutMs = 12000) {
   return new Promise((resolve, reject) => {
     const cbName = `__psCb_${Date.now()}_${Math.floor(Math.random() * 10000)}`;
     const script = document.createElement("script");
     let done = false;

     function cleanup() {
       if (done) return;
       done = true;
       clearTimeout(timer);
       if (script.parentNode) script.parentNode.removeChild(script);
       try {
         delete window[cbName];
       } catch (e) {
         window[cbName] = undefined;
       }
     }

     const timer = setTimeout(() => {
       cleanup();
       reject(new Error("Timeout saat mengambil data Google Sheets"));
     }, timeoutMs);

     window[cbName] = payload => {
       cleanup();
       resolve(payload);
     };

     script.onerror = () => {
       cleanup();
       reject(new Error("Koneksi ke Apps Script diblokir browser/ekstensi"));
     };

     const sep = url.includes("?") ? "&" : "?";
     script.src = `${url}${sep}callback=${encodeURIComponent(cbName)}&_t=${Date.now()}`;
     script.async = true;
     document.head.appendChild(script);
   });
 }

 async function syncFromGoogleSheets() {
   if (!hasValidApi) return;

   isSyncing = true;
   renderProducts();

   try {
     const data = await loadSheetJsonp(apiUrl);
     if (!data || data.ok !== true || !Array.isArray(data.products)) {
       throw new Error(data && data.error ? data.error : "Format data tidak valid");
     }

        if (data.config) {
          if (data.config.storeName) activeStore = data.config.storeName;
          if (data.config.waNumber) activeWa = data.config.waNumber;
          if (data.config.dropConfig) {
            activeDropConfig = { ...activeDropConfig, ...data.config.dropConfig };
          }
        }

        if (data.products.length > 0) {
          activeProducts = data.products;
        }

        // Bersihkan Bag jika ada item yang baru berubah jadi sold di Sheets
        const prevCartLen = cart.length;
        cart = cart.filter(id => {
          const p = activeProducts.find(x => x.id === id);
          return p && isAvailable(p);
        });
        if (cart.length !== prevCartLen) {
          saveCart();
          showToast("Beberapa item di bag baru saja terjual");
        }

        wishlist = wishlist.filter(id => activeProducts.some(x => x.id === id));
        saveWishlist();

        try {
          localStorage.setItem(CACHE_KEY, JSON.stringify({
            config: data.config || null,
            products: activeProducts,
            updatedAt: data.updatedAt || null
          }));
        } catch (err) {}

        isSyncing = false;
        applyStoreMeta();
        applyCountdown();
        applyHeroFeature();
        syncSoldTabCount();
        renderProducts();
        renderWishlist();
        renderCart();
        renderAiRecommendations(document.getElementById("aiCategory").value);
        if (selectedProductId) {
          const exists = activeProducts.some(p => p.id === selectedProductId);
          if (exists) {
            syncModalButton();
            syncModalWishlistButton();
          } else {
            closeAll();
          }
        }
        console.info(`[${activeStore}] Synced ${activeProducts.length} item dari Google Sheets.`);
      } catch (err) {
        isSyncing = false;
        renderProducts();
        console.warn("[Putaran Setan] Gagal sync Google Sheets, memakai data lokal/cache:", err.message);
      }
    }

    // ====== EVENT LISTENERS (DIPASANG SEKALI) ======
    const heroCard = document.getElementById("heroFeatureCard");
    if (heroCard) {
      heroCard.addEventListener("click", () => {
        if (heroItemId) openModal(heroItemId);
      });
      heroCard.addEventListener("keydown", e => {
        if ((e.key === "Enter" || e.key === " ") && heroItemId) {
          e.preventDefault();
          openModal(heroItemId);
        }
      });
    }

    const dropActionBtn = document.getElementById("dropActionBtn");
    if (dropActionBtn) {
      dropActionBtn.addEventListener("click", () => {
        activeCategory = "all";
        document.querySelectorAll(".filter-btn").forEach(b => {
          b.classList.toggle("active", b.dataset.cat === "all");
        });
        renderProducts();
        const shopEl = document.getElementById("shop");
        if (shopEl) shopEl.scrollIntoView({ behavior: "smooth" });
        setTimeout(() => {
          document.querySelectorAll(".card.is-upcoming").forEach(card => {
            card.classList.remove("highlight-pulse");
            void card.offsetWidth;
            card.classList.add("highlight-pulse");
          });
        }, 450);
      });
    }

    document.getElementById("aiFitForm").addEventListener("submit", e => {
      e.preventDefault();
      const height = Number(document.getElementById("userHeight").value);
      const weight = Number(document.getElementById("userWeight").value);
      const fitPref = document.getElementById("fitPreference").value;
      const aiCat = document.getElementById("aiCategory").value;
      if (!height || !weight) return;

      userBodyProfile = estimateBodyDimensions(height, weight, fitPref);
      document.getElementById("sortFitOption").disabled = false;
      sortBy = "fit";
      document.getElementById("sortSelect").value = "fit";

      activeCategory = aiCat;
      document.querySelectorAll(".filter-btn").forEach(b => {
        b.classList.toggle("active", b.dataset.cat === aiCat);
      });

      renderAiRecommendations(aiCat);
      renderProducts();
      showToast(`AI Fit aktif untuk postur ${height} cm / ${weight} kg`);
    });

    document.getElementById("resetAiBtn").addEventListener("click", () => {
      userBodyProfile = null;
      document.getElementById("aiFitForm").reset();
      document.getElementById("aiResults").classList.remove("visible");
      document.getElementById("sortFitOption").disabled = true;
      if (sortBy === "fit") {
        sortBy = "featured";
        document.getElementById("sortSelect").value = "featured";
      }
      renderProducts();
      showToast("Profil AI Fit di-reset");
    });

    document.getElementById("aiRecGrid").addEventListener("click", e => {
      const wishBtn = e.target.closest("[data-wish]");
      if (wishBtn) {
        e.stopPropagation();
        toggleWishlist(wishBtn.dataset.wish);
        return;
      }
      const addBtn = e.target.closest("[data-add]");
      if (addBtn) {
        toggleCartItem(addBtn.dataset.add);
        return;
      }
      const openTarget = e.target.closest("[data-open]");
      if (openTarget) openModal(openTarget.dataset.open);
    });

    grid.addEventListener("click", e => {
      const wishBtn = e.target.closest("[data-wish]");
      if (wishBtn) {
        e.stopPropagation();
        toggleWishlist(wishBtn.dataset.wish);
        return;
      }
      const remindBtn = e.target.closest("[data-remind]");
      if (remindBtn) {
        e.stopPropagation();
        const item = activeProducts.find(p => p.id === remindBtn.dataset.remind);
        if (item) openReminderWa(item);
        return;
      }
      const addBtn = e.target.closest("[data-add]");
      if (addBtn) {
        e.stopPropagation();
        toggleCartItem(addBtn.dataset.add);
        return;
      }
      const openTarget = e.target.closest("[data-open]");
      if (openTarget) openModal(openTarget.dataset.open);
    });

    document.getElementById("wishlistItems").addEventListener("click", e => {
      const rem = e.target.closest("[data-wish-remove]");
      if (rem) {
        toggleWishlist(rem.dataset.wishRemove);
        return;
      }
      const remindBtn = e.target.closest("[data-remind]");
      if (remindBtn) {
        const item = activeProducts.find(p => p.id === remindBtn.dataset.remind);
        if (item) openReminderWa(item);
        return;
      }
      const addBtn = e.target.closest("[data-add]");
      if (addBtn) {
        toggleCartItem(addBtn.dataset.add);
        return;
      }
      const openTarget = e.target.closest("[data-open]");
      if (openTarget) openModal(openTarget.dataset.open);
    });

    document.getElementById("moveWishlistBtn").addEventListener("click", () => {
      let added = 0;
      wishlist.forEach(id => {
        const item = activeProducts.find(p => p.id === id);
        if (item && isAvailable(item) && !cart.includes(id)) {
          cart.push(id);
          added++;
        }
      });
      if (added > 0) {
        saveCart();
        renderProducts();
        renderAiRecommendations(document.getElementById("aiCategory").value);
        renderWishlist();
        renderCart();
        showToast(`${added} item ready dipindahkan ke Bag`);
        openBag();
      }
    });

    document.getElementById("clearWishlistBtn").addEventListener("click", () => {
      wishlist = [];
      saveWishlist();
      renderProducts();
      renderAiRecommendations(document.getElementById("aiCategory").value);
      renderWishlist();
      syncModalWishlistButton();
      showToast("Wishlist dikosongkan");
    });

    document.getElementById("cartItems").addEventListener("click", e => {
      const rem = e.target.closest("[data-remove]");
      if (rem) {
        removeFromCart(rem.dataset.remove);
        return;
      }
      const openTarget = e.target.closest("[data-open]");
      if (openTarget) openModal(openTarget.dataset.open);
    });

    document.querySelectorAll(".filter-btn").forEach(btn => {
      btn.addEventListener("click", () => {
        document.querySelectorAll(".filter-btn").forEach(b => b.classList.remove("active"));
        btn.classList.add("active");
        activeCategory = btn.dataset.cat;
        renderProducts();
      });
    });

    document.getElementById("searchInput").addEventListener("input", e => {
      searchQuery = e.target.value;
      renderProducts();
    });

    document.getElementById("sortSelect").addEventListener("change", e => {
      sortBy = e.target.value;
      renderProducts();
    });

    document.getElementById("modalPrevBtn").addEventListener("click", e => {
      e.stopPropagation();
      setModalSlide(currentSlideIndex - 1);
    });

    document.getElementById("modalNextBtn").addEventListener("click", e => {
      e.stopPropagation();
      setModalSlide(currentSlideIndex + 1);
    });

    document.getElementById("modalThumbs").addEventListener("click", e => {
      const thumb = e.target.closest("[data-slide]");
      if (thumb) setModalSlide(Number(thumb.dataset.slide));
    });

    const modalStage = document.getElementById("modalMediaStage");
    const modalInner = document.getElementById("modalMedia");

    modalStage.addEventListener("click", e => {
      if (e.target.closest(".gallery-nav")) return;
      modalStage.classList.toggle("is-zoomed");
      if (!modalStage.classList.contains("is-zoomed")) {
        modalInner.style.transformOrigin = "50% 50%";
      }
    });

    modalStage.addEventListener("mousemove", e => {
      if (!modalStage.classList.contains("is-zoomed")) return;
      const rect = modalStage.getBoundingClientRect();
      const x = ((e.clientX - rect.left) / rect.width) * 100;
      const y = ((e.clientY - rect.top) / rect.height) * 100;
      modalInner.style.transformOrigin = `${x}% ${y}%`;
    });

    document.getElementById("openBagBtn").addEventListener("click", openBag);
    document.getElementById("openWishlistBtn").addEventListener("click", openWishlist);
    document.getElementById("closeBagBtn").addEventListener("click", closeAll);
    document.getElementById("closeWishlistBtn").addEventListener("click", closeAll);
    document.getElementById("closeModalBtn").addEventListener("click", closeAll);
    document.getElementById("backdrop").addEventListener("click", closeAll);

    document.getElementById("modalAddBtn").addEventListener("click", () => {
      if (selectedProductId) toggleCartItem(selectedProductId);
    });

    document.getElementById("modalWishlistBtn").addEventListener("click", () => {
      if (selectedProductId) toggleWishlist(selectedProductId);
    });

    document.getElementById("checkoutBtn").addEventListener("click", () => {
      const items = cart.map(id => activeProducts.find(p => p.id === id)).filter(p => p && isAvailable(p));
      if (items.length === 0) {
        showToast("Bag masih kosong");
        return;
      }
      const total = items.reduce((s, p) => s + p.price, 0);
      const lines = items
        .map(p => `- ${p.lot} | ${p.brand} ${p.name} (Size ${p.size}) — ${formatRupiah(p.price)}`)
        .join("\n");
      const posturNote = userBodyProfile
        ? `\nPostur pembeli: ${userBodyProfile.height} cm / ${userBodyProfile.weight} kg (${userBodyProfile.fitPref})`
        : "";
      const msg = `Halo ${activeStore}, aku mau order:\n${lines}\n\nTotal: ${formatRupiah(total)}${posturNote}\nMohon info ongkirnya ya.`;
      window.open(buildWaUrl(msg), "_blank", "noopener");
    });

    document.addEventListener("keydown", e => {
      if (e.key === "Escape") {
        closeAll();
        return;
      }
      if (document.getElementById("productModal").classList.contains("open")) {
        if (e.key === "ArrowRight") setModalSlide(currentSlideIndex + 1);
        if (e.key === "ArrowLeft") setModalSlide(currentSlideIndex - 1);
      }
    });

    // ====== INIT ======
    applyStoreMeta();
    syncSoldTabCount();
    applyCountdown();
    applyHeroFeature();
    renderProducts();
    renderWishlist();
    renderCart();

    if (hasValidApi) {
      syncFromGoogleSheets();
    }
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", initApp);
  } else {
    initApp();
  }
})();
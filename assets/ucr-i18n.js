/* ============================================================================
 * UCR-CIOdD Selector Bilingüe ES/EN (100% Local · WCAG 2.2 AA · Fase 4 PMV v1.4)
 * - Traduce navegación, barra de accesibilidad, pie institucional y controles UI
 * - Enlaza páginas nativas en inglés (en-index, en-open-data, en-about)
 * - 0 dependencias | 0 CDN | 0 innerHTML (CWE-79 / SEC-06 safe)
 * ============================================================================ */
(function () {
  "use strict";

  const STORAGE_KEY = "ucr_covid_lang_v1";

  const ES_TO_EN_PAGE = {
    "index.html": "en-index.html",
    "": "en-index.html",
    "datos-abiertos.html": "en-open-data.html",
    "proyecto-historia.html": "en-about.html",
    "glosario.html": "en-about.html#methodology-privacy",
    "accesibilidad.html": "en-about.html#accessibility"
  };

  const EN_TO_ES_PAGE = {
    "en-index.html": "index.html",
    "en-open-data.html": "datos-abiertos.html",
    "en-about.html": "proyecto-historia.html"
  };

  const NAV_ES_TO_EN = {
    "Inicio": "Home",
    "Red y Premios": "Network & Awards",
    "Vigilancia": "Surveillance",
    "Vigilancia Epidemiológica, Olas, Rt y Vacunación (2020–2026)": "Epidemiological Surveillance, Waves, Rt & Vaccination (2020–2026)",
    "Continuidad COVID-19, Respiratorias y Variantes (2023–2026)": "COVID-19 Continuity, Respiratory & Variants (2023–2026)",
    "Pediatría HNN, IRAG/ETIS, Movilidad y Sectoriales": "Pediatric HNN, SARI/ILI, Mobility & Sectoral Data",
    "SIG Territorial": "Territorial GIS",
    "Sistema R y Modelos": "R System & Models",
    "Biblioteca": "Library",
    "Galería de Mapas e Infografías Históricas (206)": "Historical Maps & Infographics Gallery (206)",
    "Presentaciones y Recursos (PPTX / Rmd / PBIX)": "Presentations & Resources (PPTX / Rmd / PBIX)",
    "Hemeroteca de Informes PDF (547)": "PDF Reports Archive (547)",
    "Videoteca de Eventos y Congresos (46)": "Events & Congresses Video Archive (46)",
    "Catálogo Maestro DataCite (4,901)": "DataCite Master Catalog (4,901)",
    "Datos Abiertos": "Open Data",
    "Catálogo de 17 Productos de Datos (01–17)": "17 Open Data Products Catalog (01–17)",
    "Explorador de 4 Encuestas y Tablas MINSA (k ≥ 5)": "4 Surveys & MINSA Tables Explorer (k ≥ 5)",
    "Glosario": "About & WCAG",
    "Glosario, Privacidad y Ciberseguridad": "Glossary, Privacy & Cybersecurity",
    "Declaración de Accesibilidad (WCAG 2.2 AA)": "Accessibility Statement (WCAG 2.2 AA)",
    "English": "English Portal",
    "Contenido de esta sección": "On this page"
  };

  const NAV_EN_TO_ES = {};
  Object.keys(NAV_ES_TO_EN).forEach((es) => {
    NAV_EN_TO_ES[NAV_ES_TO_EN[es]] = es;
  });

  function currentFile() {
    const p = window.location.pathname || "";
    const parts = p.split("/");
    return parts[parts.length - 1] || "index.html";
  }

  function isNativeEnPage(fname) {
    return fname.startsWith("en-") || (document.documentElement.getAttribute("lang") || "").toLowerCase().startsWith("en");
  }

  function loadStoredLang() {
    try {
      const v = window.localStorage.getItem(STORAGE_KEY);
      return v === "en" || v === "es" ? v : null;
    } catch (_) {
      return null;
    }
  }

  function saveStoredLang(lang) {
    try {
      window.localStorage.setItem(STORAGE_KEY, lang);
    } catch (_) {
      // Private browsing mode
    }
  }

  function translateTextNodes(rootSelector, dict) {
    const root = document.querySelector(rootSelector);
    if (!root) return;
    root.querySelectorAll(".menu-text, .dropdown-text, #toc-title").forEach((el) => {
      const raw = (el.textContent || "").trim();
      if (dict[raw]) el.textContent = dict[raw];
    });
  }

  function applyChromeLang(lang) {
    const isEn = lang === "en";
    document.documentElement.setAttribute("lang", isEn ? "en" : "es");

    // 1. Skip links
    const skips = document.querySelectorAll(".skip-link");
    if (skips[0]) skips[0].textContent = isEn ? "Skip to main content" : "Saltar al contenido principal";
    if (skips[1]) skips[1].textContent = isEn ? "Open accessibility options" : "Abrir opciones de accesibilidad";

    // 2. Navbar & TOC labels
    translateTextNodes("#quarto-header", isEn ? NAV_ES_TO_EN : NAV_EN_TO_ES);
    const tocTitle = document.getElementById("toc-title");
    if (tocTitle) {
      tocTitle.textContent = isEn ? "On this page" : "Contenido de esta sección";
    }

    // 3. Full footer translation (columns + links + legal lines + aria-label)
    const footerEl = document.querySelector("footer.pie-ucr");
    if (footerEl) {
      footerEl.setAttribute(
        "aria-label",
        isEn ? "Official University of Costa Rica site footer" : "Pie de sitio oficial Universidad de Costa Rica"
      );
    }
    const footerDict = isEn
      ? {
          "footer.addr": "Rodrigo Facio University City · San Pedro de Montes de Oca, San José, Costa Rica",
          "footer.col1.title": "Development Observatory Research Center (CIOdD)",
          "footer.col1.proj": "UCR Project 748-C0-245 · COVID-19 Costa Rica MEGAREPOSITORY",
          "footer.col1.tel": "Phone: +506 2511-2870 · Institutional website:",
          "footer.col2.title": "Dual Open Science Licensing",
          "footer.col2.code": "System & portal (A. Gómez Meléndez):",
          "footer.col2.data": "Open data, maps & materials:",
          "footer.col2.cc": "CC BY 4.0 International",
          "footer.col3.title": "Governance & Accessibility",
          "footer.col3.a11y": "Accessibility Statement (CI-10-2025 · WCAG 2.2 AA)",
          "footer.col3.meth": "Methodology, Privacy (Law 8968) & Cybersecurity",
          "footer.col3.net": "Collaboration Network, Team & Awards",
          "footer.copy": "© 2026 Agustín Gómez Meléndez (System & Portal · CIOdD-UCR) · 2020–2024 Archive UCR Project 748-C0-245 · ODI-UCR Identity (2019)",
          "footer.version": "v1.5 · Bilingual ES/EN · WCAG 2.2 AA · Security Audit 8/8 PASS"
        }
      : {
          "footer.addr": "Ciudad Universitaria Rodrigo Facio · San Pedro de Montes de Oca, San José",
          "footer.col1.title": "Centro de Investigación Observatorio del Desarrollo (CIOdD)",
          "footer.col1.proj": "Proyecto UCR 748-C0-245 · MEGAREPOSITORIO COVID-19 Costa Rica",
          "footer.col1.tel": "Teléfono: (506) 2511-2870 · Sitio institucional:",
          "footer.col2.title": "Licenciamiento Dual de Ciencia Abierta",
          "footer.col2.code": "Sistema y portal (A. Gómez Meléndez):",
          "footer.col2.data": "Datos abiertos, mapas y materiales:",
          "footer.col2.cc": "CC BY 4.0 Internacional",
          "footer.col3.title": "Gobernanza y Accesibilidad",
          "footer.col3.a11y": "Declaración de Accesibilidad (CI-10-2025 · WCAG 2.2 AA)",
          "footer.col3.meth": "Metodología, Privacidad (Ley 8968) y Ciberseguridad",
          "footer.col3.net": "Red de Colaboración, Equipo y Premios",
          "footer.copy": "© 2026 Agustín Gómez Meléndez (Sistema y Portal · CIOdD-UCR) · Acervo 2020–2024 Proyecto UCR 748-C0-245 · Identidad ODI-UCR (2019)",
          "footer.version": "v1.5 · Bilingüe ES/EN · WCAG 2.2 AA · Auditoría 8/8 PASS"
        };
    Object.keys(footerDict).forEach((key) => {
      const el = document.querySelector(`[data-i18n="${key}"]`);
      if (el) el.textContent = footerDict[key];
    });
    const fA11y = document.querySelector('[data-i18n="footer.col3.a11y"]');
    if (fA11y) fA11y.setAttribute("href", isEn ? "en-about.html#accessibility" : "accesibilidad.html");
    const fMeth = document.querySelector('[data-i18n="footer.col3.meth"]');
    if (fMeth) fMeth.setAttribute("href", isEn ? "en-about.html#methodology-privacy" : "glosario.html");
    const fNet = document.querySelector('[data-i18n="footer.col3.net"]');
    if (fNet) fNet.setAttribute("href", isEn ? "en-about.html#project" : "proyecto-historia.html");

    // 4. Sync accessibility bar labels
    if (typeof window.UCR_A11Y_SET_LANG === "function") {
      window.UCR_A11Y_SET_LANG(lang);
    }

    // 5. Contextual English banner on Spanish interactive modules when EN mode is active
    const fname = currentFile();
    const existingBanner = document.getElementById("ucr-en-context-banner");
    if (isEn && !fname.startsWith("en-")) {
      if (!existingBanner) {
        const main = document.getElementById("quarto-document-content") || document.querySelector("main");
        if (main) {
          const box = document.createElement("aside");
          box.id = "ucr-en-context-banner";
          box.className = "ucr-lang-banner";
          box.setAttribute("aria-label", "English navigation aid");

          const msg = document.createElement("span");
          msg.textContent = "English interface active — Interactive data, CSVs, and maps below preserve original Spanish institutional nomenclature (CIOdD-UCR / MINSA / CCSS).";
          box.appendChild(msg);

          const actions = document.createElement("div");
          actions.className = "ucr-lang-banner-actions";

          const links = [
            ["English Portal", "en-index.html"],
            ["Open Data (EN)", "en-open-data.html"],
            ["About & WCAG (EN)", "en-about.html"]
          ];
          links.forEach(([label, href]) => {
            const a = document.createElement("a");
            a.className = "btn-ucr-sec";
            a.href = href;
            a.textContent = label;
            actions.appendChild(a);
          });
          box.appendChild(actions);
          main.insertBefore(box, main.firstChild);
        }
      }
    } else if (existingBanner) {
      existingBanner.remove();
    }

    // 6. Update switcher button pressed states
    const btnEs = document.getElementById("ucr-lang-es");
    const btnEn = document.getElementById("ucr-lang-en");
    if (btnEs && btnEn) {
      btnEs.setAttribute("aria-pressed", isEn ? "false" : "true");
      btnEn.setAttribute("aria-pressed", isEn ? "true" : "false");
    }
  }

  function injectSwitcher(initialLang) {
    if (document.getElementById("ucr-lang-switch")) return;
    const navTools = document.querySelector(".quarto-navbar-tools") || document.querySelector("#navbarCollapse");
    if (!navTools) return;

    const wrap = document.createElement("div");
    wrap.id = "ucr-lang-switch";
    wrap.className = "ucr-lang-switch";
    wrap.setAttribute("role", "group");
    wrap.setAttribute("aria-label", "Selector de idioma / Language switcher");

    const btnEs = document.createElement("button");
    btnEs.id = "ucr-lang-es";
    btnEs.type = "button";
    btnEs.className = "ucr-lang-btn";
    btnEs.textContent = "ES";
    btnEs.setAttribute("aria-label", "Cambiar a Español");
    btnEs.setAttribute("aria-pressed", initialLang === "es" ? "true" : "false");

    const btnEn = document.createElement("button");
    btnEn.id = "ucr-lang-en";
    btnEn.type = "button";
    btnEn.className = "ucr-lang-btn";
    btnEn.textContent = "EN";
    btnEn.setAttribute("aria-label", "Switch to English");
    btnEn.setAttribute("aria-pressed", initialLang === "en" ? "true" : "false");

    btnEs.addEventListener("click", function () {
      saveStoredLang("es");
      const fname = currentFile();
      if (EN_TO_ES_PAGE[fname]) {
        window.location.href = EN_TO_ES_PAGE[fname];
        return;
      }
      applyChromeLang("es");
    });

    btnEn.addEventListener("click", function () {
      saveStoredLang("en");
      const fname = currentFile();
      if (ES_TO_EN_PAGE[fname]) {
        window.location.href = ES_TO_EN_PAGE[fname];
        return;
      }
      applyChromeLang("en");
    });

    wrap.appendChild(btnEs);
    wrap.appendChild(btnEn);
    navTools.appendChild(wrap);
  }

  function init() {
    const fname = currentFile();
    const nativeEn = isNativeEnPage(fname);
    const stored = loadStoredLang();
    const activeLang = nativeEn ? "en" : (stored === "en" ? "en" : "es");
    if (nativeEn) saveStoredLang("en");

    injectSwitcher(activeLang);
    applyChromeLang(activeLang);
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();

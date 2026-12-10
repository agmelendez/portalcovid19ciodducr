/* ============================================================================
 * UCR-CIOdD Barra Interactiva de Accesibilidad (WCAG 2.2 AA · CI-10-2025 · Ley 7600)
 * Fase 4 (PMV v1.4): Trampa de foco modal (Tab/Shift+Tab), limpieza de enlaces
 * vacíos, refuerzo semántico de tablas y soporte bilingüe ES/EN dinámico.
 * Licencia: GNU GPL-3.0-only | 0 dependencias | 0 CDN | 0 innerHTML (CWE-79 safe)
 * ============================================================================ */
(function () {
  "use strict";

  const STORAGE_KEY = "ucr_covid_a11y_prefs_v1";
  const DEFAULTS = {
    scale: 1.0,
    highContrast: false,
    grayscale: false,
    readableSpacing: false,
    underlineLinks: false,
    reducedMotion: false,
    readingGuide: false
  };

  const I18N = {
    es: {
      fabText: "Accesibilidad",
      fabLabel: "Abrir opciones de accesibilidad (WCAG 2.2 AA)",
      title: "Opciones de Accesibilidad",
      sub: "WCAG 2.2 AA · Lineamiento CI-10-2025 · Ley 7600",
      closeLabel: "Cerrar panel de accesibilidad",
      fontSection: "Tamaño del texto",
      btnDec: "A− Reducir",
      btnDecLabel: "Reducir tamaño del texto",
      btnInc: "A+ Aumentar",
      btnIncLabel: "Aumentar tamaño del texto",
      togglesSection: "Contraste, lectura y navegación",
      on: "Activado",
      off: "Desactivado",
      reset: "Restablecer todo",
      decl: "Declaración WCAG",
      declHref: "accesibilidad.html",
      fontAnnounce: (pct) => `Tamaño de texto ajustado al ${pct}%.`,
      resetAnnounce: "Preferencias de accesibilidad restablecidas a los valores predeterminados.",
      toggles: {
        highContrast: "Alto contraste",
        grayscale: "Escala de grises",
        readableSpacing: "Espaciado lectura",
        underlineLinks: "Subrayar enlaces",
        readingGuide: "Guía de lectura",
        reducedMotion: "Reducir movimiento"
      }
    },
    en: {
      fabText: "Accessibility",
      fabLabel: "Open accessibility options (WCAG 2.2 AA)",
      title: "Accessibility Options",
      sub: "WCAG 2.2 AA · UCR Guideline CI-10-2025 · Law 7600",
      closeLabel: "Close accessibility panel",
      fontSection: "Text size",
      btnDec: "A− Decrease",
      btnDecLabel: "Decrease text size",
      btnInc: "A+ Increase",
      btnIncLabel: "Increase text size",
      togglesSection: "Contrast, reading & navigation",
      on: "Enabled",
      off: "Disabled",
      reset: "Reset all",
      decl: "WCAG Statement",
      declHref: "en-about.html#accessibility",
      fontAnnounce: (pct) => `Text size set to ${pct}%.`,
      resetAnnounce: "Accessibility preferences reset to default values.",
      toggles: {
        highContrast: "High contrast",
        grayscale: "Grayscale",
        readableSpacing: "Reading spacing",
        underlineLinks: "Underline links",
        readingGuide: "Reading guide",
        reducedMotion: "Reduce motion"
      }
    }
  };

  function getLang() {
    const docLang = (document.documentElement.getAttribute("lang") || "es").toLowerCase();
    return docLang.startsWith("en") ? "en" : "es";
  }

  function loadPrefs() {
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (!raw) return { ...DEFAULTS };
      const parsed = JSON.parse(raw);
      return {
        scale: Math.max(0.9, Math.min(1.35, Number(parsed.scale) || 1.0)),
        highContrast: Boolean(parsed.highContrast),
        grayscale: Boolean(parsed.grayscale),
        readableSpacing: Boolean(parsed.readableSpacing),
        underlineLinks: Boolean(parsed.underlineLinks),
        reducedMotion: Boolean(parsed.reducedMotion),
        readingGuide: Boolean(parsed.readingGuide)
      };
    } catch (_) {
      return { ...DEFAULTS };
    }
  }

  function savePrefs(p) {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(p));
    } catch (_) {
      // Storage disabled in private mode; keep in-memory state
    }
  }

  function h(tag, cls, text, parent) {
    const node = document.createElement(tag);
    if (cls) node.className = cls;
    if (text !== undefined && text !== null) node.textContent = String(text);
    if (parent) parent.appendChild(node);
    return node;
  }

  function makeA11yIcon() {
    const NS = "http://www.w3.org/2000/svg";
    const svg = document.createElementNS(NS, "svg");
    svg.setAttribute("width", "20");
    svg.setAttribute("height", "20");
    svg.setAttribute("viewBox", "0 0 24 24");
    svg.setAttribute("fill", "none");
    svg.setAttribute("stroke", "currentColor");
    svg.setAttribute("stroke-width", "2.1");
    svg.setAttribute("stroke-linecap", "round");
    svg.setAttribute("stroke-linejoin", "round");
    svg.setAttribute("aria-hidden", "true");

    const c = document.createElementNS(NS, "circle");
    c.setAttribute("cx", "12");
    c.setAttribute("cy", "4.5");
    c.setAttribute("r", "2");
    svg.appendChild(c);

    const p = document.createElementNS(NS, "path");
    p.setAttribute("d", "M5 8.5h14M12 8.5v5.5M9.5 20.5l2.5-6.5 2.5 6.5");
    svg.appendChild(p);
    return svg;
  }

  function sanitizeDomA11y() {
    // 1. Remove empty Quarto navbar-brand-logo anchor (WCAG 2.4.4 / 4.1.2)
    document.querySelectorAll("a.navbar-brand-logo").forEach((a) => {
      const hasImg = a.querySelector("img");
      const hasTxt = (a.textContent || "").trim().length > 0;
      if (!hasImg && !hasTxt) {
        a.remove();
      }
    });
    // 2. Ensure all thead <th> elements carry scope="col" (WCAG 1.3.1)
    document.querySelectorAll("table thead th:not([scope])").forEach((th) => {
      th.setAttribute("scope", "col");
    });
    // 3. Ensure Pandoc decorative code-line anchors stay out of tab order
    document.querySelectorAll("pre.sourceCode code a[href^='#cb']").forEach((a) => {
      if (!a.getAttribute("tabindex")) a.setAttribute("tabindex", "-1");
      if (!a.getAttribute("aria-hidden")) a.setAttribute("aria-hidden", "true");
    });
  }

  function init() {
    sanitizeDomA11y();
    if (document.getElementById("ucr-a11y-fab")) return;
    let prefs = loadPrefs();
    let lang = getLang();
    let t = I18N[lang];

    const root = document.documentElement;
    const guide = h("div", "a11y-reading-guide", null, document.body);
    guide.hidden = true;
    guide.setAttribute("aria-hidden", "true");

    const backdrop = h("div", "a11y-backdrop", null, document.body);
    backdrop.hidden = true;

    const fab = h("button", "a11y-fab", null, document.body);
    fab.id = "ucr-a11y-fab";
    fab.type = "button";
    fab.setAttribute("aria-haspopup", "dialog");
    fab.setAttribute("aria-expanded", "false");
    fab.setAttribute("aria-controls", "ucr-a11y-panel");
    fab.setAttribute("aria-label", t.fabLabel);
    fab.appendChild(makeA11yIcon());
    const fabSpan = h("span", null, t.fabText, fab);
    const badge = h("span", "a11y-fab-badge", "", fab);
    badge.hidden = true;

    const panel = h("section", "a11y-panel", null, document.body);
    panel.id = "ucr-a11y-panel";
    panel.setAttribute("role", "dialog");
    panel.setAttribute("aria-modal", "true");
    panel.setAttribute("aria-labelledby", "ucr-a11y-title");
    panel.hidden = true;

    // Header
    const header = h("div", "a11y-panel-header", null, panel);
    const hWrap = h("div", null, null, header);
    const title = h("h2", "a11y-panel-title", t.title, hWrap);
    title.id = "ucr-a11y-title";
    const sub = h("p", "a11y-panel-sub", t.sub, hWrap);

    const closeBtn = h("button", "a11y-close-btn", "✕", header);
    closeBtn.type = "button";
    closeBtn.setAttribute("aria-label", t.closeLabel);

    // Text size section
    const secFont = h("div", "a11y-section", null, panel);
    const fontLbl = h("span", "a11y-section-label", t.fontSection, secFont);
    const fontRow = h("div", "a11y-font-row", null, secFont);
    const btnDec = h("button", "btn-ucr-sec", t.btnDec, fontRow);
    btnDec.type = "button";
    btnDec.setAttribute("aria-label", t.btnDecLabel);
    const scaleReadout = h("span", "a11y-scale-readout", "100%", fontRow);
    const btnInc = h("button", "btn-ucr-sec", t.btnInc, fontRow);
    btnInc.type = "button";
    btnInc.setAttribute("aria-label", t.btnIncLabel);

    // Visual & Reading toggles
    const secToggles = h("div", "a11y-section", null, panel);
    const togglesLbl = h("span", "a11y-section-label", t.togglesSection, secToggles);
    const togglesGrid = h("div", "a11y-toggles-grid", null, secToggles);

    const toggleSpecs = [
      { key: "highContrast",    cls: "a11y-high-contrast" },
      { key: "grayscale",       cls: "a11y-grayscale" },
      { key: "readableSpacing", cls: "a11y-readable-spacing" },
      { key: "underlineLinks",  cls: "a11y-underline-links" },
      { key: "readingGuide",    cls: null },
      { key: "reducedMotion",   cls: "a11y-reduced-motion" }
    ];

    const toggleButtons = {};
    for (const spec of toggleSpecs) {
      const btn = h("button", "a11y-toggle-btn", null, togglesGrid);
      btn.type = "button";
      btn.setAttribute("aria-pressed", "false");
      const lblNode = h("span", null, t.toggles[spec.key], btn);
      const st = h("span", "a11y-toggle-state", t.off, btn);
      btn.addEventListener("click", function () {
        prefs[spec.key] = !prefs[spec.key];
        const stateTxt = prefs[spec.key] ? t.on.toLowerCase() : t.off.toLowerCase();
        applyPrefs(`${t.toggles[spec.key]}: ${stateTxt}.`);
      });
      toggleButtons[spec.key] = { btn, lblNode, st, spec };
    }

    // Footer actions
    const footer = h("div", "a11y-panel-footer", null, panel);
    const resetBtn = h("button", "btn-ucr-sec", t.reset, footer);
    resetBtn.type = "button";
    const declLink = h("a", "btn-ucr", t.decl, footer);
    declLink.href = t.declHref;

    const live = h("p", "a11y-live-msg", "", panel);
    live.setAttribute("role", "status");
    live.setAttribute("aria-live", "polite");

    function updateLabels(newLang) {
      lang = newLang === "en" ? "en" : "es";
      t = I18N[lang];
      fab.setAttribute("aria-label", t.fabLabel);
      fabSpan.textContent = t.fabText;
      title.textContent = t.title;
      sub.textContent = t.sub;
      closeBtn.setAttribute("aria-label", t.closeLabel);
      fontLbl.textContent = t.fontSection;
      btnDec.textContent = t.btnDec;
      btnDec.setAttribute("aria-label", t.btnDecLabel);
      btnInc.textContent = t.btnInc;
      btnInc.setAttribute("aria-label", t.btnIncLabel);
      togglesLbl.textContent = t.togglesSection;
      resetBtn.textContent = t.reset;
      declLink.textContent = t.decl;
      declLink.href = t.declHref;
      for (const spec of toggleSpecs) {
        const ref = toggleButtons[spec.key];
        ref.lblNode.textContent = t.toggles[spec.key];
        ref.st.textContent = prefs[spec.key] ? t.on : t.off;
      }
    }

    window.UCR_A11Y_SET_LANG = updateLabels;

    function activeCount() {
      let n = prefs.scale !== 1.0 ? 1 : 0;
      for (const spec of toggleSpecs) if (prefs[spec.key]) n++;
      return n;
    }

    function applyPrefs(announcement) {
      root.style.setProperty("--a11y-font-scale", prefs.scale.toFixed(2));
      scaleReadout.textContent = `${Math.round(prefs.scale * 100)}%`;

      for (const spec of toggleSpecs) {
        const on = Boolean(prefs[spec.key]);
        if (spec.cls) root.classList.toggle(spec.cls, on);
        const ref = toggleButtons[spec.key];
        ref.btn.setAttribute("aria-pressed", on ? "true" : "false");
        ref.st.textContent = on ? t.on : t.off;
      }

      guide.hidden = !prefs.readingGuide;
      const cnt = activeCount();
      badge.hidden = cnt === 0;
      badge.textContent = String(cnt);

      savePrefs(prefs);
      if (announcement) live.textContent = announcement;
    }

    let lastFocused = null;

    function getFocusableInPanel() {
      return Array.from(
        panel.querySelectorAll('button:not([disabled]), a[href], input:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])')
      ).filter((el) => !el.hidden && el.offsetParent !== null);
    }

    function openPanel() {
      lastFocused = document.activeElement instanceof HTMLElement ? document.activeElement : fab;
      panel.hidden = false;
      backdrop.hidden = false;
      fab.setAttribute("aria-expanded", "true");
      closeBtn.focus();
    }

    function closePanel(returnFocus) {
      panel.hidden = true;
      backdrop.hidden = true;
      fab.setAttribute("aria-expanded", "false");
      if (returnFocus) {
        if (lastFocused && document.contains(lastFocused)) lastFocused.focus();
        else fab.focus();
      }
    }

    fab.addEventListener("click", function () {
      if (panel.hidden) openPanel();
      else closePanel(true);
    });
    closeBtn.addEventListener("click", () => closePanel(true));
    backdrop.addEventListener("click", () => closePanel(true));

    // Keyboard support: Escape + WCAG 2.1.2/2.4.3 modal focus trap
    document.addEventListener("keydown", function (ev) {
      if (panel.hidden) return;
      if (ev.key === "Escape") {
        ev.preventDefault();
        closePanel(true);
        return;
      }
      if (ev.key === "Tab") {
        const focusables = getFocusableInPanel();
        if (!focusables.length) return;
        const first = focusables[0];
        const last = focusables[focusables.length - 1];
        if (ev.shiftKey && document.activeElement === first) {
          ev.preventDefault();
          last.focus();
        } else if (!ev.shiftKey && document.activeElement === last) {
          ev.preventDefault();
          first.focus();
        }
      }
    });

    btnDec.addEventListener("click", function () {
      prefs.scale = Math.max(0.9, Math.round((prefs.scale - 0.1) * 100) / 100);
      applyPrefs(t.fontAnnounce(Math.round(prefs.scale * 100)));
    });
    btnInc.addEventListener("click", function () {
      prefs.scale = Math.min(1.35, Math.round((prefs.scale + 0.1) * 100) / 100);
      applyPrefs(t.fontAnnounce(Math.round(prefs.scale * 100)));
    });
    resetBtn.addEventListener("click", function () {
      prefs = { ...DEFAULTS };
      applyPrefs(t.resetAnnounce);
    });

    // Reading guide tracking (pointer + touch)
    function moveGuide(clientY) {
      if (!prefs.readingGuide) return;
      const y = Math.max(0, Math.min(window.innerHeight - 44, clientY - 22));
      guide.style.top = `${y}px`;
    }
    window.addEventListener("mousemove", (e) => moveGuide(e.clientY), { passive: true });
    window.addEventListener("touchmove", (e) => {
      if (e.touches && e.touches.length) moveGuide(e.touches[0].clientY);
    }, { passive: true });

    // Support skip link to accessibility panel
    const skipA11y = document.getElementById("skip-to-a11y");
    if (skipA11y) {
      skipA11y.addEventListener("click", function (ev) {
        ev.preventDefault();
        openPanel();
      });
    }

    applyPrefs("");
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();

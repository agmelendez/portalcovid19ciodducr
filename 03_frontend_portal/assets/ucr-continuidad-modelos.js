/* ============================================================================
 * UCR-CIOdD Laboratorio de Continuidad Epidemiológica 2020–2026 (100% Local)
 *   1) Serie de Tiempo Completa 2020–2026 (Escala Lineal / Log10, MM-k, Rt semanal)
 *   2) Simulador Compartimental SEIRS Semanal (RK4 · Re-emergencia / Escape Inmune)
 * Licencia: GNU GPL-3.0-only | 0 jQuery | 0 CDN | 0 innerHTML (CWE-79 safe)
 * Paleta WCAG 2.2 AA apta para daltonismo (Paul Tol / Okabe-Ito)
 * ============================================================================ */
(function () {
  "use strict";
  const NS = "http://www.w3.org/2000/svg";

  function el(tag, attrs, parent) {
    const n = document.createElementNS(NS, tag);
    if (attrs) {
      for (const [k, v] of Object.entries(attrs)) {
        if (v !== undefined && v !== null) n.setAttribute(k, String(v));
      }
    }
    if (parent) parent.appendChild(n);
    return n;
  }

  function h(tag, cls, text, parent) {
    const n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text !== undefined && text !== null) n.textContent = String(text);
    if (parent) parent.appendChild(n);
    return n;
  }

  function fmt(v, dec) {
    if (v === null || v === undefined || !Number.isFinite(Number(v))) return "—";
    return Number(v).toLocaleString("es-CR", {
      minimumFractionDigits: dec || 0,
      maximumFractionDigits: dec || 0
    });
  }

  function niceMax(val) {
    if (!val || val <= 0) return 10;
    const p = Math.pow(10, Math.floor(Math.log10(val)));
    const f = val / p;
    const m = f <= 1 ? 1 : f <= 1.2 ? 1.2 : f <= 1.5 ? 1.5 : f <= 2 ? 2 : f <= 2.5 ? 2.5 : f <= 5 ? 5 : 10;
    return m * p;
  }

  function downloadCsv(filename, headers, rows) {
    const lines = [headers.join(",")];
    for (const r of rows) {
      lines.push(r.map((c) => {
        let s = String(c ?? "");
        if (s && /^[=+@]/.test(s)) s = "'" + s;
        return /[,"\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
      }).join(","));
    }
    const blob = new Blob([lines.join("\n")], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  function makeSlider(parent, cfg) {
    const box = h("div", "lab-control", null, parent);
    const top = h("div", "lab-control-top", null, box);
    const lbl = h("label", null, cfg.label, top);
    lbl.setAttribute("for", cfg.id);
    const valEl = h("span", "lab-control-val", cfg.fmt ? cfg.fmt(cfg.value) : String(cfg.value), top);

    const inp = h("input", "lab-range", null, box);
    inp.type = "range";
    inp.id = cfg.id;
    inp.min = String(cfg.min);
    inp.max = String(cfg.max);
    inp.step = String(cfg.step);
    inp.value = String(cfg.value);
    if (cfg.hint) {
      const hint = h("span", "lab-control-hint", cfg.hint, box);
      hint.id = `${cfg.id}-hint`;
      inp.setAttribute("aria-describedby", hint.id);
    }

    inp.addEventListener("input", () => {
      const v = Number(inp.value);
      valEl.textContent = cfg.fmt ? cfg.fmt(v) : String(v);
      cfg.onChange(v);
    });

    return {
      inp,
      getValue: () => Number(inp.value),
      setValue: (v) => {
        inp.value = String(v);
        valEl.textContent = cfg.fmt ? cfg.fmt(Number(v)) : String(v);
      }
    };
  }

  function renderSvgChart(host, cfg) {
    host.textContent = "";
    const W = 940, H = 385;
    const m = { t: 28, r: 24, b: 56, l: 98 };
    const pw = W - m.l - m.r;
    const ph = H - m.t - m.b;
    const xLabels = cfg.xLabels || [];
    const n = xLabels.length;
    if (!n) return;

    const isLog = Boolean(cfg.logScale);
    const toYVal = (v) => (isLog ? Math.log10(Math.max(1, v)) : v);

    let yMin = cfg.yMin !== undefined ? cfg.yMin : 0;
    let yMax = cfg.yMax || 0;
    if (isLog) {
      let rawMax = 10;
      for (const s of cfg.series) {
        for (const v of s.values) {
          if (v !== null && v !== undefined && Number.isFinite(v) && v > rawMax) rawMax = v;
        }
      }
      yMin = 0; // log10(1) = 0
      yMax = Math.ceil(Math.log10(rawMax * 1.15));
      if (yMax < 2) yMax = 2;
    } else if (!yMax) {
      for (const s of cfg.series) {
        for (const v of s.values) {
          if (v !== null && v !== undefined && Number.isFinite(v) && v > yMax) yMax = v;
        }
      }
      yMax = niceMax(yMax * 1.08);
    }

    const xOf = (i) => m.l + (n === 1 ? pw / 2 : (i / (n - 1)) * pw);
    const yOf = (v) => {
      const yv = toYVal(v);
      return m.t + ph - ((Math.max(yMin, Math.min(yMax, yv)) - yMin) / Math.max(1e-9, yMax - yMin)) * ph;
    };

    // Legend
    const leg = h("div", "ucr-chart-legend", null, host);
    for (const s of cfg.series) {
      const item = h("span", "ucr-chart-legend-item", null, leg);
      const sw = h("span", null, null, item);
      sw.style.cssText = s.type === "bar"
        ? `display:inline-block;width:14px;height:12px;background:${s.color};border:1px solid #004488;flex-shrink:0;`
        : `display:inline-block;width:20px;height:0;border-top:3px ${s.dash ? "dashed" : "solid"} ${s.color};flex-shrink:0;`;
      h("span", null, s.name, item);
    }

    const wrap = h("div", "ucr-chart-wrap", null, host);
    const svg = el("svg", {
      viewBox: `0 0 ${W} ${H}`,
      class: "ucr-chart-svg",
      role: "img",
      tabindex: "0",
      "aria-label": `${cfg.ariaLabel || "Gráfico de modelado epidemiológico"}. Use las flechas izquierda y derecha para recorrer la serie.`
    }, wrap);

    // Y gridlines
    if (isLog) {
      for (let p = 0; p <= yMax; p++) {
        const y = m.t + ph - (p / yMax) * ph;
        el("line", { x1: m.l, y1: y, x2: W - m.r, y2: y, stroke: "#E6E6E6", "stroke-width": "1" }, svg);
        const t = el("text", { x: m.l - 9, y: y + 4, "text-anchor": "end", fill: "#333333", "font-size": "12" }, svg);
        t.textContent = fmt(Math.pow(10, p), 0);
      }
    } else {
      const ticks = 5;
      for (let k = 0; k <= ticks; k++) {
        const val = yMin + (k / ticks) * (yMax - yMin);
        const y = yOf(val);
        el("line", { x1: m.l, y1: y, x2: W - m.r, y2: y, stroke: "#E6E6E6", "stroke-width": "1" }, svg);
        const t = el("text", { x: m.l - 9, y: y + 4, "text-anchor": "end", fill: "#333333", "font-size": "12" }, svg);
        t.textContent = fmt(val, cfg.yDecimals || 0);
      }
    }

    // X ticks
    const xCount = Math.min(8, n);
    for (let k = 0; k < xCount; k++) {
      const idx = Math.round((k / Math.max(1, xCount - 1)) * (n - 1));
      const x = xOf(idx);
      el("line", { x1: x, y1: m.t + ph, x2: x, y2: m.t + ph + 6, stroke: "#666666", "stroke-width": "1" }, svg);
      const t = el("text", { x: x, y: m.t + ph + 22, "text-anchor": "middle", fill: "#333333", "font-size": "11.5" }, svg);
      t.textContent = xLabels[idx];
    }

    // Axes
    el("line", { x1: m.l, y1: m.t, x2: m.l, y2: m.t + ph, stroke: "#666666", "stroke-width": "1.2" }, svg);
    el("line", { x1: m.l, y1: m.t + ph, x2: W - m.r, y2: m.t + ph, stroke: "#666666", "stroke-width": "1.2" }, svg);
    if (cfg.yTitle) {
      const yt = el("text", {
        x: 18, y: m.t + ph / 2, "text-anchor": "middle",
        transform: `rotate(-90 18 ${m.t + ph / 2})`,
        fill: "#1A1A1A", "font-size": "12.5", "font-weight": "700"
      }, svg);
      yt.textContent = cfg.yTitle;
    }

    // Bars
    for (const s of cfg.series) {
      if (s.type !== "bar") continue;
      const bw = Math.max(1.2, (pw / n) * 0.85);
      for (let i = 0; i < n; i++) {
        const v = s.values[i];
        if (v === null || v === undefined || !Number.isFinite(v) || v <= 0) continue;
        const y = yOf(v);
        el("rect", {
          x: (xOf(i) - bw / 2).toFixed(1),
          y: y.toFixed(1),
          width: bw.toFixed(1),
          height: Math.max(0.8, m.t + ph - y).toFixed(1),
          fill: s.color
        }, svg);
      }
    }

    // Lines (gap-aware for R8 NA values)
    for (const s of cfg.series) {
      if (s.type === "bar") continue;
      let d = "";
      let open = false;
      for (let i = 0; i < n; i++) {
        const v = s.values[i];
        if (v === null || v === undefined || !Number.isFinite(v) || (isLog && v <= 0)) {
          open = false;
          continue;
        }
        d += (open ? "L" : "M") + xOf(i).toFixed(1) + "," + yOf(v).toFixed(1) + " ";
        open = true;
      }
      if (d) {
        el("path", {
          d: d.trim(), fill: "none", stroke: s.color,
          "stroke-width": s.width || 2.5,
          "stroke-dasharray": s.dash || null,
          "stroke-linejoin": "round"
        }, svg);
      }
    }

    // Optional horizontal threshold (e.g., Rt = 1.0)
    if (cfg.hLine) {
      const y = yOf(cfg.hLine.value);
      el("line", {
        x1: m.l, y1: y, x2: W - m.r, y2: y,
        stroke: cfg.hLine.color || "#B34700", "stroke-width": "2", "stroke-dasharray": "6,4"
      }, svg);
      const t = el("text", {
        x: m.l + 8, y: y - 7, fill: cfg.hLine.color || "#B34700", "font-size": "12", "font-weight": "700"
      }, svg);
      t.textContent = cfg.hLine.label;
    }

    // Optional vertical milestones
    if (Array.isArray(cfg.vIndices)) {
      cfg.vIndices.forEach((vm, k) => {
        if (vm.index < 0 || vm.index >= n) return;
        const x = xOf(vm.index);
        const col = vm.color || "#9E3447";
        el("line", { x1: x, y1: m.t, x2: x, y2: m.t + ph, stroke: col, "stroke-width": "1.8", "stroke-dasharray": "4,4" }, svg);
        const wBox = Math.min(240, Math.max(140, vm.label.length * 6.5 + 16));
        const bx = Math.max(m.l + 4, Math.min(x + 6, W - m.r - wBox - 4));
        const by = m.t + 6 + (k % 3) * 26;
        el("rect", { x: bx, y: by, width: wBox, height: 22, fill: "#FFF8F2", stroke: col, "stroke-width": "1" }, svg);
        const tl = el("text", { x: bx + 7, y: by + 15, fill: col, "font-size": "11", "font-weight": "700" }, svg);
        tl.textContent = vm.label;
      });
    }

    // Interactive cursor
    const guide = el("line", {
      x1: m.l, y1: m.t, x2: m.l, y2: m.t + ph,
      stroke: "#004488", "stroke-width": "1.5", "stroke-dasharray": "3,3", visibility: "hidden"
    }, svg);
    const dotsG = el("g", { visibility: "hidden" }, svg);
    const dots = cfg.series.map((s) => el("circle", {
      r: "4.5", fill: s.type === "bar" ? "#004488" : s.color, stroke: "#FFFFFF", "stroke-width": "1.5"
    }, dotsG));

    const status = h("div", "ucr-chart-status", "Pase el cursor, toque el gráfico o use las flechas ←/→ para inspeccionar cada semana.", host);
    status.setAttribute("role", "status");
    status.setAttribute("aria-live", "polite");

    let cur = n - 1;
    function showAt(i) {
      cur = Math.max(0, Math.min(n - 1, i));
      const x = xOf(cur);
      guide.setAttribute("x1", x.toFixed(1));
      guide.setAttribute("x2", x.toFixed(1));
      guide.setAttribute("visibility", "visible");
      dotsG.setAttribute("visibility", "visible");

      const parts = [cfg.xFull ? cfg.xFull[cur] : xLabels[cur]];
      cfg.series.forEach((s, idx) => {
        const v = s.values[cur];
        if (v !== null && v !== undefined && Number.isFinite(v) && (!isLog || v > 0)) {
          dots[idx].setAttribute("cx", x.toFixed(1));
          dots[idx].setAttribute("cy", yOf(v).toFixed(1));
          dots[idx].setAttribute("visibility", "visible");
          parts.push(`${s.name}: ${fmt(v, s.decimals || 0)}`);
        } else {
          dots[idx].setAttribute("visibility", "hidden");
          parts.push(`${s.name}: NA (sin dato)`);
        }
      });
      status.textContent = parts.join(" · ");
    }

    const overlay = el("rect", {
      x: m.l, y: m.t, width: pw, height: ph, fill: "transparent", style: "cursor:crosshair;"
    }, svg);

    function fromClientX(clientX) {
      const rect = svg.getBoundingClientRect();
      const svgX = ((clientX - rect.left) / Math.max(1, rect.width)) * W;
      const frac = (svgX - m.l) / pw;
      showAt(Math.round(frac * (n - 1)));
    }
    overlay.addEventListener("mousemove", (ev) => fromClientX(ev.clientX));
    overlay.addEventListener("touchstart", (ev) => { if (ev.touches[0]) fromClientX(ev.touches[0].clientX); }, { passive: true });
    overlay.addEventListener("touchmove", (ev) => { if (ev.touches[0]) fromClientX(ev.touches[0].clientX); }, { passive: true });
    svg.addEventListener("keydown", (ev) => {
      if (ev.key === "ArrowRight") { ev.preventDefault(); showAt(cur + 1); }
      else if (ev.key === "ArrowLeft") { ev.preventDefault(); showAt(cur - 1); }
      else if (ev.key === "Home") { ev.preventDefault(); showAt(0); }
      else if (ev.key === "End") { ev.preventDefault(); showAt(n - 1); }
    });
  }

  // ============================================================================
  // STATISTICAL & COMPARTMENTAL COMPUTATIONS (PURE LOCAL JS)
  // ============================================================================
  function movingAverage(arr, win) {
    const out = new Array(arr.length).fill(null);
    for (let i = 0; i < arr.length; i++) {
      let sum = 0, cnt = 0;
      const lo = Math.max(0, i - win + 1);
      for (let j = lo; j <= i; j++) {
        if (arr[j] !== null && Number.isFinite(arr[j])) { sum += arr[j]; cnt++; }
      }
      if (cnt >= Math.max(1, Math.ceil(win * 0.5))) out[i] = sum / cnt;
    }
    return out;
  }

  // Weekly approximate Rt via Cori/EpiEstim discrete renewal (serial interval ~ 5 days -> ~0.71 weeks;
  // using weekly kernel weights w1 = 0.72, w2 = 0.28 over sliding window tau weeks)
  function computeWeeklyRt(cases, tau) {
    const n = cases.length;
    const rt = new Array(n).fill(null);
    const w1 = 0.72, w2 = 0.28;
    for (let t = Math.max(2, tau); t < n; t++) {
      let num = 0, den = 0, valid = 0;
      for (let k = t - tau + 1; k <= t; k++) {
        const it = cases[k];
        const i1 = cases[k - 1];
        const i2 = cases[k - 2];
        if (it !== null && i1 !== null && i2 !== null && Number.isFinite(it) && Number.isFinite(i1) && Number.isFinite(i2)) {
          num += it;
          den += (w1 * i1 + w2 * i2);
          valid++;
        }
      }
      if (valid >= Math.max(2, Math.ceil(tau * 0.5)) && den >= 10) {
        // Gamma prior (a=1, b=1) Bayesian posterior mean for weekly Rt
        const est = (1 + num) / (1 + den);
        rt[t] = Math.min(3.5, Math.max(0.1, est));
      }
    }
    return rt;
  }

  // Weekly SEIRS RK4 simulation (step = 1 day, aggregated to 7-day weekly new infections & detected cases)
  function simulateSeirsWeekly(params) {
    const N = params.N || 5220000;
    const weeks = params.weeks || 26;
    const days = weeks * 7;
    const sigma = 1 / params.incDays;
    const gamma = 1 / params.infDays;
    const omega = params.waneDays > 0 ? (1 / params.waneDays) : 0; // immunity waning rate
    const beta = params.r0 * gamma;
    const det = params.detectFrac; // fraction of true infections detected in surveillance

    // Initialize from observed weekly cases at anchor
    const I0 = Math.max(1, (params.anchorCases / Math.max(0.01, det)) * (params.infDays / 7));
    const E0 = I0 * (params.incDays / params.infDays);
    const S0 = Math.max(100, N * params.suscFrac - I0 - E0);
    const R0_comp = Math.max(0, N - S0 - E0 - I0);

    let y = [S0, E0, I0, R0_comp];
    const deriv = (st) => {
      const [S, E, I, R] = st;
      const inf = (beta * S * I) / N;
      return [
        -inf + omega * R,
        inf - sigma * E,
        sigma * E - gamma * I,
        gamma * I - omega * R
      ];
    };

    const weeklyDetected = [];
    const weeklyTrue = [];
    const weeklyReff = [];
    let accNew = 0;

    for (let d = 1; d <= days; d++) {
      const dt = 0.5;
      for (let sub = 0; sub < 2; sub++) {
        const k1 = deriv(y);
        const y2 = y.map((v, i) => v + 0.5 * dt * k1[i]);
        const k2 = deriv(y2);
        const y3 = y.map((v, i) => v + 0.5 * dt * k2[i]);
        const k3 = deriv(y3);
        const y4 = y.map((v, i) => v + dt * k3[i]);
        const k4 = deriv(y4);
        const newInc = sigma * y[1] * dt;
        accNew += Math.max(0, newInc);
        y = y.map((v, i) => Math.max(0, v + (dt / 6) * (k1[i] + 2 * k2[i] + 2 * k3[i] + k4[i])));
      }
      if (d % 7 === 0) {
        weeklyTrue.push(Math.round(accNew));
        weeklyDetected.push(Math.round(accNew * det));
        weeklyReff.push(params.r0 * (y[0] / N));
        accNew = 0;
      }
    }
    return { weeklyDetected, weeklyTrue, weeklyReff };
  }

  // ============================================================================
  // INIT MODULE
  // ============================================================================
  function initLab(jsonId, hostId) {
    const srcEl = document.getElementById(jsonId);
    const root = document.getElementById(hostId);
    if (!srcEl || !root) return;
    const data = JSON.parse(srcEl.textContent);
    const series = data.series || [];
    if (!series.length) return;

    root.textContent = "";

    // Top tab switcher
    const nav = h("div", "lab-tabs", null, root);
    nav.setAttribute("role", "tablist");
    nav.setAttribute("aria-label", "Módulos de análisis de serie completa 2020–2026");

    const panels = {};
    const tabBtns = {};
    const defs = [
      { id: "ts", label: "1. Serie Completa 2020–2026, Tendencia y Rt Semanal" },
      { id: "seirs", label: "2. Escenarios Compartimentales SEIRS (Re-emergencia / PJ.2.1)" }
    ];

    defs.forEach((d, idx) => {
      const btn = h("button", "lab-tab-btn" + (idx === 0 ? " is-active" : ""), d.label, nav);
      btn.type = "button";
      btn.setAttribute("role", "tab");
      btn.setAttribute("aria-selected", idx === 0 ? "true" : "false");
      btn.id = `cont-tab-${d.id}`;
      tabBtns[d.id] = btn;

      const pan = h("div", "lab-panel", null, root);
      pan.setAttribute("role", "tabpanel");
      pan.setAttribute("aria-labelledby", btn.id);
      pan.style.display = idx === 0 ? "block" : "none";
      panels[d.id] = pan;

      btn.addEventListener("click", () => {
        for (const k of Object.keys(panels)) {
          const active = k === d.id;
          panels[k].style.display = active ? "block" : "none";
          tabBtns[k].classList.toggle("is-active", active);
          tabBtns[k].setAttribute("aria-selected", active ? "true" : "false");
        }
      });
    });

    // --------------------------------------------------------------------------
    // TAB 1: FULL TIME SERIES 2020–2026 + MOVING AVERAGE + WEEKLY Rt
    // --------------------------------------------------------------------------
    const pTs = panels.ts;
    const barTs = h("div", "buscador-controles", null, pTs);

    const wBox = h("div", null, null, barTs);
    const wLbl = h("label", null, "Ventana temporal de análisis", wBox);
    wLbl.setAttribute("for", "cont-ts-win");
    const wSel = h("select", null, null, wBox);
    wSel.id = "cont-ts-win";
    [
      { v: "all", t: "Serie completa (2020–2026 · 353 SE)" },
      { v: "post", t: "Post-Apagón + Continuidad (Jun 2022–2026)" },
      { v: "minsa", t: "Continuidad Boletines MINSA (2024–2026)" },
      { v: "y2026", t: "Año en curso (2026 · SE 1–48)" }
    ].forEach((o) => {
      const op = h("option", null, o.t, wSel);
      op.value = o.v;
    });

    const scBox = h("div", null, null, barTs);
    const scLbl = h("label", null, "Escala eje vertical (casos)", scBox);
    scLbl.setAttribute("for", "cont-ts-scale");
    const scSel = h("select", null, null, scBox);
    scSel.id = "cont-ts-scale";
    [
      { v: "log", t: "Logarítmica (log10 · recomendada para 2020–2026)" },
      { v: "lin", t: "Lineal (casos semanales absolutos)" }
    ].forEach((o) => {
      const op = h("option", null, o.t, scSel);
      op.value = o.v;
    });

    const maBox = h("div", null, null, barTs);
    const maSlider = makeSlider(maBox, {
      id: "cont-ma-k", label: "Ventana promedio móvil / Rt (SE)",
      min: 2, max: 8, step: 1, value: 4,
      fmt: (v) => `${v} SE`,
      onChange: () => updateTs()
    });

    const tsKpis = h("div", "kpi-grid", null, pTs);
    tsKpis.style.marginTop = "0.8rem";
    const chartCasesHost = h("div", null, null, pTs);
    const rtTitle = h("h4", null, "Estimación exploratoria de Rt semanal sobre la ventana seleccionada (ventana móvil bayesiana)", pTs);
    rtTitle.style.marginTop = "1.2rem";
    const chartRtHost = h("div", null, null, pTs);

    const tsActions = h("div", null, null, pTs);
    tsActions.style.marginTop = "0.8rem";
    const btnDlTs = h("button", "btn-ucr-sec", "Descargar serie analítica + tendencia + Rt (CSV)", tsActions);
    btnDlTs.type = "button";

    let lastExportTs = [];
    function updateTs() {
      const winMode = wSel.value;
      const isLog = scSel.value === "log";
      const k = maSlider.getValue();

      const sub = series.filter((r) => {
        if (winMode === "post") return r.fecha_inicio >= "2022-06-01";
        if (winMode === "minsa") return r.anio_epi >= 2024;
        if (winMode === "y2026") return r.anio_epi === 2026;
        return true;
      });

      const cases = sub.map((r) => (r.casos !== null && r.casos !== undefined ? Number(r.casos) : null));
      const ma = movingAverage(cases, k);
      const rt = computeWeeklyRt(cases, k);

      const xLabels = sub.map((r) => r.clave_se);
      const xFull = sub.map((r) => `${r.clave_se} (${r.fecha_inicio}) [${r.regimen_lbl}]`);

      const validCases = cases.filter((v) => v !== null);
      const totCases = validCases.reduce((a, b) => a + b, 0);
      const peakVal = validCases.length ? Math.max(...validCases) : 0;
      const peakIdx = cases.indexOf(peakVal);
      const validRt = rt.filter((v) => v !== null);
      const lastRt = validRt.length ? validRt[validRt.length - 1] : null;
      const naCount = cases.length - validCases.length;

      tsKpis.textContent = "";
      [
        { lbl: "Semanas en ventana", val: `${sub.length} SE`, meta: `${validCases.length} con dato · ${naCount} NA (R8)` },
        { lbl: "Casos sumados (ventana)", val: fmt(totCases, 0), meta: `${sub[0].clave_se} a ${sub[sub.length - 1].clave_se}` },
        { lbl: "Pico semanal en ventana", val: fmt(peakVal, 0), meta: peakIdx >= 0 ? sub[peakIdx].clave_se : "—" },
        { lbl: `Rt semanal reciente (${k} SE)`, val: lastRt !== null ? fmt(lastRt, 2) : "—", meta: lastRt !== null ? (lastRt >= 1 ? "Expansión / rebote (≥ 1.0)" : "Contracción (< 1.0)") : "Datos insuficientes" }
      ].forEach((c) => {
        const card = h("div", "kpi-card", null, tsKpis);
        h("div", "kpi-label", c.lbl, card);
        h("div", "kpi-value", c.val, card);
        h("div", "kpi-meta", c.meta, card);
      });

      const vIndices = [];
      const iApagon = sub.findIndex((r) => r.fecha_inicio >= "2022-05-31");
      if (iApagon > 2 && winMode === "all") vIndices.push({ index: iApagon, color: "#9E3447", label: "Ciberataque CCSS (May 2022)" });
      const iCont = sub.findIndex((r) => r.fuente_serie === "producto17_boletines_minsa");
      if (iCont > 2 && iCont < sub.length - 2) vIndices.push({ index: iCont, color: "#146C4B", label: "Continuidad MINSA (Set 2024)" });
      const iV26 = sub.findIndex((r) => r.regimen_vigilancia === "vigilancia_rutinaria_minsa_v2026");
      if (iV26 > 2 && iV26 < sub.length - 2 && (winMode === "minsa" || winMode === "y2026")) {
        vIndices.push({ index: iV26, color: "#882255", label: "Nueva plantilla MINSA (SE 36 2026)" });
      }

      renderSvgChart(chartCasesHost, {
        xLabels, xFull, logScale: isLog,
        yTitle: isLog ? "Casos semanales (escala log10)" : "Casos confirmados por semana",
        ariaLabel: `Serie semanal COVID-19 ${sub[0].clave_se} a ${sub[sub.length - 1].clave_se} con promedio móvil de ${k} semanas`,
        vIndices,
        series: [
          { name: "Casos semanales observados", type: "bar", color: "rgba(0, 114, 178, 0.35)", values: cases, decimals: 0 },
          { name: `Promedio móvil (${k} SE)`, type: "line", color: "#004488", width: 2.6, values: ma, decimals: 1 }
        ]
      });

      renderSvgChart(chartRtHost, {
        xLabels, xFull, yMin: 0, yMax: 3.0, yDecimals: 2,
        yTitle: "Rt semanal estimado",
        ariaLabel: `Estimación de número reproductivo efectivo semanal Rt sobre ventana de ${k} semanas`,
        hLine: { value: 1.0, color: "#B34700", label: "Umbral epidémico Rt = 1.0" },
        vIndices,
        series: [
          { name: `Rt semanal (ventana ${k} SE)`, type: "line", color: "#882255", width: 2.5, values: rt, decimals: 2 }
        ]
      });

      lastExportTs = sub.map((r, i) => [
        r.clave_se, r.anio_epi, r.semana_epidem, r.fecha_inicio, r.regimen_vigilancia,
        cases[i] ?? "", ma[i] !== null ? ma[i].toFixed(2) : "", rt[i] !== null ? rt[i].toFixed(3) : ""
      ]);
    }

    wSel.addEventListener("change", updateTs);
    scSel.addEventListener("change", updateTs);
    btnDlTs.addEventListener("click", () => {
      downloadCsv("covid19_cr_serie_tendencia_rt_2020_2026.csv",
        ["clave_se", "anio_epi", "semana_epidem", "fecha_inicio", "regimen_vigilancia", "casos_semanales", "promedio_movil", "rt_semanal"],
        lastExportTs);
    });
    updateTs();

    // --------------------------------------------------------------------------
    // TAB 2: SEIRS COMPARTMENTAL EXPLORER ANCHORED ON REAL 2024–2026 DATA
    // --------------------------------------------------------------------------
    const pSeir = panels.seirs;
    const noteS = h("div", "banner-alerta-corte", null, pSeir);
    const strongN = h("strong", null, "Escenario exploratorio SEIRS (RK4 semanal · no constituye pronóstico oficial): ", noteS);
    noteS.appendChild(document.createTextNode(
      "Este simulador ancla el modelo compartimental S→E→I→R→S sobre el último corte validado de Costa Rica (SE 46 de 2026 = 78 casos notificados) o ventanas previas de 2024–2026 para explorar la sensibilidad ante cambios de transmisibilidad (R0), escape inmune (fracción susceptible S0) y fracción de detección de pruebas."
    ));

    const gridCtl = h("div", "lab-controls-grid", null, pSeir);
    const ancBox = h("div", "lab-control", null, gridCtl);
    const ancLbl = h("label", null, "Escenario predefinido / Punto de anclaje", ancBox);
    ancLbl.setAttribute("for", "seirs-preset");
    const ancSel = h("select", null, null, ancBox);
    ancSel.id = "seirs-preset";
    [
      { v: "base2026", t: "Base Endémica SE 46 2026 (78 casos · R0=1.25 · S0=18%)" },
      { v: "pj21_mod", t: "Escape inmune moderado PJ.2.1 (R0=1.45 · S0=28%)" },
      { v: "pj21_alto", t: "Ola estacional alta / baja vacunación (R0=1.70 · S0=35%)" },
      { v: "control", t: "Contracción / alta inmunidad híbrida (R0=1.05 · S0=12%)" }
    ].forEach((o) => { const op = h("option", null, o.t, ancSel); op.value = o.v; });

    const sR0 = makeSlider(gridCtl, { id: "seirs-r0", label: "Número reproductivo base (R0)", min: 0.7, max: 2.4, step: 0.05, value: 1.25, fmt: (v) => v.toFixed(2), onChange: () => runSeirs() });
    const sS0 = makeSlider(gridCtl, { id: "seirs-s0", label: "Fracción susceptible efectiva (S0)", min: 0.05, max: 0.60, step: 0.01, value: 0.18, fmt: (v) => `${Math.round(v * 100)}%`, onChange: () => runSeirs() });
    const sDet = makeSlider(gridCtl, { id: "seirs-det", label: "Fracción de infecciones detectadas", min: 0.02, max: 0.40, step: 0.01, value: 0.08, fmt: (v) => `${Math.round(v * 100)}%`, hint: "Refleja volumen actual de pruebas y notificación", onChange: () => runSeirs() });
    const sWane = makeSlider(gridCtl, { id: "seirs-wane", label: "Duración media de inmunidad (días)", min: 120, max: 730, step: 15, value: 300, fmt: (v) => `${v} d`, onChange: () => runSeirs() });
    const sHor = makeSlider(gridCtl, { id: "seirs-hor", label: "Horizonte de simulación (semanas)", min: 12, max: 52, step: 2, value: 26, fmt: (v) => `${v} SE`, onChange: () => runSeirs() });

    const seirKpis = h("div", "kpi-grid", null, pSeir);
    seirKpis.style.marginTop = "0.8rem";
    const seirChartHost = h("div", null, null, pSeir);
    const seirAct = h("div", null, null, pSeir);
    seirAct.style.marginTop = "0.8rem";
    const btnDlSeir = h("button", "btn-ucr-sec", "Descargar simulación SEIRS semanal (CSV)", seirAct);
    btnDlSeir.type = "button";

    // Take last 16 observed weeks of 2026 as historical context before simulation
    const ctxObs = series.filter((r) => r.anio_epi === 2026 && r.semana_epidem >= 31 && r.semana_epidem <= 46);
    const lastObsValid = [...ctxObs].reverse().find((r) => r.casos !== null) || { casos: 78, clave_se: "2026-SE46" };

    let lastSeirExport = [];
    function runSeirs() {
      const r0 = sR0.getValue();
      const s0 = sS0.getValue();
      const det = sDet.getValue();
      const wane = sWane.getValue();
      const hor = sHor.getValue();
      const sim = simulateSeirsWeekly({
        N: 5220000,
        anchorCases: Number(lastObsValid.casos || 78),
        r0, suscFrac: s0, detectFrac: det,
        incDays: 3.5, infDays: 6.5, waneDays: wane, weeks: hor
      });

      const reff0 = r0 * s0;
      const peakDet = Math.max(...sim.weeklyDetected);
      const peakWk = sim.weeklyDetected.indexOf(peakDet) + 1;
      const cumDet = sim.weeklyDetected.reduce((a, b) => a + b, 0);
      const cumTrue = sim.weeklyTrue.reduce((a, b) => a + b, 0);

      seirKpis.textContent = "";
      [
        { lbl: "Reff inicial (R0 × S0)", val: reff0.toFixed(2), meta: reff0 >= 1 ? "Crecimiento epidémico inicial" : "Trayectoria endémica controlada" },
        { lbl: "Pico semanal detectado", val: fmt(peakDet, 0), meta: `En semana +${peakWk} del horizonte` },
        { lbl: `Casos detectados (${hor} SE)`, val: fmt(cumDet, 0), meta: `Con detección estimada del ${Math.round(det * 100)}%` },
        { lbl: `Infecciones totales (${hor} SE)`, val: fmt(cumTrue, 0), meta: "Incluye asintomáticos y no testeados" }
      ].forEach((c) => {
        const card = h("div", "kpi-card", null, seirKpis);
        h("div", "kpi-label", c.lbl, card);
        h("div", "kpi-value", c.val, card);
        h("div", "kpi-meta", c.meta, card);
      });

      const xLabels = [];
      const xFull = [];
      const obsVals = [];
      const simVals = [];
      ctxObs.forEach((r) => {
        xLabels.push(r.clave_se);
        xFull.push(`${r.clave_se} (Observado MINSA)`);
        obsVals.push(r.casos !== null ? Number(r.casos) : null);
        simVals.push(null);
      });
      // Bridge anchor point
      if (obsVals.length && simVals.length) {
        simVals[simVals.length - 1] = Number(lastObsValid.casos || 78);
      }
      for (let w = 1; w <= hor; w++) {
        xLabels.push(`+${w} SE`);
        xFull.push(`Semana proyectada +${w} (Escenario SEIRS)`);
        obsVals.push(null);
        simVals.push(sim.weeklyDetected[w - 1]);
      }

      renderSvgChart(seirChartHost, {
        xLabels, xFull, logScale: false,
        yTitle: "Casos detectados por semana",
        ariaLabel: "Comparación de casos semanales observados 2026 con escenario compartimental SEIRS",
        vIndices: [{ index: ctxObs.length - 1, color: "#9E3447", label: `Anclaje ${lastObsValid.clave_se} (${lastObsValid.casos} casos)` }],
        series: [
          { name: "Observado MINSA (2026 SE 31–46)", type: "bar", color: "rgba(0, 114, 178, 0.45)", values: obsVals, decimals: 0 },
          { name: "Escenario SEIRS (casos detectados)", type: "line", color: "#B34700", width: 2.8, dash: "6,3", values: simVals, decimals: 0 }
        ]
      });

      lastSeirExport = sim.weeklyDetected.map((v, i) => [
        i + 1, v, sim.weeklyTrue[i], sim.weeklyReff[i].toFixed(3), r0, s0, det, wane
      ]);
    }

    ancSel.addEventListener("change", () => {
      const p = ancSel.value;
      if (p === "base2026") { sR0.setValue(1.25); sS0.setValue(0.18); sDet.setValue(0.08); sWane.setValue(300); }
      else if (p === "pj21_mod") { sR0.setValue(1.45); sS0.setValue(0.28); sDet.setValue(0.08); sWane.setValue(240); }
      else if (p === "pj21_alto") { sR0.setValue(1.70); sS0.setValue(0.35); sDet.setValue(0.08); sWane.setValue(180); }
      else if (p === "control") { sR0.setValue(1.05); sS0.setValue(0.12); sDet.setValue(0.08); sWane.setValue(360); }
      runSeirs();
    });
    btnDlSeir.addEventListener("click", () => {
      downloadCsv("simulacion_seirs_covid19_cr_2026.csv",
        ["semana_horizonte", "casos_detectados_sim", "infecciones_totales_sim", "reff_semanal", "r0", "s0_susceptible", "fraccion_deteccion", "inmunidad_dias"],
        lastSeirExport);
    });
    runSeirs();
  }

  window.UCRContinuidadModelos = { initLab };
})();

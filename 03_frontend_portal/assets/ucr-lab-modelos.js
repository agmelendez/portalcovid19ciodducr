/* ============================================================================
 * UCR-CIOdD Laboratorio Interactivo de Modelos Epidemiológicos (100% Local)
 * Modelos oficiales CIOdD-UCR:
 *   1) SEAIHR (RK4 en vivo · covid_SEAIHR_bueno_gr.R · N = 5,111,221)
 *   2) Curva Generalizada de Richards / Logística / Gompertz sobre 6 olas reales
 *   3) Simulador de Rt, Tiempo de Duplicación y Contraste Histórico CR
 * Licencia: GNU GPL-3.0-only | 0 jQuery | 0 CDN | 0 innerHTML (CWE-79 safe)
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
        const s = String(c ?? "");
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

    function setValue(v) {
      inp.value = String(v);
      valEl.textContent = cfg.fmt ? cfg.fmt(Number(v)) : String(v);
    }

    inp.addEventListener("input", () => {
      const v = Number(inp.value);
      valEl.textContent = cfg.fmt ? cfg.fmt(v) : String(v);
      cfg.onChange(v);
    });

    return { inp, setValue, getValue: () => Number(inp.value) };
  }

  function renderInteractiveSvg(host, cfg) {
    host.textContent = "";
    const W = 900, H = 365;
    const m = { t: 26, r: 22, b: 52, l: 96 };
    const pw = W - m.l - m.r;
    const ph = H - m.t - m.b;
    const xLabels = cfg.xLabels || [];
    const n = xLabels.length;
    if (!n) return;

    const xOf = (i) => m.l + (n === 1 ? pw / 2 : (i / (n - 1)) * pw);
    let yMax = cfg.yMax || 0;
    if (!yMax) {
      for (const s of cfg.series) {
        for (const v of s.values) {
          if (v !== null && v !== undefined && Number.isFinite(v) && v > yMax) yMax = v;
        }
      }
      if (cfg.hLine && cfg.hLine.value > yMax) yMax = cfg.hLine.value * 1.1;
      yMax = niceMax(yMax * 1.08);
    }
    const yMin = cfg.yMin || 0;
    const yOf = (v) => m.t + ph - ((Math.max(yMin, Math.min(yMax, v)) - yMin) / (yMax - yMin)) * ph;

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
      "aria-label": `${cfg.ariaLabel || "Simulación epidemiológica"}. Use las flechas izquierda y derecha para recorrer los puntos.`
    }, wrap);

    // Y grid & ticks
    for (let t = 0; t <= 5; t++) {
      const val = yMin + (t / 5) * (yMax - yMin);
      const y = yOf(val);
      el("line", { x1: m.l, y1: y, x2: W - m.r, y2: y, stroke: "#E6E6E6", "stroke-width": "1" }, svg);
      const lbl = el("text", { x: m.l - 9, y: y + 4, "text-anchor": "end", fill: "#333333", "font-size": "12" }, svg);
      lbl.textContent = fmt(val, cfg.yDecimals || 0);
    }

    // X ticks
    const xCount = Math.min(7, n);
    for (let k = 0; k < xCount; k++) {
      const idx = Math.round((k / Math.max(1, xCount - 1)) * (n - 1));
      const x = xOf(idx);
      el("line", { x1: x, y1: m.t + ph, x2: x, y2: m.t + ph + 6, stroke: "#666666", "stroke-width": "1" }, svg);
      const lbl = el("text", { x, y: m.t + ph + 21, "text-anchor": "middle", fill: "#333333", "font-size": "12" }, svg);
      lbl.textContent = String(xLabels[idx]);
    }

    el("line", { x1: m.l, y1: m.t, x2: m.l, y2: m.t + ph, stroke: "#666666", "stroke-width": "1.2" }, svg);
    el("line", { x1: m.l, y1: m.t + ph, x2: W - m.r, y2: m.t + ph, stroke: "#666666", "stroke-width": "1.2" }, svg);

    if (cfg.yTitle) {
      const yt = el("text", {
        x: 18, y: m.t + ph / 2, "text-anchor": "middle",
        transform: `rotate(-90 18 ${m.t + ph / 2})`,
        fill: "#1A1A1A", "font-size": "13", "font-weight": "700"
      }, svg);
      yt.textContent = cfg.yTitle;
    }

    // Bars
    for (const s of cfg.series) {
      if (s.type !== "bar") continue;
      const bw = Math.max(1.5, pw / n);
      for (let i = 0; i < n; i++) {
        const v = s.values[i];
        if (v === null || v === undefined || !Number.isFinite(v) || v <= 0) continue;
        const y = yOf(v);
        el("rect", {
          x: (xOf(i) - bw / 2).toFixed(1),
          y: y.toFixed(1),
          width: bw.toFixed(1),
          height: Math.max(0.5, m.t + ph - y).toFixed(1),
          fill: s.color
        }, svg);
      }
    }

    // Lines
    for (const s of cfg.series) {
      if (s.type === "bar") continue;
      let d = "";
      let open = false;
      for (let i = 0; i < n; i++) {
        const v = s.values[i];
        if (v === null || v === undefined || !Number.isFinite(v)) { open = false; continue; }
        d += (open ? "L" : "M") + xOf(i).toFixed(1) + "," + yOf(v).toFixed(1) + " ";
        open = true;
      }
      if (d) {
        el("path", {
          d: d.trim(), fill: "none", stroke: s.color,
          "stroke-width": s.width || 2.6,
          "stroke-dasharray": s.dash || null,
          "stroke-linejoin": "round"
        }, svg);
      }
    }

    if (cfg.hLine) {
      const y = yOf(cfg.hLine.value);
      el("line", {
        x1: m.l, y1: y, x2: W - m.r, y2: y,
        stroke: cfg.hLine.color || "#B34700", "stroke-width": "2", "stroke-dasharray": "6,4"
      }, svg);
      const t = el("text", {
        x: m.l + 8, y: Math.max(m.t + 14, y - 7),
        fill: cfg.hLine.color || "#B34700", "font-size": "12", "font-weight": "700"
      }, svg);
      t.textContent = cfg.hLine.label;
    }

    const guide = el("line", {
      x1: m.l, y1: m.t, x2: m.l, y2: m.t + ph,
      stroke: "#004488", "stroke-width": "1.5", "stroke-dasharray": "3,3", visibility: "hidden"
    }, svg);
    const dotsG = el("g", { visibility: "hidden" }, svg);
    const dots = cfg.series.map((s) => el("circle", {
      r: "4.5", fill: s.type === "bar" ? "#004488" : s.color, stroke: "#FFFFFF", "stroke-width": "1.5"
    }, dotsG));

    const status = h("div", "ucr-chart-readout", "Pase el cursor, toque el gráfico o use ← / → para explorar los valores simulados.", host);
    status.setAttribute("role", "status");
    status.setAttribute("aria-live", "polite");

    let activeIdx = Math.floor(n / 2);
    function show(idx) {
      activeIdx = Math.max(0, Math.min(n - 1, idx));
      const gx = xOf(activeIdx);
      guide.setAttribute("x1", gx.toFixed(1));
      guide.setAttribute("x2", gx.toFixed(1));
      guide.setAttribute("visibility", "visible");
      dotsG.setAttribute("visibility", "visible");

      const parts = [`${cfg.xPrefix || "Día"}: ${xLabels[activeIdx]}`];
      cfg.series.forEach((s, si) => {
        const v = s.values[activeIdx];
        if (v !== null && v !== undefined && Number.isFinite(v)) {
          parts.push(`${s.name}: ${fmt(v, s.decimals ?? cfg.yDecimals ?? 0)}`);
          dots[si].setAttribute("cx", gx.toFixed(1));
          dots[si].setAttribute("cy", yOf(v).toFixed(1));
          dots[si].setAttribute("visibility", "visible");
        } else {
          dots[si].setAttribute("visibility", "hidden");
        }
      });
      status.textContent = parts.join("  |  ");
    }

    function idxFromX(clientX) {
      const r = svg.getBoundingClientRect();
      if (!r.width) return activeIdx;
      const sx = ((clientX - r.left) / r.width) * W;
      return Math.round(Math.max(0, Math.min(1, (sx - m.l) / pw)) * (n - 1));
    }

    const hit = el("rect", { x: m.l, y: m.t, width: pw, height: ph, fill: "transparent", style: "cursor:crosshair;" }, svg);
    hit.addEventListener("pointermove", (e) => show(idxFromX(e.clientX)));
    hit.addEventListener("pointerdown", (e) => show(idxFromX(e.clientX)));
    hit.addEventListener("touchstart", (e) => { if (e.touches && e.touches.length) show(idxFromX(e.touches[0].clientX)); }, { passive: true });
    hit.addEventListener("touchmove", (e) => { if (e.touches && e.touches.length) show(idxFromX(e.touches[0].clientX)); }, { passive: true });
    hit.addEventListener("mouseleave", () => { guide.setAttribute("visibility", "hidden"); dotsG.setAttribute("visibility", "hidden"); });
    svg.addEventListener("focus", () => show(activeIdx));
    svg.addEventListener("keydown", (e) => {
      const step = e.shiftKey ? 10 : 1;
      if (e.key === "ArrowRight") { e.preventDefault(); show(activeIdx + step); }
      else if (e.key === "ArrowLeft") { e.preventDefault(); show(activeIdx - step); }
      else if (e.key === "Home") { e.preventDefault(); show(0); }
      else if (e.key === "End") { e.preventDefault(); show(n - 1); }
    });
  }

  // =========================================================================
  // 1. SIMULADOR SEAIHR (RK4 — Ecuaciones exactas CIOdD-UCR)
  // =========================================================================
  function solveSEAIHR(p) {
    const N = 5111221;
    const sigma = 1 / 5.5;
    const kRec = 1 / 12;
    const gamma = 0.45;
    const lambda = 1 / 7;
    const delta = 1 / 12;
    const days = p.days || 220;
    const dt = 0.25;
    const steps = Math.round(1 / dt);

    const immune0 = N * (p.vacPct / 100);
    const I0 = 250;
    let y = [Math.max(0, N - immune0 - I0 * 2.5), I0 * 1.5, I0, I0, 15, immune0];

    function deriv(st) {
      const [S, E, A, I, H] = st;
      const force = p.l * p.beta * S * (0.65 * A + I + 0.35 * H) / N;
      const dS = -force;
      const dE = force - (sigma + p.d) * E;
      const dA = (1 - gamma) * sigma * E - (kRec + p.d) * A;
      const dI = gamma * sigma * E - p.pH * lambda * I - (1 - p.pH) * (kRec + p.d) * I;
      const dH = p.pH * lambda * I - (kRec + delta + p.d) * H;
      const dR = kRec * (A + (1 - p.pH) * I + H) + p.d * (E + A + I + H) + delta * H;
      return [dS, dE, dA, dI, dH, dR];
    }

    const out = { days: [], S: [], E: [], A: [], I: [], H: [], UCI: [], R: [] };
    for (let day = 0; day <= days; day++) {
      out.days.push(`Día ${day}`);
      out.S.push(Math.round(y[0]));
      out.E.push(Math.round(y[1]));
      out.A.push(Math.round(y[2]));
      out.I.push(Math.round(y[3]));
      out.H.push(Math.round(y[4]));
      out.UCI.push(Math.round(y[4] * 0.24));
      out.R.push(Math.round(y[5]));
      for (let s = 0; s < steps; s++) {
        const k1 = deriv(y);
        const y2 = y.map((v, i) => Math.max(0, v + 0.5 * dt * k1[i]));
        const k2 = deriv(y2);
        const y3 = y.map((v, i) => Math.max(0, v + 0.5 * dt * k2[i]));
        const k3 = deriv(y3);
        const y4 = y.map((v, i) => Math.max(0, v + dt * k3[i]));
        const k4 = deriv(y4);
        y = y.map((v, i) => Math.max(0, v + (dt / 6) * (k1[i] + 2 * k2[i] + 2 * k3[i] + k4[i])));
      }
    }
    const sFrac0 = Math.max(0, (N - immune0) / N);
    const effExitA = kRec + p.d;
    const effExitI = p.pH * lambda + (1 - p.pH) * (kRec + p.d);
    const rEff0 = (p.l * p.beta * sFrac0 * (sigma / (sigma + p.d))) *
      ((1 - gamma) * 0.65 / effExitA + gamma / effExitI);
    out.rEff0 = rEff0;
    out.totalInfected = Math.max(0, Math.round((N - immune0) - out.S[out.S.length - 1]));
    return out;
  }

  function buildSeaihrTab(root) {
    const intro = h("p", "lab-desc", "Resuelve en vivo en tu navegador (método Runge-Kutta RK4) el sistema de 6 compartimentos SEAIHR del CIOdD-UCR para la población de Costa Rica (N = 5,111,221). Ajusta los controles o selecciona un escenario histórico para observar el impacto en contagios y ocupación hospitalaria/UCI.", root);
    void intro;

    const presetsBar = h("div", "lab-presets", null, root);
    const presets = [
      { name: "Mitigación moderada (Ola 1–2)", beta: 0.42, l: 0.68, d: 0.03, vac: 0,  pH: 0.055 },
      { name: "Sin medidas (contrafactual)",   beta: 0.52, l: 1.00, d: 0.00, vac: 0,  pH: 0.065 },
      { name: "Escenario Delta (mayo 2021)",   beta: 0.58, l: 0.72, d: 0.02, vac: 18, pH: 0.060 },
      { name: "Ómicron con vacunación (2022)", beta: 0.92, l: 0.65, d: 0.02, vac: 62, pH: 0.018 }
    ];

    const grid = h("div", "lab-layout", null, root);
    const controls = h("div", "lab-controls-panel", null, grid);
    const stage = h("div", "lab-stage", null, grid);

    const viewBar = h("div", "lab-stage-bar", null, stage);
    const viewGroup = h("div", "ucr-mapa-btn-group", null, viewBar);
    const btnInf = h("button", "btn-ucr", "Curva Sintomáticos / Asintomáticos", viewGroup);
    btnInf.type = "button";
    const btnHosp = h("button", "btn-ucr-sec", "Demanda Hospitalaria (H y UCI)", viewGroup);
    btnHosp.type = "button";
    const btnCsv = h("button", "btn-ucr-sec", "Descargar simulación (CSV)", viewBar);
    btnCsv.type = "button";

    const kpiBar = h("div", "lab-kpis", null, stage);
    const chartHost = h("div", null, null, stage);

    let viewMode = "hosp";
    let lastSim = null;

    const sBeta = makeSlider(controls, { id: "lab-beta", label: "Tasa de transmisión (β)", min: 0.20, max: 1.10, step: 0.02, value: 0.42, fmt: (v) => v.toFixed(2), hint: "Velocidad base de contacto efectivo.", onChange: run });
    const sL    = makeSlider(controls, { id: "lab-l",    label: "Autoprotección ciudadana (l)", min: 0.30, max: 1.00, step: 0.02, value: 0.68, fmt: (v) => `${Math.round(v * 100)}% contacto`, hint: "Menor valor = mayor uso de mascarilla y distanciamiento.", onChange: run });
    const sD    = makeSlider(controls, { id: "lab-d",    label: "Mitigación institucional (d)", min: 0.00, max: 0.14, step: 0.005, value: 0.03, fmt: (v) => v.toFixed(3), hint: "Rastreo, pruebas y aislamiento temprano.", onChange: run });
    const sVac  = makeSlider(controls, { id: "lab-vac",  label: "Inmunidad / vacunación previa", min: 0, max: 75, step: 1, value: 0, fmt: (v) => `${v}%`, hint: "Porcentaje inicial protegido de la población.", onChange: run });
    const sPH   = makeSlider(controls, { id: "lab-ph",   label: "Fracción sintomática hospitalizada", min: 1.0, max: 10.0, step: 0.2, value: 5.5, fmt: (v) => `${v.toFixed(1)}%`, hint: "Proporción de I(t) que requiere hospitalización.", onChange: run });

    for (const pr of presets) {
      const b = h("button", "btn-ucr-sec", pr.name, presetsBar);
      b.type = "button";
      b.addEventListener("click", () => {
        sBeta.setValue(pr.beta);
        sL.setValue(pr.l);
        sD.setValue(pr.d);
        sVac.setValue(pr.vac);
        sPH.setValue((pr.pH * 100).toFixed(1));
        run();
      });
    }

    function setView(mode) {
      viewMode = mode;
      btnInf.className = mode === "inf" ? "btn-ucr" : "btn-ucr-sec";
      btnInf.setAttribute("aria-pressed", mode === "inf" ? "true" : "false");
      btnHosp.className = mode === "hosp" ? "btn-ucr" : "btn-ucr-sec";
      btnHosp.setAttribute("aria-pressed", mode === "hosp" ? "true" : "false");
      run();
    }
    btnInf.addEventListener("click", () => setView("inf"));
    btnHosp.addEventListener("click", () => setView("hosp"));
    btnCsv.addEventListener("click", () => {
      if (!lastSim) return;
      const rows = lastSim.days.map((_, i) => [i, lastSim.S[i], lastSim.E[i], lastSim.A[i], lastSim.I[i], lastSim.H[i], lastSim.UCI[i], lastSim.R[i]]);
      downloadCsv("simulacion_seaihr_ciodd_ucr.csv", ["dia", "S", "E", "A", "I", "H", "UCI_estimada", "R"], rows);
    });

    function run() {
      const sim = solveSEAIHR({
        beta: sBeta.getValue(),
        l: sL.getValue(),
        d: sD.getValue(),
        vacPct: sVac.getValue(),
        pH: sPH.getValue() / 100,
        days: 220
      });
      lastSim = sim;

      const maxI = Math.max(...sim.I);
      const dayPeakI = sim.I.indexOf(maxI);
      const maxH = Math.max(...sim.H);
      const maxUCI = Math.max(...sim.UCI);
      const uciAlert = maxUCI > 545 ? "Supera pico real CR (545)" : "Bajo pico real CR (545)";

      kpiBar.textContent = "";
      const kpis = [
        { lbl: "Reff inicial estimado", val: sim.rEff0.toFixed(2), sub: sim.rEff0 >= 1 ? "Expansión epidémica (Reff > 1)" : "Contención (Reff < 1)", cls: sim.rEff0 >= 1 ? "kpi-alerta" : "kpi-verde" },
        { lbl: "Pico activos sintomáticos (I)", val: fmt(maxI, 0), sub: `Alcanzado en el día ${dayPeakI}`, cls: "" },
        { lbl: "Pico hospitalizados (H)", val: fmt(maxH, 0), sub: `UCI estimada: ${fmt(maxUCI, 0)} camas`, cls: maxUCI > 545 ? "kpi-alerta" : "kpi-purpura" },
        { lbl: "Referencia UCI Costa Rica", val: fmt(maxUCI, 0), sub: uciAlert, cls: maxUCI > 545 ? "kpi-alerta" : "kpi-verde" }
      ];
      for (const k of kpis) {
        const c = h("div", `kpi-card ${k.cls}`.trim(), null, kpiBar);
        h("div", "kpi-label", k.lbl, c);
        h("div", "kpi-value", k.val, c);
        h("div", "kpi-meta", k.sub, c);
      }

      if (viewMode === "inf") {
        renderInteractiveSvg(chartHost, {
          xLabels: sim.days,
          xPrefix: "Simulación",
          yTitle: "Personas activas en el compartimento",
          ariaLabel: "Simulación SEAIHR de personas expuestas, asintomáticas y sintomáticas en Costa Rica",
          series: [
            { name: "Sintomáticos activos I(t)", type: "line", color: "#004488", width: 2.8, values: sim.I },
            { name: "Asintomáticos A(t)",        type: "line", color: "#0072B2", width: 2.3, dash: "6,4", values: sim.A },
            { name: "Expuestos E(t)",            type: "line", color: "#882255", width: 2.0, dash: "3,3", values: sim.E }
          ]
        });
      } else {
        renderInteractiveSvg(chartHost, {
          xLabels: sim.days,
          xPrefix: "Simulación",
          yTitle: "Camas estimadas (Salón + UCI)",
          ariaLabel: "Simulación SEAIHR de demanda hospitalaria y camas UCI comparada contra el pico histórico real de 545 camas UCI en Costa Rica",
          hLine: { value: 545, color: "#B34700", label: "Pico histórico real UCI en Costa Rica (545 camas · 25 may 2021)" },
          series: [
            { name: "Hospitalizados totales H(t)", type: "line", color: "#004488", width: 2.8, values: sim.H },
            { name: "Camas UCI estimadas (~24% H)", type: "line", color: "#B34700", width: 2.6, values: sim.UCI }
          ]
        });
      }
    }

    setView("hosp");
  }

  // =========================================================================
  // 2. SIMULADOR CURVA DE RICHARDS / LOGÍSTICA / GOMPERTZ SOBRE OLAS REALES CR
  // =========================================================================
  function richardsCum(t, A, k, i, m) {
    const expTerm = Math.exp(-k * (t - i));
    const base = 1 + m * expTerm;
    if (base <= 1e-9) return 0;
    return A / Math.pow(base, 1 / m);
  }

  function fitRichardsToWave(obsCum) {
    const n = obsCum.length;
    const maxObs = Math.max(...obsCum, 10);
    // Estimate rough inflection point from max daily diff
    let bestDay = Math.floor(n / 2), bestDiff = -1;
    for (let t = 1; t < n; t++) {
      const df = obsCum[t] - obsCum[t - 1];
      if (df > bestDiff) { bestDiff = df; bestDay = t; }
    }
    let best = { A: maxObs * 1.04, k: 0.08, i: bestDay, m: 0.8 };

    function loss(p) {
      if (p.A < maxObs * 0.5 || p.A > maxObs * 2.5 || p.k < 0.01 || p.k > 0.6 || p.m < 0.08 || p.m > 3.0 || p.i < 2 || p.i > n + 20) return 1e30;
      let sse = 0;
      for (let t = 0; t < n; t++) {
        const err = richardsCum(t, p.A, p.k, p.i, p.m) - obsCum[t];
        sse += err * err;
      }
      return sse;
    }

    let curLoss = loss(best);
    const steps = [
      { A: maxObs * 0.12, k: 0.04, i: 8, m: 0.4 },
      { A: maxObs * 0.04, k: 0.015, i: 3, m: 0.15 },
      { A: maxObs * 0.015, k: 0.005, i: 1, m: 0.05 }
    ];
    for (const st of steps) {
      for (let iter = 0; iter < 18; iter++) {
        let improved = false;
        for (const key of ["A", "k", "i", "m"]) {
          for (const dir of [-1, 1]) {
            const cand = { ...best, [key]: best[key] + dir * st[key] };
            const l = loss(cand);
            if (l < curLoss) {
              best = cand;
              curLoss = l;
              improved = true;
            }
          }
        }
        if (!improved) break;
      }
    }
    return best;
  }

  function buildRichardsTab(root, wavesData) {
    h("p", "lab-desc", "Compara la curva generalizada de Richards C(t) = A / (1 + m·exp(−k(t − i)))^(1/m) (implementada en covid_richard_fpred.R y Documentación Modelados Olas1.Rmd) contra cualquiera de las 6 olas reales de Costa Rica. Con m = 1 reproduce el modelo Logístico y con m ≈ 0.10 el modelo de Gompertz.", root);

    const grid = h("div", "lab-layout", null, root);
    const controls = h("div", "lab-controls-panel", null, grid);
    const stage = h("div", "lab-stage", null, grid);

    // Wave selector
    const wBox = h("div", "lab-control", null, controls);
    const wLbl = h("label", null, "Seleccionar ola histórica de Costa Rica", wBox);
    wLbl.setAttribute("for", "lab-wave-sel");
    const selWave = h("select", "ucr-mapa-select", null, wBox);
    selWave.id = "lab-wave-sel";
    selWave.style.width = "100%";
    wavesData.forEach((w, idx) => {
      const o = h("option", null, `${w.ola} (${w.fecha_inicio} a ${w.fecha_fin} · ${fmt(w.total, 0)} casos)`, selWave);
      o.value = String(idx);
    });
    // Default to 4ta Ola (Ómicron) or 3ra Ola — very illustrative!
    selWave.value = String(Math.min(4, wavesData.length - 1));

    const sA = makeSlider(controls, { id: "lab-r-a", label: "Asíntota / tamaño final (A)", min: 500, max: 500000, step: 500, value: 300000, fmt: (v) => fmt(v, 0), hint: "Techo acumulado de casos de la ola.", onChange: render });
    const sK = makeSlider(controls, { id: "lab-r-k", label: "Tasa de crecimiento (k)", min: 0.02, max: 0.40, step: 0.005, value: 0.10, fmt: (v) => v.toFixed(3), hint: "Pendiente de aceleración epidémica.", onChange: render });
    const sI = makeSlider(controls, { id: "lab-r-i", label: "Punto de inflexión (i, días)", min: 5, max: 200, step: 1, value: 40, fmt: (v) => `Día ${v}`, hint: "Día en que cambia la curvatura hacia la desaceleración.", onChange: render });
    const sM = makeSlider(controls, { id: "lab-r-m", label: "Parámetro de asimetría (m)", min: 0.10, max: 2.50, step: 0.05, value: 1.00, fmt: (v) => v <= 0.15 ? `${v.toFixed(2)} (Gompertz)` : (Math.abs(v - 1) < 0.06 ? `${v.toFixed(2)} (Logística)` : `${v.toFixed(2)} (Richards)`), hint: "0.10 = Gompertz · 1.00 = Logística simétrica · >1 = cola asimétrica.", onChange: render });

    const fitBtn = h("button", "btn-ucr", "Ajustar automáticamente a esta ola", controls);
    fitBtn.type = "button";
    fitBtn.style.width = "100%";

    const viewBar = h("div", "lab-stage-bar", null, stage);
    const viewGroup = h("div", "ucr-mapa-btn-group", null, viewBar);
    const btnInc = h("button", "btn-ucr", "Incidencia diaria (dC/dt)", viewGroup);
    btnInc.type = "button";
    const btnCum = h("button", "btn-ucr-sec", "Casos acumulados C(t)", viewGroup);
    btnCum.type = "button";
    const btnCsv = h("button", "btn-ucr-sec", "Descargar ajuste (CSV)", viewBar);
    btnCsv.type = "button";

    const kpiBar = h("div", "lab-kpis", null, stage);
    const chartHost = h("div", null, null, stage);

    let mode = "inc";
    let lastRows = [];

    function configureForWave(autoFit) {
      const w = wavesData[Number(selWave.value)] || wavesData[0];
      const maxC = Math.max(1000, w.total);
      sA.inp.min = String(Math.max(200, Math.round(maxC * 0.5)));
      sA.inp.max = String(Math.round(maxC * 1.8));
      sA.inp.step = String(Math.max(10, Math.round(maxC / 200)));
      sI.inp.max = String(Math.max(30, w.dates.length + 10));
      if (autoFit) {
        const best = fitRichardsToWave(w.cum);
        sA.setValue(Math.round(best.A));
        sK.setValue(best.k.toFixed(3));
        sI.setValue(Math.round(best.i));
        sM.setValue(best.m.toFixed(2));
      }
      render();
    }

    function render() {
      const w = wavesData[Number(selWave.value)] || wavesData[0];
      const A = sA.getValue(), k = sK.getValue(), iv = sI.getValue(), m = sM.getValue();
      const n = w.dates.length;
      const predCum = [], predInc = [];
      let prev = richardsCum(-1, A, k, iv, m);
      for (let t = 0; t < n; t++) {
        const c = richardsCum(t, A, k, iv, m);
        predCum.push(Math.max(0, c));
        predInc.push(Math.max(0, c - prev));
        prev = c;
      }

      // Compute R^2 and RMSE on cumulative curve
      const meanObs = w.cum.reduce((a, b) => a + b, 0) / n;
      let sse = 0, sst = 0;
      for (let t = 0; t < n; t++) {
        const err = predCum[t] - w.cum[t];
        sse += err * err;
        sst += Math.pow(w.cum[t] - meanObs, 2);
      }
      const r2 = sst > 0 ? Math.max(0, 1 - sse / sst) : 0;
      const rmse = Math.sqrt(sse / n);
      const peakReal = Math.max(...w.daily);
      const peakMod = Math.max(...predInc);

      lastRows = w.dates.map((dt, t) => [dt, t + 1, w.daily[t], w.cum[t], Math.round(predInc[t]), Math.round(predCum[t])]);

      kpiBar.textContent = "";
      const kpis = [
        { lbl: "Bondad de ajuste (R²)", val: `${(r2 * 100).toFixed(1)}%`, sub: `RMSE acumulado: ${fmt(rmse, 0)} casos`, cls: r2 >= 0.95 ? "kpi-verde" : "kpi-purpura" },
        { lbl: "Pico diario real (CR)", val: fmt(peakReal, 0), sub: `Ola: ${w.ola}`, cls: "" },
        { lbl: "Pico diario modelo", val: fmt(peakMod, 0), sub: `Inflexión en día ${iv}`, cls: "kpi-purpura" },
        { lbl: "Techo acumulado (A)", val: fmt(A, 0), sub: `Observado en ola: ${fmt(w.total, 0)}`, cls: "" }
      ];
      for (const kp of kpis) {
        const c = h("div", `kpi-card ${kp.cls}`.trim(), null, kpiBar);
        h("div", "kpi-label", kp.lbl, c);
        h("div", "kpi-value", kp.val, c);
        h("div", "kpi-meta", kp.sub, c);
      }

      if (mode === "inc") {
        renderInteractiveSvg(chartHost, {
          xLabels: w.dates,
          xPrefix: "Fecha",
          yTitle: "Casos nuevos diarios",
          ariaLabel: `Ajuste de curva de Richards a incidencia diaria real de ${w.ola} en Costa Rica`,
          series: [
            { name: "Casos diarios observados (CR)", type: "bar", color: "rgba(0, 114, 178, 0.34)", values: w.daily, decimals: 0 },
            { name: "Modelo Richards dC/dt",         type: "line", color: "#B34700", width: 2.8, values: predInc, decimals: 0 }
          ]
        });
      } else {
        renderInteractiveSvg(chartHost, {
          xLabels: w.dates,
          xPrefix: "Fecha",
          yTitle: "Casos acumulados en la ola",
          ariaLabel: `Ajuste de curva de Richards a casos acumulados reales de ${w.ola} en Costa Rica`,
          series: [
            { name: "Acumulado real en la ola (CR)", type: "line", color: "#004488", width: 2.8, values: w.cum, decimals: 0 },
            { name: "Curva de Richards C(t)",        type: "line", color: "#B34700", width: 2.6, dash: "6,4", values: predCum, decimals: 0 }
          ]
        });
      }
    }

    function setMode(mName) {
      mode = mName;
      btnInc.className = mName === "inc" ? "btn-ucr" : "btn-ucr-sec";
      btnInc.setAttribute("aria-pressed", mName === "inc" ? "true" : "false");
      btnCum.className = mName === "cum" ? "btn-ucr" : "btn-ucr-sec";
      btnCum.setAttribute("aria-pressed", mName === "cum" ? "true" : "false");
      render();
    }

    selWave.addEventListener("change", () => configureForWave(true));
    fitBtn.addEventListener("click", () => configureForWave(true));
    btnInc.addEventListener("click", () => setMode("inc"));
    btnCum.addEventListener("click", () => setMode("cum"));
    btnCsv.addEventListener("click", () => {
      downloadCsv("ajuste_richards_ola_cr.csv", ["fecha", "dia_ola", "casos_diarios_real", "acumulado_real", "casos_diarios_modelo", "acumulado_modelo"], lastRows);
    });

    configureForWave(true);
  }

  // =========================================================================
  // 3. SIMULADOR DE Rt, VELOCIDAD DE DUPLICACIÓN Y CONTRASTE HISTÓRICO CR
  // =========================================================================
  function buildRtTab(root, rtHist) {
    h("p", "lab-desc", "Explora cómo la Tasa de Reproducción Efectiva (Rt) y el intervalo serial (Ts) determinan la velocidad de duplicación o contracción de casos en un horizonte de 30 días, y compara tu valor seleccionado contra la distribución histórica real de 809 días de Rt en Costa Rica (EpiEstim / CIOdD-UCR).", root);

    const grid = h("div", "lab-layout", null, root);
    const controls = h("div", "lab-controls-panel", null, grid);
    const stage = h("div", "lab-stage", null, grid);

    const kpiBar = h("div", "lab-kpis", null, stage);
    const chartHost = h("div", null, null, stage);

    const sRt  = makeSlider(controls, { id: "lab-rt-val", label: "Tasa de reproducción efectiva (Rt)", min: 0.50, max: 2.60, step: 0.05, value: 1.25, fmt: (v) => v.toFixed(2), hint: "Rt > 1 expande la epidemia; Rt < 1 la contrae.", onChange: render });
    const sTs  = makeSlider(controls, { id: "lab-rt-ts",  label: "Intervalo serial promedio (Ts)", min: 3.0, max: 7.0, step: 0.2, value: 4.8, fmt: (v) => `${v.toFixed(1)} días`, hint: "Referencia OPS/OMS COVID-19 ≈ 4.8 días.", onChange: render });
    const sIni = makeSlider(controls, { id: "lab-rt-ini", label: "Casos diarios iniciales", min: 50, max: 5000, step: 50, value: 500, fmt: (v) => fmt(v, 0), hint: "Nivel de incidencia al día 0 de la proyección.", onChange: render });

    const btnReset = h("button", "btn-ucr-sec", "Escenario umbral (Rt = 1.00)", controls);
    btnReset.type = "button";
    btnReset.style.width = "100%";
    btnReset.addEventListener("click", () => { sRt.setValue(1.0); sTs.setValue(4.8); sIni.setValue(500); render(); });

    const validRt = (rtHist || []).filter((v) => Number.isFinite(v));

    function render() {
      const rt = sRt.getValue(), ts = sTs.getValue(), ini = sIni.getValue();
      const r = (rt - 1) / ts;
      const days = [], proj = [], base = [];
      for (let d = 0; d <= 30; d++) {
        days.push(`Día ${d}`);
        proj.push(Math.round(ini * Math.exp(r * d)));
        base.push(ini);
      }
      const td = Math.abs(r) < 1e-4 ? Infinity : Math.abs(Math.LN2 / r);
      const pctBelow = validRt.length ? (validRt.filter((x) => x <= rt).length / validRt.length) * 100 : 0;

      kpiBar.textContent = "";
      const tdLabel = !Number.isFinite(td) ? "Estable (Rt = 1.00)" : (r > 0 ? `Duplica cada ${td.toFixed(1)} días` : `Se reduce a la mitad cada ${td.toFixed(1)} días`);
      const kpis = [
        { lbl: "Régimen epidémico", val: rt > 1 ? "Expansión" : (rt < 1 ? "Contracción" : "Estable"), sub: tdLabel, cls: rt > 1 ? "kpi-alerta" : "kpi-verde" },
        { lbl: "Proyección a 14 días", val: fmt(proj[14], 0), sub: "casos diarios estimados", cls: "" },
        { lbl: "Proyección a 30 días", val: fmt(proj[30], 0), sub: `Base inicial: ${fmt(ini, 0)} / día`, cls: rt > 1.2 ? "kpi-alerta" : "kpi-purpura" },
        { lbl: "Percentil histórico CR", val: `P${Math.round(pctBelow)}`, sub: `Supera el ${pctBelow.toFixed(0)}% de los 809 días de CR`, cls: "" }
      ];
      for (const kp of kpis) {
        const c = h("div", `kpi-card ${kp.cls}`.trim(), null, kpiBar);
        h("div", "kpi-label", kp.lbl, c);
        h("div", "kpi-value", kp.val, c);
        h("div", "kpi-meta", kp.sub, c);
      }

      renderInteractiveSvg(chartHost, {
        xLabels: days,
        xPrefix: "Horizonte",
        yTitle: "Casos diarios proyectados",
        ariaLabel: "Proyección de casos diarios a 30 días según Rt e intervalo serial",
        series: [
          { name: `Proyección con Rt = ${rt.toFixed(2)}`, type: "line", color: rt > 1 ? "#B34700" : "#146C4B", width: 3.0, values: proj, decimals: 0 },
          { name: "Referencia estable (Rt = 1.00)",       type: "line", color: "#004488", width: 2.0, dash: "6,4", values: base, decimals: 0 }
        ]
      });
    }

    render();
  }

  // =========================================================================
  // ENTRYPOINT
  // =========================================================================
  function initLab(dataScriptId, rootId) {
    const dataEl = document.getElementById(dataScriptId);
    const root = document.getElementById(rootId);
    if (!dataEl || !root) return;
    const payload = JSON.parse(dataEl.textContent);
    root.textContent = "";

    const tabBar = h("div", "lab-tabs", null, root);
    tabBar.setAttribute("role", "tablist");
    tabBar.setAttribute("aria-label", "Seleccionar simulador interactivo");

    const panelsWrap = h("div", "lab-panels", null, root);
    const specs = [
      { id: "seaihr",   label: "1. Simulador SEAIHR (RK4 en vivo)" },
      { id: "richards", label: "2. Curva de Richards vs. 6 Olas Reales CR" },
      { id: "rt",       label: "3. Simulador de Rt y Duplicación" }
    ];

    const btns = {}, panels = {};
    for (const sp of specs) {
      const b = h("button", "lab-tab-btn", sp.label, tabBar);
      b.type = "button";
      b.id = `lab-tab-${sp.id}`;
      b.setAttribute("role", "tab");
      b.setAttribute("aria-controls", `lab-panel-${sp.id}`);
      b.setAttribute("aria-selected", "false");

      const p = h("div", "lab-panel", null, panelsWrap);
      p.id = `lab-panel-${sp.id}`;
      p.setAttribute("role", "tabpanel");
      p.setAttribute("aria-labelledby", b.id);
      p.hidden = true;

      b.addEventListener("click", () => activate(sp.id));
      btns[sp.id] = b;
      panels[sp.id] = p;
    }

    function activate(id) {
      for (const sp of specs) {
        const on = sp.id === id;
        btns[sp.id].setAttribute("aria-selected", on ? "true" : "false");
        btns[sp.id].classList.toggle("active", on);
        panels[sp.id].hidden = !on;
      }
    }

    buildSeaihrTab(panels.seaihr);
    buildRichardsTab(panels.richards, payload.waves || []);
    buildRtTab(panels.rt, payload.rt_hist || []);
    activate("seaihr");
  }

  window.UCRLabModelos = { initLab };
})();

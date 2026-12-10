/* ============================================================================
 * UCR-CIOdD Zero-Dependency Accessible SVG Chart Engine (ES2022)
 * Soporte completo: Mouse · Táctil (Celular/Tableta) · Teclado (←/→/Home/End)
 * Licencia: GNU GPL-3.0-only | 0 jQuery | 0 CDN | 0 innerHTML (CWE-79 safe)
 * ============================================================================ */
(function () {
  "use strict";
  const NS = "http://www.w3.org/2000/svg";

  function el(tag, attrs, parent) {
    const node = document.createElementNS(NS, tag);
    if (attrs) {
      for (const [k, v] of Object.entries(attrs)) {
        if (v !== undefined && v !== null) node.setAttribute(k, String(v));
      }
    }
    if (parent) parent.appendChild(node);
    return node;
  }

  function hEl(tag, cls, text, parent) {
    const node = document.createElement(tag);
    if (cls) node.className = cls;
    if (text !== undefined && text !== null) node.textContent = String(text);
    if (parent) parent.appendChild(node);
    return node;
  }

  function fmtNum(v, dec) {
    if (v === null || v === undefined || Number.isNaN(v)) return "—";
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

  function renderTimeChart(containerId, cfg) {
    const host = document.getElementById(containerId);
    if (!host) return;
    host.textContent = "";

    const W = 940, H = 395;
    const m = { t: 30, r: 24, b: 58, l: 102 };
    const pw = W - m.l - m.r;
    const ph = H - m.t - m.b;

    const dates = cfg.dates || [];
    const n = dates.length;
    if (!n) return;

    const xOf = (i) => m.l + (n === 1 ? pw / 2 : (i / (n - 1)) * pw);

    let yMax = cfg.yMax || 0;
    if (!yMax) {
      for (const s of cfg.series) {
        for (const v of s.values) {
          if (v !== null && v !== undefined && Number.isFinite(v) && v > yMax) yMax = v;
        }
      }
      if (cfg.ribbon) {
        for (const v of cfg.ribbon.high) {
          if (v !== null && Number.isFinite(v) && v > yMax) yMax = v;
        }
      }
      yMax = niceMax(yMax * 1.06);
    }
    const yMin = cfg.yMin || 0;
    const yOf = (v) => m.t + ph - ((Math.max(yMin, Math.min(yMax, v)) - yMin) / (yMax - yMin)) * ph;

    // Legend bar (accessible HTML)
    const leg = hEl("div", "ucr-chart-legend", null, host);
    for (const s of cfg.series) {
      const item = hEl("span", "ucr-chart-legend-item", null, leg);
      const sw = hEl("span", null, null, item);
      sw.style.cssText = s.type === "bar"
        ? `display:inline-block;width:14px;height:12px;background:${s.color};border:1px solid #004488;flex-shrink:0;`
        : `display:inline-block;width:20px;height:0;border-top:3px ${s.dash ? "dashed" : "solid"} ${s.color};flex-shrink:0;`;
      hEl("span", null, s.name, item);
    }

    const wrap = hEl("div", "ucr-chart-wrap", null, host);

    const svg = el("svg", {
      viewBox: `0 0 ${W} ${H}`,
      class: "ucr-chart-svg",
      role: "img",
      tabindex: "0",
      "aria-label": `${cfg.ariaLabel || cfg.title || "Gráfico epidemiológico"}. Use las flechas izquierda y derecha del teclado para recorrer las fechas.`
    }, wrap);

    // Shaded bands (e.g., pandemic waves)
    if (cfg.bands) {
      const dateIndex = (dStr) => {
        let best = 0;
        for (let i = 0; i < n; i++) {
          if (dates[i] <= dStr) best = i;
        }
        return best;
      };
      for (const b of cfg.bands) {
        const x0 = xOf(dateIndex(b.start));
        const x1 = xOf(dateIndex(b.end));
        el("rect", { x: x0, y: m.t, width: Math.max(2, x1 - x0), height: ph, fill: b.fill }, svg);
        const lbl = el("text", {
          x: (x0 + x1) / 2, y: m.t + 16, "text-anchor": "middle",
          fill: "#1A1A1A", "font-size": "12", "font-weight": "700"
        }, svg);
        lbl.textContent = b.label;
      }
    }

    // Horizontal gridlines & Y ticks
    const yTicks = 5;
    for (let t = 0; t <= yTicks; t++) {
      const val = yMin + (t / yTicks) * (yMax - yMin);
      const y = yOf(val);
      el("line", { x1: m.l, y1: y, x2: W - m.r, y2: y, stroke: "#E6E6E6", "stroke-width": "1" }, svg);
      const lbl = el("text", {
        x: m.l - 9, y: y + 4, "text-anchor": "end", fill: "#333333", "font-size": "12"
      }, svg);
      lbl.textContent = fmtNum(val, cfg.yDecimals || 0);
    }

    // X ticks (~7 evenly spaced dates)
    const xCount = Math.min(7, n);
    for (let k = 0; k < xCount; k++) {
      const idx = Math.round((k / Math.max(1, xCount - 1)) * (n - 1));
      const x = xOf(idx);
      el("line", { x1: x, y1: m.t + ph, x2: x, y2: m.t + ph + 6, stroke: "#666666", "stroke-width": "1" }, svg);
      const lbl = el("text", {
        x: x, y: m.t + ph + 22, "text-anchor": "middle", fill: "#333333", "font-size": "12"
      }, svg);
      lbl.textContent = dates[idx].slice(0, 7);
    }

    // Axes lines & Y title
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

    // Optional credible interval ribbon
    if (cfg.ribbon) {
      const ptsTop = [], ptsBot = [];
      for (let i = 0; i < n; i++) {
        const hi = cfg.ribbon.high[i], lo = cfg.ribbon.low[i];
        if (hi !== null && lo !== null && Number.isFinite(hi) && Number.isFinite(lo)) {
          ptsTop.push(`${xOf(i).toFixed(1)},${yOf(hi).toFixed(1)}`);
          ptsBot.unshift(`${xOf(i).toFixed(1)},${yOf(lo).toFixed(1)}`);
        }
      }
      if (ptsTop.length > 1) {
        el("polygon", {
          points: ptsTop.concat(ptsBot).join(" "),
          fill: cfg.ribbon.fill || "rgba(136,34,85,0.18)", stroke: "none"
        }, svg);
      }
    }

    // Bars first, then lines
    for (const s of cfg.series) {
      if (s.type === "bar") {
        const bw = Math.max(1, pw / n);
        for (let i = 0; i < n; i++) {
          const v = s.values[i];
          if (v === null || v === undefined || !Number.isFinite(v) || v <= 0) continue;
          const y = yOf(v);
          el("rect", {
            x: (xOf(i) - bw / 2).toFixed(1),
            y: y.toFixed(1),
            width: Math.max(1, bw).toFixed(1),
            height: Math.max(0.5, m.t + ph - y).toFixed(1),
            fill: s.color
          }, svg);
        }
      }
    }

    for (const s of cfg.series) {
      if (s.type === "bar") continue;
      let d = "";
      let open = false;
      for (let i = 0; i < n; i++) {
        const v = s.values[i];
        if (v === null || v === undefined || !Number.isFinite(v)) {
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

    // Horizontal reference line (e.g., Rt = 1.0)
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

    // Vertical reference line(s) (e.g., Ciberataque CCSS, Continuidad Boletines MINSA)
    const vList = Array.isArray(cfg.vLines) ? cfg.vLines : (cfg.vLine ? [cfg.vLine] : []);
    vList.forEach((vl, vIdx) => {
      if (!vl || !vl.date) return;
      let idx = 0;
      for (let i = 0; i < n; i++) if (dates[i] <= vl.date) idx = i;
      const x = xOf(idx);
      const col = vl.color || "#9E3447";
      el("line", {
        x1: x, y1: m.t, x2: x, y2: m.t + ph,
        stroke: col, "stroke-width": "2", "stroke-dasharray": "4,4"
      }, svg);
      const lblTxt = String(vl.label || "");
      const boxW = Math.min(275, Math.max(170, lblTxt.length * 6.8 + 18));
      const boxY = m.t + 6 + (vIdx % 3) * 28;
      const boxX = Math.max(m.l + 4, Math.min(x + 6, W - m.r - boxW - 4));
      el("rect", {
        x: boxX, y: boxY, width: boxW, height: 24,
        fill: "#FFF8F2", stroke: col, "stroke-width": "1"
      }, svg);
      const lbl = el("text", {
        x: boxX + 8, y: boxY + 16,
        fill: col, "font-size": "11.5", "font-weight": "700"
      }, svg);
      lbl.textContent = lblTxt;
    });

    // Interactive crosshair + point dots + accessible status readout
    const guide = el("line", {
      x1: m.l, y1: m.t, x2: m.l, y2: m.t + ph,
      stroke: "#004488", "stroke-width": "1.5", "stroke-dasharray": "3,3", visibility: "hidden"
    }, svg);

    const dotsGroup = el("g", { visibility: "hidden" }, svg);
    const seriesDots = cfg.series.map((s) => el("circle", {
      r: "4.5", fill: s.type === "bar" ? "#004488" : s.color, stroke: "#FFFFFF", "stroke-width": "1.5"
    }, dotsGroup));

    const statusBar = hEl(
      "div",
      "ucr-chart-readout",
      "Pase el cursor, toque el gráfico o use las flechas ← / → del teclado para consultar valores exactos por fecha.",
      host
    );
    statusBar.setAttribute("role", "status");
    statusBar.setAttribute("aria-live", "polite");

    let activeIdx = n - 1;

    function updateReadout(idx) {
      activeIdx = Math.max(0, Math.min(n - 1, idx));
      const gx = xOf(activeIdx);
      guide.setAttribute("x1", gx.toFixed(1));
      guide.setAttribute("x2", gx.toFixed(1));
      guide.setAttribute("visibility", "visible");
      dotsGroup.setAttribute("visibility", "visible");

      const parts = [`Fecha: ${dates[activeIdx]}`];
      cfg.series.forEach((s, si) => {
        const v = s.values[activeIdx];
        if (v !== null && v !== undefined && Number.isFinite(v)) {
          parts.push(`${s.name}: ${fmtNum(v, s.decimals ?? cfg.yDecimals ?? 0)}`);
          seriesDots[si].setAttribute("cx", gx.toFixed(1));
          seriesDots[si].setAttribute("cy", yOf(v).toFixed(1));
          seriesDots[si].setAttribute("visibility", "visible");
        } else {
          seriesDots[si].setAttribute("visibility", "hidden");
        }
      });
      if (cfg.ribbon && cfg.ribbon.low[activeIdx] !== null && cfg.ribbon.high[activeIdx] !== null) {
        parts.push(`IC 95%: [${fmtNum(cfg.ribbon.low[activeIdx], 2)} – ${fmtNum(cfg.ribbon.high[activeIdx], 2)}]`);
      }
      statusBar.textContent = parts.join("  |  ");
    }

    function indexFromClientX(clientX) {
      const rect = svg.getBoundingClientRect();
      if (!rect.width) return activeIdx;
      const sx = ((clientX - rect.left) / rect.width) * W;
      const frac = Math.max(0, Math.min(1, (sx - m.l) / pw));
      return Math.round(frac * (n - 1));
    }

    const hit = el("rect", {
      x: m.l, y: m.t, width: pw, height: ph, fill: "transparent", style: "cursor:crosshair;"
    }, svg);

    hit.addEventListener("pointermove", function (ev) {
      updateReadout(indexFromClientX(ev.clientX));
    });
    hit.addEventListener("pointerdown", function (ev) {
      updateReadout(indexFromClientX(ev.clientX));
    });
    hit.addEventListener("touchstart", function (ev) {
      if (ev.touches && ev.touches.length) updateReadout(indexFromClientX(ev.touches[0].clientX));
    }, { passive: true });
    hit.addEventListener("touchmove", function (ev) {
      if (ev.touches && ev.touches.length) updateReadout(indexFromClientX(ev.touches[0].clientX));
    }, { passive: true });
    hit.addEventListener("mouseleave", function () {
      guide.setAttribute("visibility", "hidden");
      dotsGroup.setAttribute("visibility", "hidden");
    });

    // Keyboard navigation for WCAG 2.1.1
    svg.addEventListener("focus", function () {
      updateReadout(activeIdx);
    });
    svg.addEventListener("keydown", function (ev) {
      const jump = ev.shiftKey ? 14 : 1;
      if (ev.key === "ArrowRight") {
        ev.preventDefault();
        updateReadout(activeIdx + jump);
      } else if (ev.key === "ArrowLeft") {
        ev.preventDefault();
        updateReadout(activeIdx - jump);
      } else if (ev.key === "PageUp") {
        ev.preventDefault();
        updateReadout(activeIdx + 30);
      } else if (ev.key === "PageDown") {
        ev.preventDefault();
        updateReadout(activeIdx - 30);
      } else if (ev.key === "Home") {
        ev.preventDefault();
        updateReadout(0);
      } else if (ev.key === "End") {
        ev.preventDefault();
        updateReadout(n - 1);
      }
    });
  }

  window.UCRCharts = { renderTimeChart };
})();

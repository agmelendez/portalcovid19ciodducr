/* ============================================================================
 * UCR-CIOdD Zero-Dependency Dual-Level SVG Choropleth Map (82 Cantones + 487 Distritos)
 * Optimizado: Celular · Tableta · PC | Teclado & Táctil | CWE-79 Safe (0 innerHTML)
 * Licencia: GNU GPL-3.0-only | 0 jQuery | 0 CDN | 100% Offline Local
 * ============================================================================ */
(function () {
  "use strict";
  const NS = "http://www.w3.org/2000/svg";

  const PALETTES = {
    viridis: ["#FDE725", "#90D743", "#35B779", "#21918C", "#31688E", "#443983", "#440154"],
    magma:   ["#FDE5A7", "#FEAF78", "#F1605D", "#B73779", "#721F81", "#2C115F", "#000004"],
    cividis: ["#FDE737", "#C6B846", "#8F8B54", "#666970", "#414D6B", "#1F3B6C", "#00224E"]
  };

  function interpHex(stops, t) {
    const clamped = Math.max(0, Math.min(1, t));
    const scaled = clamped * (stops.length - 1);
    const i = Math.min(stops.length - 2, Math.floor(scaled));
    const f = scaled - i;
    const c1 = parseInt(stops[i].slice(1), 16);
    const c2 = parseInt(stops[i + 1].slice(1), 16);
    const r = Math.round(((c1 >> 16) & 255) * (1 - f) + ((c2 >> 16) & 255) * f);
    const g = Math.round(((c1 >> 8) & 255) * (1 - f) + ((c2 >> 8) & 255) * f);
    const b = Math.round((c1 & 255) * (1 - f) + (c2 & 255) * f);
    return `rgb(${r},${g},${b})`;
  }

  function fmt(v, dec) {
    if (v === null || v === undefined || v === "" || Number.isNaN(Number(v))) return "—";
    return Number(v).toLocaleString("es-CR", { minimumFractionDigits: dec || 0, maximumFractionDigits: dec || 0 });
  }

  function initDualMap(cantonDataId, distritoDataId, mapRootId) {
    const canEl = document.getElementById(cantonDataId);
    const disEl = document.getElementById(distritoDataId);
    const root = document.getElementById(mapRootId);
    if (!canEl || !disEl || !root) return;

    const geoCan = JSON.parse(canEl.textContent);
    const geoDis = JSON.parse(disEl.textContent);

    const LEVELS = {
      cantonal: {
        label: "Nivel Cantonal (82 cantones)",
        features: geoCan.features || [],
        strokeWidth: 1.1,
        metrics: [
          { key: "tasa_acum_100k",   label: "Tasa acumulada (/100k)",   pal: "viridis", dec: 1, unit: " / 100k hab." },
          { key: "casos_acumulados", label: "Casos acumulados",         pal: "viridis", dec: 0, unit: " casos" },
          { key: "tasa_mort_100k",   label: "Mortalidad (/100k)",       pal: "magma",   dec: 1, unit: " fall./100k" },
          { key: "rt_ultimo",        label: "Último Rt estimado",       pal: "cividis", dec: 2, unit: "" }
        ]
      },
      distrital: {
        label: "Nivel Distrital (487 distritos)",
        features: geoDis.features || [],
        strokeWidth: 0.45,
        metrics: [
          { key: "tasa_acum_100k",   label: "Tasa distrital (/100k)",   pal: "viridis", dec: 1, unit: " / 100k hab." },
          { key: "casos_acumulados", label: "Casos acumulados",         pal: "viridis", dec: 0, unit: " casos" },
          { key: "tasa_mort_100k",   label: "Mortalidad (/100k)",       pal: "magma",   dec: 1, unit: " fall./100k" },
          { key: "activos",          label: "Casos activos (corte)",    pal: "cividis", dec: 0, unit: " activos" },
          { key: "indice_risk",      label: "Índice de Riesgo (RISK)",  pal: "magma",   dec: 2, unit: "" }
        ]
      }
    };

    const LON_MIN = -86.02, LON_MAX = -82.50, LAT_MIN = 8.00, LAT_MAX = 11.26;
    const W = 740, H = 640, PAD = 16;
    const cosLat = Math.cos(((LAT_MIN + LAT_MAX) / 2) * Math.PI / 180);
    const sc = Math.min((W - 2 * PAD) / ((LON_MAX - LON_MIN) * cosLat), (H - 2 * PAD) / (LAT_MAX - LAT_MIN));
    const offX = (W - (LON_MAX - LON_MIN) * cosLat * sc) / 2;
    const offY = (H - (LAT_MAX - LAT_MIN) * sc) / 2;

    const proj = (lon, lat) => [
      offX + (lon - LON_MIN) * cosLat * sc,
      H - offY - (lat - LAT_MIN) * sc
    ];

    function featurePathAndBBox(geom) {
      let d = "";
      let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
      const processRing = (ring) => {
        let inMainland = false;
        for (let i = 0; i < ring.length; i++) {
          if (ring[i][1] >= 7.5) { inMainland = true; break; }
        }
        if (!inMainland) return;
        for (let i = 0; i < ring.length; i++) {
          const [x, y] = proj(ring[i][0], ring[i][1]);
          if (x < minX) minX = x;
          if (y < minY) minY = y;
          if (x > maxX) maxX = x;
          if (y > maxY) maxY = y;
          d += (i === 0 ? "M" : "L") + x.toFixed(1) + "," + y.toFixed(1);
        }
        d += "Z";
      };
      if (geom && geom.type === "Polygon") {
        for (const r of geom.coordinates) processRing(r);
      } else if (geom && geom.type === "MultiPolygon") {
        for (const poly of geom.coordinates) for (const r of poly) processRing(r);
      }
      return { d, bbox: minX < Infinity ? [minX, minY, maxX, maxY] : null };
    }

    const precomputed = { cantonal: [], distrital: [] };
    for (const lvlKey of ["cantonal", "distrital"]) {
      for (const f of LEVELS[lvlKey].features) {
        const res = featurePathAndBBox(f.geometry);
        if (res.d) precomputed[lvlKey].push({ d: res.d, bbox: res.bbox, props: f.properties || {} });
      }
    }

    root.textContent = "";

    // Row 1: Level switcher + Province/Canton filters
    const topBar = document.createElement("div");
    topBar.className = "ucr-mapa-topbar";
    root.appendChild(topBar);

    const lvlGroup = document.createElement("div");
    lvlGroup.className = "ucr-mapa-btn-group";
    lvlGroup.setAttribute("role", "group");
    lvlGroup.setAttribute("aria-label", "Cambiar nivel territorial");
    topBar.appendChild(lvlGroup);

    const filterGroup = document.createElement("div");
    filterGroup.className = "ucr-mapa-filters";
    topBar.appendChild(filterGroup);

    const selProv = document.createElement("select");
    selProv.className = "ucr-mapa-select";
    selProv.setAttribute("aria-label", "Filtrar y enfocar por provincia");
    const selCan = document.createElement("select");
    selCan.className = "ucr-mapa-select";
    selCan.setAttribute("aria-label", "Filtrar y enfocar por cantón");
    filterGroup.appendChild(selProv);
    filterGroup.appendChild(selCan);

    const provs = [...new Set(precomputed.cantonal.map(x => x.props.provincia).filter(Boolean))].sort();
    function fillOpt(sel, firstLbl, vals) {
      sel.textContent = "";
      const o0 = document.createElement("option");
      o0.value = ""; o0.textContent = firstLbl;
      sel.appendChild(o0);
      for (const v of vals) {
        const o = document.createElement("option");
        o.value = v; o.textContent = v;
        sel.appendChild(o);
      }
    }
    fillOpt(selProv, "Todas las provincias (7)", provs);
    function refreshCantonSelect() {
      const pv = selProv.value;
      const cans = [...new Set(precomputed.cantonal.filter(x => !pv || x.props.provincia === pv).map(x => x.props.canton).filter(Boolean))].sort();
      fillOpt(selCan, pv ? `Cantones de ${pv} (${cans.length})` : "Todos los cantones (82)", cans);
    }
    refreshCantonSelect();

    // Row 2: Metric switcher + Zoom controls
    const bar2 = document.createElement("div");
    bar2.className = "ucr-mapa-bar2";
    const metricGroup = document.createElement("div");
    metricGroup.className = "ucr-mapa-btn-group";
    metricGroup.setAttribute("role", "group");
    metricGroup.setAttribute("aria-label", "Seleccionar indicador cartográfico");
    const zoomGroup = document.createElement("div");
    zoomGroup.className = "ucr-mapa-btn-group";
    zoomGroup.setAttribute("role", "group");
    zoomGroup.setAttribute("aria-label", "Controles de acercamiento del mapa");
    bar2.appendChild(metricGroup);
    bar2.appendChild(zoomGroup);
    root.appendChild(bar2);

    // Main responsive layout: SVG Map + Accessible Inspector Panel
    const grid = document.createElement("div");
    grid.className = "ucr-mapa-grid";
    root.appendChild(grid);

    const mapBox = document.createElement("div");
    mapBox.className = "ucr-mapa-canvas";
    grid.appendChild(mapBox);

    const svg = document.createElementNS(NS, "svg");
    svg.setAttribute("viewBox", `0 0 ${W} ${H}`);
    svg.setAttribute("class", "ucr-mapa-svg");
    svg.setAttribute("role", "img");
    svg.setAttribute("aria-label", "Mapa coroplético interactivo de Costa Rica a nivel cantonal y distrital");
    mapBox.appendChild(svg);

    const gMap = document.createElementNS(NS, "g");
    svg.appendChild(gMap);

    const legendBox = document.createElement("div");
    legendBox.className = "ucr-mapa-legend";
    mapBox.appendChild(legendBox);

    const detail = document.createElement("div");
    detail.className = "ucr-mapa-detail";
    detail.setAttribute("role", "region");
    detail.setAttribute("aria-label", "Indicadores de la unidad territorial seleccionada");
    detail.setAttribute("aria-live", "polite");
    grid.appendChild(detail);

    let currentLevel = "cantonal";
    let currentMetricIdx = 0;
    let currentNodes = [];
    let selectedPath = null;
    let viewState = { scale: 1, tx: 0, ty: 0 };

    function applyTransform() {
      gMap.setAttribute("transform", `translate(${viewState.tx.toFixed(1)},${viewState.ty.toFixed(1)}) scale(${viewState.scale.toFixed(2)})`);
    }

    function zoomToBBox(bbox) {
      if (!bbox) {
        viewState = { scale: 1, tx: 0, ty: 0 };
        applyTransform();
        return;
      }
      const bw = Math.max(20, bbox[2] - bbox[0]);
      const bh = Math.max(20, bbox[3] - bbox[1]);
      const s = Math.min(6.5, Math.max(1, 0.82 * Math.min(W / bw, H / bh)));
      const cx = (bbox[0] + bbox[2]) / 2;
      const cy = (bbox[1] + bbox[3]) / 2;
      viewState = { scale: s, tx: W / 2 - cx * s, ty: H / 2 - cy * s };
      applyTransform();
    }

    function highlightNode(p, lvlKey) {
      const sw = String(LEVELS[lvlKey].strokeWidth);
      if (selectedPath && selectedPath !== p) {
        selectedPath.setAttribute("stroke", "#FFFFFF");
        selectedPath.setAttribute("stroke-width", sw);
      }
      selectedPath = p;
      if (p) {
        p.setAttribute("stroke", "#004488");
        p.setAttribute("stroke-width", lvlKey === "distrital" ? "1.6" : "2.6");
        gMap.appendChild(p);
      }
    }

    function renderDetail(props, lvl) {
      detail.textContent = "";
      const badge = document.createElement("span");
      badge.className = lvl === "distrital" ? "badge-estado badge-vigente" : "badge-estado badge-archived";
      badge.textContent = lvl === "distrital" ? "Nivel Distrital (487 distritos)" : "Nivel Cantonal (82 cantones)";
      detail.appendChild(badge);

      const h = document.createElement("h3");
      h.style.cssText = "margin:8px 0 4px 0;color:#004488;font-size:1.12rem;";
      if (!props) {
        h.textContent = "Seleccione una unidad territorial";
      } else if (lvl === "distrital") {
        h.textContent = `${props.distrito} — ${props.canton} (${props.provincia})`;
      } else {
        h.textContent = `${props.canton} (${props.provincia})`;
      }
      detail.appendChild(h);

      const sub = document.createElement("p");
      sub.style.cssText = "margin:0 0 12px 0;font-size:0.84rem;color:#4A4A4A;";
      if (!props) {
        sub.textContent = "Toque un territorio, pase el cursor o navegue con teclado (Tab / Enter).";
      } else if (lvl === "distrital") {
        sub.textContent = `Cód. DTA: ${props.codigo_dta} · Región: ${props.region || "—"} · Corte: ${props.fecha_corte || "2022-05-30"}`;
      } else {
        sub.textContent = `Cód. DTA: ${props.cod_canton} · Corte diario: ${props.fecha_corte || "2022-05-30"}`;
      }
      detail.appendChild(sub);
      if (!props) return;

      const rows = lvl === "distrital" ? [
        ["Casos acumulados", fmt(props.casos_acumulados, 0)],
        ["Tasa acumulada", `${fmt(props.tasa_acum_100k, 1)} / 100k hab.`],
        ["Fallecimientos acum.", fmt(props.fallecidos_acum, 0)],
        ["Mortalidad acum.", `${fmt(props.tasa_mort_100k, 1)} / 100k hab.`],
        ["Letalidad (CFR)", `${fmt(props.letalidad_pct, 2)} %`],
        ["Casos activos (corte)", fmt(props.activos, 0)],
        ["Población distrital", fmt(props.poblacion_dist, 0)],
        ["IDS MIDEPLAN", fmt(props.ids_mideplan, 2)],
        ["Índice RISK territorial", props.clase_riesgo ? `${fmt(props.indice_risk, 2)} (${props.clase_riesgo})` : fmt(props.indice_risk, 2)],
        ["Densidad 2020 (hab/km²)", fmt(props.densidad_2020, 1)]
      ] : [
        ["Casos acumulados", fmt(props.casos_acumulados, 0)],
        ["Tasa acumulada", `${fmt(props.tasa_acum_100k, 1)} / 100k hab.`],
        ["Fallecimientos acum.", fmt(props.fallecidos_acum, 0)],
        ["Mortalidad acum.", `${fmt(props.tasa_mort_100k, 1)} / 100k hab.`],
        ["Letalidad (CFR)", `${fmt(props.letalidad_pct, 2)} %`],
        ["Último Rt estimado", props.rt_ultimo !== null ? `${fmt(props.rt_ultimo, 2)} (${props.fecha_ultimo_rt || ""})` : "Sin estimación"],
        ["Población INEC", fmt(props.poblacion, 0)]
      ];

      const dl = document.createElement("dl");
      dl.className = "ucr-mapa-dl";
      for (const [k, v] of rows) {
        const dt = document.createElement("dt");
        dt.textContent = k;
        const dd = document.createElement("dd");
        dd.textContent = v;
        dl.appendChild(dt);
        dl.appendChild(dd);
      }
      detail.appendChild(dl);
    }

    function applyFilterAndHighlight() {
      const pv = selProv.value;
      const cn = selCan.value;
      let unionBox = null;
      let matchedFirst = null;
      for (const item of currentNodes) {
        const okP = !pv || item.props.provincia === pv;
        const okC = !cn || item.props.canton === cn;
        const active = okP && okC;
        item.node.style.opacity = active ? "1" : "0.18";
        if (active && (pv || cn) && item.bbox) {
          if (!matchedFirst) matchedFirst = item.props;
          if (!unionBox) unionBox = [...item.bbox];
          else {
            unionBox[0] = Math.min(unionBox[0], item.bbox[0]);
            unionBox[1] = Math.min(unionBox[1], item.bbox[1]);
            unionBox[2] = Math.max(unionBox[2], item.bbox[2]);
            unionBox[3] = Math.max(unionBox[3], item.bbox[3]);
          }
        }
      }
      zoomToBBox((pv || cn) ? unionBox : null);
      if (matchedFirst) renderDetail(matchedFirst, currentLevel);
    }

    let mBtns = [];
    function applyMetric(idx) {
      currentMetricIdx = idx;
      const met = LEVELS[currentLevel].metrics[idx];
      const stops = PALETTES[met.pal];
      const vals = currentNodes.map(x => Number(x.props[met.key])).filter(v => Number.isFinite(v));
      const vmin = vals.length ? Math.min(...vals) : 0;
      const vmax = vals.length ? Math.max(...vals) : 1;
      const span = vmax - vmin || 1;

      for (const item of currentNodes) {
        const val = Number(item.props[met.key]);
        const fill = Number.isFinite(val) ? interpHex(stops, (val - vmin) / span) : "#CCCCCC";
        item.node.setAttribute("fill", fill);
        const name = currentLevel === "distrital" ? `${item.props.distrito} (${item.props.canton})` : `${item.props.canton} (${item.props.provincia})`;
        item.node.setAttribute("aria-label", `${name}: ${met.label} = ${fmt(val, met.dec)}${met.unit}`);
      }

      mBtns.forEach((b, bi) => {
        b.className = bi === idx ? "btn-ucr" : "btn-ucr-sec";
        b.setAttribute("aria-pressed", bi === idx ? "true" : "false");
      });

      legendBox.textContent = "";
      const lTitle = document.createElement("div");
      lTitle.style.cssText = "font-weight:700;color:#004488;margin-bottom:5px;";
      lTitle.textContent = `${LEVELS[currentLevel].label} · ${met.label} (Escala ${met.pal.toUpperCase()} CVD-safe)`;
      legendBox.appendChild(lTitle);

      const bar = document.createElement("div");
      bar.style.cssText = `height:14px;width:100%;border:1px solid #767676;background:linear-gradient(to right, ${stops.join(",")});`;
      legendBox.appendChild(bar);

      const ticks = document.createElement("div");
      ticks.className = "ucr-mapa-ticks";
      for (const v of [vmin, vmin + span * 0.25, vmin + span * 0.5, vmin + span * 0.75, vmax]) {
        const sp = document.createElement("span");
        sp.textContent = fmt(v, met.dec);
        ticks.appendChild(sp);
      }
      legendBox.appendChild(ticks);
    }

    const lvlBtns = {};
    function buildLevel(lvlKey) {
      currentLevel = lvlKey;
      currentMetricIdx = 0;
      selectedPath = null;
      Object.entries(lvlBtns).forEach(([k, b]) => {
        b.className = k === lvlKey ? "btn-ucr" : "btn-ucr-sec";
        b.setAttribute("aria-pressed", k === lvlKey ? "true" : "false");
      });

      metricGroup.textContent = "";
      mBtns = [];
      LEVELS[lvlKey].metrics.forEach((m, i) => {
        const b = document.createElement("button");
        b.type = "button";
        b.textContent = m.label;
        b.addEventListener("click", () => applyMetric(i));
        metricGroup.appendChild(b);
        mBtns.push(b);
      });

      gMap.textContent = "";
      currentNodes = [];
      const sw = String(LEVELS[lvlKey].strokeWidth);
      const frag = document.createDocumentFragment();
      for (const item of precomputed[lvlKey]) {
        const p = document.createElementNS(NS, "path");
        p.setAttribute("d", item.d);
        p.setAttribute("stroke", "#FFFFFF");
        p.setAttribute("stroke-width", sw);
        p.setAttribute("tabindex", "0");
        p.setAttribute("role", "button");
        p.style.cursor = "pointer";

        const activate = () => {
          highlightNode(p, lvlKey);
          renderDetail(item.props, lvlKey);
        };
        p.addEventListener("mouseenter", activate);
        p.addEventListener("focus", activate);
        p.addEventListener("click", activate);
        p.addEventListener("keydown", (ev) => {
          if (ev.key === "Enter" || ev.key === " ") {
            ev.preventDefault();
            activate();
          }
        });
        frag.appendChild(p);
        currentNodes.push({ node: p, bbox: item.bbox, props: item.props });
      }
      gMap.appendChild(frag);
      applyMetric(0);
      applyFilterAndHighlight();
      if (!selProv.value && !selCan.value) {
        const sj = currentNodes.find(x => Number(x.props.cod_canton) === 101);
        if (sj) highlightNode(sj.node, lvlKey);
        renderDetail(sj ? sj.props : (currentNodes[0] ? currentNodes[0].props : null), lvlKey);
      }
    }

    for (const k of ["cantonal", "distrital"]) {
      const b = document.createElement("button");
      b.type = "button";
      b.textContent = LEVELS[k].label;
      b.addEventListener("click", () => buildLevel(k));
      lvlGroup.appendChild(b);
      lvlBtns[k] = b;
    }

    const zSpecs = [
      ["Acercar (+)", () => {
        const s = Math.min(7, viewState.scale * 1.35);
        const cx = (W / 2 - viewState.tx) / viewState.scale;
        const cy = (H / 2 - viewState.ty) / viewState.scale;
        viewState = { scale: s, tx: W / 2 - cx * s, ty: H / 2 - cy * s };
        applyTransform();
      }],
      ["Alejar (−)", () => {
        const s = Math.max(1, viewState.scale / 1.35);
        if (s <= 1.02) viewState = { scale: 1, tx: 0, ty: 0 };
        else {
          const cx = (W / 2 - viewState.tx) / viewState.scale;
          const cy = (H / 2 - viewState.ty) / viewState.scale;
          viewState = { scale: s, tx: W / 2 - cx * s, ty: H / 2 - cy * s };
        }
        applyTransform();
      }],
      ["Restablecer", () => {
        selProv.value = "";
        refreshCantonSelect();
        selCan.value = "";
        viewState = { scale: 1, tx: 0, ty: 0 };
        applyTransform();
        applyFilterAndHighlight();
      }]
    ];
    for (const [lbl, fn] of zSpecs) {
      const b = document.createElement("button");
      b.type = "button";
      b.className = "btn-ucr-sec";
      b.textContent = lbl;
      b.addEventListener("click", fn);
      zoomGroup.appendChild(b);
    }

    selProv.addEventListener("change", () => { refreshCantonSelect(); applyFilterAndHighlight(); });
    selCan.addEventListener("change", () => applyFilterAndHighlight());

    buildLevel("cantonal");
  }

  window.UCRMapa = { initDualMap };
})();

/* ============================================================================
 * UCR-CIOdD Fase 3 — Exploradores Interactivos Accesibles (ES2022)
 * Módulos: 1) 4 Encuestas Nacionales Anonimizadas (Ley 8968)
 *          2) 4 Tablas MINSA con k-anonimato (k >= 5)
 *          3) Galería Curada de Mapas, 12 Cortes de Corredores e Infografías
 * Licencia: GNU GPL-3.0-only | 0 jQuery | 0 CDN | 0 innerHTML (CWE-79 safe)
 * ============================================================================ */
(function () {
  "use strict";

  const PALETTE = [
    "#004488", "#0072B2", "#009E73", "#AA3377", "#D55E00",
    "#228833", "#664499", "#BB5566", "#336699", "#7B3400"
  ];

  function el(tag, cls, text, parent) {
    const n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text !== undefined && text !== null) n.textContent = String(text);
    if (parent) parent.appendChild(n);
    return n;
  }

  function fmtInt(v) {
    if (v === null || v === undefined || v === "" || Number.isNaN(Number(v))) return "—";
    return Math.round(Number(v)).toLocaleString("es-CR");
  }

  function fmtPct(v) {
    if (v === null || v === undefined || v === "" || Number.isNaN(Number(v))) return "—";
    return Number(v).toLocaleString("es-CR", { minimumFractionDigits: 1, maximumFractionDigits: 1 }) + "%";
  }

  function parseCSV(text) {
    const rows = [];
    let row = [];
    let field = "";
    let inQuotes = false;
    for (let i = 0; i < text.length; i++) {
      const ch = text[i];
      if (inQuotes) {
        if (ch === '"' && text[i + 1] === '"') {
          field += '"';
          i++;
        } else if (ch === '"') {
          inQuotes = false;
        } else {
          field += ch;
        }
      } else {
        if (ch === '"') {
          inQuotes = true;
        } else if (ch === ",") {
          row.push(field);
          field = "";
        } else if (ch === "\n") {
          row.push(field);
          if (row.length > 1 || row[0] !== "") rows.push(row);
          row = [];
          field = "";
        } else if (ch !== "\r") {
          field += ch;
        }
      }
    }
    if (field.length > 0 || row.length > 0) {
      row.push(field);
      rows.push(row);
    }
    if (!rows.length) return [];
    const headers = rows[0].map((h) => h.trim());
    return rows.slice(1).map((r) => {
      const obj = {};
      headers.forEach((h, idx) => {
        obj[h] = r[idx] !== undefined ? r[idx] : "";
      });
      return obj;
    });
  }

  function renderHBarList(container, items, valueKey, labelKey, subFn) {
    container.textContent = "";
    if (!items || !items.length) {
      el("p", "f3-empty", "Sin registros disponibles para la selección actual.", container);
      return;
    }
    const maxVal = Math.max(1, ...items.map((x) => Number(x[valueKey]) || 0));
    const list = el("div", "f3-bar-list", null, container);
    list.setAttribute("role", "list");
    items.forEach((it, idx) => {
      const val = Number(it[valueKey]);
      const isSup = it.suprimido_k5 === true || Number.isNaN(val);
      const row = el("div", "f3-bar-row", null, list);
      row.setAttribute("role", "listitem");

      const top = el("div", "f3-bar-top", null, row);
      el("span", "f3-bar-label", it[labelKey], top);
      el("span", "f3-bar-val", isSup ? "Suprimido (k < 5)" : subFn(it), top);

      const track = el("div", "f3-bar-track", null, row);
      const fill = el("div", "f3-bar-fill", null, track);
      const pctW = isSup ? 0 : Math.max(1.5, (val / maxVal) * 100);
      fill.style.width = pctW.toFixed(1) + "%";
      fill.style.backgroundColor = isSup ? "#94A3B8" : PALETTE[idx % PALETTE.length];
    });
  }

  /* ==========================================================================
   * 1. EXPLORADOR DE 4 ENCUESTAS NACIONALES ANONIMIZADAS
   * ========================================================================== */
  function initEncuestasExplorer() {
    const dataNode = document.getElementById("encuestas-f3-data");
    const selEnc = document.getElementById("enc-select");
    const selPreg = document.getElementById("enc-pregunta");
    const selCruce = document.getElementById("enc-cruce");
    if (!dataNode || !selEnc || !selPreg || !selCruce) return;

    const encuestas = JSON.parse(dataNode.textContent);
    const metaBox = document.getElementById("enc-meta");
    const chartBox = document.getElementById("enc-chart");
    const tableBody = document.getElementById("enc-tbody");
    const tableHead = document.getElementById("enc-thead");
    const statusEl = document.getElementById("enc-status");
    const lcBox = document.getElementById("enc-longcovid-box");
    const lcBars = document.getElementById("enc-longcovid-bars");

    encuestas.forEach((enc, i) => {
      const opt = el("option", null, `${enc.titulo} (N = ${fmtInt(enc.n_registros)})`, selEnc);
      opt.value = String(i);
    });

    function populateQuestions() {
      const enc = encuestas[Number(selEnc.value) || 0];
      selPreg.textContent = "";
      enc.preguntas.forEach((p, idx) => {
        const opt = el("option", null, `${p.codigo} — ${p.titulo}`, selPreg);
        opt.value = String(idx);
      });

      // Render survey metadata card
      metaBox.textContent = "";
      const kv = [
        ["Institución responsable", enc.institucion],
        ["Período de campo", enc.periodo],
        ["Muestra auditada (0 PII)", `${fmtInt(enc.n_registros)} registros · ${enc.n_variables} variables`],
        ["Universo", enc.universo]
      ];
      kv.forEach(([k, v]) => {
        const card = el("div", "f3-meta-item", null, metaBox);
        el("span", "f3-meta-k", k, card);
        el("span", "f3-meta-v", v, card);
      });

      // Special Long COVID block
      if (lcBox && lcBars) {
        if (enc.long_covid_sintomas && enc.long_covid_sintomas.length) {
          lcBox.hidden = false;
          renderHBarList(lcBars, enc.long_covid_sintomas, "pct_muestra", "sintoma",
            (it) => `${fmtPct(it.pct_muestra)} (n = ${fmtInt(it.n)})`);
        } else {
          lcBox.hidden = true;
        }
      }

      populateCruces();
    }

    function populateCruces() {
      const enc = encuestas[Number(selEnc.value) || 0];
      const preg = enc.preguntas[Number(selPreg.value) || 0];
      selCruce.textContent = "";
      const baseOpt = el("option", null, "Distribución general (sin cruce)", selCruce);
      baseOpt.value = "";
      if (preg && preg.cruces) {
        Object.entries(preg.cruces).forEach(([k, obj]) => {
          const opt = el("option", null, `Cruzar por: ${obj.etiqueta}`, selCruce);
          opt.value = k;
        });
      }
      renderSurveyResult();
    }

    function renderSurveyResult() {
      const enc = encuestas[Number(selEnc.value) || 0];
      const preg = enc.preguntas[Number(selPreg.value) || 0];
      if (!preg) return;
      const cruceKey = selCruce.value;

      if (!cruceKey) {
        statusEl.textContent = `${enc.titulo} · ${preg.titulo} · Respuestas válidas: ${fmtInt(preg.n_validos)}.`;
        renderHBarList(chartBox, preg.distribucion, "pct", "categoria",
          (it) => `${fmtPct(it.pct)} (n = ${fmtInt(it.n)})`);

        tableHead.textContent = "";
        const hr = el("tr", null, null, tableHead);
        ["Categoría de respuesta", "Frecuencia (n)", "Porcentaje válido (%)"].forEach((t) => {
          const th = el("th", null, t, hr);
          th.scope = "col";
        });

        tableBody.textContent = "";
        preg.distribucion.forEach((it) => {
          const tr = el("tr", null, null, tableBody);
          el("td", null, it.categoria, tr);
          el("td", null, fmtInt(it.n), tr);
          el("td", null, fmtPct(it.pct), tr);
        });
      } else {
        const cr = preg.cruces[cruceKey];
        statusEl.textContent = `${preg.titulo} cruzado por ${cr.etiqueta} (celdas con 1 <= n < 5 suprimidas por privacidad k >= 5).`;
        chartBox.textContent = "";

        const grid = el("div", "f3-crosstab-grid", null, chartBox);
        cr.grupos.forEach((grp) => {
          const panel = el("div", "f3-crosstab-card", null, grid);
          el("h4", "f3-crosstab-title", `${grp.grupo} (n = ${fmtInt(grp.total)})`, panel);
          const inner = el("div", null, null, panel);
          renderHBarList(inner, grp.items.slice(0, 6), "pct", "categoria",
            (it) => `${fmtPct(it.pct)} (n = ${fmtInt(it.n)})`);
        });

        tableHead.textContent = "";
        const hr = el("tr", null, null, tableHead);
        [cr.etiqueta, "Categoría de respuesta", "Frecuencia (n)", "% dentro del grupo", "Resguardo k >= 5"].forEach((t) => {
          const th = el("th", null, t, hr);
          th.scope = "col";
        });

        tableBody.textContent = "";
        cr.grupos.forEach((grp) => {
          grp.items.forEach((it) => {
            const tr = el("tr", null, null, tableBody);
            el("td", null, grp.grupo, tr);
            el("td", null, it.categoria, tr);
            el("td", null, it.suprimido_k5 ? "< 5 (suprimido)" : fmtInt(it.n), tr);
            el("td", null, it.suprimido_k5 ? "—" : fmtPct(it.pct), tr);
            const tdB = el("td", null, null, tr);
            el("span", it.suprimido_k5 ? "badge-estado badge-postapagon" : "badge-estado badge-kanon",
              it.suprimido_k5 ? "Suprimido k < 5" : "Visible k >= 5", tdB);
          });
        });
      }
    }

    selEnc.addEventListener("change", populateQuestions);
    selPreg.addEventListener("change", populateCruces);
    selCruce.addEventListener("change", renderSurveyResult);
    populateQuestions();
  }

  /* ==========================================================================
   * 2. EXPLORADOR DE 4 TABLAS MINSA CON k-ANONIMATO (k >= 5)
   * ========================================================================== */
  function initMinsaK5Explorer() {
    const selTab = document.getElementById("k5-tabla");
    const selAnio = document.getElementById("k5-anio");
    const selGeo = document.getElementById("k5-geo");
    const selSexo = document.getElementById("k5-sexo");
    const selEdad = document.getElementById("k5-edad");
    const statusEl = document.getElementById("k5-status");
    const kpiBox = document.getElementById("k5-kpis");
    const barsBox = document.getElementById("k5-bars");
    const thead = document.getElementById("k5-thead");
    const tbody = document.getElementById("k5-tbody");
    const dlLink = document.getElementById("k5-dl");
    if (!selTab || !tbody) return;

    const TABLES = {
      factores: {
        file: "data/minsa_k5_factores_riesgo.csv",
        title: "Factores de riesgo por grupo etario y sexo (55 celdas)",
        cols: ["anio", "grupo_edad", "sexo", "tiene_factor_riesgo", "casos", "hospitalizados", "fallecidos"],
        labels: ["Año", "Grupo etario", "Sexo", "Factor de riesgo", "Casos", "Hospitalizados", "Fallecidos"],
        geoCol: null,
        chartCol: "grupo_edad"
      },
      vacunacion: {
        file: "data/minsa_k5_vacunacion.csv",
        title: "Estado vacunal en casos COVID-19 2021–2022 (73 celdas)",
        cols: ["anio", "trimestre", "grupo_edad", "esquema_vacuna", "casos", "hospitalizados", "fallecidos"],
        labels: ["Año", "Trimestre", "Grupo etario", "Esquema vacunal", "Casos", "Hospitalizados", "Fallecidos"],
        geoCol: null,
        chartCol: "esquema_vacuna"
      },
      se_provincia: {
        file: "data/minsa_k5_se_provincia.csv",
        title: "Casos por Semana Epidemiológica, Provincia, Sexo y Edad (7,143 celdas)",
        cols: ["anio", "se", "provincia", "sexo", "grupo_edad", "casos", "hospitalizados", "fallecidos"],
        labels: ["Año", "SE", "Provincia", "Sexo", "Grupo etario", "Casos", "Hospitalizados", "Fallecidos"],
        geoCol: "provincia",
        chartCol: "provincia"
      },
      trimestre_canton: {
        file: "data/minsa_k5_trimestre_canton.csv",
        title: "Casos por Trimestre, Cantón, Sexo y Edad (7,496 celdas)",
        cols: ["anio", "trimestre", "provincia", "canton", "sexo", "grupo_edad", "casos", "hospitalizados", "fallecidos"],
        labels: ["Año", "Trimestre", "Provincia", "Cantón", "Sexo", "Grupo etario", "Casos", "Hospitalizados", "Fallecidos"],
        geoCol: "canton",
        chartCol: "grupo_edad"
      }
    };

    const inlineNode = document.getElementById("minsa-k5-data");
    const inlineData = inlineNode ? JSON.parse(inlineNode.textContent) : null;
    const cache = {};
    let currentKey = "factores";
    let currentRows = [];

    function unpackCompact(pack) {
      if (!pack || !pack.cols || !pack.rows) return [];
      const cols = pack.cols;
      return pack.rows.map((arr) => {
        const o = {};
        cols.forEach((c, i) => {
          const v = arr[i];
          o[c] = v === null || v === undefined ? "" : String(v);
        });
        return o;
      });
    }

    function fillSelect(sel, vals, allLabel) {
      sel.textContent = "";
      const o0 = el("option", null, allLabel, sel);
      o0.value = "";
      vals.forEach((v) => {
        const o = el("option", null, v, sel);
        o.value = v;
      });
    }

    function loadTable(key) {
      currentKey = key;
      const cfg = TABLES[key];
      if (dlLink) {
        dlLink.href = cfg.file;
        dlLink.textContent = `Descargar CSV completo (${cfg.file.split("/").pop()})`;
      }
      if (cache[key]) {
        setupFilters(cache[key]);
        return;
      }
      if (inlineData && inlineData[key]) {
        cache[key] = unpackCompact(inlineData[key]);
        setupFilters(cache[key]);
        return;
      }
      statusEl.textContent = "Cargando tabla auditada k >= 5...";
      fetch(cfg.file)
        .then((r) => r.text())
        .then((txt) => {
          cache[key] = parseCSV(txt);
          setupFilters(cache[key]);
        })
        .catch(() => {
          statusEl.textContent = "No fue posible cargar el archivo CSV local.";
        });
    }

    function setupFilters(rows) {
      currentRows = rows;
      const cfg = TABLES[currentKey];
      const uniq = (col) => Array.from(new Set(rows.map((r) => r[col]).filter(Boolean))).sort();

      fillSelect(selAnio, uniq("anio"), "Todos los años");
      if (cfg.geoCol) {
        selGeo.disabled = false;
        fillSelect(selGeo, uniq(cfg.geoCol), cfg.geoCol === "canton" ? "Todos los cantones" : "Todas las provincias");
      } else {
        selGeo.disabled = true;
        fillSelect(selGeo, [], "No aplica (escala nacional)");
      }
      if (rows.length && "sexo" in rows[0]) {
        selSexo.disabled = false;
        fillSelect(selSexo, uniq("sexo"), "Ambos sexos");
      } else {
        selSexo.disabled = true;
        fillSelect(selSexo, [], "No aplica en esta tabla");
      }
      fillSelect(selEdad, uniq("grupo_edad"), "Todos los grupos etarios");
      renderFiltered();
    }

    function renderFiltered() {
      const cfg = TABLES[currentKey];
      const fAnio = selAnio.value;
      const fGeo = selGeo.value;
      const fSexo = selSexo.value;
      const fEdad = selEdad.value;

      const filtered = currentRows.filter((r) => {
        if (fAnio && r.anio !== fAnio) return false;
        if (fGeo && cfg.geoCol && r[cfg.geoCol] !== fGeo) return false;
        if (fSexo && r.sexo !== fSexo) return false;
        if (fEdad && r.grupo_edad !== fEdad) return false;
        return true;
      });

      let sumCasos = 0, sumHosp = 0, sumFall = 0, supCount = 0;
      const aggMap = new Map();
      filtered.forEach((r) => {
        const c = Number(r.casos);
        const h = Number(r.hospitalizados);
        const f = Number(r.fallecidos);
        if (r.casos !== "" && !Number.isNaN(c)) sumCasos += c;
        if (r.hospitalizados !== "" && !Number.isNaN(h)) sumHosp += h;
        if (r.fallecidos !== "" && !Number.isNaN(f)) sumFall += f;
        if (r.casos_suprimido_k5 === "TRUE" || r.hospitalizados_suprimido_k5 === "TRUE" || r.fallecidos_suprimido_k5 === "TRUE") {
          supCount++;
        }
        const k = r[cfg.chartCol] || "Sin dato";
        aggMap.set(k, (aggMap.get(k) || 0) + (Number.isNaN(c) ? 0 : c));
      });

      // KPIs
      kpiBox.textContent = "";
      [
        ["Celdas filtradas", fmtInt(filtered.length), "Registros en tabla k >= 5"],
        ["Casos visibles", fmtInt(sumCasos), "Suma de celdas no suprimidas"],
        ["Hospitalizados visibles", fmtInt(sumHosp), "Suma de celdas no suprimidas"],
        ["Celdas con supresión k < 5", fmtInt(supCount), "Resguardo Ley N.º 8968 activo"]
      ].forEach(([lbl, val, meta]) => {
        const card = el("div", "kpi-card", null, kpiBox);
        el("div", "kpi-label", lbl, card);
        el("div", "kpi-value", val, card);
        el("div", "kpi-meta", meta, card);
      });

      // Summary bar chart
      const chartItems = Array.from(aggMap.entries())
        .map(([k, v]) => ({ label: k, casos: v }))
        .sort((a, b) => b.casos - a.casos)
        .slice(0, 12);
      renderHBarList(barsBox, chartItems, "casos", "label", (it) => `${fmtInt(it.casos)} casos`);

      // Table (first 200 rows)
      const shown = filtered.slice(0, 200);
      statusEl.textContent = `Mostrando ${fmtInt(shown.length)} de ${fmtInt(filtered.length)} celdas de "${cfg.title}".`;

      thead.textContent = "";
      const trH = el("tr", null, null, thead);
      cfg.labels.forEach((lbl) => {
        const th = el("th", null, lbl, trH);
        th.scope = "col";
      });

      tbody.textContent = "";
      shown.forEach((r) => {
        const tr = el("tr", null, null, tbody);
        cfg.cols.forEach((c) => {
          const td = el("td", null, null, tr);
          if (c === "casos" || c === "hospitalizados" || c === "fallecidos") {
            const supFlag = r[c + "_suprimido_k5"] === "TRUE";
            if (supFlag || r[c] === "") {
              el("span", "badge-estado badge-postapagon", "k < 5", td);
            } else {
              td.textContent = fmtInt(r[c]);
            }
          } else {
            td.textContent = r[c] || "—";
          }
        });
      });
    }

    selTab.addEventListener("change", () => loadTable(selTab.value));
    [selAnio, selGeo, selSexo, selEdad].forEach((s) => s.addEventListener("change", renderFiltered));
    loadTable("factores");
  }

  /* ==========================================================================
   * 3. GALERÍA CURADA DE MAPAS, 12 CORTES DE CORREDORES E INFOGRAFÍAS
   * ========================================================================== */
  function initGaleriaMapas() {
    const dataNode = document.getElementById("galeria-f3-data");
    const grid = document.getElementById("gal-grid");
    const selCol = document.getElementById("gal-col");
    const selCorte = document.getElementById("gal-corte");
    const inpQ = document.getElementById("gal-q");
    const statusEl = document.getElementById("gal-status");
    const btnClear = document.getElementById("gal-clear");
    const dlg = document.getElementById("gal-lightbox");
    if (!dataNode || !grid) return;

    const items = JSON.parse(dataNode.textContent);
    const cols = Array.from(new Set(items.map((x) => x.col))).sort();
    const cortes = Array.from(new Set(items.filter((x) => x.col.indexOf("Corredores") !== -1).map((x) => x.corte)));

    cols.forEach((c) => {
      const o = el("option", null, c, selCol);
      o.value = c;
    });
    cortes.forEach((ct) => {
      const o = el("option", null, ct, selCorte);
      o.value = ct;
    });

    // Quick timeline pills for 12 Corredores cuts
    const timelineHost = document.getElementById("gal-corredores-pills");
    if (timelineHost) {
      cortes.forEach((ct) => {
        const b = el("button", "btn-ucr-sec f3-pill-btn", ct.replace(/^Corte \d+ · /, ""), timelineHost);
        b.type = "button";
        b.setAttribute("data-corte", ct);
        b.addEventListener("click", () => {
          selCol.value = "Corredores Distritales (12 Cortes)";
          selCorte.value = ct;
          render();
          timelineHost.querySelectorAll("button").forEach((x) => x.classList.toggle("active", x === b));
        });
      });
    }

    let currentFiltered = items;
    let currentIdx = 0;

    function openLightbox(idx) {
      if (!dlg || !currentFiltered[idx]) return;
      currentIdx = idx;
      const it = currentFiltered[idx];
      const img = document.getElementById("gal-lb-img");
      const title = document.getElementById("gal-lb-title");
      const meta = document.getElementById("gal-lb-meta");
      const link = document.getElementById("gal-lb-open");
      const gRes = window.UCR_URLS
        ? window.UCR_URLS.resolveAsset(it, "gallery")
        : { src: it.web || ("../../../" + encodeURI(it.rel)), rawHref: it.web || ("../../../" + encodeURI(it.rel)), rawLabel: "Abrir imagen" };
      img.src = gRes.src;
      img.alt = `${it.t} (${it.col}, ${it.d})`;
      title.textContent = it.t;
      meta.textContent = `${it.col} · ${it.corte} · ${it.tipo} · ${it.d} · ${it.kb} KB — ${it.desc}`;
      link.href = gRes.rawHref;
      link.textContent = gRes.rawLabel;
      if (typeof dlg.showModal === "function" && !dlg.open) dlg.showModal();
    }

    const btnPrev = document.getElementById("gal-lb-prev");
    const btnNext = document.getElementById("gal-lb-next");
    const btnClose = document.getElementById("gal-lb-close");
    if (btnPrev) btnPrev.addEventListener("click", () => openLightbox((currentIdx - 1 + currentFiltered.length) % currentFiltered.length));
    if (btnNext) btnNext.addEventListener("click", () => openLightbox((currentIdx + 1) % currentFiltered.length));
    if (btnClose && dlg) btnClose.addEventListener("click", () => dlg.close());

    function render() {
      const q = (inpQ.value || "").trim().toLowerCase();
      const fc = selCol.value;
      const fct = selCorte.value;

      currentFiltered = items.filter((it) => {
        if (fc && it.col !== fc) return false;
        if (fct && it.corte !== fct) return false;
        if (q) {
          const hay = `${it.t} ${it.col} ${it.corte} ${it.tipo} ${it.desc}`.toLowerCase();
          if (hay.indexOf(q) === -1) return false;
        }
        return true;
      });

      const shown = currentFiltered.slice(0, 60);
      statusEl.textContent = `Mostrando ${shown.length} de ${currentFiltered.length} piezas cartográficas e infográficas (total curado: ${items.length}).`;
      grid.textContent = "";

      shown.forEach((it, idx) => {
        const card = el("article", "f3-gal-card", null, grid);
        const btnImg = el("button", "f3-gal-thumb-btn", null, card);
        btnImg.type = "button";
        btnImg.setAttribute("aria-label", `Ampliar ${it.t}`);
        const gRes = window.UCR_URLS
          ? window.UCR_URLS.resolveAsset(it, "gallery")
          : { src: it.web || ("../../../" + encodeURI(it.rel)), rawHref: it.web || ("../../../" + encodeURI(it.rel)), rawLabel: "Abrir imagen" };
        const img = el("img", "f3-gal-thumb", null, btnImg);
        img.src = gRes.src;
        img.alt = `${it.t} — ${it.col}`;
        img.loading = "lazy";
        btnImg.addEventListener("click", () => openLightbox(idx));

        const body = el("div", "f3-gal-body", null, card);
        const badges = el("div", "f3-gal-badges", null, body);
        el("span", "badge-estado badge-vigente", it.tipo, badges);
        el("span", "badge-estado badge-licencia", it.d, badges);
        el("h3", "f3-gal-title", it.t, body);
        el("p", "f3-gal-meta", `${it.col} · ${it.kb} KB`, body);

        const foot = el("div", "f3-gal-actions", null, body);
        const bView = el("button", "btn-ucr-sec", "Ver ampliado", foot);
        bView.type = "button";
        bView.addEventListener("click", () => openLightbox(idx));
        const aRaw = el("a", "f3-gal-raw", gRes.rawLabel, foot);
        aRaw.href = gRes.rawHref;
        aRaw.target = "_blank";
        aRaw.rel = "noopener noreferrer";
      });
    }

    selCol.addEventListener("change", () => {
      if (selCol.value !== "Corredores Distritales (12 Cortes)") selCorte.value = "";
      render();
    });
    selCorte.addEventListener("change", render);
    inpQ.addEventListener("input", render);
    if (btnClear) {
      btnClear.addEventListener("click", () => {
        inpQ.value = "";
        selCol.value = "";
        selCorte.value = "";
        if (timelineHost) timelineHost.querySelectorAll("button").forEach((x) => x.classList.remove("active"));
        render();
      });
    }
    render();
  }

  document.addEventListener("DOMContentLoaded", function () {
    initEncuestasExplorer();
    initMinsaK5Explorer();
    initGaleriaMapas();
  });
})();

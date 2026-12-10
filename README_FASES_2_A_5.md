# Plan de Trabajo Actualizado — MEGAREPOSITORIO COVID-19 Costa Rica (v2.0 · Modo Local)

**Restricción operativa vigente:** Todo el desarrollo, pruebas, auditorías y navegación del portal se ejecutan **100% en local** dentro de `PortalWebCOVID_CR/07_CONSTRUCCION_PORTAL_WEB/`. **No se despliega ni publica nada en línea** hasta autorización explícita del investigador principal.

---

## Estado Actual de Fases

| Fase | Alcance y entregables | Estado |
| :--- | :--- | :--- |
| **Fase 0** | Inventario forense integral del repositorio histórico (`21,123` archivos · `113.84 GB`) y Diccionario v2.0 | **COMPLETADA** |
| **Fase 1** | Curación no destructiva SHA-256 en 9 pilares (`PortalWebCOVID_CR`), Protocolo de Privacidad **Ley N.º 8968** (4 tablas MINSA `k >= 5`, 4 encuestas anonimizadas, 79 archivos en cuarentena) y Diccionario v3.1 | **COMPLETADA** |
| **Fase 2A (MVP v1.0)** | Pipeline ETL reproducible (`producto01`–`08` + `producto15`), Metadatos Capa 2 (`DataCite 4.5`, `FAIR4RS`, `CITATION.cff`, `codemeta.json`, `datapackage.json`), Licenciamiento dual (`GPL-3.0` + `CC BY 4.0`) y prototipo Quarto OCI-UCR + WCAG 2.2 AA | **COMPLETADA** |
| **Fase 2B (Hardening + Memoria)** | Auditoría de ciberseguridad (**8/8 PASS**): eliminación 100% de `jquery-1.12.4` / scripts CDN sin SRI, blindaje DOM sin `innerHTML`, cuarentena de secretos/PII (`SEC-01`–`SEC-08`) + Secciones de **Historia/Premios**, **Hemeroteca PDF (543)** y **Videoteca (82)** | **COMPLETADA** |
| **Fase 2C (PMV v1.2)** | **1) Red de Colaboración Interinstitucional** (unidades UCR y aliados extraídos de Power BI e informes); **2) SIG Dual Cantonal (82) + Distrital (487 distritos)** con filtro por provincia/cantón e Índice RISK/IDS; **3) Laboratorio Interactivo en Vivo (SEAIHR RK4, Curva de Richards sobre las 6 olas reales CR y Simulador *Rt*) + 13 manuales `.Rmd`/`.qmd` compilados en HTML navegable** + Evolución Cronológica de Modelos y explorador de 456 activos; **4) Biblioteca Interactiva de Presentaciones (`.pptx`), Infografías y Recursos Explicativos**; **5) UX/UI renovado, optimización responsiva (Celular/Tableta/PC) y Barra Interactiva de Accesibilidad WCAG 2.2 AA** | **COMPLETADA (26 nov 2026)** |
| **Fase 3 (Expansión ETL y Módulos — PMV v1.3)** | Pipeline reproducible `05_etl_fase3_productos_09_14_y_16.R` (**9/9 PASS**) completando los **16 Productos de Datos Abiertos (`producto01`–`producto16`)** + Capa 2 DataCite 4.5 / `datapackage.json` v1.3.0 + 3 nuevos módulos interactivos locales (0 `.innerHTML`, 8/8 seguridad PASS): **1) Explorador de 4 Encuestas Anonimizadas (5,883 reg., 40 preguntas + COVID Prolongado) y 4 Tablas MINSA `k >= 5` (14,767 celdas)** (`encuestas-y-minsa.qmd`); **2) Pediatría HNN (707 días), IRAG/ETIS, Escenarios Contrafactuales, Movilidad, AVPP, Clima IMN, MEP y Redes No Nominales** (`pediatria-hnn-y-respiratoria.qmd`); **3) Galería Curada de 206 Mapas e Infografías Históricas + Línea de Tiempo de los 12 Cortes de Corredores Distritales con lightbox accesible `<dialog>`** (`galeria-mapas.qmd`) | **COMPLETADA (2 dic 2026)** |
| **Fase 4 (QA Integral, WCAG 2.2 AA y Bilingüe ES/EN — PMV v1.4)** | Auditoría automatizada y manual (`06_auditoria_qa_wcag22_y_cifras.py`, **0 hallazgos** en 31 páginas) + gancho `post-render` (`07_postrender_wcag_higiene.py`) + corrección de 22 bloques HTML escapados en páginas de Fase 3 + trampa de foco modal y 16/16 contrastes WCAG 2.2 AA/AAA + **capa bilingüe ES/EN 100% local** (`ucr-i18n.js` + 3 páginas nativas `en-index`, `en-open-data`, `en-about`) + validación en vivo escritorio/móvil + Ciberseguridad **8/8 PASS** + [Informe Fase 4](01_arquitectura_y_diseno/INFORME_QA_WCAG22_Y_EDITORIAL_FASE4.md) | **COMPLETADA (3 dic 2026)** |
| **Fase 5 (Despliegue — Solo bajo orden expresa)** | Publicación institucional UCR/GitHub Pages/Cloudflare con cabeceras `_headers`/`.htaccess` y depósito DOI permanente en **Zenodo** y **Kérwá-UCR** | **EN ESPERA DE AUTORIZACIÓN** |

---

## Arquitectura del PMV v1.4 Local (`03_frontend_portal/` — 31 páginas compiladas)

1. `index.qmd` — Portada histórica, aviso de ruptura CCSS (30–31 mayo 2022), KPIs verificados, 5 Ejes Temáticos y accesos directos a los 15 módulos principales.
2. `proyecto-historia.qmd` — Historia del proyecto `748-C0-245`, **Red de Colaboración Interinstitucional** (logos y unidades UCR + MS + MIDEPLAN + UNED + UNA + CCSS + INEC + IMAS + MICITT + CONARE), equipo participante y premios/reconocimientos VI-UCR.
3. `vigilancia.qmd` — Tablero SVG interactivo local (casos diarios + 6 olas, continuidad semanal post-apagón 2020–2024, *Rt* nacional con IC 95%, vacunación 1ra–4ta dosis, Salón vs. UCI).
4. `pediatria-hnn-y-respiratoria.qmd` — **Hospitalización Pediátrica HNN (707 días, Salón/UCI/% país)** + vigilancia respiratoria histórica **IRAG/ETIS** (`producto09`), escenarios contrafactuales con/sin medidas y movilidad Google (`producto10`), **AVPP cantonal** (`producto14`), **28 estaciones IMN y 27 DRE MEP** (`producto12`) y resumen no nominal de redes (`producto16`).
5. `encuestas-y-minsa.qmd` — **Explorador Interactivo de las 4 Encuestas Anonimizadas** (Actualidades 2021, II Encuesta Nacional COVID-19 + COVID Prolongado, Uso de Mascarillas Jun 2022, PYMES MEIC Abr 2020 · 5,883 reg.) y **4 Tablas MINSA `k >= 5`** (14,767 celdas) bajo cumplimiento estricto de la Ley N.º 8968.
6. `mapa-cantonal.qmd` — **Visor SIG Dual 100% Local:** conmutador **82 Cantones / 487 Distritos** con filtro por Provincia y Cantón, indicadores epidemiológicos + Índice RISK/IDS distrital, escalas Viridis/Magma/Cividis y tablas accesibles.
7. `galeria-mapas.qmd` — **Galería Histórica Curada (206 piezas):** línea de tiempo interactiva de los **12 cortes de Corredores Distritales**, Índice de Riesgo/Sociosanitario, Morbimortalidad/*Rt* e infografías del Congreso con visor ampliado accesible `<dialog>`.
8. `modelos-y-sistema-r.qmd` + 13 `manual-*.qmd` — **Laboratorio Interactivo en Vivo** (SEAIHR RK4, Curva de Richards, Simulador *Rt*), 13 manuales `.Rmd`/`.qmd` en HTML navegable y explorador de código/modelos/visores.
9. `biblioteca-recursos.qmd` — **Biblioteca Interactiva de Presentaciones (`.pptx`), Recursos y Materiales Explicativos** (175 recursos).
10. `hemeroteca-informes.qmd` — Hemeroteca de **543 informes propios en PDF** con apertura local directa.
11. `videoteca-eventos.qmd` — Videoteca de **82 registros audiovisuales (22.26 GB)**: Congresos de 1 y 2 años, Premios VI-UCR y Capacitaciones MS–UCR.
12. `datos-abiertos.qmd` — **Catálogo completo de los 16 Productos de Datos Abiertos (`producto01`–`producto16`)**, tablas MINSA `k >= 5` y metadatos Frictionless/DataCite 4.5.
13. `catalogo-buscador.qmd`, `glosario.qmd` y `accesibilidad.qmd` — Buscador maestro DataCite 4.5 (4,901 activos), glosario/privacidad/ciberseguridad y declaración WCAG 2.2 AA (Lineamiento CI-10-2025).
14. `en-index.qmd`, `en-open-data.qmd` y `en-about.qmd` + `assets/ucr-i18n.js` — **Edición Bilingüe ES/EN 100% local** (3 páginas nativas `lang="en"` + selector `ES | EN` accesible en las 31 páginas).

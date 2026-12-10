# Informe de QA Integral, Accesibilidad WCAG 2.2 AA, Validación Editorial y Capa Bilingüe ES/EN (Fase 4 · PMV v1.4 Local)

- **Proyecto:** MEGAREPOSITORIO COVID-19 Costa Rica (`Proyecto UCR 748-C0-245` · CIOdD-UCR)
- **Fecha de cierre Fase 4:** 3 de diciembre de 2026
- **Modo de operación:** **100% LOCAL** (`PortalWebCOVID_CR/07_CONSTRUCCION_PORTAL_WEB/`) — sin despliegue público hasta autorización expresa del investigador principal (Fase 5 en espera).
- **Herramientas de auditoría local reproducible:**
  - `02_pipeline_etl_datos/06_auditoria_qa_wcag22_y_cifras.py` (QA HTML, WCAG 2.2 AA, contraste matemático, enlaces internos, detección de HTML escapado y cruce oficial de cifras ETL)
  - `02_pipeline_etl_datos/07_postrender_wcag_higiene.py` (gancho `post-render` de higiene WCAG en `_quarto.yml`)
  - `02_pipeline_etl_datos/03_auditoria_seguridad_prepublicacion.py` (puerta automatizada de ciberseguridad `SEC-01`–`SEC-08`)
  - Verificación en navegador Chromium local (escritorio `1280×800` y móvil `390×844`)

---

## 1. Resumen Ejecutivo de Resultados

| Dimensión auditada | Estado inicial (inicio Fase 4) | Estado final (PMV v1.4) | Evidencia |
| :--- | :--- | :--- | :--- |
| **Páginas HTML compiladas** | 28 (solo ES) | **31** (15 ES + 13 manuales `.Rmd`/`.qmd` + 3 nativas EN) | `_site/*.html` |
| **Auditoría QA + WCAG 2.2 AA (`06_auditoria...`)** | 3 ALTA · 33+ MEDIA · 28 BAJA | **0 CRITICA · 0 ALTA · 0 MEDIA · 0 BAJA** | `resumen_auditoria_qa_wcag22_fase4.json` |
| **Bloques HTML escapados en Markdown** | 22 bloques rotos en 4 páginas de Fase 3 | **0 bloques escapados** (regla `HTML-ESCAPADO` permanente) | Verificado en HTML + navegador vivo |
| **Contraste matemático WCAG 2.2 (16 pares)** | 12 pares verificados | **16/16 PASS** (AA ≥ 4.5:1; AAA ≥ 7.0:1 en texto, pie, badges y alto contraste) | `resumen_auditoria_qa_wcag22_fase4.json` |
| **Cruce de cifras oficiales ETL vs. Portal** | 7/7 KPIs (`datos-abiertos` sin IDs `producto02–15`) | **7/7 KPIs + 16/16 IDs `producto01`–`producto16` PASS** | `datapackage.json` + `index.html` + `datos-abiertos.html` |
| **Ciberseguridad (`SEC-01`–`SEC-08`)** | 7/8 (`.DS_Store` en `SEC-05`) | **8/8 PASS** (0 secretos, 0 jQuery/CDN, 0 `.innerHTML`, 0 PII, 0 `.DS_Store`) | `03_auditoria_seguridad_prepublicacion.py` |
| **Cobertura bilingüe ES/EN local** | 0 páginas EN · sin selector | **Selector `ES \| EN` en las 31 páginas + 3 páginas nativas `lang="en"`** | `ucr-i18n.js`, `en-index`, `en-open-data`, `en-about` |
| **Responsividad móvil (`390×844`) y escritorio (`1280×800`)** | Truncamiento `"CO..."` + overlap `.skip-link` | **PASS** (0 desbordamiento horizontal, marca íntegra, 0 errores de consola) | Inspección en navegador Chromium local |

---

## 2. Hallazgos Detectados y Remediaciones Aplicadas

### 2.1 Hallazgos críticos de renderizado y funcionalidad (Fase 3)
1. **Bloques HTML escapados por sangría de 4+ espacios en Pandoc (`HTML-ESCAPADO`, severidad CRÍTICA):**
   - *Detección:* La inspección en navegador vivo reveló que 4 páginas de Fase 3 (`encuestas-y-minsa.qmd`, `pediatria-hnn-y-respiratoria.qmd`, `galeria-mapas.qmd` y `datos-abiertos.qmd`) tenían HTML crudo sangrado con 4 espacios fuera de cercos ```` ```{=html} ````, lo que provocó que Pandoc los convirtiera en `<pre><code>` literales, impidiendo hidratar el Explorador de 4 Encuestas, las 4 Tablas MINSA `k >= 5` y la Galería de 206 Mapas.
   - *Remediación:* Se normalizó la sangría y se encerraron los paneles de controles en ```` ```{=html} ```` en las 4 plantillas, verificando en vivo el renderizado completo de barras de encuestas, tabla MINSA (55–7,496 celdas), 4 tarjetas KPI pediátricas HNN, 3 tarjetas destacadas en `datos-abiertos.html`, y los 206 mapas/infografías con visor `<dialog id="gal-lightbox">`. Se añadió la regla automatizada `HTML-ESCAPADO` en `06_auditoria_qa_wcag22_y_cifras.py`.

### 2.2 Hallazgos de Accesibilidad WCAG 2.2 Nivel AA (Lineamiento CI-10-2025)
1. **Imágenes faltantes sin `alt` en `manual-conectar-2024.qmd` (WCAG 1.1.1, ALTA):**
   - Dos referencias heredadas a capturas locales inexistentes (`Captura de pantalla 2024-03-04...png`) fueron sustituidas en `04_generar_manuales_html_rmd.py` por una nota archivística accesible.
2. **Jerarquía de encabezados en los 13 manuales técnicos `.Rmd`/`.qmd` (WCAG 1.3.1, MEDIA/BAJA):**
   - Múltiples `H1` y saltos `H1 → H3`, `H3 → H5` y `H2 → H4` (incluidos saltos provocados por falta de líneas en blanco antes de encabezados/bloques de código y signos `$` sin escapar en prosa R).
   - Se incorporó un normalizador determinista de encabezados, bloques de código y signos `$` en `04_generar_manuales_html_rmd.py`, y se añadió el encabezado `## Exploradores interactivos destacados (Fase 3)` en `datos-abiertos.qmd`. Resultado: **0 saltos de encabezado en las 31 páginas**.
3. **Enlace vacío `.navbar-brand-logo` y `<th>` sin `scope="col"` (WCAG 2.4.4 / 1.3.1):**
   - Se creó el gancho `post-render` `07_postrender_wcag_higiene.py` integrado en `_quarto.yml` para eliminar enlaces vacíos de logo en el HTML estático, asignar `scope="col"` a todos los `<thead><th>` de tablas Pandoc y mantener los anclajes decorativos de código (`#cb*`) fuera del orden de tabulación.
   - Se añadieron cabeceras semánticas iniciales `<th scope="col">` en las tablas dinámicas de `encuestas-y-minsa.qmd`.
4. **Trampa de foco modal, objetivo táctil y enlace de salto (WCAG 2.1.2 / 2.4.1 / 2.5.8):**
   - Se fortaleció `assets/ucr-a11y.js` con `aria-modal="true"`, trampa de foco `Tab` / `Shift+Tab`, retorno de foco al control disparador al cerrar con `Escape` y traducción dinámica ES/EN.
   - Se elevó `.f3-pill-btn` a `min-height: 44px` (WCAG 2.5.8).
   - Se corrigió `.skip-link` a `position: fixed; left: -9999px` (visible únicamente en `:focus`), eliminando el solapamiento sobre el banner contextual en inglés.
   - Se incorporó `@media print` en `styles/ucr-ciodd.scss` para impresión académica limpia.

### 2.3 Validación Editorial y Consistencia de Cifras
- **Cruce 100% verificado contra salidas ETL (`resumen_validacion_etl_mvp.json`, `resumen_validacion_etl_fase3.json`, `datapackage.json`):**
  - Casos acumulados corte diario (2020-03-06 a 2022-05-30, 816 días): **904,934** (PASS)
  - Fallecimientos acumulados corte diario: **8,525** (PASS)
  - Pico diario de casos (2022-01-28): **7,302** · Pico UCI (2021-05-25): **545** (PASS)
  - Dosis totales de vacunación registradas: **11,976,209** (PASS)
  - Resolución SIG verificada: **82 cantones / 487 distritos** · **235 SE** post-apagón (PASS)
  - Catálogo de Datos Abiertos: **16/16 productos** (`producto01`–`producto16`) con ID técnico visible y descarga directa (PASS)
- **Limpieza editorial de versiones y razones de contraste:**
  - Actualizadas todas las referencias heredadas `PMV v1.2` en `includes/footer-ucr.html`, `glosario.qmd`, `accesibilidad.qmd` y `styles/ucr-ciodd.scss` a **PMV v1.4 Local (Fase 4)**.
  - Actualizada la tabla de contraste en `accesibilidad.qmd` con las 16 razones exactas calculadas mediante la fórmula W3C WCAG 2.2 (incluyendo los 5 badges de estado y el modo Alto Contraste 21.0:1 / 14.7:1).

### 2.4 Capa Bilingüe ES/EN 100% Local
- **3 páginas nativas en inglés (`lang: en`):**
  - `en-index.qmd` — Portada ejecutiva en inglés con KPIs dinámicos, aviso de ruptura CCSS, 6 olas pandémicas, Red de Colaboración y accesos a los 15 módulos.
  - `en-open-data.qmd` — Catálogo en inglés de los 16 Productos de Datos Abiertos (`producto01`–`producto16`), tablas MINSA `k >= 5`, 4 encuestas y citación académica APA/FAIR4RS.
  - `en-about.qmd` — Proyecto `748-C0-245`, metodología, Ley N.º 8968, ciberseguridad `8/8 PASS` y Declaración de Accesibilidad WCAG 2.2 AA en inglés.
- **Selector bilingüe universal (`assets/ucr-i18n.js`):**
  - Operable por teclado (`role="group"`, `aria-pressed`, `min-height: 44px`), 0 dependencias, 0 CDN, 0 `.innerHTML`.
  - Traduce la navegación, los enlaces de salto, la Barra Interactiva de Accesibilidad, el TOC y la totalidad del pie de página institucional (`includes/footer-ucr.html`), con enlace directo entre páginas espejo ES ↔ EN y aviso contextual en módulos interactivos en español.

---

## 3. Nota Operativa para Vista Previa Local con Activos Multimedia
Para que las rutas relativas de la Galería de 206 Mapas (`04_CARTOGRAFIA_Y_SIG/`), Hemeroteca de 543 PDFs (`05_HEMEROTECA_Y_PUBLICACIONES/`) y Videoteca de 82 videos (`06_MEMORIA_AUDIOVISUAL_Y_GRAFICOS/`) carguen con HTTP 200 sin duplicar 22+ GB dentro de `_site/`, el servidor local debe iniciarse desde la raíz `PortalWebCOVID_CR/`:

```bash
python3 -m http.server 8765 --bind 127.0.0.1 --directory "PortalWebCOVID_CR"
# Abrir: http://127.0.0.1:8765/07_CONSTRUCCION_PORTAL_WEB/03_frontend_portal/_site/index.html
```

---

## 4. Dictamen de Cierre Fase 4
**APROBADO PARA REVISIÓN FINAL DEL INVESTIGADOR PRINCIPAL (FASE 4 COMPLETADA — PMV v1.4 LOCAL).**
La **Fase 5 (Despliegue institucional UCR / GitHub Pages / Zenodo / Kérwá)** permanece en espera de autorización expresa.

# Portal Local PMV v1.4 (Fase 4 Completada) — MEGAREPOSITORIO COVID-19 Costa Rica (CIOdD-UCR)

Sitio web estático **100% local, bilingüe ES/EN y autónomo** compilado con **Quarto 1.8+** bajo identidad oficial **OCI-UCR (Diseño Plano)**, accesibilidad **WCAG 2.2 Nivel AA (Lineamiento CI-10-2025 · 0 hallazgos en 31 páginas)** y auditoría automatizada de ciberseguridad **8/8 PASS** (`0` jQuery, `0` scripts CDN externos, `0` `.innerHTML`).

- **Modo de operación:** **100% LOCAL** (sin despliegue ni publicación en línea hasta orden expresa).
- **Autoría y licenciamiento diferenciado:**
  - **Sistema, pipeline ETL y portal web (2026):** Autoría y Copyright exclusivos `© 2026 Agustín Gómez Meléndez` (afiliación institucional: CIOdD-UCR), liberado como software libre bajo `GNU GPL-3.0-only` (`../LICENSE`).
  - **Datos abiertos, informes, mapas y materiales del Proyecto UCR 748-C0-245 (2020–2024):** Uso libre bajo `CC BY 4.0 Internacional` (`../LICENSE-DATA-CC-BY-4.0.txt`) y modelos históricos bajo `GNU GPL-3.0-only` (autoría colectiva CIOdD-UCR; ver `../CITATION.cff` para el esquema de doble citación).
- **Reconocimiento tecnológico:** Desarrollado con el apoyo de una licencia especial de **Google Antigravity** para ingeniería, curación científica y desarrollo del portal.

## Estructura del PMV v1.4 (31 páginas compiladas: 15 módulos ES + 13 manuales `.Rmd`/`.qmd` + 3 páginas nativas EN)

1. `index.qmd` — Portada institucional con Hero plano ODI-UCR, KPIs verificados, aviso ciberataque CCSS, mosaico de accesos directos y franja de la Red de Colaboración.
2. `proyecto-historia.qmd` — **Red de Colaboración Interinstitucional** (logos oficiales extraídos de Power BI: 8 unidades UCR + MS, MIDEPLAN, CCSS, INEC, IMAS, MICITT, UNED, UNA, CONARE), historia `748-C0-245`, nómina institucional y premios VI-UCR.
3. `vigilancia.qmd` — Tablero SVG interactivo local táctil y por teclado (casos + 6 olas, continuidad semanal 2020–2024, *Rt* con IC 95%, vacunación 1ra–4ta dosis y Salón/UCI con tablas equivalentes en las 5 secciones).
4. `pediatria-hnn-y-respiratoria.qmd` — **Hospitalización Pediátrica HNN (707 días)** + **IRAG/ETIS** (`producto09`), **Escenarios Contrafactuales y Movilidad** (`producto10`), **Clima IMN y Vigilancia Escolar MEP** (`producto12`), **AVPP cantonal** (`producto14`) y **Redes Agregadas** (`producto16`).
5. `encuestas-y-minsa.qmd` — **Explorador Interactivo de las 4 Encuestas Anonimizadas** (5,883 reg., 40 preguntas con cruces `k >= 5` y módulo COVID Prolongado) y **4 Tablas MINSA `k >= 5`** (14,767 celdas) bajo Ley N.º 8968.
6. `mapa-cantonal.qmd` — **Visor SIG Dual 100% Local (82 Cantones + 487 Distritos)** responsivo (celular/tableta/PC) con filtro por Provincia/Cantón, auto-zoom, Índice RISK/IDS y tablas equivalentes.
7. `galeria-mapas.qmd` — **Galería Curada de Mapas e Infografías Históricas (206 piezas)** con línea de tiempo de los **12 cortes de Corredores Distritales** y visor ampliado accesible `<dialog>`.
8. `modelos-y-sistema-r.qmd` + `manual-*.qmd` (13 páginas) — **Laboratorio Interactivo en Vivo** (SEAIHR RK4, Curva de Richards ajustada a las 6 olas reales CR y Simulador *Rt* con descarga CSV), **13 manuales `.Rmd`/`.qmd` en HTML navegable** con código R resaltado, evolución cronológica (2020–2026) y explorador de 456 scripts/notebooks/visores Power BI.
9. `biblioteca-recursos.qmd` — **Biblioteca Interactiva de Presentaciones (`.pptx`), Manuales `.Rmd`, Visores `.pbix`, Anexos y Animaciones GIF (175 recursos)**.
10. `hemeroteca-informes.qmd` — Hemeroteca de **543 informes propios en PDF** con acceso local directo.
11. `videoteca-eventos.qmd` — Videoteca de **82 registros audiovisuales (22.26 GB)** (Congresos de 1 y 2 años, Premios VI-UCR, Capacitaciones MS–UCR).
12. `datos-abiertos.qmd` — **Catálogo completo de los 16 Productos de Datos Abiertos (`producto01`–`producto16`)**, tablas MINSA `k >= 5` y encuestas anonimizadas.
13. `catalogo-buscador.qmd` — Buscador facetado DataCite 4.5 sobre los **4,901 activos públicos curados**.
14. `glosario.qmd` — Glosario ciudadano, metodología, privacidad Ley 8968 y ciberseguridad.
15. `accesibilidad.qmd` — Declaración WCAG 2.2 AA (Lineamiento CI-10-2025) + **Barra Interactiva de Accesibilidad** (`assets/ucr-a11y.js`) con trampa de foco modal presente en todas las páginas.
16. `en-index.qmd`, `en-open-data.qmd`, `en-about.qmd` + `assets/ucr-i18n.js` — **Edición Bilingüe ES/EN 100% local** (selector `ES | EN` en todas las páginas + 3 páginas ejecutivas nativas en inglés `lang="en"`).

## Uso local
- Abrir `_site/index.html` directamente en Chrome, Safari, Firefox o Edge.
- O levantar servidor HTTP local **desde la raíz `PortalWebCOVID_CR/`** (recomendado para cargar también los 206 mapas de `04_CARTOGRAFIA_Y_SIG/`, los 543 PDFs de `05_HEMEROTECA_Y_PUBLICACIONES/` y los 82 videos de `06_MEMORIA_AUDIOVISUAL_Y_GRAFICOS/`):
  ```bash
  python3 -m http.server 8765 --bind 127.0.0.1 --directory "PortalWebCOVID_CR"
  # Abrir: http://127.0.0.1:8765/07_CONSTRUCCION_PORTAL_WEB/03_frontend_portal/_site/index.html
  ```

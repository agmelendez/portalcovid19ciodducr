# MEGAREPOSITORIO COVID-19 Costa Rica · CIOdD-UCR

**Portal web de memoria científica, datos abiertos y vigilancia epidemiológica continua de la pandemia COVID-19 en Costa Rica (2020–2026)**, desarrollado por **Agustín Gómez Meléndez** en el marco del **Centro de Investigación Observatorio del Desarrollo (CIOdD)** de la **Universidad de Costa Rica (UCR)** (`Proyecto UCR 748-C0-245`).

- **Portal público (GitHub Pages):** https://agmelendez.github.io/portalcovid19ciodducr/
- **Canal oficial de YouTube (CIOdD-UCR):** https://www.youtube.com/@centroinvestigacionobserva465
- **Sitio institucional:** https://odd.ucr.ac.cr/

---

## Arquitectura y Estándares

- **Sitio estático 100% resiliente (Quarto 1.8+):** 32 páginas compiladas (16 módulos en español — incluyendo *Continuidad COVID-19, Respiratorias y Variantes 2023–2026* con Laboratorio de Tendencias/Rt/SEIRS —, 13 manuales técnicos `.Rmd`/`.qmd` en HTML navegable y 3 páginas ejecutivas nativas en inglés `lang="en"` + selector `ES | EN`).
- **Identidad institucional y accesibilidad:** Manual ODI-UCR (Diseño Plano) + cumplimiento **WCAG 2.2 Nivel AA** (Lineamiento UCR CI-10-2025 · `0` hallazgos en 32 páginas · paletas aptas para daltonismo Tol / Okabe-Ito / Viridis · barra interactiva de accesibilidad).
- **Ciberseguridad y privacidad (`8/8 PASS`):** `0` jQuery heredado, `0` scripts CDN externos sin SRI, `0` uso de DOM inseguro, `0` CSV Formula Injection y cumplimiento estricto de la **Ley N.º 8968** (4 encuestas anonimizadas con `0` PII y 4 tablas MINSA con *k*-anonimato `k >= 5` verificado).
- **Ciencia Abierta (FAIR / FAIR4RS):** 17 Productos de Datos Abiertos estandarizados (`producto01`–`producto17`, incluyendo la continuidad 2023–2026 desde Boletines Epidemiológicos MINSA) con `datapackage.json` (Frictionless), DataCite 4.5, Schema.org JSON-LD, `CITATION.cff`, `codemeta.json`, `r_dependencies_manifest.json` y `requirements.txt`.

## Estructura del Repositorio

- `main`: código fuente reproducible del portal (`03_frontend_portal/`), pipeline ETL y auditorías automatizadas (`02_pipeline_etl_datos/`), arquitectura/informes (`01_arquitectura_y_diseno/`) y catálogo DataCite (`04_api_y_buscador/`).
- `gh-pages`: compilación estática publicada automáticamente en GitHub Pages (`_site/` + `.nojekyll` + `sitemap.xml` + `robots.txt` + `.well-known/security.txt`).

## Reproducibilidad y Actualización

```bash
# 1. Actualizar continuidad MINSA (2023–2026+) y metadatos DataCite / Frictionless
python3 02_pipeline_etl_datos/10_etl_continuidad_boletines_minsa_2023_2026.py
python3 02_pipeline_etl_datos/02_generar_metadatos_datacite_fair4rs.py

# 2. Re-curar videoteca y activos web (opcional tras actualizar videoteca_youtube_urls.json)
python3 02_pipeline_etl_datos/08_curar_videoteca_y_activos_web.py

# 3. Compilar el portal con Quarto
quarto render 03_frontend_portal

# 4. Ejecutar puertas automatizadas de seguridad y QA/WCAG 2.2 AA
python3 02_pipeline_etl_datos/03_auditoria_seguridad_prepublicacion.py
python3 02_pipeline_etl_datos/06_auditoria_qa_wcag22_y_cifras.py

# 5. Actualizar la rama gh-pages sin cambiar el árbol de trabajo
bash 02_pipeline_etl_datos/09_publicar_gh_pages.sh
```

## Autoría y Licenciamiento Dual

- **Sistema, pipeline reproducible y portal web (2026):** Copyright © 2026 Agustín Gómez Meléndez (CIOdD-UCR). Licencia: **GNU GPL-3.0-only** ([LICENSE](LICENSE)).
- **Datos abiertos, cartografía, informes y materiales del Proyecto UCR 748-C0-245 (2020–2024):** Autoría colectiva CIOdD-UCR. Licencia: **CC BY 4.0 Internacional** ([LICENSE-DATA-CC-BY-4.0.txt](LICENSE-DATA-CC-BY-4.0.txt)). Datos primarios originales: Ministerio de Salud de Costa Rica, CCSS, INEC e IGN-SNIT. Ver [CITATION.cff](CITATION.cff) para el esquema de doble citación.
- **Reconocimiento tecnológico:** Desarrollado con el apoyo de una licencia especial de **Google Antigravity** para ingeniería, curación científica y desarrollo del portal.

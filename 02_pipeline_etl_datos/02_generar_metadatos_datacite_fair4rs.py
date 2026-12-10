#!/usr/bin/env python3
"""Generate Capa 2 Unified Metadata Catalog (DataCite 4.5 + FAIR4RS + CodeMeta + Schema.org +
Frictionless DataPackage) and Dual-License Files (GPL-3.0 for code + CC BY 4.0 for data/docs)
for PortalWebCOVID_CR.
"""
import csv
import json
import os
from collections import Counter
from datetime import datetime
from pathlib import Path

PORTAL = Path(os.environ.get("PORTAL_COVID_ROOT", "")).resolve() if os.environ.get("PORTAL_COVID_ROOT") else Path(__file__).resolve().parents[2]
WEB_DIR = PORTAL / "07_CONSTRUCCION_PORTAL_WEB"
ETL_OUT = WEB_DIR / "02_pipeline_etl_datos/output"
CAT_DIR = PORTAL / "00_GOBERNANZA_Y_METADATOS/catalogos"

# 1. Write GPL-3.0 & CC BY 4.0 license files + CITATION.cff + codemeta.json in 07_CONSTRUCCION_PORTAL_WEB/
(WEB_DIR / "LICENSE").write_text("""GNU GENERAL PUBLIC LICENSE
Version 3, 29 June 2007

Copyright (C) 2026 Agustín Gómez Meléndez
Afiliación institucional: Centro de Investigación Observatorio del Desarrollo (CIOdD),
Universidad de Costa Rica (UCR).
Alcance: Sistema MEGAREPOSITORIO COVID-19 Costa Rica, arquitectura reproducible,
pipelines ETL, módulos interactivos y portal web estático Quarto (2026).

Copyright (C) 2020-2024 Equipo Interdisciplinario del Proyecto UCR 748-C0-245
(CIOdD-UCR y unidades académicas colaboradoras).
Alcance: Scripts, cuadernos analíticos y modelos epidemiológicos históricos
producidos en el marco del proyecto original (2020-2024).

This program is free software: you can redistribute it and/or modify
it under the terms of the GNU General Public License as published by
the Free Software Foundation, version 3 of the License (GPL-3.0-only).

This program is distributed in the hope that it will be useful,
but WITHOUT ANY WARRANTY; without even the implied warranty of
MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE. See the
GNU General Public License for more details:
https://www.gnu.org/licenses/gpl-3.0.html

NOTA DE LICENCIAMIENTO DUAL Y AUTORÍA DIFERENCIADA:
1. Sistema, arquitectura ETL y código del portal web Quarto (2026):
   Autoría y Copyright exclusivos de Agustín Gómez Meléndez (CIOdD-UCR),
   liberado como software libre bajo GNU General Public License v3.0 (GPL-3.0-only).
2. Código fuente y modelos históricos del Proyecto UCR 748-C0-245 (2020-2024):
   Autoría colectiva del equipo interdisciplinario del proyecto (R, Python, MATLAB,
   Stata, SPSS), liberados bajo GNU General Public License v3.0 (GPL-3.0-only).
3. Datos abiertos, productos CSV/GeoJSON, informes epidemiológicos, presentaciones,
   mapas, encuestas anonimizadas y memoria audiovisual:
   Uso libre bajo Creative Commons Attribution 4.0 International (CC BY 4.0).
   Ver LICENSE-DATA-CC-BY-4.0.txt y CITATION.cff para el esquema de doble citación.

RECONOCIMIENTO TECNOLÓGICO:
Desarrollado con el apoyo de una licencia especial de Google Antigravity para
ingeniería, curación científica y desarrollo del portal.
""", encoding="utf-8")

(WEB_DIR / "LICENSE-DATA-CC-BY-4.0.txt").write_text("""Creative Commons Attribution 4.0 International (CC BY 4.0)

Todos los conjuntos de datos abiertos (producto01–producto17), informes epidemiológicos,
mapas cartográficos, encuestas anonimizadas (Ley N.º 8968), presentaciones y material
audiovisual producidos en el marco del Proyecto UCR 748-C0-245 en el Centro de
Investigación Observatorio del Desarrollo (CIOdD) de la Universidad de Costa Rica (UCR)
son de uso libre y se distribuyen bajo licencia Creative Commons Atribución 4.0
Internacional (CC BY 4.0):
https://creativecommons.org/licenses/by/4.0/deed.es

ESQUEMA DE DOBLE CITACIÓN RECOMENDADA:

1. Para citar el Sistema, la arquitectura y el Portal Web MEGAREPOSITORIO (2026):
   Gómez Meléndez, A. (2026). MEGAREPOSITORIO COVID-19 Costa Rica: Sistema de Curación,
   Pipeline Reproducible y Portal Web de Memoria Científica (v2.0 · Continuidad 2020–2026)
   [Software y portal web]. Centro de Investigación Observatorio del Desarrollo (CIOdD),
   Universidad de Costa Rica. Licencia: GNU GPL-3.0-only.

2. Para citar los datos abiertos, informes, modelos e iniciativas del Proyecto 748-C0-245
   (formato dual estilo Our World in Data):
   Gómez Meléndez, A., Rojas Rojas, G., Romero Redondo, R., & Equipo Interdisciplinario
   CIOdD-UCR (2020–2024). Acervo Científico, Datos Abiertos, Cartografía y Modelos
   Epidemiológicos COVID-19 Costa Rica (Proyecto UCR 748-C0-245) [Datos abiertos,
   informes y modelos]. Centro de Investigación Observatorio del Desarrollo (CIOdD),
   Universidad de Costa Rica. Datos primarios originales: Ministerio de Salud de Costa
   Rica, CCSS, INEC e IGN-SNIT. Licencia: CC BY 4.0 / GNU GPL-3.0-only.

RECONOCIMIENTO TECNOLÓGICO:
Portal y sistema desarrollados con el apoyo de una licencia especial de Google
Antigravity para ingeniería, curación científica y desarrollo del portal.
""", encoding="utf-8")

(WEB_DIR / "CITATION.cff").write_text("""cff-version: 1.2.0
message: >-
  Para citar el sistema, pipeline reproducible y portal web MEGAREPOSITORIO (creados
  exclusivamente por Agustín Gómez Meléndez), utilice la referencia principal de este
  archivo. Para citar el acervo científico, datos abiertos, modelos históricos e iniciativas
  del Proyecto UCR 748-C0-245 (2020–2024), utilice la referencia del equipo interdisciplinario
  incluida en la sección 'references'.
title: "MEGAREPOSITORIO COVID-19 Costa Rica: Sistema de Curación, Pipeline Reproducible y Portal Web de Memoria Científica"
version: "2.0.0-continuidad-2026"
date-released: "2026-12-10"
license: GPL-3.0-only
repository-code: "https://github.com/CIOdD-UCR/PortalWebCOVID_CR"
url: "https://odd.ucr.ac.cr/"
abstract: >-
  Sistema de curación forense, pipeline ETL reproducible, anonimización auditable (Ley N.º 8968),
  catálogo DataCite 4.5 y portal web estático accesible WCAG 2.2 AA creado exclusivamente por
  Agustín Gómez Meléndez (afiliación institucional: CIOdD-UCR) para sistematizar, estandarizar y
  preservar el acervo científico-epidemiológico de COVID-19 en Costa Rica (2020–2026),
  incluyendo la continuidad semanal desde los Boletines Epidemiológicos oficiales del MINSA
  (2023–2026), vigilancia respiratoria integrada (IRAS/ETI/IRAG/HNN) y vigilancia genómica.
  Desarrollado con el apoyo de una licencia especial de Google Antigravity para ingeniería,
  curación científica y desarrollo del portal.
authors:
  - family-names: "Gómez Meléndez"
    given-names: "Agustín"
    affiliation: "Centro de Investigación Observatorio del Desarrollo (CIOdD), Universidad de Costa Rica"
references:
  - type: dataset
    title: "Acervo Científico, Datos Abiertos, Cartografía y Modelos Epidemiológicos COVID-19 Costa Rica (Proyecto UCR 748-C0-245)"
    year: 2024
    notes: >-
      Periodo de producción 2020–2024. Licencia de datos, informes y cartografía: CC BY 4.0
      Internacional; modelos históricos: GNU GPL-3.0-only. Datos primarios originales:
      Ministerio de Salud de Costa Rica, CCSS, INEC e IGN-SNIT.
    authors:
      - family-names: "Gómez Meléndez"
        given-names: "Agustín"
        affiliation: "Centro de Investigación Observatorio del Desarrollo (CIOdD), Universidad de Costa Rica"
      - family-names: "Rojas Rojas"
        given-names: "Guaner"
        affiliation: "Instituto de Investigaciones Psicológicas / CIOdD, Universidad de Costa Rica"
      - family-names: "Romero Redondo"
        given-names: "Rodolfo"
        affiliation: "Escuela de Administración Pública / CIOdD, Universidad de Costa Rica"
      - name: "Equipo Interdisciplinario CIOdD-UCR"
        affiliation: "Universidad de Costa Rica"
    publisher:
      name: "Centro de Investigación Observatorio del Desarrollo (CIOdD), Universidad de Costa Rica"
keywords:
  - COVID-19
  - Costa Rica
  - Epidemiología
  - Datos Abiertos
  - Ciencia Abierta
  - FAIR4RS
  - SEAIHR
  - Tasa de Reproducción Efectiva
  - CIOdD-UCR
  - Google Antigravity
""", encoding="utf-8")

codemeta = {
    "@context": "https://doi.org/10.5063/schema/codemeta-2.0",
    "@type": "SoftwareSourceCode",
    "name": "MEGAREPOSITORIO COVID-19 Costa Rica: Sistema de Curación, Pipeline Reproducible y Portal Web",
    "description": "Sistema de curación forense, pipeline ETL reproducible, catálogo DataCite 4.5 y portal estático Quarto (ODI-UCR / WCAG 2.2 AA) creado exclusivamente por Agustín Gómez Meléndez (CIOdD-UCR) para la preservación y visualización del acervo COVID-19 de Costa Rica. Desarrollado con el apoyo de una licencia especial de Google Antigravity para ingeniería, curación científica y desarrollo del portal.",
    "version": "2.0.0-continuidad-2026",
    "dateCreated": "2026-01-01",
    "dateModified": "2026-12-10",
    "license": "https://spdx.org/licenses/GPL-3.0-only",
    "copyrightYear": 2026,
    "copyrightHolder": {
        "@type": "Person",
        "givenName": "Agustín",
        "familyName": "Gómez Meléndez",
        "affiliation": {
            "@type": "Organization",
            "name": "Centro de Investigación Observatorio del Desarrollo (CIOdD), Universidad de Costa Rica"
        }
    },
    "programmingLanguage": ["R", "Python", "JavaScript", "SCSS", "MATLAB", "Stata", "SPSS"],
    "runtimePlatform": ["Quarto 1.8+", "R 4.x", "Python 3.x"],
    "softwareRequirements": [
        "R: readxl, readr, dplyr, tidyr, lubridate, haven, sf, rmapshaper, jsonlite, EpiEstim, deSolve, shiny",
        "Quarto CLI >= 1.8 (HTML static site + local SVG/GeoJSON visualizations)"
    ],
    "publisher": {
        "@type": "Organization",
        "name": "Centro de Investigación Observatorio del Desarrollo (CIOdD), Universidad de Costa Rica",
        "url": "https://odd.ucr.ac.cr/"
    },
    "author": [
        {
            "@type": "Person",
            "givenName": "Agustín",
            "familyName": "Gómez Meléndez",
            "affiliation": {
                "@type": "Organization",
                "name": "Centro de Investigación Observatorio del Desarrollo (CIOdD), Universidad de Costa Rica"
            }
        }
    ],
    "contributor": [
        {"@type": "Person", "givenName": "Guaner", "familyName": "Rojas Rojas", "affiliation": {"@type": "Organization", "name": "IIP / CIOdD-UCR (Acervo y modelos históricos Proyecto 748-C0-245, 2020–2024)"}},
        {"@type": "Person", "givenName": "Rodolfo", "familyName": "Romero Redondo", "affiliation": {"@type": "Organization", "name": "EAP / CIOdD-UCR (Iniciativas y gestión de riesgo Proyecto 748-C0-245, 2020–2024)"}},
        {"@type": "Organization", "name": "Equipo Interdisciplinario CIOdD-UCR (Proyecto UCR 748-C0-245, 2020–2024)"}
    ],
    "developmentNotes": "Desarrollado con el apoyo de una licencia especial de Google Antigravity para ingeniería, curación científica y desarrollo del portal.",
    "keywords": ["COVID-19", "Costa Rica", "FAIR4RS", "Epidemiology", "Open Data", "Quarto", "UCR", "Google Antigravity"]
}
(WEB_DIR / "codemeta.json").write_text(json.dumps(codemeta, ensure_ascii=False, indent=2), encoding="utf-8")

# 2. Build Frictionless datapackage.json + DataCite 4.5 records for ALL 16 Data Products (Fase 2 + Fase 3)
ALL_PRODUCTS = [
    ("producto01_serie_nacional_diaria", "Producto 01: Serie Nacional Diaria COVID-19 Costa Rica (2020–2022)", "Eje 1 · Vigilancia y Escenarios Epidemiológicos", "archived", "2020-03-06/2022-05-30", "nacional_diario.csv"),
    ("producto02_serie_cantonal_diaria", "Producto 02: Serie Cantonal Diaria y Resumen (82 Cantones)", "Eje 2 · Dinámica Espacial y Territorial", "archived", "2020-03-15/2022-05-30", "cantonal_resumen_ultimo_corte.csv"),
    ("producto03_serie_distrital_diaria", "Producto 03: Serie Distrital Diaria y Resumen (487+ Distritos)", "Eje 2 · Dinámica Espacial y Territorial", "archived", "2020-06-24/2022-05-30", "distrital_resumen_ultimo_corte.csv"),
    ("producto04_serie_semanal_post_apagon", "Producto 04: Serie Semanal Epidemiológica y Continuidad Post-Apagón CCSS + HNN (Fechas 2024 Auditadas)", "Eje 1 · Vigilancia y Escenarios Epidemiológicos", "post-apagon", "2020-03-01/2024-08-30", "semanal_covid19_cr.csv"),
    ("producto05_olas_pandemicas", "Producto 05: Olas Pandémicas (Evento 0 a Quinta Ola) y Cronología de Lineamientos", "Eje 1 · Vigilancia y Escenarios Epidemiológicos", "archived", "2020-03-06/2022-05-30", "resumen_olas.csv"),
    ("producto06_tasa_reproduccion_rt", "Producto 06: Tasa de Reproducción Efectiva (Rt) Nacional, Cantonal y Hospitalaria", "Eje 1 · Vigilancia y Escenarios Epidemiológicos", "archived", "2020-03-13/2022-09-23", "rt_nacional_diario.csv"),
    ("producto07_vacunacion_covid", "Producto 07: Avance Semanal de Vacunación COVID-19 (1ra a 4ta Dosis por Edad)", "Eje 3 · Vacunación, Mortalidad y Respuesta Sanitaria", "archived", "2020-12-24/2022-09-12", "vacunacion_semanal_total.csv"),
    ("producto08_indice_riesgo_sociosanitario", "Producto 08: Índice Sociosanitario y Factores de Riesgo Territorial", "Eje 2 · Dinámica Espacial y Territorial", "archived", "2020-07-01/2022-06-15", "indice_sociosanitario_cantonal.csv"),
    ("producto09_vigilancia_respiratoria_irag_etis", "Producto 09: Vigilancia Respiratoria Histórica (IRAG 2018–2020 y ETIS/IRAS 2015–2020)", "Eje 3 · Vacunación, Mortalidad y Respuesta Sanitaria", "archived", "2015-01-01/2020-12-31", "irag_semanal_nacional_2018_2020.csv"),
    ("producto10_medidas_sanitarias_movilidad_escenarios", "Producto 10: Medidas Sanitarias, Movilidad (Google/INCAE) y Escenarios Contrafactuales", "Eje 1 · Vigilancia y Escenarios Epidemiológicos", "archived", "2020-03-06/2021-12-31", "movilidad_diaria_google_2021.csv"),
    ("producto11_cortes_diarios_minsa_auditoria", "Producto 11: Auditoría de Cortes Diarios Históricos MINSA/CCSS (686 libros)", "Eje 1 · Vigilancia y Escenarios Epidemiológicos", "archived", "2020-04-01/2022-09-12", "resumen_cobertura_cortes_minsa.csv"),
    ("producto12_clima_imn_y_educacion_mep", "Producto 12: Clima Diario IMN (28 Estaciones) y Vigilancia Escolar MEP por DRE", "Eje 4 · Impactos Socioeconómicos, Demográficos y Percepción", "archived", "2020-01-01/2021-05-20", "clima_imn_resumen_estaciones.csv"),
    ("producto13_encuestas_nacionales_covid_2022", "Producto 13: Cuatro Encuestas Nacionales COVID-19, Mascarillas y PYMES (Anonimizadas Ley 8968)", "Eje 4 · Impactos Socioeconómicos, Demográficos y Percepción", "archived", "2020-04-01/2022-10-31", "encuestas_resumen_interactivo.json"),
    ("producto14_impacto_economico_meic_y_avpp", "Producto 14: Impacto Económico Sectorial (BCCR/MEIC) y AVPP Cantonal/Nacional", "Eje 4 · Impactos Socioeconómicos, Demográficos y Percepción", "archived", "2020-01-01/2021-12-31", "avpp_cantonal_2020_2021.csv"),
    ("producto15_cartografia_wgs84", "Producto 15: Cartografía Base Simplificada WGS84 (82 Cantones y 487 Distritos)", "Eje 2 · Dinámica Espacial y Territorial", "vigente", "2020-2022", "cantones_covid_resumen.geojson"),
    ("producto16_opinion_publica_redes_agregado", "Producto 16: Opinión Pública en Redes Sociales — Agregados No Nominales (Ley 8968)", "Eje 4 · Impactos Socioeconómicos, Demográficos y Percepción", "archived", "2020-03-01/2023-12-31", "redes_resumen_consolidado.csv"),
    ("producto17_continuidad_boletines_minsa_2023_2026", "Producto 17: Continuidad Epidemiológica COVID-19, Respiratorias (IRAS/ETI/IRAG/HNN) y Variantes (Boletines MINSA 2023–2026)", "Eje 1 · Vigilancia y Escenarios Epidemiológicos", "vigente", "2020-03-01/2026-12-05", "semanal_covid19_cr_2020_2026_unificada.csv"),
]

dp_resources = []
datacite_products = []
for idx, (folder, title, eje, estado, cov, main_file) in enumerate(ALL_PRODUCTS, 1):
    pdir = ETL_OUT / folder
    files_in = sorted([f.name for f in pdir.iterdir() if f.is_file() and f.name != "README.md"]) if pdir.exists() else []
    tot_kb = round(sum((pdir / f).stat().st_size for f in files_in) / 1024, 1) if pdir.exists() else 0
    fmt = "geojson" if main_file.endswith(".geojson") else ("json" if main_file.endswith(".json") else "csv")
    mtype = "application/geo+json" if fmt == "geojson" else ("application/json" if fmt == "json" else "text/csv")
    dp_resources.append({
        "name": folder,
        "title": title,
        "path": f"{folder}/{main_file}",
        "files": files_in,
        "size_kb": tot_kb,
        "format": fmt,
        "encoding": "utf-8",
        "mediatype": mtype,
        "license": "CC-BY-4.0",
        "estado_serie": estado,
        "cobertura_temporal": cov,
        "eje_tematico": eje,
    })
    etl_script = (
        "10_etl_continuidad_boletines_minsa_2023_2026.py"
        if folder.startswith("producto17")
        else (
            "05_etl_fase3_productos_09_14_y_16.R"
            if any(folder.startswith(p) for p in ("producto09", "producto10", "producto11", "producto12", "producto13", "producto14", "producto16"))
            else "01_etl_mvp_productos_01_08_y_15.R"
        )
    )
    datacite_products.append({
        "id": f"CIODD-PROD-{idx:02d}",
        "identifier_type": "InternalID (pendiente Zenodo DOI v1.0.0)",
        "creators": ["Centro de Investigación Observatorio del Desarrollo (CIOdD-UCR)"],
        "title": title,
        "publisher": "Universidad de Costa Rica (CIOdD-UCR)",
        "publicationYear": 2026,
        "resourceTypeGeneral": "Dataset",
        "schemaType": "Dataset",
        "eje_tematico": eje,
        "geoLocation": "Costa Rica (CR · 7 provincias · 82 cantones · 487 distritos)",
        "temporalCoverage": cov,
        "seriesStatus": estado,
        "license": "CC-BY-4.0",
        "isBasedOn": ["Ministerio de Salud de Costa Rica", "Caja Costarricense de Seguro Social (CCSS)", "INEC / IGN-SNIT / IMN / MEP / BCCR / MEIC"],
        "relatedIdentifiers": [
            {"relationType": "IsDerivedFrom", "target": "PortalWebCOVID_CR/01_DATOS_MAESTROS/"},
            {"relationType": "IsCompiledBy", "target": f"07_CONSTRUCCION_PORTAL_WEB/02_pipeline_etl_datos/{etl_script}"}
        ],
        "path": f"07_CONSTRUCCION_PORTAL_WEB/02_pipeline_etl_datos/output/{folder}/",
        "files": files_in,
        "size_kb": tot_kb
    })

datapackage = {
    "profile": "tabular-data-package",
    "name": "ciodd-ucr-covid19-costa-rica-completo",
    "title": "MEGAREPOSITORIO COVID-19 Costa Rica — Paquete Completo de Datos Abiertos (Productos 01–17)",
    "version": "2.0.0-continuidad-2026",
    "created": datetime.now().isoformat(),
    "licenses": [{"name": "CC-BY-4.0", "title": "Creative Commons Attribution 4.0 International", "path": "https://creativecommons.org/licenses/by/4.0/"}],
    "sources": [
        {"title": "Ministerio de Salud de Costa Rica — Reportes diarios COVID-19 y vigilancia IRAG/ETIS"},
        {"title": "Caja Costarricense de Seguro Social (CCSS) — Hospitalización, HNN y Vacunación"},
        {"title": "Instituto Geográfico Nacional (IGN / SNIT), INEC, IMN, MEP, BCCR y MEIC"}
    ],
    "resources": dp_resources
}
dp_txt = json.dumps(datapackage, ensure_ascii=False, indent=2)
(ETL_OUT / "datapackage.json").write_text(dp_txt, encoding="utf-8")
(WEB_DIR / "03_frontend_portal/data/datapackage.json").write_text(dp_txt, encoding="utf-8")

# 3. Enrich ALL 4,909 public curated files from inventario_v3_limpio.csv into Capa 2 Unified DataCite 4.5 Catalog
def map_metadata(row: dict) -> dict:
    pil = row["pilar"]
    sub = row["subpilar"]
    ext = row["extension"].lower()
    name = row["nombre_archivo"]
    low = (sub + "/" + name).lower()

    # Eje temático (1..5)
    if pil == "04_CARTOGRAFIA_Y_SIG" or "indices_y_riesgo" in low or "canton" in low or "distrit" in low or "corredor" in low:
        eje = "Eje 2 · Dinámica Espacial y Territorial"
    elif "vacun" in low or "hospital" in low or "mortalidad" in low or "medida" in low or "avpp" in low or "irag" in low or "ucr_minsa" in low:
        eje = "Eje 3 · Vacunación, Mortalidad y Respuesta Sanitaria"
    elif "encuesta" in low or "meic" in low or "afectacion" in low or "mep" in low or "idh" in low or "desarrollo rural" in low or "long_covid" in low or "redes_sociales" in low:
        eje = "Eje 4 · Impactos Socioeconómicos, Demográficos y Percepción"
    elif pil in ("02_CODIGO_Y_MODELOS", "00_GOBERNANZA_Y_METADATOS", "06_MEMORIA_AUDIOVISUAL_Y_GRAFICOS") or "compilado" in low or "lecciones" in low or "bibliografia" in low:
        eje = "Eje 5 · Metodología, Modelado y Ciencia Abierta"
    else:
        eje = "Eje 1 · Vigilancia y Escenarios Epidemiológicos"

    # DataCite resourceTypeGeneral + Schema.org + License
    if pil == "02_CODIGO_Y_MODELOS" or ext in (".r", ".rmd", ".qmd", ".m", ".mlx", ".do", ".sps", ".ipynb", ".nlogo", ".nb"):
        rtype = "ComputationalNotebook" if ext in (".rmd", ".qmd", ".ipynb", ".nb", ".mlx") else "Software"
        stype = "SoftwareSourceCode"
        lic = "GPL-3.0-only"
    elif pil == "03_VISORES_POWERBI" or ext == ".pbix":
        rtype = "InteractiveResource"
        stype = "WebApplication"
        lic = "GPL-3.0-only" if ext == ".pbix" else "CC-BY-4.0"
    elif ext in (".mp4", ".mov", ".mpeg", ".m4a", ".vtt"):
        rtype = "Audiovisual"
        stype = "VideoObject"
        lic = "CC-BY-4.0"
    elif ext in (".xlsx", ".xls", ".csv", ".sav", ".duckdb", ".accdb", ".geojson", ".shp"):
        rtype = "Dataset"
        stype = "Dataset"
        lic = "CC-BY-4.0"
    elif ext in (".pptx", ".odp"):
        rtype = "Text"
        stype = "PresentationDigitalDocument"
        lic = "CC-BY-4.0"
    elif ext in (".png", ".jpg", ".jpeg", ".gif", ".svg", ".ai"):
        rtype = "Image"
        stype = "ImageObject"
        lic = "CC-BY-4.0"
    else:
        rtype = "Report"
        stype = "Report"
        lic = "Referencia-Terceros (Citación DOI)" if "07_bibliografia_referencia" in sub else "CC-BY-4.0"

    return {
        "eje": eje,
        "resourceTypeGeneral": rtype,
        "schemaType": stype,
        "license": lic,
    }

items = []
eje_cnt = Counter()
rtype_cnt = Counter()
lic_cnt = Counter()

with open(CAT_DIR / "inventario_v3_limpio.csv", "r", encoding="utf-8-sig") as f:
    for idx, row in enumerate(csv.DictReader(f), 1):
        if row["nivel_acceso"] != "PUBLICABLE_CURADO":
            continue
        meta = map_metadata(row)
        eje_cnt[meta["eje"]] += 1
        rtype_cnt[meta["resourceTypeGeneral"]] += 1
        lic_cnt[meta["license"]] += 1
        items.append({
            "id": f"CIODD-ACT-{idx:04d}",
            "title": os.path.splitext(row["nombre_archivo"])[0],
            "file": row["nombre_archivo"],
            "path": row["ruta_destino_portal"],
            "pilar": row["pilar"],
            "subpilar": row["subpilar"],
            "ext": row["extension"],
            "size_mb": float(row["tamano_mb"]),
            "date": row["fecha_modificacion"][:10],
            "year": int(row["fecha_modificacion"][:4]) if row["fecha_modificacion"][:4].isdigit() else None,
            "eje_tematico": meta["eje"],
            "resourceTypeGeneral": meta["resourceTypeGeneral"],
            "schemaType": meta["schemaType"],
            "license": meta["license"],
        })

catalog_master = {
    "schema": "DataCite 4.5 + FAIR4RS + CodeMeta + Schema.org (Capa 2)",
    "generated_at": datetime.now().isoformat(),
    "publisher": "Centro de Investigación Observatorio del Desarrollo (CIOdD), Universidad de Costa Rica",
    "licenses": {"software": "GPL-3.0-only", "data_and_media": "CC-BY-4.0"},
    "totals": {
        "mvp_data_products": len(datacite_products),
        "curated_public_assets": len(items),
        "by_eje_tematico": dict(eje_cnt.most_common()),
        "by_datacite_type": dict(rtype_cnt.most_common()),
        "by_license": dict(lic_cnt.most_common()),
    },
    "mvp_products": datacite_products,
    "assets": items,
}

out_cat = CAT_DIR / "catalogo_maestro_datacite.json"
out_cat.write_text(json.dumps(catalog_master, ensure_ascii=False, indent=2), encoding="utf-8")

# Also write a compact web-ready JSON index (for instant client-side faceted search in Quarto!)
web_idx_dir = WEB_DIR / "04_api_y_buscador"
web_idx_dir.mkdir(parents=True, exist_ok=True)
web_items = [
    {
        "id": x["id"], "t": x["title"], "e": x["eje_tematico"],
        "rt": x["resourceTypeGeneral"], "y": x["year"], "l": x["license"],
        "p": x["pilar"], "f": x["file"], "mb": round(x["size_mb"], 2)
    }
    for x in items
]
idx_payload = json.dumps({"totals": catalog_master["totals"], "products": datacite_products, "items": web_items}, ensure_ascii=False)
(web_idx_dir / "buscador_indice_activos.json").write_text(idx_payload, encoding="utf-8")
(WEB_DIR / "03_frontend_portal/data/buscador_indice_activos.json").write_text(idx_payload, encoding="utf-8")

print("=== CAPA 2 METADATA CATALOG GENERATED ===")
print(json.dumps(catalog_master["totals"], ensure_ascii=False, indent=2))
print(f"Wrote: {out_cat} ({round(out_cat.stat().st_size/1024, 1)} KB)")
print(f"Wrote: {web_idx_dir / 'buscador_indice_activos.json'} ({round((web_idx_dir / 'buscador_indice_activos.json').stat().st_size/1024, 1)} KB)")

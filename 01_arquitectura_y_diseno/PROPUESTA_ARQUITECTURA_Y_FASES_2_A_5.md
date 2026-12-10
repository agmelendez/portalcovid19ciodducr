# Propuesta de Arquitectura, Estándares y Plan de Ejecución (Fases 2 a 5)
## MEGAREPOSITORIO COVID-19 Costa Rica — CIOdD-UCR

> **Base de partida verificada:**
> - **Fase 0 y Fase 1 Completadas:** Carpeta curada `PortalWebCOVID_CR/` (**4,966 archivos únicos / 34.69 GB**, 0 duplicados SHA-256, 0 fugas PII) y `DICCIONARIO_REPOSITORIO_COVID19_CR_v3.0.md`.
> - **Marco de referencia internacional e institucional:** Síntesis de 7 referentes globales/regionales (JHU CRC, OWID, OMS Datadot, IHME GHDx, Fiocruz, MinCiencia Chile, UNAM-CIGA), Lineamientos OCI-UCR, Lineamiento de Accesibilidad **CI-10-2025 (WCAG 2.2 Nivel AA)** y estándares **DataCite 4.5 + FAIR4RS + CodeMeta + Schema.org + OAIS**.
>
> **Ubicación de este documento:** `PortalWebCOVID_CR/07_CONSTRUCCION_PORTAL_WEB/01_arquitectura_y_diseno/PROPUESTA_ARQUITECTURA_Y_FASES_2_A_5.md`

---

## 1. Diagnóstico Estratégico: Cómo Encaja Nuestra Investigación con `PortalWebCOVID_CR`

La auditoría global sobre **193 tableros de COVID-19** demostró que el **66% ya desaparecieron** por depender de infraestructuras efímeras (servidores dinámicos o licencias comerciales) y solo el **17% integró cartografía geoespacial**. En paralelo, el estudio de usabilidad de Malkani et al. (2023) confirmó que las prioridades ciudadanas son **accesibilidad (92%)**, **simplicidad por capas (91%)**, **navegación clara con foco (89%)** y **velocidad de carga (86%)**.

Nuestra carpeta curada `PortalWebCOVID_CR/` resuelve ya la parte más difícil (equivalente a las Semanas 1–3 de la hoja de ruta académica) y coloca al CIOdD-UCR en una posición privilegiada para construir un **portal híbrido de memoria científica, datos abiertos y vigilancia retrospectiva** con cuatro diferenciadores únicos en América Latina:

1. **Serie diaria ininterrumpida + trazabilidad del Apagón CCSS:** `COVID19CR.xlsx` (816 días, 6 mar 2020 – 8 jun 2022, 314 variables catalogadas y 124 ajustes en bitácora) enlazado con `Covid-19 Apagón CCSS.xlsx` (continuidad semanal hasta 2024, HNN pediátrico, IMN clima e IRAG/ETIS/IRAS) — aplicando la práctica de **JHU CRC** y **OMS Datadot** de rotular explícitamente fechas de corte (`archived`) y limitaciones metodológicas.
2. **Fortaleza geoespacial subnacional (82 cantones / 487 distritos):** A diferencia del 83% de portales que carecen de mapas, contamos con capas oficiales WGS84/SNIT, el Índice de Riesgo, el Índice Sociosanitario y 12 cortes cronológicos de Corredores Distritales — al nivel de **UNAM-CIGA**, pero servidos sobre **GeoJSON/TopoJSON estáticos** de costo cero y durabilidad permanente.
3. **Reproducibilidad científica integral:** 566 archivos curados en `02_CODIGO_Y_MODELOS/` (R Shiny modular, SEAIHR, `EpiEstim`, ARIMA, AVPP, 13 manuales `.Rmd`/`.qmd`, MATLAB CIMPA publicado en *Scientific Reports*, Stata del Dr. Gilbert Brenes Camacho, SPSS y DuckDB) listos para certificarse bajo **FAIR4RS + CodeMeta + `CITATION.cff`**.
4. **Acervo multiformato interconectado:** 1,397 informes/publicaciones (`05_HEMEROTECA_Y_PUBLICACIONES/`), 25 visores Power BI (`03_VISORES_POWERBI/`) y 778 activos audiovisuales/gráficos (`06_MEMORIA_AUDIOVISUAL_Y_GRAFICOS/`) listos para vincularse vía `RelatedIdentifier` de **DataCite 4.5** — replicando el enfoque multiformato de **Fiocruz**.

---

## 2. Arquitectura Técnica Seleccionada: Modelo Federado en 3 Capas

Para garantizar **costo operativo mínimo, velocidad máxima, independencia de licencias comerciales (Power BI Pro / shinyapps.io) y preservación a décadas**, se adopta la **arquitectura federada en tres capas**:

```mermaid
flowchart TB
  subgraph C1["CAPA 1 · PORTAL PÚBLICO ESTÁTICO (QUARTO + IDENTIDAD OCI-UCR · WCAG 2.2 AA)"]
    direction LR
    HOME["Portada Ligera por Capas<br/>KPIs Históricos · Alerta Corte Jun-2022<br/>5 Ejes Temáticos · Ecosistema CR"]
    VIZ["Visores Interactivos Estáticos<br/>Observable JS / ECharts / Leaflet<br/>(CSV + GeoJSON · Paleta Tol/Okabe-Ito)"]
    CAT["Buscador Facetado Multiformato<br/>Pagefind / Lunr JSON<br/>Eje · Tipo · Cantón · Año · Licencia"]
    PED["Capa Pedagógica y Accesibilidad<br/>Glosario Ciudadano · Citación Dual OWID<br/>Declaración Accesibilidad CI-10-2025 · ES/EN"]
  end

  subgraph C2["CAPA 2 · CATÁLOGO UNIFICADO DE METADATOS Y CAPA DE DATOS (ETL)"]
    direction LR
    ETL["Pipeline ETL Reproducible (Python + DuckDB + R)<br/>07_CONSTRUCCION_PORTAL_WEB/02_pipeline_etl_datos/"]
    PROD["16 Productos de Datos Numerados (estilo MinCiencia Chile)<br/>CSV UTF-8 + Parquet + GeoJSON + Diccionarios"]
    META["Catálogo Maestro JSON-LD / YAML<br/>DataCite 4.5 · FAIR4RS · CodeMeta · Schema.org<br/>RelatedIdentifier (Informe ↔ Dato ↔ Código ↔ Video)"]
  end

  subgraph C3["CAPA 3 · PRESERVACIÓN FEDERADA OAIS A LARGO PLAZO"]
    direction LR
    KERWA["Kérwá (SIBDI-UCR / DSpace)<br/>Informes PDF/A · Compilados · Ponencias<br/>Licencia CC BY 4.0"]
    GHZ["GitHub Org (CIOdD-UCR) + Zenodo<br/>Código R/MATLAB/Stata (MIT/GPL-3.0)<br/>Productos CSV/GeoJSON (CC BY 4.0)<br/>Concept DOI + Version DOI"]
    VID["Plataforma Video UCR / YouTube + Máster<br/>Congresos 1 y 2 Años · Premio · Talleres<br/>Subtítulos .vtt + Transcripción TXT/PDF"]
    WARC["Archivo Web WARC<br/>Wayback Machine / Archive-It<br/>Instantáneas Shiny y Power BI heredados"]
  end

  C1 --> C2
  C2 --> C3
```

### ¿Por qué Quarto + Observable JS/ECharts/Leaflet como Capa 1?
- **Alineación total con el equipo del CIOdD-UCR:** El equipo ya domina R, RMarkdown y Quarto (evidenciado en `ConectaR 2024.qmd` y los 13 manuales `.Rmd` de `02_CODIGO_Y_MODELOS/03_manuales_codigo_rmd_qmd/`).
- **Resiliencia total (0% servidores dinámicos):** Compila a HTML/CSS/JS puro desplegable en servidores institucionales de la UCR (`ciodd.ucr.ac.cr` / `odd.ucr.ac.cr`) con espejo automático en GitHub Pages.
- **Interactividad nativa sin Shiny server:** Mediante **Observable JS (OJS)** integrado en Quarto + **ECharts / Plotly / Leaflet** consumiendo archivos estáticos `.csv`, `.json` y `.topojson` (de KB a pocos MB), el usuario filtra por cantón, distrito, ola pandémica o indicador directamente en el navegador, con pestañas estilo **Our World in Data**: `[Gráfico] [Tabla] [Fuentes y Metodología] [Descargar CSV/SVG]`.
- **Sostenibilidad ante rotación estudiantil:** Todo el sitio, estilos CSS, datos derivados y documentación viven bajo control de versiones Git con una guía de estilo agnóstica a la herramienta.

---

## 3. Sistema de Clasificación, Metadatos y Productos de Datos

### 3.1 Los 5 Ejes Temáticos del Portal (Mapeados a `PortalWebCOVID_CR/`)

| Eje Temático | Pregunta que responde | Carpetas fuente en `PortalWebCOVID_CR/` |
|---|---|---|
| **Eje 1 · Vigilancia y Escenarios Epidemiológicos** | ¿Cómo evolucionaron los casos, olas, $R_t$, pruebas y proyecciones antes y después del apagón CCSS? | `01_DATOS_MAESTROS/01_*`, `03_*`, `04_*`; `03_VISORES_POWERBI/`; `05_HEMEROTECA/01_..03_*` |
| **Eje 2 · Dinámica Espacial y Territorial Cantonal/Distrital** | ¿Dónde se concentró el riesgo, cómo operaron los corredores distritales y las brechas territoriales? | `01_DATOS_MAESTROS/02_*`; `04_CARTOGRAFIA_Y_SIG/` (capas, mapas Riesgo, 12 Corredores, morbimortalidad) |
| **Eje 3 · Vacunación, Mortalidad y Respuesta Sanitaria** | ¿Cuál fue el avance de vacunación, hospitalización (Salón/UCI/HNN), AVPP e impacto de medidas sanitarias? | `01_DATOS_MAESTROS/04_*/vacunacion_ccss`, `03_*`; `05_HEMEROTECA/04_*`; `02_CODIGO/02_*/AVPP`, `Rt_Hospitalizaciones` |
| **Eje 4 · Impactos Socioeconómicos, Demográficos y Percepción** | ¿Cómo afectó la pandemia a PYMES, empleo, educación (MEP), adultos mayores, uso de mascarillas y Long COVID? | `01_DATOS_MAESTROS/05_*`, `06_*`; `02_CODIGO/04_*`, `06_*`; `05_HEMEROTECA/05_*` (Desarrollo Rural, Ciudades) |
| **Eje 5 · Metodología, Modelado y Ciencia Abierta** | ¿Cómo se construyeron los modelos (SEAIHR, Redes CIMPA, ARIMA, $R_t$), los datos y las lecciones aprendidas? | `00_GOBERNANZA/`; `02_CODIGO_Y_MODELOS/`; `05_HEMEROTECA/05_*..08_*`; `06_MEMORIA_AUDIOVISUAL/` |

### 3.2 Catálogo Numerado de 16 Productos de Datos Abiertos (Estilo MinCiencia Chile)

En la Fase 2, el pipeline ETL transformará los insumos heterogéneos de `01_DATOS_MAESTROS/` y `04_CARTOGRAFIA_Y_SIG/` en **16 Productos de Datos Estandarizados** (`CSV UTF-8` con coma + `Parquet` + `datapackage.json` + diccionario de variables + `README.md` con citación dual OWID):

| ID Producto | Nombre estandarizado | Fuente en `PortalWebCOVID_CR/` | Cobertura / Estado | Licencia |
|---|---|---|---|---|
| **`producto01`** | `serie_nacional_diaria` | `01_DATOS_MAESTROS/01_*/COVID19CR.xlsx` (`Datos`, `Catalogo`, `Bitacora`) | 6 mar 2020 – 8 jun 2022 (816 días, 314 vars) · `archived` | CC BY 4.0 |
| **`producto02`** | `serie_cantonal_diaria` | `COVID19CR.xlsx` (`Canton`, `ACUMULADOS`..`ACTIVOS`) | 82 cantones × diario (64,749 filas) · `archived` | CC BY 4.0 |
| **`producto03`** | `serie_distrital_diaria` | `COVID19CR.xlsx` (`Distr`, `Desagre_Distrito`) | 487 distritos × diario (406,980 filas) · `archived` | CC BY 4.0 |
| **`producto04`** | `serie_semanal_y_post_apagon_ccss` | `Covid-19 Apagón CCSS.xlsx`, `DatosCovid-19 por SE.xlsx` | SE 2020–2024 + pediatría HNN (Salón/UCI) · `post-apagón` | CC BY 4.0 |
| **`producto05`** | `olas_pandemicas_y_velocidad` | `Olas.xlsx`, `Eventos Promedio.xlsx` | Evento 0 a 6ta Ola + 397 hitos de lineamientos | CC BY 4.0 |
| **`producto06`** | `tasa_reproduccion_rt` | `RT_CR.csv`, `Rcanton.csv`, `RtCovid-Hospital por SE.xlsx`, `PHAO*.csv` | $R_t$ nacional, cantonal, hospitalario y comparativa OMS/OPS | CC BY 4.0 |
| **`producto07`** | `vacunacion_y_reinfecciones` | `RtCovid-Hospital por SE.xlsx` + `04_*/vacunacion_ccss/` | Dosis 1–4 (total, 5–11, >12 años) y reinfecciones | CC BY 4.0 |
| **`producto08`** | `indice_riesgo_y_sociosanitario` | `02_indices_y_riesgo/` (`Indice de Riesgo`, `IndiceSocioSanitario2022`, `Escenarios*`) | Escalas cantonal y distrital (2020–jun 2022) | CC BY 4.0 |
| **`producto09`** | `vigilancia_respiratoria_irag_etis` | `03_vigilancia_respiratoria_historica/IRAG_ETIS_IRAS.xlsx` | 834,718 ETIS/IRAS (2015–2020) + 28,782 IRAG (2018–2020) | CC BY 4.0 |
| **`producto10`** | `medidas_sanitarias_movilidad_escenarios` | `Medidas_COVID-19_CR`, `Linea_de_tiempo_2020`, `Movilidad Google/MEIC`, `Proyecciones` | Contrafactuales con/sin medidas + cronología 2020–2021 | CC BY 4.0 |
| **`producto11`** | `cortes_diarios_minsa_auditoria` | `04_series_historicas_diarias_minsa_ccss/` (686 libros) | Índice + consolidado de revisiones retrospectivas MINSA | CC BY 4.0 |
| **`producto12`** | `clima_imn_y_educacion_mep` | `05_*/imn_clima/` + hoja `IMN`; `05_*/mep_educacion/` | 28 estaciones IMN (10,248 reg.) + protocolos MEP | CC BY 4.0 |
| **`producto13`** | `encuestas_nacionales_covid_2022` | `06_*/encuesta_nacional_covid_2022/`, `encuesta_uso_mascarillas_2022/` *(+ anonimización desde `99_CUARENTENA`)* | Microdatos sin teléfonos + diccionarios + ponderadores | CC BY 4.0 |
| **`producto14`** | `impacto_economico_meic_y_avpp` | `06_*/impacto_economico_meic_bccr/`, `02_*/indice_afectacion_economica/`, `AVPP/` | CIIU cantonal, encuesta PYMES, AVPP y costos | CC BY 4.0 |
| **`producto15`** | `cartografia_base_costa_rica_wgs84` | `04_CARTOGRAFIA_Y_SIG/01_capas_base_wgs84_snit/` | GeoJSON/TopoJSON (82 cantones, 487 distritos, 167 ASP, DRE-MEP) | CC BY 4.0 |
| **`producto16`** | `opinion_publica_redes_agregado` | `02_CODIGO_Y_MODELOS/04_redes_sociales_duckdb/datos.duckdb` | Agregados temporales/temáticos no nominales FB/TW | CC BY 4.0 |

*(Nota sobre `99_CUARENTENA_AUDITORIA_PRIVACIDAD/01_microdatos_anonimizados_minsa/`: no se incluye como microdato crudo en `producto01`–`producto16` hasta recibir validación jurídica/MS; solo podrá generar tablas k-anónimas agregadas si así se autoriza).*

### 3.3 Estándar de Metadatos y Regla de Licenciamiento Diferenciado

- **Esquema maestro:** `DataCite 4.5` (6 obligatorias + 6 recomendadas, destacando `Abstract`, `GeoLocation` y `RelatedIdentifier`) serializado en JSON/YAML e inyectado en cada página del portal como **Schema.org JSON-LD** (`Dataset`, `SoftwareSourceCode`, `Report`, `VideoObject`, `WebApplication`) con propiedad `isBasedOn` para la **citación dual estilo OWID**.
- **Software científico (`02_CODIGO_Y_MODELOS/`):** Cumplimiento **FAIR4RS (17 principios)** con `CITATION.cff`, `codemeta.json`, manifiesto explícito de dependencias (`renv.lock` / `requirements.txt` / MATLAB toolbox list) y **licencia MIT** (o **GPL-3.0** si el CIOdD prefiere copyleft fuerte).
- **Datos, informes, mapas, presentaciones y videos:** **Licencia CC BY 4.0** (o **CC0 1.0** para tablas puramente estadísticas), respetando derechos de terceros en `05_HEMEROTECA/07_bibliografia_referencia/` (donde solo se publican referencias bibliográficas y enlaces DOI, nunca los PDFs editoriales).

---

## 4. Sistema de Diseño Institucional (OCI-UCR + WCAG 2.2 AA / CI-10-2025)

El tema visual de Quarto (`_brand.yml` + `styles/ucr-ciodd.scss`) implementará de forma estricta:

1. **Identidad Oficial OCI-UCR (Flat Design):**
   - **Cintillo Web obligatorio:** Barra superior plana en **Azul UCR `#005da4`** (sin degradados), firma oficial UCR a la izquierda con enlace obligatorio a `https://www.ucr.ac.cr/` (altura ≥56 px en 1 línea o 108 px en 2 líneas), texto estrictamente blanco `#FFFFFF`, logo del **CIOdD** a la derecha.
   - **Superficies y pie de página:** Fondo base `#E6E6E6`, tarjetas de contenido y gráficos en `#FFFFFF`, pie de página uniforme `#666666` (≥60 px) con derechos reservados UCR + año vigente, contactos del CIOdD y persona administradora web, dirección física, fotografía real del edificio en campus, fecha de última actualización y enlace directo a la **Declaración de Accesibilidad (CI-10-2025)**.
   - **Tipografía y lenguaje:** `Arial` (fallback sans-serif del sistema), encabezados semánticos estrictos `H1–H3`, lenguaje inclusivo institucional y versión bilingüe **ES / EN** para portada, ejes, glosario y fichas principales.
2. **Paleta Científica Auditada para Daltonismo y Contraste (WCAG 1.4.1 / 1.4.3 / 1.4.11):**
   - **Rol Semántico Fijo (cero deriva semántica):**
     - **Serie principal / Casos confirmados:** Azul Alto Contraste Tol `#004488` (`9.62:1`) y Azul Okabe-Ito `#0072B2` (`5.18:1`)
     - **Mortalidad / UCI / Alerta $R_t > 1$:** Bermellón Okabe-Ito `#D55E00` (`3.86:1`) y Rojo Alto Contraste Tol `#BB5566` (`4.56:1`)
     - **Vacunación / Recuperación / Control:** Verde Azulado Okabe-Ito `#009E73` (`3.42:1`) y Verde Brillante Tol `#228833` (`4.52:1`)
     - **Hospitalización / Comparativo secundario:** Púrpura Brillante Tol `#AA3377` (`6.08:1`)
     - **Mapas coropléticos cantonales/distritales:** Escala secuencial monotónica / **Viridis** con contorno separador de `1–2 px` y etiquetas/tooltips con modo foco.
   - **Regla de exclusión cromática:** Prohibido usar Celeste UCR `#00c0f3`, Celeste `#56B4E9` (`2.30:1`), Naranja `#E69F00` (`2.25:1`) o Amarillo `#F0E442` (`1.32:1`) como líneas finas o texto sobre fondo blanco sin contorno oscuro ni etiqueta directa.
3. **Cumplimiento Obligatorio CI-10-2025:**
   - Cero texto incrustado en imágenes sin alternativa textual; atributos `alt` < 100 caracteres en imágenes informativas.
   - Subtítulos sincronizados (`.vtt`) + transcripción textual completa descargable para **todos los videos y audios** publicados desde `06_MEMORIA_AUDIOVISUAL_Y_GRAFICOS/`.
   - Navegación 100% operable por teclado, atributos ARIA, diseño responsivo móvil y página de Declaración de Accesibilidad con mecanismo de realimentación.

---

## 5. Plan Maestro de Ejecución para las Fases 2, 3, 4 y 5

Dado que **Fase 0 y Fase 1 ya están completadas** (`PortalWebCOVID_CR/` lista y verificada), el plan arranca inmediatamente en **Fase 2**, organizado en iteraciones verificables con entregables concretos dentro de `07_CONSTRUCCION_PORTAL_WEB/`:

### FASE 2 · Ingeniería de Datos, Anonimización y Catálogo de Metadatos (Semanas 1–4)
**Objetivo:** Transformar `01_DATOS_MAESTROS/` y `04_CARTOGRAFIA_Y_SIG/` en los **16 Productos de Datos FAIR**, ejecutar la anonimización de encuestas en cuarentena y generar la Capa 2 de metadatos (`DataCite 4.5 + Schema.org`).

- **Sprint 2.1 — Pipeline ETL Núcleo Epidemiológico (`producto01`–`producto08`):**
  - Construir scripts reproducibles en Python + DuckDB en `07_CONSTRUCCION_PORTAL_WEB/02_pipeline_etl_datos/`.
  - Extraer y validar `COVID19CR.xlsx` (nacional/cantonal/distrital + diccionario de 314 variables + bitácora de 124 ajustes), `Covid-19 Apagón CCSS.xlsx`, `Olas.xlsx`, `RtCovid-Hospital por SE.xlsx`, `Indice de Riesgo` e `IndiceSocioSanitario2022`.
  - Incluir **pruebas automatizadas de integridad** (sumas de control cantón→país, continuidad de fechas, bandera explícita `periodo = "pre_apagon_ccss" | "post_apagon_ccss"` a partir del 8 de junio de 2022).
- **Sprint 2.2 — ETL Series Complementarias, Cartografía y Cuarentena (`producto09`–`producto16`):**
  - Convertir shapefiles WGS84 (`82 cantones`, `487 distritos`, `167 ASP`, `DRE-MEP`) a **GeoJSON y TopoJSON simplificados** (<1.5 MB para carga instantánea en navegador) preservando `cod_canton` y `codigo_dta` exactos.
  - Ejecutar script de **anonimización Ley 8968** sobre `99_CUARENTENA/02_encuestas_con_campos_telefono/` (remoción verificada de `Número telefónico`, `Seed` y metadatos de llamada) para producir `producto13` limpio.
  - Consolidar `IRAG_ETIS_IRAS` (`producto09`), clima IMN + educación MEP (`producto12`), MEIC + AVPP (`producto14`) y agregados no nominales de `datos.duckdb` (`producto16`).
- **Sprint 2.3 — Catálogo Unificado de Metadatos (Capa 2):**
  - Enriquecer `inventario_v3_limpio.csv` con un motor de catalogación que genere `catalogo_maestro_datacite.json` asignando a cada activo publicable: `id_interno`, `eje_tematico` (1–5), `resourceTypeGeneral` (DataCite 4.5), `schema_type`, `geo_location`, `fecha_corte`, `licencia` y grafo de relaciones **`RelatedIdentifier`** (Informe ↔ Producto de Datos ↔ Script R/MATLAB ↔ Video).
- **Criterio de cierre Fase 2:** 16 productos generados en `CSV + Parquet + GeoJSON` con 100% de tests de validación en verde y catálogo DataCite 4.5 completo.

---

### FASE 3 · Preservación Federada (Kérwá + GitHub + Zenodo + Audiovisual) y Hemeroteca Indexada (Semanas 5–7)
**Objetivo:** Desplegar la Capa 3 (preservación OAIS con DOIs persistentes) y preparar los activos documentales, de código y multimedia para su integración en el portal.

- **Sprint 3.1 — Repositorios GitHub Institucionales + Zenodo (FAIR4RS):**
  - Crear organización institucional (ej. `github.com/CIOdD-UCR`) y **vincular Zenodo ANTES del primer release**.
  - Publicar `Datos-COVID19-CR` (los 16 productos numerados estilo MinCiencia Chile, licencia CC BY 4.0) y `Modelos-COVID19-CR` (código limpio de `02_CODIGO_Y_MODELOS/`, `CITATION.cff`, `codemeta.json`, dependencias `renv.lock`, licencia MIT/GPL-3.0).
  - Emitir `v1.0.0` obteniendo **Concept DOI + Version DOI** para cada repositorio.
- **Sprint 3.2 — Hemeroteca Full-Text y Paquete Kérwá (SIBDI-UCR):**
  - Extraer texto completo y metadatos (título, fecha, SE, año, resumen, tema) de los reportes 2020–2022, informes UCR–MS, compilados anuales y artículos de `05_HEMEROTECA_Y_PUBLICACIONES/` (excluyendo PDFs editoriales con copyright de `07_bibliografia_referencia/`, que pasan solo como fichas bibliográficas con DOI).
  - Preparar el lote PDF/A + plantilla Dublin Core para depósito coordinado en una colección dedicada en **Kérwá (SIBDI-UCR)** y registrar los handles/URLs persistentes en Capa 2.
- **Sprint 3.3 — Curación Audiovisual Accesible y Preservación WARC:**
  - Generar automáticamente subtítulos sincronizados (`.vtt`) y transcripciones limpias (`.txt`/`.md`) para los videos finales de `06_MEMORIA_AUDIOVISUAL_Y_GRAFICOS/` (requisito WCAG 2.2 1.2).
  - Definir alojamiento de streaming institucional (Canal UCR / YouTube CIOdD-UCR) y registrar las URLs embebibles en Capa 2.
  - Ejecutar captura archivística **WARC** (Wayback Machine / Archive-It) de los tableros heredados en `shinyapps.io` y `app.powerbi.com`, y exportar vistas/capturas de referencia de `Covid-19.pbix` (52 págs) y `Visor 5.0.pbix` (37 págs).

---

### FASE 4 · Construcción del Portal Web Estático en Quarto (Semanas 8–11)
**Objetivo:** Desarrollar en `07_CONSTRUCCION_PORTAL_WEB/03_frontend_portal/` el portal web completo bajo identidad **OCI-UCR**, accesibilidad **WCAG 2.2 AA** y diseño UX por capas.

- **Sprint 4.1 — Plantilla Base OCI-UCR, Diseño Responsivo y Accesibilidad:**
  - Configurar proyecto Quarto (`_quarto.yml`, `_brand.yml`, `ucr-ciodd.scss`) con cintillo oficial UCR `#005da4`, fondo `#E6E6E6`, tarjetas `#FFFFFF`, pie `#666666`, tipografía Arial y soporte bilingüe **ES/EN**.
  - Crear portada limpia por capas: 4–6 KPIs históricos clave con aviso explícito de fecha de corte (`archived` 8 jun 2022 + serie post-apagón), acceso a los **5 Ejes Temáticos**, **Directorio del Ecosistema Científico Nacional** (CCP-UCR, CIMPA-UCR, MS/CCSS-EDUS, Datos Abiertos Presidencia, Kérwá) y **Declaración de Accesibilidad (CI-10-2025)**.
- **Sprint 4.2 — Módulo Interactivo de Visualización y Atlas Cartográfico (Reemplazo Resiliente de Power BI / Shiny):**
  - Construir páginas interactivas (Quarto + Observable JS + ECharts + Leaflet) que repliquen las vistas esenciales de `Covid-19.pbix` y `Visor 5.0.pbix` con la **paleta auditada Tol/Okabe-Ito**:
    - Curvas nacionales, olas pandémicas, hospitalización Salón/UCI/HNN y comparativa IRAG/ETIS/IRAS.
    - Evolución de $R_t$ nacional/cantonal/hospitalario y cobertura de vacunación.
    - **Atlas Cantonal y Distrital interactivo** (82 cantones / 487 distritos sobre TopoJSON estático): acumulados, tasas por 100.000 hab., Índice de Riesgo, Índice Sociosanitario y línea de tiempo de Corredores Distritales.
    - Cada visualización incluirá pestañas estilo **OWID**: `Gráfico` | `Tabla de datos` | `Fuentes y metodología (citación dual)` | `Descargar CSV / PNG`.
- **Sprint 4.3 — Buscador Facetado, Laboratorio de Modelos, Hemeroteca, Glosario y Memoria Audiovisual:**
  - Implementar buscador instantáneo client-side (**Pagefind** + facetas JS sobre `catalogo_maestro_datacite.json`) filtrable por Eje Temático, Tipo DataCite, Año/Ola, Cantón y Licencia, mostrando enlaces cruzados (`RelatedIdentifier`) en cada ficha.
  - Renderizar directamente en HTML navegable los **13 manuales `.Rmd`/`.qmd`** (`SEAIHR`, `ARIMA`, `Rt_OlaDia`, `Modelados Olas`, `Movilidad`, `ConectaR 2024`) junto a fichas con DOI de Zenodo y botón de cita APA/BibTeX.
  - Publicar el **Glosario Epidemiológico Ciudadano** ($R_t$, letalidad vs. mortalidad, SEAIHR, exceso de mortalidad, Semana Epidemiológica, ciberataque CCSS), la **Línea de Tiempo interactiva de Medidas Sanitarias** y la **Galería Audiovisual con reproductor accesible y transcripciones**.

---

### FASE 5 · Auditoría Científica, WCAG 2.2 AA, Aval OCI-UCR y Lanzamiento (Semanas 12–14)
**Objetivo:** Certificar rigor científico, accesibilidad legal universitaria, aprobación de imagen institucional y sostenibilidad operativa.

- **Sprint 5.1 — Auditoría Cruzada y Pruebas WCAG 2.2 AA (CI-10-2025):**
  - Validación cruzada de cifras del portal contra los reportes oficiales OdD-UCR y MINSA (tolerancia cero en discrepancias no documentadas).
  - Auditoría automatizada (axe-core, Lighthouse, WAVE) + pruebas manuales con lector de pantalla, navegación solo teclado, simulación de daltonismo (protanopía, deuteranopía, tritanopía) y validación móvil con usuarios costarricenses (académicos, periodistas y ciudadanía).
- **Sprint 5.2 — Aval Institucional, Despliegue y Mantenimiento Sostenible:**
  - Revisión y visto bueno de línea gráfica ante la **Oficina de Comunicación Institucional (OCI-UCR)**.
  - Publicación en dominio institucional UCR (con HTTPS, cabeceras de seguridad y respaldo estático en GitHub Pages).
  - Registro de captura inicial en Internet Archive / WARC y manual de mantenimiento liviano anual (auditoría WCAG 2.2 anual obligatoria por CI-10-2025, verificación de enlaces y procedimiento para sumar nuevas investigaciones derivadas del acervo).

---

## 6. Decisiones Clave para Arrancar la Fase 2

Antes de escribir la primera línea de código del pipeline ETL en `07_CONSTRUCCION_PORTAL_WEB/02_pipeline_etl_datos/`, se recomienda confirmar 4 definiciones operativas:

1. **Stack del Portal (Capa 1):** Confirmar **Quarto + Observable JS / ECharts / Leaflet** (100% estático, nativo del ecosistema R/Python del CIOdD) frente a alternativas como Next.js/Astro.
2. **Alcance de la Primera Liberación (MVP Fase 2):** ¿Construimos primero el pipeline completo de los **8 productos epidemiológicos y cartográficos centrales** (`producto01`–`producto08` + `producto15` GeoJSON) para levantar un prototipo navegable rápido en Quarto, y luego sumamos `producto09`–`producto16` en una segunda iteración, o ejecutamos los 16 productos en bloque?
3. **Licencia de Software Científico:** Confirmar **MIT** (máxima reutilización académica y gubernamental) vs. **GPL-3.0** (reciprocidad abierta) para `02_CODIGO_Y_MODELOS/`, manteniendo **CC BY 4.0** para datos, informes y multimedia.
4. **Resolución sobre `99_CUARENTENA_AUDITORIA_PRIVACIDAD/`:** Confirmar autorización para ejecutar el script de anonimización de las encuestas (`02_encuestas_con_campos_telefono/` → eliminar `Número telefónico`) y definir el criterio institucional sobre `01_microdatos_anonimizados_minsa/` (solo agregados k-anónimos vs. microdatos) y `03_entrevistas_covid_prolongado/`.

---

## 11. Actualización del Plan de Trabajo y Alcance PMV v1.2 (25 de noviembre de 2026 — Modo 100% Local)

Por directriz del investigador principal, **todo el desarrollo permanece 100% local** hasta autorización expresa de publicación, y se incorporaron al PMV v1.2 cuatro mejoras estructurales de alto impacto científico:

1. **Red de Colaboración Interinstitucional (`proyecto-historia.qmd` + `index.qmd`):** Integración destacada de las **8 unidades académicas de la UCR** (CIOdD, EAP, EEs, EG, IIP, CCP, Sede de Occidente–Ingeniería Industrial, INISA) y las instituciones aliadas (**Ministerio de Salud, MIDEPLAN, CCSS, INEC, IMAS, MICITT, UNA, UNED y CONARE**) junto a sus logotipos oficiales extraídos de los visores Power BI y la nómina completa de investigadores, contraparte técnica MS y asistentes.
2. **SIG Dual Cantonal y Distrital (`mapa-cantonal.qmd` + `assets/ucr-mapa.js`):** Ampliación de `producto15_cartografia_wgs84` con `distritos_covid_resumen.geojson` (**487 distritos** enriquecidos con `producto03` + `producto08` RISK/IDS), conmutador instantáneo **82 Cantones / 487 Distritos**, filtro con auto-zoom por Provincia/Cantón y tabla distrital accesible.
3. **Sección Especializada del Sistema en R y Evolución Cronológica de Modelos (`modelos-y-sistema-r.qmd`):** Documentación cronológica en 6 fases (2020–2026) de la innovación metodológica (R/Shiny *Territorio Vivo*, *EpiEstim*, curva de Richards, SEAIHR, ARIMA, MATLAB/CIMPA, Stata/SPSS, NetLogo/Wolfram, Power BI 52 páginas y DuckDB) + explorador interactivo de **456 scripts, manuales `.Rmd` y visores `.pbix`**.
4. **Biblioteca Interactiva de Presentaciones y Recursos (`biblioteca-recursos.qmd`):** Buscador facetado local de **175 recursos explicativos** (68 presentaciones `.pptx`/`.odp` con conteo de diapositivas y título extraído, manuales `.Rmd`, visores `.pbix`, anexos metodológicos y animaciones GIF), complementando la **Hemeroteca PDF (543)** y la **Videoteca de Eventos (82)**.
5. **Blindaje de Ciberseguridad Verificado (8/8 PASS):** Eliminación total de `jquery-1.12.4` y scripts CDN sin SRI, 0 `.innerHTML`, cuarentena de secretos y formularios administrativos con PII, y puerta automatizada `03_auditoria_seguridad_prepublicacion.py`.

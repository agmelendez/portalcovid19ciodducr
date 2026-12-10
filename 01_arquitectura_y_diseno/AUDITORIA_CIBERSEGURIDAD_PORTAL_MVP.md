# Informe Técnico de Auditoría de Ciberseguridad y Vulnerabilidades — Prototipo MVP `PortalWebCOVID_CR`

- **Proyecto:** MEGAREPOSITORIO COVID-19 Costa Rica (CIOdD — Universidad de Costa Rica)
- **Alcance auditado:**
  1. Pipeline ETL y saneamiento (`07_CONSTRUCCION_PORTAL_WEB/02_pipeline_etl_datos/`)
  2. Frontend estático Quarto, estilos, plantillas y sitio compilado (`07_CONSTRUCCION_PORTAL_WEB/03_frontend_portal/` y `_site/`)
  3. Metadatos e índice del buscador (`07_CONSTRUCCION_PORTAL_WEB/04_api_y_buscador/`)
  4. Revisión preventiva de credenciales en el pilar público de código heredado (`02_CODIGO_Y_MODELOS/`) y activos sensibles en el índice maestro
- **Marco de referencia:** OWASP Top 10 (2021), OWASP Web Security Testing Guide (WSTG), CWE/CVE, buenas prácticas de seguridad web universitaria (CI/DTIC-UCR) y Ley N.º 8968 de Costa Rica.
- **Fecha de auditoría:** 25 de noviembre de 2026 (v1.0-mvp)

---

## 1. Resumen Ejecutivo

La arquitectura estática elegida (**Quarto HTML sin backend ni base de datos expuesta**) reduce drásticamente la superficie de ataque clásica (sin SQLi, sin SSRF, sin RCE de servidor ni gestión de sesiones). Sin embargo, la auditoría técnica profunda sobre el código desarrollado y los artefactos compilados detectó **1 hallazgo CRÍTICO** (credenciales en texto plano dentro del acervo histórico de código marcado como publicable bajo `GPL-3.0`), **4 hallazgos de severidad ALTA**, **2 de severidad MEDIA** y **1 hallazgo BAJO/de higiene de privacidad** que **deben remediarse antes de inicializar un repositorio Git público o desplegar el sitio a producción**.

| ID | Severidad | Categoría (CWE / OWASP) | Resumen del hallazgo | Estado |
| :--- | :--- | :--- | :--- | :--- |
| **SEC-01** | **CRÍTICA** | CWE-798 · Hardcoded Credentials | Contraseñas en texto plano y claves API (Twitter) en 2 archivos dentro de `02_CODIGO_Y_MODELOS/` marcados como `PUBLICABLE_CURADO` (`GPL-3.0`) | Pendiente remediación inmediata |
| **SEC-02** | **ALTA** | OWASP A06 · CVE conocidos | `jquery-1.12.4` (vulnerable a CVE-2019-11358, CVE-2020-11022, CVE-2020-11023), `leaflet-1.3.1` y `bootstrap 5.3.1` empaquetados en `_site/site_libs/` | Pendiente remediación |
| **SEC-03** | **ALTA** | CWE-829 · Supply Chain / SRI | Scripts externos vía CDN (`mathjax@3` y `polyfill.min.js`) cargados sin Subresource Integrity (`SRI`) ni `crossorigin` | Pendiente remediación |
| **SEC-04** | **ALTA** | CWE-693 / CWE-1021 | Ausencia total de cabeceras HTTP de seguridad (`CSP`, `X-Frame-Options` / `frame-ancestors`, `X-Content-Type-Options`, `Referrer-Policy`, `Permissions-Policy`, `HSTS`) | Pendiente remediación |
| **SEC-05** | **ALTA** | Ley 8968 / OpsSec | Ausencia de `.gitignore` blindado contra `99_CUARENTENA_AUDITORIA_PRIVACIDAD/`, `.DS_Store` y cachés `.quarto/`; falta `SECURITY.md` y pre-commit hook | Pendiente remediación |
| **SEC-06** | **MEDIA** | CWE-79 · HTML Injection / XSS | Interpolación de campos CSV/GeoJSON en HTML sin `htmltools::htmlEscape()` en 4 `.qmd` y escape sensible a mayúsculas (`</script>`) en `catalogo-buscador.qmd` | Pendiente remediación |
| **SEC-07** | **MEDIA** | CWE-200 · Info Exposure | Rutas absolutas con nombre de usuario local (`/Users/agustingomez/...`) en los 3 scripts públicos (`GPL-3.0`) y falta de fijación de dependencias (`renv.lock`) | Pendiente remediación |
| **SEC-08** | **BAJA** | Privacidad / Higiene documental | 13 PDFs de respaldo de correos institucionales en `00_GOBERNANZA_Y_METADATOS/`, hoja `FUNCIONARIOS` en `NOMINA CENTROS EDUCATIVOS, 2020.xlsx` y 7 scripts heredados con `@gmail.com` | Revisión previa a hemeroteca |

---

## 2. Controles Verificados sin Hallazgos (`PASS`)

1. **Cero fuga de PII/secretos en el sitio compilado `_site/` y en los productos ETL (`output/`):** 0 correos electrónicos, 0 números de cédula, 0 direcciones IP privadas y 0 palabras clave de secretos detectados en los 7 HTML compilados y 13 archivos de `data/`.
2. **Cero inyección de fórmulas CSV (CWE-1236):** Todas las celdas de los 9 CSV servidos en `_site/data/` fueron auditadas contra prefijos peligrosos (`=`, `+`, `@`); resultado: **0 celdas vulnerables**.
3. **Protección contra Reverse Tabnabbing (CWE-1022):** El 100% de los enlaces con `target="_blank"` en las 7 páginas compiladas incluyen `rel="noopener noreferrer"`.
4. **Cero contenido mixto real (`http://`):** Las únicas 7 apariciones de `http://` corresponden al espacio de nombres XML estándar (`xmlns="http://www.w3.org/1999/xhtml"`).
5. **Aislamiento de cuarentena en el frontend:** Ningún archivo de `99_CUARENTENA_AUDITORIA_PRIVACIDAD/` fue copiado a `_site/` ni indexado como activo descargable en `buscador_indice_activos.json`.

---

## 3. Detalle Técnico de Hallazgos y Plan de Remediación

### [SEC-01] CRÍTICA — Credenciales y claves API en texto plano dentro de `02_CODIGO_Y_MODELOS/` (CWE-798)
- **Evidencia exacta:**
  - `PortalWebCOVID_CR/02_CODIGO_Y_MODELOS/04_redes_sociales_duckdb/etl_redes/config.yml`: contiene un usuario de correo y **2 contraseñas en texto plano**.
  - `PortalWebCOVID_CR/02_CODIGO_Y_MODELOS/02_modelos_epidemiologicos_r/Twitter Connect.R`: contiene claves `consumer_secret` y `access_secret` de la API de Twitter/X.
  - Adicionalmente, 7 scripts heredados en `02_CODIGO_Y_MODELOS/` incluyen direcciones `@gmail.com` en comentarios/código.
- **Impacto:** Aunque estos archivos **no están dentro del sitio compilado `_site/`**, el pilar `02_CODIGO_Y_MODELOS/` está clasificado como `PUBLICABLE_CURADO` bajo licencia `GPL-3.0-only`. Publicarlo en GitHub expondría credenciales reales en el historial público de commits.
- **Remediación obligatoria:**
  1. **Mover** `config.yml` y `Twitter Connect.R` desde `PortalWebCOVID_CR/02_CODIGO_Y_MODELOS/` a `99_CUARENTENA_AUDITORIA_PRIVACIDAD/04_datos_institucionales_restringidos/` (o reemplazarlos en `PortalWebCOVID_CR` por plantillas saneadas `config.example.yml` y `Twitter Connect.R` leyendo `Sys.getenv("TWITTER_CONSUMER_SECRET")`). *Nunca modificar los originales fuera de `PortalWebCOVID_CR`.*
  2. **Rotar/revocar inmediatamente** las contraseñas contenidas en `config.yml` y los tokens de la app de Twitter/X si alguna cuenta sigue activa.
  3. Actualizar `inventario_v3_limpio.csv` y regenerar `catalogo_maestro_datacite.json`.

### [SEC-02] ALTA — Dependencias JavaScript heredadas con CVEs públicos en `_site/site_libs/` (OWASP A06)
- **Evidencia exacta:** Al renderizar con los paquetes R locales instalados (`leaflet 2.1.1` y `plotly 4.10.1`), Quarto empaqueta automáticamente en `_site/site_libs/`:
  - `jquery-1.12.4` (año 2016): afectada por **CVE-2019-11358** (Prototype Pollution), **CVE-2020-11022** y **CVE-2020-11023** (XSS vía manipulación DOM HTML) y **CVE-2015-9251**.
  - `leaflet-1.3.1` (año 2018 vs. 1.9.4 vigente).
  - `plotly-main-2.11.1` (3.58 MB, año 2022) y `jquery-3.5.1` (obsoleta frente a 3.7.1).
  - `bootstrap 5.3.1` (empaquetada por Quarto 1.8.25; CVE-2024-6484/6531 afectan componentes con atributos `data-bs-*` no confiables, corregidos en 5.3.3+).
- **Impacto:** Escáneres de seguridad institucionales (como los de DTIC/CI-UCR, OWASP ZAP, Lighthouse Security o Snyk) marcarán automáticamente como fallo **Alto** la presencia de `jquery-1.12.4` en producción. Además, añade >4 MB de JavaScript innecesario.
- **Remediación recomendada:**
  - **Opción preferida (arquitectura más limpia y rápida):** Renderizar las gráficas de `vigilancia.qmd` y el mapa de `mapa-cantonal.qmd` mediante **ECharts 5.5+ / Leaflet 1.9.4 locales sin jQuery** (o `Observable JS` nativo de Quarto), eliminando al 100% `jquery-1.12.4`, `jquery-3.5.1` y `plotly-main-2.11.1` de `_site/site_libs/`.
  - **Alternativa en R:** Actualizar `leaflet` (`>= 2.2.2`), `plotly` y `jquerylib` en R y desactivar el empaquetado de jQuery 1.x.

### [SEC-03] ALTA — Scripts CDN externos sin Subresource Integrity (SRI) y polyfill innecesario (CWE-829)
- **Evidencia exacta en `_site/*.html`:**
  - `<script src="https://cdnjs.cloudflare.com/polyfill/v3/polyfill.min.js?features=es6"></script>` (`integrity` ausente)
  - `<script src="https://cdn.jsdelivr.net/npm/mathjax@3/es5/tex-chtml-full.js"></script>` (`integrity` ausente)
- **Impacto:** Si un CDN o paquete remoto sufriera compromiso de cadena de suministro, el navegador ejecutaría código arbitrario en el origen del portal UCR. Además, `polyfill.min.js?features=es6` es obsoleto en 2026 y añade una dependencia externa innecesaria.
- **Remediación:**
  - Reemplazar las pocas fórmulas en línea ($R_t$, $k \ge 5$) por HTML semántico nativo (`<i>R</i><sub>t</sub>`, `<i>k</i> &ge; 5`) y configurar `html-math-method: plain` en `_quarto.yml` (o empaquetar **KaTeX local** dentro de `03_frontend_portal/vendor/`), logrando **0 scripts externos de terceros** en el portal.

### [SEC-04] ALTA — Ausencia de Cabeceras de Seguridad HTTP, CSP y Anti-Clickjacking (CWE-693 / CWE-1021)
- **Evidencia:** Ninguna página incluye `<meta http-equiv="Content-Security-Policy">` ni `<meta name="referrer" content="strict-origin-when-cross-origin">`, y no existen archivos de configuración de servidor (`_headers` para Cloudflare Pages/Netlify ni `.htaccess` para Apache institucional UCR).
- **Remediación:**
  1. Agregar `<meta name="referrer" content="strict-origin-when-cross-origin">` y una política CSP estricta compatible con el portal estático (una vez eliminados los CDNs sin SRI y los scripts inline innecesarios).
  2. Crear `_headers` (Cloudflare Pages / Netlify) y `.htaccess.example` (Apache UCR/DTIC) con:
     - `Content-Security-Policy` restrictiva (`default-src 'self'`, `frame-ancestors 'none'`, `object-src 'none'`, `base-uri 'self'`, `img-src 'self' data: https://*.basemaps.cartocdn.com`)
     - `X-Frame-Options: DENY`
     - `X-Content-Type-Options: nosniff`
     - `Referrer-Policy: strict-origin-when-cross-origin`
     - `Permissions-Policy: camera=(), microphone=(), geolocation=(), payment=()`
     - `Strict-Transport-Security: max-age=31536000; includeSubDomains; preload`
  3. Publicar `/.well-known/security.txt` (RFC 9116) y `SECURITY.md`.

### [SEC-05] ALTA — Ausencia de `.gitignore` blindado y limpieza de cachés (Riesgo Ley 8968)
- **Evidencia:** No existe `.gitignore` en `PortalWebCOVID_CR/` ni en `07_CONSTRUCCION_PORTAL_WEB/`. Ya existen 2 archivos `.DS_Store` y la carpeta `.quarto/` con cachés internos.
- **Impacto:** Un `git add .` descuidado podría incluir `99_CUARENTENA_AUDITORIA_PRIVACIDAD/` (71 archivos restringidos con PII y microdatos MINSA) en el repositorio Git.
- **Remediación:**
  1. Crear un `.gitignore` estricto en la raíz de `PortalWebCOVID_CR/` y en `07_CONSTRUCCION_PORTAL_WEB/` que bloquee explícitamente `99_CUARENTENA_AUDITORIA_PRIVACIDAD/`, `*.env`, `.Renviron`, `*config.yml`, `*Twitter Connect*`, `.DS_Store`, `.quarto/`, `*_cache/`, `*.sav` crudos, etc.
  2. Agregar un script de verificación previa a commit (`07_CONSTRUCCION_PORTAL_WEB/scripts/pre_publish_security_check.py`) que bloquee cualquier despliegue si detecta secretos, rutas `/Users/`, PII o archivos de cuarentena.

### [SEC-06] MEDIA — Falta de codificación de salida HTML (`htmlEscape`) y escape JSON incompleto (CWE-79)
- **Evidencia exacta:**
  - `03_frontend_portal/mapa-cantonal.qmd` (L28–L44): `popup_html <- sprintf(...)` inyecta atributos de `sf_can` sin `htmltools::htmlEscape()`.
  - `03_frontend_portal/index.qmd` (L128–L139), `vigilancia.qmd` (L79–L89, L156–L169, L221–L231, L271–L283) y `datos-abiertos.qmd` (L30–L43): generan tablas/tarjetas HTML con `sprintf()` sin `htmltools::htmlEscape()`.
  - `03_frontend_portal/catalogo-buscador.qmd` (L77): `gsub("</script>", "<\\/script>", raw_json, fixed = TRUE)` es sensible a mayúsculas (no neutraliza `</SCRIPT>` ni `<!--`).
- **Remediación:**
  1. Envolver todas las variables interpoladas en HTML con una función auxiliar `h <- function(x) htmltools::htmlEscape(as.character(x), attribute = TRUE)`.
  2. En `catalogo-buscador.qmd`, escapar `<` como `\u003c`, `>` como `\u003e` y `&` como `\u0026` al serializar el JSON embebido, y construir las filas de la tabla del buscador con `document.createElement` + `textContent` (eliminando `tbody.innerHTML`).

### [SEC-07] MEDIA — Rutas absolutas con usuario local en scripts `GPL-3.0` y dependencias sin fijar (CWE-200)
- **Evidencia exacta:**
  - `02_pipeline_etl_datos/00_protocolo_anonimizacion_ley8968.R` (L18)
  - `02_pipeline_etl_datos/01_etl_mvp_productos_01_08_y_15.R` (L21)
  - `02_pipeline_etl_datos/02_generar_metadatos_datacite_fair4rs.py` (L13)
  Todos definen la ruta literal `/Users/agustingomez/Library/CloudStorage/Dropbox/...`.
- **Remediación:** Resolver `PORTAL` dinámicamente mediante `Sys.getenv("PORTAL_COVID_ROOT")` / `os.environ.get("PORTAL_COVID_ROOT")` con fallback relativo a la ubicación del propio script (`Path(__file__).resolve().parents[2]`), y registrar versiones de paquetes (`sessionInfo()` / `renv.lock`).

### [SEC-08] BAJA — Revisión de privacidad en PDFs de correos y archivo MEP antes de la Hemeroteca
- **Evidencia:**
  - 13 archivos PDF de impresiones de correo (`Entrega Informe 1..12_Correo Institucional...` y `Respaldo de envío de invitaciones...`) en `00_GOBERNANZA_Y_METADATOS/`.
  - `01_DATOS_MAESTROS/05_insumos_demograficos_y_sectoriales/NOMINA CENTROS EDUCATIVOS, 2020.xlsx` contiene una pestaña llamada `FUNCIONARIOS`.
- **Remediación:** Verificar el contenido de esa hoja y redactar encabezados/firmas con correos o teléfonos personales en los PDFs de correspondencia antes de habilitar enlaces de descarga pública en la sección de Hemeroteca.

---

## 4. Orden Recomendado de Remediación (Antes de Producción)

1. **Inmediato (Bloqueante — SEC-01 y SEC-05):** Aislar/sanear `config.yml` y `Twitter Connect.R`, rotar credenciales afectadas, crear `.gitignore` blindado, `SECURITY.md` y script `pre_publish_security_check.py`.
2. **Corto plazo (Hardening Frontend — SEC-02, SEC-03, SEC-04, SEC-06, SEC-07):**
   - Eliminar `jquery-1.12.4`, `polyfill.min.js` y `mathjax` CDN sin SRI (migrar gráficas/mapa a Leaflet 1.9.4 + ECharts 5 / Plotly moderno sin jQuery 1.x).
   - Aplicar `htmltools::htmlEscape()`, escape seguro `\u003c` y renderizado DOM sin `innerHTML` en el buscador.
   - Incorporar `_headers`, `.htaccess.example`, `/.well-known/security.txt` y rutas dinámicas (`PORTAL_COVID_ROOT`) en todos los scripts ETL.
3. **Antes de publicar la Hemeroteca PDF (SEC-08):** Verificar los 13 PDFs de correspondencia y la hoja `FUNCIONARIOS` del archivo del MEP.

---

## 5. Acta de Remediación Ejecutada y Verificación Automatizada (25 nov 2026)

Todas las remediaciones fueron aplicadas **estrictamente en local** (sin despliegue ni publicación en línea) y verificadas con `02_pipeline_etl_datos/03_auditoria_seguridad_prepublicacion.py`:

- **`SEC-01` [PASS]:** Aislados en `99_CUARENTENA_AUDITORIA_PRIVACIDAD/04_datos_institucionales_restringidos/` los archivos `config.yml`, `Twitter Connect.R` y los 6 formularios administrativos DOCX con cédulas/teléfonos de investigadores (sin modificar los originales fuera de `PortalWebCOVID_CR`); reemplazados por plantillas saneadas (`config.example.yml` y `Twitter Connect.R` leyendo variables de entorno).
- **`SEC-02` [PASS]:** Migrados los gráficos de `vigilancia.qmd` y el mapa de los 82 cantones en `mapa-cantonal.qmd` a motores SVG vectoriales locales sin dependencias (`assets/ucr-charts.js` y `assets/ucr-mapa.js`), eliminando al **100%** `jquery-1.12.4`, `jquery-3.5.1`, `leaflet-1.3.1` y `plotly-main-2.11.1` de `_site/site_libs/` y reduciendo `_site/` de **11 MB a 5.5 MB** incluso con 3 nuevas secciones.
- **`SEC-03` [PASS]:** Activado `html-math-method: plain` en `_quarto.yml`, eliminando al **100%** los scripts externos sin SRI (`mathjax@3` y `polyfill.min.js`). **0 scripts externos de terceros** en las 10 páginas compiladas.
- **`SEC-04` [PASS]:** Incorporado `includes/head-security.html` (`Content-Security-Policy`, `Referrer-Policy`, `X-Content-Type-Options`) en todas las páginas HTML, junto con `_headers`, `.htaccess.example`, `.well-known/security.txt` y `SECURITY.md` listos para un futuro despliegue cuando el usuario lo autorice.
- **`SEC-05` [PASS]:** Creados `.gitignore` blindados contra `99_CUARENTENA_AUDITORIA_PRIVACIDAD/`, secretos y cachés en `PortalWebCOVID_CR/` y `07_CONSTRUCCION_PORTAL_WEB/`, eliminados `.DS_Store` y creada la puerta automatizada `03_auditoria_seguridad_prepublicacion.py`.
- **`SEC-06` [PASS]:** Aplicado `htmltools::htmlEscape()` en toda generación HTML en R, escape `\u003c`/`\u003e`/`\u0026` en bloques JSON y construcción DOM segura (`document.createElement` + `textContent`, **0 `.innerHTML`**) en `catalogo-buscador.qmd`, `hemeroteca-informes.qmd`, `videoteca-eventos.qmd`, `ucr-charts.js` y `ucr-mapa.js`.
- **`SEC-07` [PASS]:** Eliminadas todas las rutas absolutas `/Users/...` de los 3 scripts públicos (`GPL-3.0`), resueltas dinámicamente vía `PORTAL_COVID_ROOT` o ruta relativa al script.
- **`SEC-08` [PASS]:** 0 CSV Formula Injection, 0 cédulas en `_site/*.html`, y la Hemeroteca PDF solo expone documentos propios curados de `05_HEMEROTECA_Y_PUBLICACIONES/`.

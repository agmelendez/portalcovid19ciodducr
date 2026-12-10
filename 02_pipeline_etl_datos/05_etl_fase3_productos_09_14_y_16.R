#!/usr/bin/env Rscript
# ==============================================================================
# FASE 3 — PIPELINE ETL EXPANSIÓN (PRODUCTOS 09–14 Y PRODUCTO 16)
# Proyecto: MEGAREPOSITORIO COVID-19 Costa Rica (PortalWebCOVID_CR · CIOdD-UCR)
# Licencia código: GNU GPL-3.0 | Licencia datos derivados: CC BY 4.0
# Estándares: MinCiencia Productos Numerados · OWID Dual Citation · FAIR · Ley 8968
# ==============================================================================

suppressPackageStartupMessages({
  library(readxl)
  library(readr)
  library(haven)
  library(dplyr)
  library(tidyr)
  library(stringr)
  library(lubridate)
  library(jsonlite)
})

resolve_portal_root <- function() {
  env_p <- Sys.getenv("PORTAL_COVID_ROOT", unset = "")
  if (nzchar(env_p) && dir.exists(env_p)) return(normalizePath(env_p, mustWork = TRUE))
  args <- commandArgs(trailingOnly = FALSE)
  file_arg <- grep("^--file=", args, value = TRUE)
  if (length(file_arg) > 0) {
    raw_f <- gsub("~\\+~", " ", sub("^--file=", "", file_arg[1]))
    script_dir <- dirname(normalizePath(raw_f, mustWork = TRUE))
    return(normalizePath(file.path(script_dir, "..", ".."), mustWork = TRUE))
  }
  normalizePath(getwd(), mustWork = TRUE)
}

PORTAL <- resolve_portal_root()
DATOS  <- file.path(PORTAL, "01_DATOS_MAESTROS")
CODIGO <- file.path(PORTAL, "02_CODIGO_Y_MODELOS")
SIG    <- file.path(PORTAL, "04_CARTOGRAFIA_Y_SIG")
MEM    <- file.path(PORTAL, "06_MEMORIA_AUDIOVISUAL_Y_GRAFICOS")
OUT    <- file.path(PORTAL, "07_CONSTRUCCION_PORTAL_WEB/02_pipeline_etl_datos/output")
FRONT_DATA <- file.path(PORTAL, "07_CONSTRUCCION_PORTAL_WEB/03_frontend_portal/data")

dir.create(OUT, recursive = TRUE, showWarnings = FALSE)
dir.create(FRONT_DATA, recursive = TRUE, showWarnings = FALSE)

parse_es_date <- function(x) {
  chr <- tolower(trimws(as.character(x)))
  meses <- c(
    "enero" = "01", "febrero" = "02", "marzo" = "03", "abril" = "04",
    "mayo" = "05", "junio" = "06", "julio" = "07", "agosto" = "08",
    "septiembre" = "09", "setiembre" = "09", "octubre" = "10",
    "noviembre" = "11", "diciembre" = "12"
  )
  m <- str_match(chr, "^(\\d{1,2})\\s+de\\s+([a-záéíóú]+)\\s+de\\s+(\\d{4})$")
  out <- rep(as.Date(NA), length(chr))
  ok <- !is.na(m[, 1]) & m[, 3] %in% names(meses)
  if (any(ok)) {
    iso <- sprintf("%s-%s-%02d", m[ok, 4], meses[m[ok, 3]], as.integer(m[ok, 2]))
    out[ok] <- as.Date(iso, format = "%Y-%m-%d")
  }
  out
}

safe_date <- function(x) {
  if (inherits(x, "Date")) return(x)
  if (inherits(x, "POSIXt")) return(as.Date(x))
  if (is.numeric(x)) return(as.Date(x, origin = "1899-12-30"))
  suppressWarnings({
    chr <- trimws(as.character(x))
    chr[chr == "" | tolower(chr) == "na"] <- NA_character_
    d <- as.Date(chr, format = "%Y-%m-%d")
    need_es <- is.na(d) & !is.na(chr) & grepl("\\s+de\\s+", tolower(chr))
    if (any(need_es)) d[need_es] <- parse_es_date(chr[need_es])
    num <- suppressWarnings(as.numeric(chr))
    need_num <- is.na(d) & !is.na(num) & num > 30000 & num < 60000
    d[need_num] <- as.Date(num[need_num], origin = "1899-12-30")
    need_other <- is.na(d) & !is.na(chr)
    if (any(need_other)) {
      d_parsed <- suppressWarnings(as.Date(parse_date_time(
        chr[need_other],
        orders = c("Ymd", "dmY", "mdY", "dmy", "mdy", "Ymd HMS", "dmY HMS", "mdY HMS")
      )))
      d[need_other] <- d_parsed
    }
    d
  })
}

# Neutralize CSV Formula Injection (SEC-08: zero cells starting with =, +, @)
sanitize_csv_df <- function(df) {
  df %>% mutate(across(where(is.character), function(col) {
    col <- gsub("[\r\n]+", " ", col)
    col <- trimws(col)
    ifelse(!is.na(col) & grepl("^[=+@]", col), paste0("'", col), col)
  }))
}

safe_write_csv <- function(df, path) {
  clean <- sanitize_csv_df(df)
  write_csv(clean, path, na = "")
  invisible(clean)
}

write_product_readme <- function(dir_p, pid, titulo, descripcion, fuentes, cobertura, archivos, notas = "") {
  lines <- c(
    paste0("# ", pid, " — ", titulo),
    "",
    paste0("**Estado de la serie:** ", cobertura),
    "**Licencia de datos:** [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)  ",
    "**Licencia del código ETL:** [GNU GPL-3.0](https://www.gnu.org/licenses/gpl-3.0.html)",
    "",
    "## Descripción",
    descripcion,
    "",
    "## Citación Dual (Estilo Our World in Data)",
    paste0("- **Fuente primaria original:** ", fuentes),
    "- **Procesamiento analítico y estandarización:** Centro de Investigación Observatorio del Desarrollo (CIOdD), Universidad de Costa Rica (UCR).",
    "",
    "## Archivos generados",
    paste0("- `", archivos, "`"),
    "",
    if (nzchar(notas)) c("## Notas metodológicas y resguardo de privacidad", notas) else NULL
  )
  writeLines(lines, file.path(dir_p, "README.md"), useBytes = TRUE)
}

tests_log <- list()
record_test <- function(name, passed, detail) {
  tests_log[[length(tests_log) + 1]] <<- list(test = name, passed = isTRUE(passed), detail = detail)
  cat(sprintf("  [%s] %s — %s\n", ifelse(isTRUE(passed), "PASS", "FAIL"), name, detail))
}

# ==============================================================================
# PRODUCTO 09 — VIGILANCIA RESPIRATORIA HISTÓRICA (IRAG / ETIS / IRAS)
# ==============================================================================
cat("\n>>> Generando producto09_vigilancia_respiratoria_irag_etis...\n")
p09_dir <- file.path(OUT, "producto09_vigilancia_respiratoria_irag_etis")
dir.create(p09_dir, recursive = TRUE, showWarnings = FALSE)

irag_xlsx <- file.path(DATOS, "03_vigilancia_respiratoria_historica/IRAG_ETIS_IRAS.xlsx")
raw_irag <- suppressMessages(read_excel(irag_xlsx, sheet = "IRAG18a20"))
raw_etis <- suppressMessages(read_excel(irag_xlsx, sheet = "ETIS_IRAS15a20"))

irag_clean <- raw_irag %>%
  transmute(
    anio = suppressWarnings(as.integer(if ("Year" %in% names(.)) Year else `Años`)),
    semana = suppressWarnings(as.integer(Semana)),
    provincia = trimws(as.character(Provincia)),
    sexo = trimws(as.character(Sexo)),
    evento = trimws(as.character(Evento))
  ) %>%
  filter(!is.na(anio), !is.na(semana), semana >= 1, semana <= 53)

irag_nac <- irag_clean %>%
  group_by(anio, semana) %>%
  summarise(
    casos_irag = n(),
    mujeres = sum(grepl("^f|^m(uj)", tolower(sexo)), na.rm = TRUE),
    hombres = sum(grepl("^m(as)|^h", tolower(sexo)), na.rm = TRUE),
    .groups = "drop"
  ) %>%
  arrange(anio, semana)

irag_prov <- irag_clean %>%
  group_by(anio, semana, provincia) %>%
  summarise(casos_irag = n(), .groups = "drop") %>%
  arrange(anio, semana, provincia)

# ETIS / IRAS columns check
etis_names <- names(raw_etis)
etis_clean <- raw_etis %>%
  transmute(
    anio = suppressWarnings(as.integer(if ("Año" %in% etis_names) `Año` else if ("Años" %in% etis_names) `Años` else if ("Year" %in% etis_names) Year else .[[ncol(.)]])),
    semana = suppressWarnings(as.integer(Semana)),
    provincia = trimws(as.character(Provincia)),
    evento = trimws(as.character(Evento)),
    menores_5 = suppressWarnings(as.numeric(`Menores de 5años`)),
    edad_5_9 = suppressWarnings(as.numeric(`5-9 años`)),
    edad_10_19 = suppressWarnings(as.numeric(`10-19 años`)),
    edad_20_59 = suppressWarnings(as.numeric(`20-59`)),
    mayores_60 = suppressWarnings(as.numeric(`mayores de 60 años`)),
    femenino = suppressWarnings(as.numeric(Femenino)),
    masculino = suppressWarnings(as.numeric(if ("Masculino" %in% etis_names) Masculino else NA_real_))
  ) %>%
  mutate(
    total_casos = coalesce(menores_5, 0) + coalesce(edad_5_9, 0) + coalesce(edad_10_19, 0) +
      coalesce(edad_20_59, 0) + coalesce(mayores_60, 0)
  ) %>%
  filter(!is.na(anio), anio >= 2015, anio <= 2021, !is.na(semana), semana >= 1, semana <= 53)

etis_nac <- etis_clean %>%
  group_by(anio, semana, evento) %>%
  summarise(
    total_casos = sum(total_casos, na.rm = TRUE),
    menores_5 = sum(menores_5, na.rm = TRUE),
    edad_5_9 = sum(edad_5_9, na.rm = TRUE),
    edad_10_19 = sum(edad_10_19, na.rm = TRUE),
    edad_20_59 = sum(edad_20_59, na.rm = TRUE),
    mayores_60 = sum(mayores_60, na.rm = TRUE),
    .groups = "drop"
  ) %>%
  arrange(anio, semana, evento)

etis_prov <- etis_clean %>%
  group_by(anio, provincia, evento) %>%
  summarise(
    total_casos = sum(total_casos, na.rm = TRUE),
    menores_5 = sum(menores_5, na.rm = TRUE),
    mayores_60 = sum(mayores_60, na.rm = TRUE),
    .groups = "drop"
  ) %>%
  arrange(anio, provincia, evento)

# CCSS Egresos IRAG 2019
ccss_irag_xlsx <- file.path(DATOS, "03_vigilancia_respiratoria_historica/CCSS Egresos hospitalarios debidos a IRAG. 2019.xlsx")
ccss_irag <- suppressMessages(read_excel(ccss_irag_xlsx, sheet = "BASE")) %>%
  transmute(
    establecimiento = trimws(as.character(`Establecimiento de salud`)),
    servicio = trimws(as.character(`Servicio de egreso`)),
    egresos = suppressWarnings(as.numeric(`Cantidad de egresos`)),
    suma_estancia = suppressWarnings(as.numeric(`Suma estancia`))
  ) %>%
  filter(!is.na(establecimiento), !is.na(egresos)) %>%
  group_by(establecimiento, servicio) %>%
  summarise(
    egresos_2019 = sum(egresos, na.rm = TRUE),
    dias_estancia_tot = sum(suma_estancia, na.rm = TRUE),
    estancia_media_dias = round(ifelse(egresos_2019 > 0, dias_estancia_tot / egresos_2019, NA_real_), 2),
    .groups = "drop"
  ) %>%
  arrange(desc(egresos_2019))

safe_write_csv(irag_nac, file.path(p09_dir, "irag_semanal_nacional_2018_2020.csv"))
safe_write_csv(irag_prov, file.path(p09_dir, "irag_semanal_provincia_2018_2020.csv"))
safe_write_csv(etis_nac, file.path(p09_dir, "etis_iras_semanal_nacional_2015_2020.csv"))
safe_write_csv(etis_prov, file.path(p09_dir, "etis_iras_anual_provincia_2015_2020.csv"))
safe_write_csv(ccss_irag, file.path(p09_dir, "ccss_egresos_irag_2019_resumen.csv"))
safe_write_csv(irag_nac, file.path(FRONT_DATA, "irag_semanal_nacional_2018_2020.csv"))
safe_write_csv(etis_nac, file.path(FRONT_DATA, "etis_iras_semanal_nacional_2015_2020.csv"))

write_product_readme(
  p09_dir, "producto09_vigilancia_respiratoria_irag_etis",
  "Vigilancia Respiratoria Histórica (IRAG 2018–2020 y ETIS/IRAS 2015–2020)",
  "Series históricas semanales y por provincia de Infecciones Respiratorias Agudas Graves (IRAG), Enfermedad Tipo Influenza (ETI) e Infecciones Respiratorias Agudas Superiores (IRAS) previas y durante el primer año de COVID-19, junto al resumen de egresos hospitalarios CCSS 2019.",
  "Ministerio de Salud de Costa Rica y Caja Costarricense de Seguro Social (CCSS).",
  "2015–2020 · archived (línea base histórica pre-COVID y 2020)",
  c("irag_semanal_nacional_2018_2020.csv", "irag_semanal_provincia_2018_2020.csv",
    "etis_iras_semanal_nacional_2015_2020.csv", "etis_iras_anual_provincia_2015_2020.csv",
    "ccss_egresos_irag_2019_resumen.csv"),
  "Todos los cuadros están agregados por semana epidemiológica y provincia sin identificadores personales."
)
record_test("P09_IRAG_ETIS", nrow(irag_nac) > 100 && nrow(etis_nac) > 200,
            sprintf("IRAG nac=%d SE (%d casos), ETIS/IRAS nac=%d filas, CCSS 2019=%d servicios",
                    nrow(irag_nac), sum(irag_nac$casos_irag), nrow(etis_nac), nrow(ccss_irag)))

# ==============================================================================
# PRODUCTO 10 — MEDIDAS SANITARIAS, MOVILIDAD Y ESCENARIOS CONTRAFACTUALES
# ==============================================================================
cat("\n>>> Generando producto10_medidas_sanitarias_movilidad_escenarios...\n")
p10_dir <- file.path(OUT, "producto10_medidas_sanitarias_movilidad_escenarios")
dir.create(p10_dir, recursive = TRUE, showWarnings = FALSE)

# 10.1 Cronología de medidas sanitarias
med1 <- suppressMessages(read_excel(file.path(DATOS, "05_insumos_demograficos_y_sectoriales/Medidas_COVID-19_CR_3-8-2020.xlsx"), sheet = 1)) %>%
  transmute(
    fecha = safe_date(fecha),
    descripcion = trimws(as.character(medidas)),
    fuente_serie = "Medidas_COVID-19_CR_3-8-2020",
    ola_o_evento = NA_character_,
    enlace = NA_character_
  ) %>%
  filter(!is.na(fecha), nzchar(descripcion))

med2 <- suppressMessages(read_excel(file.path(DATOS, "05_insumos_demograficos_y_sectoriales/Linea Tiempo Covid-19.xlsx"), sheet = "FEchas")) %>%
  transmute(
    fecha = safe_date(Fecha),
    descripcion = trimws(as.character(NOTA)),
    fuente_serie = "Linea_Tiempo_Covid19_CIOdD",
    ola_o_evento = trimws(as.character(Evento)),
    enlace = trimws(as.character(Enlace))
  ) %>%
  filter(!is.na(fecha), nzchar(descripcion))

crono_medidas <- bind_rows(med1, med2) %>%
  distinct(fecha, descripcion, .keep_all = TRUE) %>%
  arrange(fecha)

# 10.2 Movilidad Google 2021
mov_g <- suppressMessages(read_excel(file.path(DATOS, "05_insumos_demograficos_y_sectoriales/Copia de 2021_CR_Movilidad.xlsx"), sheet = "Hoja1")) %>%
  transmute(
    fecha = safe_date(Fecha),
    tiendas_y_ocio_pct = suppressWarnings(as.numeric(`Tiendas y ocio`)),
    farmacias_supermercados_pct = suppressWarnings(as.numeric(`Farmacias y Supermercados`)),
    parques_playas_pct = suppressWarnings(as.numeric(`Parques y playas`)),
    estaciones_transporte_pct = suppressWarnings(as.numeric(`Estaciones de transporte publico`)),
    lugares_trabajo_pct = suppressWarnings(as.numeric(`Lugares de trabajo`)),
    zonas_residenciales_pct = suppressWarnings(as.numeric(`Zonas residenciales`))
  ) %>%
  filter(!is.na(fecha)) %>%
  arrange(fecha)

# 10.3 Movilidad Facebook / INCAE 2020–2021
mov_fb_path <- file.path(DATOS, "05_insumos_demograficos_y_sectoriales/Movilidad diaria CR 20-21.xlsx")
mov_fb_20 <- suppressMessages(read_excel(mov_fb_path, sheet = "Movilidad País diaria 2020"))
mov_fb_21 <- suppressMessages(read_excel(mov_fb_path, sheet = "Movilidad País diaria 2021"))
mov_fb <- bind_rows(
  tibble(fecha = safe_date(mov_fb_20[[1]]), indice_movilidad_fb = suppressWarnings(as.numeric(mov_fb_20[[2]]))),
  tibble(fecha = safe_date(mov_fb_21[[1]]), indice_movilidad_fb = suppressWarnings(as.numeric(mov_fb_21[[2]])))
) %>%
  filter(!is.na(fecha), !is.na(indice_movilidad_fb)) %>%
  distinct(fecha, .keep_all = TRUE) %>%
  arrange(fecha)

# 10.4 Escenarios contrafactuales con/sin medidas (Julio 2020)
esc_path <- file.path(DATOS, "04_series_historicas_diarias_minsa_ccss/minsa_2020_jun_ago/proyecciones_con_sin_medidas_sanitarias_01_07_2020.xlsx")
esc_raw <- suppressMessages(read_excel(esc_path, sheet = "País-SinActamientoMedidas", skip = 3))
esc_names <- names(esc_raw)
esc_clean <- esc_raw %>%
  transmute(
    fecha = safe_date(.[[1]]),
    sin_medidas_acumulados = suppressWarnings(as.numeric(.[[2]])),
    sin_medidas_diarios = suppressWarnings(as.numeric(.[[3]])),
    sin_medidas_activos = suppressWarnings(as.numeric(.[[4]])),
    sin_medidas_hosp = suppressWarnings(as.numeric(.[[5]])),
    sin_medidas_uci = suppressWarnings(as.numeric(.[[6]])),
    con_medidas_acumulados = suppressWarnings(as.numeric(.[[7]])),
    con_medidas_diarios = suppressWarnings(as.numeric(.[[8]])),
    con_medidas_activos = suppressWarnings(as.numeric(.[[9]])),
    con_medidas_hosp = suppressWarnings(as.numeric(.[[10]])),
    con_medidas_uci = suppressWarnings(as.numeric(.[[11]]))
  ) %>%
  filter(!is.na(fecha)) %>%
  arrange(fecha)

safe_write_csv(crono_medidas, file.path(p10_dir, "cronologia_medidas_sanitarias_2020_2021.csv"))
safe_write_csv(mov_g, file.path(p10_dir, "movilidad_diaria_google_2021.csv"))
safe_write_csv(mov_fb, file.path(p10_dir, "movilidad_diaria_facebook_incae_2020_2021.csv"))
safe_write_csv(esc_clean, file.path(p10_dir, "escenarios_contrafactuales_medidas_jul2020.csv"))
safe_write_csv(mov_g, file.path(FRONT_DATA, "movilidad_diaria_google_2021.csv"))
safe_write_csv(esc_clean, file.path(FRONT_DATA, "escenarios_contrafactuales_medidas_jul2020.csv"))

write_product_readme(
  p10_dir, "producto10_medidas_sanitarias_movilidad_escenarios",
  "Medidas Sanitarias, Movilidad Ciudadana (Google / INCAE-FB) y Escenarios Contrafactuales",
  "Cronología estandarizada de medidas sanitarias y restricciones, series diarias de movilidad ciudadana (Google Community Mobility 2021 e índice INCAE/Facebook 2020–2021) y proyecciones contrafactuales con y sin acatamiento de medidas (corte 1 de julio 2020).",
  "Ministerio de Salud de Costa Rica, Google Mobility Reports, INCAE Business School / Meta Data for Good y CIOdD-UCR.",
  "2020–2021 · archived",
  c("cronologia_medidas_sanitarias_2020_2021.csv", "movilidad_diaria_google_2021.csv",
    "movilidad_diaria_facebook_incae_2020_2021.csv", "escenarios_contrafactuales_medidas_jul2020.csv")
)
record_test("P10_MEDIDAS_MOVILIDAD", nrow(crono_medidas) > 50 && nrow(mov_g) > 100 && nrow(esc_clean) > 50,
            sprintf("Medidas=%d hitos, GoogleMov=%d días, FBMov=%d días, Escenarios=%d días",
                    nrow(crono_medidas), nrow(mov_g), nrow(mov_fb), nrow(esc_clean)))

# ==============================================================================
# PRODUCTO 11 — AUDITORÍA DE CORTES DIARIOS HISTÓRICOS MINSA/CCSS (686 LIBROS)
# ==============================================================================
cat("\n>>> Generando producto11_cortes_diarios_minsa_auditoria...\n")
p11_dir <- file.path(OUT, "producto11_cortes_diarios_minsa_auditoria")
dir.create(p11_dir, recursive = TRUE, showWarnings = FALSE)

minsa_hist_dir <- file.path(DATOS, "04_series_historicas_diarias_minsa_ccss")
all_hist <- list.files(minsa_hist_dir, recursive = TRUE, full.names = TRUE)
all_hist <- all_hist[!grepl("/[.]|^~", basename(all_hist))]

parse_minsa_date <- function(fname, col_name) {
  b <- basename(fname)
  # Pattern YYYY-MM-DD
  m1 <- str_match(b, "(202\\d)-(\\d{2})-(\\d{2})")
  if (!is.na(m1[1, 1])) return(paste(m1[1, 2], m1[1, 3], m1[1, 4], sep = "-"))
  # Pattern COVID19CRDDMMYYYY
  m2 <- str_match(b, "COVID19CR(\\d{2})(\\d{2})(202\\d)")
  if (!is.na(m2[1, 1])) return(paste(m2[1, 4], m2[1, 3], m2[1, 2], sep = "-"))
  # Pattern MM_DD_EXCEL in minsa_2020_jun_ago or 2020_2021
  m3 <- str_match(b, "^(\\d{2})_(\\d{2})_EXCEL")
  if (!is.na(m3[1, 1])) {
    mm <- as.integer(m3[1, 2]); dd <- as.integer(m3[1, 3])
    yr <- if (grepl("jun_ago", col_name)) "2020" else if (mm >= 5 && mm <= 12) "2020" else "2021"
    return(sprintf("%s-%02d-%02d", yr, mm, dd))
  }
  NA_character_
}

rel_hist <- sub(paste0("^", normalizePath(minsa_hist_dir), "/?"), "", normalizePath(all_hist))
col_hist <- vapply(strsplit(rel_hist, "/"), function(x) x[1], character(1))
finfo <- file.info(all_hist)

aud_minsa <- tibble(
  coleccion = col_hist,
  archivo = basename(all_hist),
  ruta_relativa = file.path("01_DATOS_MAESTROS/04_series_historicas_diarias_minsa_ccss", rel_hist),
  extension = tolower(tools::file_ext(all_hist)),
  tamano_kb = round(finfo$size / 1024, 1),
  fecha_modificacion = as.character(as.Date(finfo$mtime)),
  fecha_corte_inferida = mapply(parse_minsa_date, all_hist, col_hist, USE.NAMES = FALSE)
) %>%
  arrange(coleccion, fecha_corte_inferida, archivo)

resumen_minsa <- aud_minsa %>%
  group_by(coleccion) %>%
  summarise(
    archivos = n(),
    tamano_total_mb = round(sum(tamano_kb, na.rm = TRUE) / 1024, 2),
    primera_fecha = suppressWarnings(min(fecha_corte_inferida, na.rm = TRUE)),
    ultima_fecha = suppressWarnings(max(fecha_corte_inferida, na.rm = TRUE)),
    .groups = "drop"
  ) %>%
  mutate(
    primera_fecha = ifelse(is.infinite(primera_fecha), NA_character_, primera_fecha),
    ultima_fecha = ifelse(is.infinite(ultima_fecha), NA_character_, ultima_fecha)
  )

safe_write_csv(aud_minsa, file.path(p11_dir, "auditoria_cortes_diarios_minsa.csv"))
safe_write_csv(resumen_minsa, file.path(p11_dir, "resumen_cobertura_cortes_minsa.csv"))
safe_write_csv(resumen_minsa, file.path(FRONT_DATA, "resumen_cobertura_cortes_minsa.csv"))

write_product_readme(
  p11_dir, "producto11_cortes_diarios_minsa_auditoria",
  "Auditoría y Catálogo de Cortes Diarios Históricos MINSA/CCSS (686 libros)",
  "Inventario reproducible y resumen de cobertura temporal de los 686 libros diarios históricos del Ministerio de Salud y CCSS preservados en `01_DATOS_MAESTROS/04_series_historicas_diarias_minsa_ccss/`, permitiendo auditar revisiones retrospectivas y respaldos diarios.",
  "Ministerio de Salud de Costa Rica, CCSS y respaldos diarios del CIOdD-UCR.",
  "2020–2022 · archived (686 libros auditados)",
  c("auditoria_cortes_diarios_minsa.csv", "resumen_cobertura_cortes_minsa.csv")
)
record_test("P11_CORTES_MINSA", nrow(aud_minsa) >= 650,
            sprintf("Libros auditados=%d en %d colecciones (%.1f MB)",
                    nrow(aud_minsa), nrow(resumen_minsa), sum(resumen_minsa$tamano_total_mb)))

# ==============================================================================
# PRODUCTO 12 — CLIMA IMN (28 ESTACIONES) Y EDUCACIÓN MEP
# ==============================================================================
cat("\n>>> Generando producto12_clima_imn_y_educacion_mep...\n")
p12_dir <- file.path(OUT, "producto12_clima_imn_y_educacion_mep")
dir.create(p12_dir, recursive = TRUE, showWarnings = FALSE)

apagon_xlsx <- file.path(DATOS, "01_serie_nacional_cantonal_distrital/Covid-19 Apagón CCSS.xlsx")
imn_raw <- suppressMessages(read_excel(apagon_xlsx, sheet = "IMN"))
imn_clean <- imn_raw %>%
  transmute(
    fecha = safe_date(fecha),
    estacion = trimws(as.character(estacion)),
    codigo_estacion = trimws(as.character(codigo)),
    provincia = trimws(as.character(provincia)),
    canton = trimws(as.character(canton)),
    distrito = trimws(as.character(distrito)),
    lluvia_mm = suppressWarnings(as.numeric(lluvia)),
    temperatura_c = suppressWarnings(as.numeric(temperatura)),
    humedad_relativa_pct = suppressWarnings(as.numeric(humedadr)),
    lon_wgs84 = suppressWarnings(as.numeric(x_wgs84)),
    lat_wgs84 = suppressWarnings(as.numeric(y_wgs84))
  ) %>%
  filter(!is.na(fecha), !is.na(estacion)) %>%
  arrange(estacion, fecha)

imn_resumen <- imn_clean %>%
  group_by(estacion, codigo_estacion, provincia, canton, distrito, lon_wgs84, lat_wgs84) %>%
  summarise(
    registros_diarios = n(),
    fecha_inicio = as.character(min(fecha, na.rm = TRUE)),
    fecha_fin = as.character(max(fecha, na.rm = TRUE)),
    temp_media_c = round(mean(temperatura_c, na.rm = TRUE), 2),
    humedad_media_pct = round(mean(humedad_relativa_pct, na.rm = TRUE), 2),
    lluvia_media_mm = round(mean(lluvia_mm, na.rm = TRUE), 2),
    lluvia_acumulada_mm = round(sum(lluvia_mm, na.rm = TRUE), 1),
    .groups = "drop"
  ) %>%
  arrange(provincia, estacion)

# MEP: Totales por DRE (2021) — primeras 27 filas (antes del primer TOTALES)
mep_inf_path <- file.path(DATOS, "05_insumos_demograficos_y_sectoriales/mep_educacion/Informe 14 al 20 de mayo 2021 V2.xlsx")
mep_tot <- suppressMessages(read_excel(mep_inf_path, sheet = "Totales"))
first_tot <- which(grepl("^total", tolower(trimws(as.character(mep_tot[[1]])))))[1]
if (!is.na(first_tot) && first_tot > 1) mep_tot <- mep_tot[seq_len(first_tot - 1), ]
mep_dre <- mep_tot %>%
  rename(dre = 1) %>%
  filter(!is.na(dre), nzchar(trimws(as.character(dre)))) %>%
  mutate(across(-dre, ~ suppressWarnings(as.numeric(.))))
names(mep_dre) <- c(
  "dre", "sem_12_18_mar", "sem_19_25_mar", "sem_26mar_08abr",
  "sem_09_15_abr", "sem_16_22_abr", "sem_23_29_abr",
  "sem_30abr_06may", "sem_07_13_may", "sem_14_20_may", "acumulado_12mar_20may"
)[seq_len(ncol(mep_dre))]

# MEP: Centros educativos agregados por DRE, Provincia, Cantón y Tipo (desde Cap1)
mep_ce_path <- file.path(DATOS, "06_encuestas_y_estudios_sectoriales/antologia_practicas_bases/Cap1.CentrosEducativos.xlsx")
mep_ce_raw <- suppressMessages(read_excel(mep_ce_path, sheet = "Datos"))
sem_cols <- names(mep_ce_raw)[8:ncol(mep_ce_raw)]
mep_ce_res <- mep_ce_raw %>%
  mutate(total_casos_ce = rowSums(across(all_of(sem_cols), ~ suppressWarnings(as.numeric(.))), na.rm = TRUE)) %>%
  group_by(
    dre = trimws(as.character(DRE)),
    provincia = trimws(as.character(PROVINCIA)),
    canton = trimws(as.character(`CANTÓN`)),
    tipo_institucion = trimws(as.character(`TIPO DE INSTITUCIÓN`))
  ) %>%
  summarise(
    centros_educativos = n(),
    matricula_total = sum(suppressWarnings(as.numeric(`MATRÍCULA`)), na.rm = TRUE),
    casos_positivos_feb_may2021 = sum(total_casos_ce, na.rm = TRUE),
    .groups = "drop"
  ) %>%
  arrange(desc(casos_positivos_feb_may2021))

safe_write_csv(imn_clean, file.path(p12_dir, "clima_imn_diario_estaciones.csv"))
safe_write_csv(imn_resumen, file.path(p12_dir, "clima_imn_resumen_estaciones.csv"))
safe_write_csv(mep_dre, file.path(p12_dir, "mep_casos_semanales_por_dre_2021.csv"))
safe_write_csv(mep_ce_res, file.path(p12_dir, "mep_centros_educativos_resumen_dre_canton.csv"))
safe_write_csv(imn_resumen, file.path(FRONT_DATA, "clima_imn_resumen_estaciones.csv"))
safe_write_csv(mep_dre, file.path(FRONT_DATA, "mep_casos_semanales_por_dre_2021.csv"))

write_product_readme(
  p12_dir, "producto12_clima_imn_y_educacion_mep",
  "Clima Diario IMN (28 Estaciones) y Vigilancia Escolar MEP por DRE (2021)",
  "Registros meteorológicos diarios de 28 estaciones del Instituto Meteorológico Nacional (lluvia, temperatura, humedad relativa y coordenadas WGS84) junto a los reportes semanales agregados de casos COVID-19 en Direcciones Regionales de Educación (DRE) y centros educativos del MEP.",
  "Instituto Meteorológico Nacional (IMN), Ministerio de Educación Pública (MEP) y CIOdD-UCR.",
  "2020–2021 · archived",
  c("clima_imn_diario_estaciones.csv", "clima_imn_resumen_estaciones.csv",
    "mep_casos_semanales_por_dre_2021.csv", "mep_centros_educativos_resumen_dre_canton.csv"),
  "Los datos del MEP se publican únicamente en formato agregado por DRE, cantón y tipo de institución (cero registros nominales u órdenes sanitarias)."
)
record_test("P12_CLIMA_MEP", nrow(imn_clean) > 5000 && nrow(mep_dre) >= 20,
            sprintf("IMN=%d registros (%d estaciones), MEP=%d DREs (%d agregados cantonales)",
                    nrow(imn_clean), nrow(imn_resumen), nrow(mep_dre), nrow(mep_ce_res)))

# ==============================================================================
# PRODUCTO 13 — ENCUESTAS NACIONALES COVID-19 Y MASCARILLAS ANONIMIZADAS (4)
# ==============================================================================
cat("\n>>> Generando producto13_encuestas_nacionales_covid_2022...\n")
p13_dir <- file.path(OUT, "producto13_encuestas_nacionales_covid_2022")
dir.create(p13_dir, recursive = TRUE, showWarnings = FALSE)

sdir <- file.path(DATOS, "06_encuestas_y_estudios_sectoriales")
survey_specs <- list(
  list(
    id = "actualidades_2021",
    titulo = "Encuesta Actualidades 2021 — Módulo COVID-19 (EEs-UCR)",
    periodo = "Octubre–Noviembre 2021",
    institucion = "Escuela de Estadística (EEs-UCR) / CIOdD-UCR",
    universo = "Población residente de 18 años y más en Costa Rica (muestra telefónica nacional)",
    sav = file.path(sdir, "encuesta_actualidades_2021/Actualidades_2021_anonimizada.sav"),
    csv = file.path(sdir, "encuesta_actualidades_2021/Actualidades_2021_anonimizada.csv"),
    dict = file.path(sdir, "encuesta_actualidades_2021/diccionario_Actualidades_2021.csv"),
    out_csv = "Actualidades_2021_anonimizada.csv",
    out_dict = "diccionario_Actualidades_2021.csv",
    cruce_vars = c("CS1" = "Sexo", "edad3" = "Grupo etario", "educa3" = "Nivel educativo", "CS12A" = "Provincia"),
    preguntas = c(
      "RP1" = "Contagio por coronavirus",
      "CR1" = "Uso de mascarilla fuera de casa",
      "CR2" = "Lavado de manos al llegar a casa",
      "VA6" = "Estado de vacunación COVID-19",
      "VA1" = "Opinión sobre obligatoriedad de vacuna (18+ años)",
      "EF1" = "Impacto económico del COVID-19 en el hogar",
      "EF7" = "Modalidad de teletrabajo",
      "EF10" = "Percepción de suficiencia del ingreso familiar",
      "AF8" = "Cambio en actividad física durante la pandemia",
      "AN2" = "Problemas para dormir por pensar en COVID-19"
    )
  ),
  list(
    id = "nacional_covid_oct2022",
    titulo = "II Encuesta Nacional COVID-19 y COVID Prolongado (Octubre 2022)",
    periodo = "Octubre 2022",
    institucion = "Centro de Investigación Observatorio del Desarrollo (CIOdD-UCR)",
    universo = "Población adulta residente en Costa Rica (evaluación de contagio, Long COVID, vacunación y gasto de bolsillo)",
    sav = file.path(sdir, "encuesta_nacional_covid_2022/II_Encuesta_Nacional_COVID19_Oct2022_anonimizada.sav"),
    csv = file.path(sdir, "encuesta_nacional_covid_2022/II_Encuesta_Nacional_COVID19_Oct2022_anonimizada.csv"),
    dict = file.path(sdir, "encuesta_nacional_covid_2022/diccionario_II_Encuesta_Nacional_COVID19_Oct2022.csv"),
    out_csv = "II_Encuesta_Nacional_COVID19_Oct2022_anonimizada.csv",
    out_dict = "diccionario_II_Encuesta_Nacional_COVID19_Oct2022.csv",
    cruce_vars = c("Sexo" = "Sexo", "EdadRecod" = "Grupo etario", "EducaRecod" = "Nivel educativo", "CS8" = "Provincia"),
    preguntas = c(
      "M1" = "Uso actual de mascarilla (octubre 2022)",
      "M4" = "A favor del regreso de mascarilla obligatoria",
      "CN1_Num" = "Historial de contagio por COVID-19",
      "CN2" = "Reinfección por COVID-19",
      "CN5" = "Método de diagnóstico (examen, casera, nexo)",
      "LC1" = "Afecciones persistentes (COVID prolongado)",
      "V1" = "Vacunación contra COVID-19",
      "V3" = "Cantidad de dosis aplicadas",
      "V4" = "Disposición a aplicarse dosis de refuerzo",
      "GB1" = "Consulta médica en CCSS (últimos 12 meses)",
      "GB7" = "Uso de servicios médicos privados (últimos 12 meses)",
      "GB13" = "Percepción de incremento en gastos de salud"
    )
  ),
  list(
    id = "mascarillas_jun2022",
    titulo = "Encuesta Nacional sobre Uso de Mascarillas y Vacunación (Junio 2022)",
    periodo = "Mayo–Junio 2022 (tras derogatoria de obligatoriedad)",
    institucion = "Centro de Investigación Observatorio del Desarrollo (CIOdD-UCR)",
    universo = "Población adulta residente en Costa Rica (seguimiento en 5 semanas tras Decreto 43544-S)",
    sav = file.path(sdir, "encuesta_uso_mascarillas_2022/Encuesta_Uso_Mascarillas_Jun2022_anonimizada.sav"),
    csv = file.path(sdir, "encuesta_uso_mascarillas_2022/Encuesta_Uso_Mascarillas_Jun2022_anonimizada.csv"),
    dict = file.path(sdir, "encuesta_uso_mascarillas_2022/diccionario_Encuesta_Uso_Mascarillas_Jun2022.csv"),
    out_csv = "Encuesta_Uso_Mascarillas_Jun2022_anonimizada.csv",
    out_dict = "diccionario_Encuesta_Uso_Mascarillas_Jun2022.csv",
    cruce_vars = c("CS2" = "Sexo", "EdadEnaho" = "Grupo etario", "NivelEduca" = "Nivel educativo", "CS11" = "Provincia", "Semana" = "Semana de campo"),
    preguntas = c(
      "M1" = "Uso actual de mascarilla (junio 2022)",
      "M2" = "Tipo de mascarilla utilizada",
      "M6" = "Nivel de molestia al usar mascarilla en lugares públicos",
      "M8" = "Acuerdo con obligatoriedad de la mascarilla",
      "CN1" = "Contagio previo por COVID-19",
      "V1" = "Vacunación contra COVID-19",
      "V5" = "Cantidad de dosis aplicadas",
      "V3" = "Efectos secundarios tras la vacuna",
      "V8" = "Acuerdo con obligatoriedad de la vacuna",
      "V9" = "Confianza en efectividad y seguridad de la vacuna"
    )
  ),
  list(
    id = "pymes_meic_abr2020",
    titulo = "Encuesta de Impacto COVID-19 en PYMES y Emprendimientos (MEIC–UCR, Abril 2020)",
    periodo = "Abril 2020 (primera fase de cierre sanitario)",
    institucion = "MEIC / CIOdD-UCR / Observatorio de MIPYMES",
    universo = "2,718 micro, pequeñas y medianas empresas de todo el país",
    sav = file.path(sdir, "impacto_economico_meic_bccr/Encuesta_Impacto_COVID19_PYMES_MEIC_Abr2020_anonimizada.sav"),
    csv = file.path(sdir, "impacto_economico_meic_bccr/Encuesta_Impacto_COVID19_PYMES_MEIC_Abr2020_anonimizada.csv"),
    dict = file.path(sdir, "impacto_economico_meic_bccr/diccionario_Encuesta_Impacto_COVID19_PYMES_MEIC.csv"),
    out_csv = "Encuesta_Impacto_COVID19_PYMES_MEIC_Abr2020_anonimizada.csv",
    out_dict = "diccionario_Encuesta_Impacto_COVID19_PYMES_MEIC.csv",
    cruce_vars = c("P6_Sectorecon_micoalquepertenece" = "Sector económico", "P12_Tama_odelaempresa" = "Tamaño de empresa", "Provincia" = "Provincia", "P3_Sexo" = "Sexo de persona propietaria"),
    preguntas = c(
      "P19_Cod" = "Reducción estimada en ventas mensuales",
      "P20_Cu_lser_alareducci_ndeempleadosquepodr_atenersuempre" = "Reducción proyectada en planilla laboral",
      "P30_C_moest_manejandolarelaci_nconlosproveedores" = "Situación de pago con proveedores",
      "P34_Estar_adispuestoatrabajarenformaasociativaconotrasem" = "Disposición a asociatividad empresarial",
      "P35_Encuantoafinanciamientotienecr_ditosactualmenteconal" = "Tenencia actual de créditos financieros",
      "P44_COD" = "Preparación operativa ante contagio de personal",
      "P45_Sehaacogidoaalgunadelasmedidasimplementadasporelgobi" = "Adopción de medidas de alivio gubernamental",
      "P47_DecontinuarlacrisisporelCOVID19_cu_ntotiempoestimaqu" = "Tiempo estimado de supervivencia ante la crisis"
    )
  )
)

to_clean_label <- function(vec) {
  if (inherits(vec, "haven_labelled")) {
    out <- as.character(haven::as_factor(vec, levels = "labels"))
  } else {
    out <- as.character(vec)
  }
  out <- trimws(gsub("\\s+", " ", out))
  out[out == "" | out == "NA"] <- NA_character_
  out
}

encuestas_json <- list()
for (sp in survey_specs) {
  # Copy sanitized microdata + dictionary into producto13
  df_csv <- read_csv(sp$csv, show_col_types = FALSE, guess_max = 5000)
  safe_write_csv(df_csv, file.path(p13_dir, sp$out_csv))
  df_dict <- read_csv(sp$dict, show_col_types = FALSE)
  safe_write_csv(df_dict, file.path(p13_dir, sp$out_dict))

  # Compute interactive distributions from labelled .sav
  sav_df <- read_sav(sp$sav)
  q_list <- list()
  for (qcode in names(sp$preguntas)) {
    if (!qcode %in% names(sav_df)) next
    vals <- to_clean_label(sav_df[[qcode]])
    valid <- vals[!is.na(vals)]
    n_valid <- length(valid)
    tab <- sort(table(valid), decreasing = TRUE)
    # Build general distribution
    dist_all <- lapply(names(tab), function(k) {
      cnt <- as.integer(tab[[k]])
      list(categoria = k, n = cnt, pct = round(100 * cnt / max(1, n_valid), 1))
    })
    # Build cross-tabs for each demographic/sector variable (k>=5 privacy threshold for small cells)
    cruces <- list()
    for (cv in names(sp$cruce_vars)) {
      if (!cv %in% names(sav_df)) next
      gvals <- to_clean_label(sav_df[[cv]])
      keep <- !is.na(vals) & !is.na(gvals)
      if (sum(keep) < 10) next
      ct_df <- tibble(grupo = gvals[keep], respuesta = vals[keep]) %>%
        count(grupo, respuesta, name = "n") %>%
        group_by(grupo) %>%
        mutate(
          total_grupo = sum(n),
          pct = round(100 * n / total_grupo, 1),
          suprimido_k5 = (n > 0 & n < 5)
        ) %>%
        ungroup() %>%
        filter(total_grupo >= 10)
      grupos_unicos <- unique(ct_df$grupo)
      grp_list <- lapply(grupos_unicos, function(g) {
        sub <- ct_df %>% filter(grupo == g) %>% arrange(desc(n))
        list(
          grupo = g,
          total = as.integer(sub$total_grupo[1]),
          items = lapply(seq_len(nrow(sub)), function(i) {
            is_sup <- isTRUE(sub$suprimido_k5[i])
            list(
              categoria = sub$respuesta[i],
              n = if (is_sup) NA else as.integer(sub$n[i]),
              pct = if (is_sup) NA else sub$pct[i],
              suprimido_k5 = is_sup
            )
          })
        )
      })
      cruces[[cv]] <- list(etiqueta = unname(sp$cruce_vars[[cv]]), grupos = grp_list)
    }
    q_list[[length(q_list) + 1]] <- list(
      codigo = qcode,
      titulo = unname(sp$preguntas[[qcode]]),
      n_validos = n_valid,
      distribucion = dist_all,
      cruces = cruces
    )
  }

  # Special Long COVID symptom prevalence for II Encuesta Nacional
  long_covid_sintomas <- NULL
  if (sp$id == "nacional_covid_oct2022") {
    lc_cols <- grep("^LC2_SQ0(0[1-9]|1[0-8])$", names(sav_df), value = TRUE)
    lc_items <- lapply(lc_cols, function(col) {
      lbl <- attr(sav_df[[col]], "label")
      sint <- str_match(paste(lbl, collapse = " "), "^\\[([^\\]]+)\\]")[, 2]
      if (is.na(sint)) sint <- col
      v <- to_clean_label(sav_df[[col]])
      cnt <- sum(v == "Sí", na.rm = TRUE)
      list(codigo = col, sintoma = trimws(sint), n = as.integer(cnt), pct_muestra = round(100 * cnt / nrow(sav_df), 1))
    })
    lc_df <- bind_rows(lapply(lc_items, as_tibble)) %>%
      group_by(sintoma) %>%
      summarise(n = max(n), pct_muestra = max(pct_muestra), .groups = "drop") %>%
      arrange(desc(n)) %>%
      filter(n >= 5)
    long_covid_sintomas <- lapply(seq_len(nrow(lc_df)), function(i) {
      list(sintoma = lc_df$sintoma[i], n = as.integer(lc_df$n[i]), pct_muestra = lc_df$pct_muestra[i])
    })
  }

  encuestas_json[[length(encuestas_json) + 1]] <- list(
    id = sp$id,
    titulo = sp$titulo,
    periodo = sp$periodo,
    institucion = sp$institucion,
    universo = sp$universo,
    n_registros = nrow(sav_df),
    n_variables = ncol(sav_df),
    archivo_csv = sp$out_csv,
    archivo_diccionario = sp$out_dict,
    preguntas = q_list,
    long_covid_sintomas = long_covid_sintomas
  )
}

write_json(encuestas_json, file.path(p13_dir, "encuestas_resumen_interactivo.json"), auto_unbox = TRUE, pretty = FALSE, na = "null")
write_json(encuestas_json, file.path(FRONT_DATA, "encuestas_resumen_interactivo.json"), auto_unbox = TRUE, pretty = FALSE, na = "null")

write_product_readme(
  p13_dir, "producto13_encuestas_nacionales_covid_2022",
  "Encuestas Nacionales COVID-19, Uso de Mascarillas, Actualidades y PYMES (Anonimizadas Ley 8968)",
  "Cuatro encuestas nacionales auditadas y anonimizadas (5,883 registros totales: Actualidades 2021, II Encuesta Nacional COVID-19 Oct 2022, Encuesta Uso de Mascarillas Jun 2022 y Encuesta Impacto PYMES MEIC Abr 2020), acompañadas de sus diccionarios completos y resúmenes interactivos con supresión k>=5 en celdas pequeñas de cruces.",
  "CIOdD-UCR, Escuela de Estadística UCR (EEs-UCR) y MEIC.",
  "2020–2022 · archived (0 PII verificado · Ley N.º 8968)",
  c("Actualidades_2021_anonimizada.csv", "II_Encuesta_Nacional_COVID19_Oct2022_anonimizada.csv",
    "Encuesta_Uso_Mascarillas_Jun2022_anonimizada.csv", "Encuesta_Impacto_COVID19_PYMES_MEIC_Abr2020_anonimizada.csv",
    "diccionario_Actualidades_2021.csv", "diccionario_II_Encuesta_Nacional_COVID19_Oct2022.csv",
    "diccionario_Encuesta_Uso_Mascarillas_Jun2022.csv", "diccionario_Encuesta_Impacto_COVID19_PYMES_MEIC.csv",
    "encuestas_resumen_interactivo.json"),
  "Bases depuradas por `00_protocolo_anonimizacion_ley8968.R` sin teléfonos, correos, nombres ni direcciones. Las celdas de cruces bivariados con 1 <= n < 5 se suprimen en el visor."
)
record_test("P13_ENCUESTAS_4", length(encuestas_json) == 4 && sum(vapply(encuestas_json, function(x) x$n_registros, integer(1))) == 5883,
            sprintf("4 encuestas procesadas (%d registros totales, %d preguntas interactivas)",
                    sum(vapply(encuestas_json, function(x) x$n_registros, integer(1))),
                    sum(vapply(encuestas_json, function(x) length(x$preguntas), integer(1)))))

# ==============================================================================
# PRODUCTO 14 — IMPACTO ECONÓMICO (BCCR/MEIC) Y AVPP CANTONAL/NACIONAL
# ==============================================================================
cat("\n>>> Generando producto14_impacto_economico_meic_y_avpp...\n")
p14_dir <- file.path(OUT, "producto14_impacto_economico_meic_y_avpp")
dir.create(p14_dir, recursive = TRUE, showWarnings = FALSE)

avpp_path <- file.path(CODIGO, "02_modelos_epidemiologicos_r/AVPP/Tasas_AVPP_por_cantón.xlsx")
read_avpp_sh <- function(sh) {
  suppressMessages(read_excel(avpp_path, sheet = sh)) %>%
    transmute(
      periodo = sh,
      canton = trimws(as.character(`Cantón`)),
      anio_dato = trimws(as.character(`Año`)),
      avpp_total = suppressWarnings(as.numeric(AVPP)),
      tasa_avpp_100k = suppressWarnings(as.numeric(`Tasa AVPP`)),
      media_avpp_defuncion = suppressWarnings(as.numeric(`Media AVPP`)),
      defunciones = suppressWarnings(as.numeric(Defunciones))
    ) %>%
    filter(!is.na(canton), !is.na(avpp_total))
}
avpp_canton <- bind_rows(read_avpp_sh("2020"), read_avpp_sh("2021"), read_avpp_sh("TOTAL"))
avpp_pais <- suppressMessages(read_excel(avpp_path, sheet = "PAIS")) %>%
  transmute(
    anio = trimws(as.character(`Año`)),
    avpp_nacional = suppressWarnings(as.numeric(AVPP)),
    tasa_avpp_100k = suppressWarnings(as.numeric(`Tasa/100k`)),
    media_avpp = suppressWarnings(as.numeric(Media))
  ) %>%
  filter(!is.na(anio), !is.na(avpp_nacional))

# BCCR/MEIC CIIU 4 dígitos por cantón
ciiu_path <- file.path(DATOS, "06_encuestas_y_estudios_sectoriales/impacto_economico_meic_bccr/Copia de Banco Central _ Acti CIIU_ 4 digitos por cantón-Sectores-Protocolos.xlsx")
ciiu_clean <- suppressMessages(read_excel(ciiu_path, sheet = "DATOS")) %>%
  transmute(
    ciiu_bccr = trimws(as.character(`CIIU BCCR`)),
    provincia = trimws(as.character(Provincia)),
    canton = trimws(as.character(`Cantón`)),
    sector_meic = trimws(as.character(`Sector  MEIC`)),
    subsector_meic = trimws(as.character(`Subsector MEIC`)),
    descripcion_actividad = trimws(as.character(`Descripción 4`)),
    unidades_juridicas = suppressWarnings(as.numeric(`Cantidad de UJ_NT`)),
    trabajadores_estimados = suppressWarnings(as.numeric(Suma_NT))
  ) %>%
  filter(!is.na(canton), !is.na(sector_meic))

# Afectación macroeconómica (IMAE, IPC, SINPE)
afec_path <- file.path(DATOS, "02_indices_y_riesgo/indice_afectacion_economica/Afectación.xlsx")
imae_df <- suppressMessages(read_excel(afec_path, sheet = "IMAE")) %>%
  transmute(
    indicador = "IMAE",
    anio = suppressWarnings(as.integer(`Año`)),
    mes = trimws(as.character(Mes)),
    nivel = suppressWarnings(as.numeric(Nivel)),
    variacion_interanual_pct = suppressWarnings(as.numeric(`Variación interanual (%)`))
  ) %>% filter(!is.na(anio))

ipc_df <- suppressMessages(read_excel(afec_path, sheet = "IPConsumidor")) %>%
  transmute(
    indicador = "IPC",
    anio = suppressWarnings(as.integer(`Año`)),
    mes = trimws(as.character(Mes)),
    nivel = suppressWarnings(as.numeric(Nivel)),
    variacion_interanual_pct = suppressWarnings(as.numeric(`Variación interanual (%)`))
  ) %>% filter(!is.na(anio))

macro_afec <- bind_rows(imae_df, ipc_df) %>% arrange(indicador, anio)

safe_write_csv(avpp_canton, file.path(p14_dir, "avpp_cantonal_2020_2021.csv"))
safe_write_csv(avpp_pais, file.path(p14_dir, "avpp_nacional_resumen.csv"))
safe_write_csv(ciiu_clean, file.path(p14_dir, "bccr_meic_actividades_ciiu_canton.csv"))
safe_write_csv(macro_afec, file.path(p14_dir, "indicadores_macro_afectacion_economica.csv"))
safe_write_csv(avpp_canton, file.path(FRONT_DATA, "avpp_cantonal_2020_2021.csv"))

write_product_readme(
  p14_dir, "producto14_impacto_economico_meic_y_avpp",
  "Impacto Económico Sectorial (BCCR/MEIC) y Años de Vida Potencialmente Perdidos (AVPP)",
  "Tasas cantonales y nacionales de Años de Vida Potencialmente Perdidos (AVPP) por COVID-19 (2020–2021), estructura productiva CIIU a 4 dígitos por cantón (BCCR/MEIC) e indicadores macroeconómicos mensuales de afectación (IMAE e IPC).",
  "Banco Central de Costa Rica (BCCR), MEIC, INEC, Ministerio de Salud y CIOdD-UCR.",
  "2020–2021 · archived",
  c("avpp_cantonal_2020_2021.csv", "avpp_nacional_resumen.csv",
    "bccr_meic_actividades_ciiu_canton.csv", "indicadores_macro_afectacion_economica.csv")
)
record_test("P14_ECONOMIA_AVPP", nrow(avpp_canton) >= 150 && nrow(ciiu_clean) > 500,
            sprintf("AVPP cantonal=%d filas (%d nacionales), CIIU=%d filas, Macro=%d filas",
                    nrow(avpp_canton), nrow(avpp_pais), nrow(ciiu_clean), nrow(macro_afec)))

# ==============================================================================
# PRODUCTO 16 — OPINIÓN PÚBLICA EN REDES SOCIALES (AGREGADO NO NOMINAL)
# ==============================================================================
cat("\n>>> Generando producto16_opinion_publica_redes_agregado...\n")
p16_dir <- file.path(OUT, "producto16_opinion_publica_redes_agregado")
dir.create(p16_dir, recursive = TRUE, showWarnings = FALSE)

fb_raw <- suppressMessages(read_excel(file.path(CODIGO, "04_redes_sociales_duckdb/comentrios_fb.xlsx")))
tw_raw <- suppressMessages(read_excel(file.path(CODIGO, "04_redes_sociales_duckdb/comentrios_tw.xlsx")))

# Twitter daily aggregate (strictly non-nominal: zero handles, zero raw tweet text)
tw_agg <- tw_raw %>%
  mutate(fecha = as.Date(substr(as.character(tweet_datetime), 1, 10))) %>%
  filter(!is.na(fecha)) %>%
  group_by(fecha) %>%
  summarise(
    publicaciones = n(),
    retweets_tot = sum(suppressWarnings(as.numeric(Retweets)), na.rm = TRUE),
    quotes_tot = sum(suppressWarnings(as.numeric(Quotes)), na.rm = TRUE),
    likes_tot = sum(suppressWarnings(as.numeric(Likes)), na.rm = TRUE),
    bookmarks_tot = sum(suppressWarnings(as.numeric(Bookmark)), na.rm = TRUE),
    comentarios_tot = sum(suppressWarnings(as.numeric(comments)), na.rm = TRUE),
    .groups = "drop"
  ) %>%
  arrange(fecha)

# Facebook thematic aggregate (strictly non-nominal: drops usuario_nombre, usuario_url, raw texto)
txt_fb <- tolower(coalesce(as.character(fb_raw$texto), ""))
fb_temas <- tibble(
  tema = c("Vacunación y dosis", "Mascarillas y protocolos", "Restricciones y cierre",
           "Salud, casos y hospitales", "Economía y empleo", "Educación y escuelas"),
  menciones_comentarios = c(
    sum(grepl("vacun|dosis|pfizer|astrazeneca|inmun", txt_fb)),
    sum(grepl("mascarill|cubreboc|protocolo|alcohol|distanc", txt_fb)),
    sum(grepl("restricc|cierre|placa|multa|aforo|cuarentena", txt_fb)),
    sum(grepl("caso|hospital|uci|fallec|muert|contagi|salud|ccss|virus|covid", txt_fb)),
    sum(grepl("econom|emple|trabaj|negoci|pyme|plat|diner|crisis|comerci", txt_fb)),
    sum(grepl("escuel|colegi|clase|mep|estudiant|educac|niñ", txt_fb))
  )
) %>%
  mutate(
    total_corpus_fb = nrow(fb_raw),
    pct_corpus_fb = round(100 * menciones_comentarios / max(1, nrow(fb_raw)), 1)
  ) %>%
  arrange(desc(menciones_comentarios))

redes_consolidado <- tibble(
  plataforma = c("Facebook (corpus temático)", "Twitter / X (métricas de interacción)"),
  registros_fuente = c(nrow(fb_raw), nrow(tw_raw)),
  publicaciones_unicas = c(length(unique(fb_raw$post_id)), length(unique(tw_raw$post_id))),
  interacciones_totales = c(nrow(fb_raw), sum(tw_agg$retweets_tot + tw_agg$likes_tot + tw_agg$comentarios_tot, na.rm = TRUE)),
  tratamiento_privacidad = c(
    "Agregado temático 100% no nominal (eliminados usuario_nombre, usuario_url y texto literal)",
    "Agregado diario de métricas cuantitativas (sin nombres de cuenta ni texto literal)"
  )
)

safe_write_csv(tw_agg, file.path(p16_dir, "redes_twitter_agregado_diario.csv"))
safe_write_csv(fb_temas, file.path(p16_dir, "redes_facebook_agregado_tematico.csv"))
safe_write_csv(redes_consolidado, file.path(p16_dir, "redes_resumen_consolidado.csv"))
safe_write_csv(redes_consolidado, file.path(FRONT_DATA, "redes_resumen_consolidado.csv"))

write_product_readme(
  p16_dir, "producto16_opinion_publica_redes_agregado",
  "Opinión Pública en Redes Sociales — Agregados No Nominales (Facebook y Twitter/X)",
  "Métricas agregadas diarias de interacción en Twitter/X y frecuencias temáticas agregadas del corpus de monitoreo en Facebook desarrolladas por el módulo ETL de redes sociales del CIOdD-UCR.",
  "Monitoreo de redes sociales del proyecto CIOdD-UCR (`02_CODIGO_Y_MODELOS/04_redes_sociales_duckdb/`).",
  "2020–2023 · archived (100% agregado no nominal · Ley N.º 8968)",
  c("redes_twitter_agregado_diario.csv", "redes_facebook_agregado_tematico.csv", "redes_resumen_consolidado.csv"),
  "Por cumplimiento estricto de la Ley N.º 8968 de Costa Rica, se eliminaron todos los nombres de usuario, URLs de perfil y textos literales de comentarios; únicamente se publican estadísticas agregadas."
)
record_test("P16_REDES_AGREGADO", nrow(tw_agg) >= 5 && nrow(fb_temas) == 6,
            sprintf("TW=%d días (%d pubs), FB=%d categorías temáticas sobre %d comentarios (0 PII)",
                    nrow(tw_agg), nrow(tw_raw), nrow(fb_temas), nrow(fb_raw)))

# ==============================================================================
# INSUMOS ADICIONALES FRONTEND FASE 3: HNN PEDIÁTRICO + MINSA k>=5 + GALERÍA
# ==============================================================================
cat("\n>>> Preparando insumos frontend Fase 3 (HNN, MINSA k>=5 y Galería Histórica)...\n")

# 1. HNN pediátrico (desde producto04)
hnn_src <- file.path(OUT, "producto04_serie_semanal_post_apagon/hospitalizacion_pediatrica_hnn.csv")
hnn_df <- read_csv(hnn_src, show_col_types = FALSE) %>%
  filter(!is.na(fecha)) %>%
  mutate(
    pct_hnn_del_total = round(ifelse(!is.na(hosp_total) & hosp_total > 0 & !is.na(hnn_total), 100 * hnn_total / hosp_total, NA_real_), 2),
    pct_hnn_uci_del_total = round(ifelse(!is.na(hosp_uci) & hosp_uci > 0 & !is.na(hnn_uci), 100 * hnn_uci / hosp_uci, NA_real_), 2)
  )
safe_write_csv(hnn_df, file.path(FRONT_DATA, "hospitalizacion_pediatrica_hnn.csv"))

# 2. Tablas MINSA k>=5 (4 tablas auditadas)
minsa_k5_dir <- file.path(DATOS, "01_serie_nacional_cantonal_distrital/agregados_k_anonimos_minsa")
k5_map <- c(
  "minsa_casos_factores_riesgo_edad_k5.csv" = "minsa_k5_factores_riesgo.csv",
  "minsa_casos_vacunacion_2021_2022_k5.csv" = "minsa_k5_vacunacion.csv",
  "minsa_casos_se_provincia_sexo_grupoedad_k5.csv" = "minsa_k5_se_provincia.csv",
  "minsa_casos_trimestre_canton_sexo_grupoedad_k5.csv" = "minsa_k5_trimestre_canton.csv"
)
k5_counts <- integer(0)
for (src_nm in names(k5_map)) {
  d <- read_csv(file.path(minsa_k5_dir, src_nm), show_col_types = FALSE)
  safe_write_csv(d, file.path(FRONT_DATA, k5_map[[src_nm]]))
  k5_counts <- c(k5_counts, nrow(d))
}
record_test("MINSA_K5_FRONT", length(k5_counts) == 4 && all(k5_counts > 0),
            sprintf("4 tablas MINSA k>=5 sincronizadas (%s filas)", paste(k5_counts, collapse = "/")))

# 3. Índice curado de Galería de Mapas e Infografías Históricas
# Incluye los 12 cortes de Corredores Distritales + Índice de Riesgo/Sociosanitario + Morbimortalidad/Rt + Infografías destacadas
gallery_items <- list()
add_gallery_item <- function(rel_path, titulo, coleccion, corte, fecha_str, tipo, descripcion) {
  full_p <- file.path(PORTAL, rel_path)
  if (!file.exists(full_p)) return()
  sz_kb <- round(file.info(full_p)$size / 1024, 1)
  gallery_items[[length(gallery_items) + 1]] <<- list(
    t = titulo,
    col = coleccion,
    corte = corte,
    d = fecha_str,
    y = substr(fecha_str, 1, 4),
    tipo = tipo,
    desc = descripcion,
    kb = sz_kb,
    rel = rel_path
  )
}

# 3a. 12 cortes cronológicos de Corredores Distritales
cor_dirs <- list(
  list(dir = "Corredores 05 Octubre", corte = "Corte 01 · 05 oct 2020", d = "2020-10-05"),
  list(dir = "Corredores 16 Octubre", corte = "Corte 02 · 16 oct 2020", d = "2020-10-16"),
  list(dir = "Corredores 30 Octubre", corte = "Corte 03 · 30 oct 2020", d = "2020-10-30"),
  list(dir = "Corredores 13 Noviembre", corte = "Corte 04 · 13 nov 2020", d = "2020-11-13"),
  list(dir = "Corredores al 11 Diciembre", corte = "Corte 05 · 11 dic 2020", d = "2020-12-11"),
  list(dir = "Corredores 25 Enero", corte = "Corte 06 · 25 ene 2021", d = "2021-01-25"),
  list(dir = "Corredores al 17 Febrero", corte = "Corte 07 · 17 feb 2021", d = "2021-02-17"),
  list(dir = "Corredores 16 Marzo", corte = "Corte 08 · 16 mar 2021", d = "2021-03-16"),
  list(dir = "Corrredores 19 abril", corte = "Corte 09 · 19 abr 2021", d = "2021-04-19"),
  list(dir = "Corredores al 14 Junio", corte = "Corte 10 · 14 jun 2021", d = "2021-06-14"),
  list(dir = "Corredores 15 Setiembre", corte = "Corte 11 · 15 set 2021", d = "2021-09-15"),
  list(dir = "Corredores 4 Noviembre", corte = "Corte 12 · 04 nov 2021", d = "2021-11-04")
)
for (cd in cor_dirs) {
  dpath <- file.path(SIG, "04_mapas_corredores_distritales", cd$dir)
  if (!dir.exists(dpath)) next
  imgs <- sort(list.files(dpath, pattern = "\\.(png|jpg|jpeg|gif)$", ignore.case = TRUE))
  # Pick curated representative maps per cut (up to 6 clear images/gifs)
  for (im in head(imgs, 6)) {
    ext <- tolower(tools::file_ext(im))
    add_gallery_item(
      file.path("04_CARTOGRAFIA_Y_SIG/04_mapas_corredores_distritales", cd$dir, im),
      paste0(cd$corte, " — ", tools::file_path_sans_ext(im)),
      "Corredores Distritales (12 Cortes)",
      cd$corte,
      cd$d,
      ifelse(ext == "gif", "Animación GIF", "Mapa Cartográfico"),
      paste0("Cartografía distrital de transmisión en corredores prioritarios (", cd$corte, ").")
    )
  }
}

# 3b. Mapas Índice de Riesgo y Sociosanitario (2021–2022)
riesgo_dir <- file.path(SIG, "03_mapas_indice_riesgo_y_gifs")
riesgo_imgs <- sort(list.files(riesgo_dir, pattern = "\\.(png|jpg|jpeg|gif)$", ignore.case = TRUE))
for (im in riesgo_imgs) {
  ext <- tolower(tools::file_ext(im))
  dt <- as.character(as.Date(file.info(file.path(riesgo_dir, im))$mtime))
  yr <- ifelse(grepl("2021", im), "2021-01-10", ifelse(grepl("2022", im), "2022-05-30", dt))
  add_gallery_item(
    file.path("04_CARTOGRAFIA_Y_SIG/03_mapas_indice_riesgo_y_gifs", im),
    tools::file_path_sans_ext(im),
    "Índice de Riesgo y Sociosanitario",
    "Serie 2021–2022",
    yr,
    ifelse(ext == "gif", "Animación GIF", "Mapa de Riesgo"),
    "Mapa oficial del Índice de Riesgo de Contagio o Índice Sociosanitario elaborado por CIOdD-UCR."
  )
}

# 3c. Mapas de Morbilidad, Mortalidad y Rt
mm_dir <- file.path(SIG, "05_mapas_mortalidad_morbilidad_y_rt")
mm_imgs <- sort(list.files(mm_dir, pattern = "\\.(png|jpg|jpeg|gif)$", ignore.case = TRUE))
# Keep human-named curated maps (skip numeric-hash filenames)
mm_curated <- mm_imgs[!grepl("^-?\\d+\\.(jpg|jpeg|png)$", mm_imgs, ignore.case = TRUE)]
for (im in head(mm_curated, 45)) {
  dt <- as.character(as.Date(file.info(file.path(mm_dir, im))$mtime))
  add_gallery_item(
    file.path("04_CARTOGRAFIA_Y_SIG/05_mapas_mortalidad_morbilidad_y_rt", im),
    tools::file_path_sans_ext(im),
    "Morbilidad, Mortalidad y Rt",
    "Cortes 2020–2022",
    dt,
    "Mapa Epidemiológico",
    "Mapa territorial de tasas de morbilidad, mortalidad acumulada o tasa de reproducción efectiva (Rt)."
  )
}

# 3d. Infografías y gráficos históricos destacados (06_MEMORIA)
inf_dir <- file.path(MEM, "05_graficos_infografias_y_gifs")
inf_imgs <- sort(list.files(inf_dir, pattern = "\\.(png|jpg|jpeg|gif)$", ignore.case = TRUE))
# Skip Facebook raw numeric photo IDs and generic UCR logo duplicates
inf_curated <- inf_imgs[!grepl("^(\\d+_\\d+|WhatsApp|1200px-|photo_)", inf_imgs, ignore.case = TRUE)]
for (im in head(inf_curated, 45)) {
  ext <- tolower(tools::file_ext(im))
  dt <- as.character(as.Date(file.info(file.path(inf_dir, im))$mtime))
  add_gallery_item(
    file.path("06_MEMORIA_AUDIOVISUAL_Y_GRAFICOS/05_graficos_infografias_y_gifs", im),
    tools::file_path_sans_ext(im),
    "Infografías y Gráficos Históricos",
    "Divulgación CIOdD-UCR",
    dt,
    ifelse(ext == "gif", "Animación GIF", "Infografía Histórica"),
    "Gráfico o infografía divulgativa producida durante el monitoreo de la pandemia COVID-19 en Costa Rica."
  )
}

# Also include Congress 2-year infographics
c2_dir <- file.path(MEM, "02_congreso_2_anios_covid")
c2_imgs <- sort(list.files(c2_dir, pattern = "^CIOdD_.*\\.(png|jpg|jpeg)$", ignore.case = TRUE))
for (im in head(c2_imgs, 15)) {
  add_gallery_item(
    file.path("06_MEMORIA_AUDIOVISUAL_Y_GRAFICOS/02_congreso_2_anios_covid", im),
    gsub("_", " ", tools::file_path_sans_ext(im)),
    "Congreso 2 Años COVID-19",
    "Marzo 2022",
    "2022-03-06",
    "Infografía de Congreso",
    "Material gráfico oficial del Congreso Internacional 2 Años de Pandemia COVID-19 en Costa Rica."
  )
}

write_json(gallery_items, file.path(FRONT_DATA, "galeria_mapas_infografias.json"), auto_unbox = TRUE, pretty = FALSE)
record_test("GALERIA_MAPAS_INFOGRAFIAS", length(gallery_items) >= 120,
            sprintf("Galería curada con %d mapas, cortes de corredores e infografías históricas", length(gallery_items)))

# ==============================================================================
# RESUMEN FINAL DE VALIDACIÓN FASE 3
# ==============================================================================
resumen_f3 <- list(
  fecha_ejecucion = format(Sys.time(), "%Y-%m-%d %H:%M:%S"),
  fase = "Fase 3 (Productos 09-14, 16 + HNN + MINSA k>=5 + Galeria)",
  total_pruebas = length(tests_log),
  pruebas_aprobadas = sum(vapply(tests_log, function(x) x$passed, logical(1))),
  todas_aprobadas = all(vapply(tests_log, function(x) x$passed, logical(1))),
  detalle = tests_log
)
write_json(resumen_f3, file.path(OUT, "resumen_validacion_etl_fase3.json"), auto_unbox = TRUE, pretty = TRUE)
write_json(resumen_f3, file.path(FRONT_DATA, "resumen_validacion_etl_fase3.json"), auto_unbox = TRUE, pretty = TRUE)

cat("\n======================================================================\n")
cat(sprintf("ETL FASE 3 FINALIZADO: %d/%d pruebas aprobadas\n", resumen_f3$pruebas_aprobadas, resumen_f3$total_pruebas))
cat("======================================================================\n")
if (!resumen_f3$todas_aprobadas) quit(status = 1)

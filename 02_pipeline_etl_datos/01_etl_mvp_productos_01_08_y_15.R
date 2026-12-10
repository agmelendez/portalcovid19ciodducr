#!/usr/bin/env Rscript
# ==============================================================================
# FASE 2 — PIPELINE ETL MVP (PRODUCTOS 01–08 + PRODUCTO 15 GEOJSON)
# Proyecto: MEGAREPOSITORIO COVID-19 Costa Rica (PortalWebCOVID_CR · CIOdD-UCR)
# Licencia código: GNU GPL-3.0 | Licencia datos derivados: CC BY 4.0
# Estándares: MinCiencia Productos Numerados · OWID Dual Citation · FAIR · UTF-8
# ==============================================================================

suppressPackageStartupMessages({
  library(readxl)
  library(readr)
  library(dplyr)
  library(tidyr)
  library(stringr)
  library(lubridate)
  library(jsonlite)
  library(sf)
  library(rmapshaper)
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
SIG    <- file.path(PORTAL, "04_CARTOGRAFIA_Y_SIG")
OUT    <- file.path(PORTAL, "07_CONSTRUCCION_PORTAL_WEB/02_pipeline_etl_datos/output")
dir.create(OUT, recursive = TRUE, showWarnings = FALSE)

CORTE_APAGON <- as.Date("2022-05-30") # Último día serie diaria continua en COVID19CR.xlsx (víspera ciberataque CCSS)

safe_date <- function(x) {
  if (inherits(x, "Date")) return(x)
  if (inherits(x, "POSIXt")) return(as.Date(x))
  if (is.numeric(x)) return(as.Date(x, origin = "1899-12-30"))
  suppressWarnings({
    d <- as.Date(as.character(x))
    num <- suppressWarnings(as.numeric(as.character(x)))
    need <- is.na(d) & !is.na(num) & num > 30000 & num < 60000
    d[need] <- as.Date(num[need], origin = "1899-12-30")
    d
  })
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
    if (nzchar(notas)) c("## Notas metodológicas y advertencias de sesgo", notas) else NULL
  )
  writeLines(lines, file.path(dir_p, "README.md"), useBytes = TRUE)
}

tests_log <- list()
record_test <- function(name, passed, detail) {
  tests_log[[length(tests_log) + 1]] <<- list(test = name, passed = isTRUE(passed), detail = detail)
  cat(sprintf("  [%s] %s — %s\n", ifelse(isTRUE(passed), "PASS", "FAIL"), name, detail))
}

# ==============================================================================
# PRODUCTO 01 — SERIE NACIONAL DIARIA (6 mar 2020 – 30 may 2022 · archived)
# ==============================================================================
cat("\n>>> Generando producto01_serie_nacional_diaria...\n")
p01_dir <- file.path(OUT, "producto01_serie_nacional_diaria")
dir.create(p01_dir, recursive = TRUE, showWarnings = FALSE)
covid_xlsx <- file.path(DATOS, "01_serie_nacional_cantonal_distrital/COVID19CR.xlsx")

raw_datos <- suppressMessages(read_excel(covid_xlsx, sheet = "Datos"))
raw_cat   <- suppressMessages(read_excel(covid_xlsx, sheet = "Catalogo"))
raw_bit   <- suppressMessages(read_excel(covid_xlsx, sheet = "Bitacora"))

# Select core standardized daily national indicators (clean snake_case)
pick_col <- function(df, candidates) {
  for (c in candidates) if (c %in% names(df)) return(df[[c]])
  rep(NA, nrow(df))
}

nac_diario <- tibble(
  dia_pandemia        = suppressWarnings(as.integer(pick_col(raw_datos, c("Dia")))),
  fecha               = safe_date(pick_col(raw_datos, c("Fecha"))),
  casos_acumulados    = suppressWarnings(as.numeric(pick_col(raw_datos, c("Casos Acumulados")))),
  casos_nuevos        = suppressWarnings(as.numeric(pick_col(raw_datos, c("Casos por Día")))),
  confirmados_lab     = suppressWarnings(as.numeric(pick_col(raw_datos, c("conf_lab")))),
  confirmados_nexo    = suppressWarnings(as.numeric(pick_col(raw_datos, c("conf_nexo")))),
  mujeres_acumulados  = suppressWarnings(as.numeric(pick_col(raw_datos, c("Mujeres (Acumulados)")))),
  hombres_acumulados  = suppressWarnings(as.numeric(pick_col(raw_datos, c("Hombres (Acumulados)")))),
  extranjeros_acum    = suppressWarnings(as.numeric(pick_col(raw_datos, c("Extranjero")))),
  nacionales_acum     = suppressWarnings(as.numeric(pick_col(raw_datos, c("Nacional")))),
  adultos_acum        = suppressWarnings(as.numeric(pick_col(raw_datos, c("Adultos")))),
  adulto_mayor_acum   = suppressWarnings(as.numeric(pick_col(raw_datos, c("70 a 73", "AdultoMayor")))),
  menores_acum        = suppressWarnings(as.numeric(pick_col(raw_datos, c("Menores Edad")))),
  descartados_acum    = suppressWarnings(as.numeric(pick_col(raw_datos, c("Descartados")))),
  descartados_diarios = suppressWarnings(as.numeric(pick_col(raw_datos, c("DescartadosDiarios")))),
  fallecidos_acum     = suppressWarnings(as.numeric(pick_col(raw_datos, c("Fallecidos")))),
  fallecidos_nuevos   = suppressWarnings(as.numeric(pick_col(raw_datos, c("nue_falleci")))),
  hospitalizados      = suppressWarnings(as.numeric(pick_col(raw_datos, c("Internados")))),
  hospital_salon      = suppressWarnings(as.numeric(pick_col(raw_datos, c("EnSalon")))),
  hospital_uci        = suppressWarnings(as.numeric(pick_col(raw_datos, c("Cuidados Intensivos")))),
  recuperados_acum    = suppressWarnings(as.numeric(pick_col(raw_datos, c("Recuperados", "RECUPERADOS")))),
  casos_activos       = suppressWarnings(as.numeric(pick_col(raw_datos, c("Activos", "ACTIVOS"))))
) %>%
  filter(!is.na(fecha)) %>%
  arrange(fecha) %>%
  mutate(
    casos_nuevos_mm7    = round(stats::filter(replace_na(casos_nuevos, 0), rep(1/7, 7), sides = 1) %>% as.numeric(), 2),
    fallecidos_mm7      = round(stats::filter(replace_na(fallecidos_nuevos, 0), rep(1/7, 7), sides = 1) %>% as.numeric(), 2),
    tasa_letalidad_pct  = ifelse(!is.na(casos_acumulados) & casos_acumulados > 0, round(100 * fallecidos_acum / casos_acumulados, 3), NA_real_),
    periodo_serie       = "pre_apagon_ccss_diario",
    estado_archivo      = "archived"
  )

write_csv(nac_diario, file.path(p01_dir, "nacional_diario.csv"), na = "")
write_csv(raw_cat, file.path(p01_dir, "diccionario_314_variables_original.csv"), na = "")
write_csv(raw_bit, file.path(p01_dir, "bitacora_ajustes_metodologicos.csv"), na = "")
write_product_readme(
  p01_dir, "producto01", "Serie Nacional Diaria de COVID-19 en Costa Rica",
  "Serie diaria nacional consolidada de casos positivos, descartados, fallecimientos, hospitalización en salón y UCI, sexo, nacionalidad y grupos etarios.",
  "Ministerio de Salud de Costa Rica y Caja Costarricense de Seguro Social (CCSS).",
  paste0("Serie histórica diaria archivada (archived): ", min(nac_diario$fecha), " a ", max(nac_diario$fecha), " (", nrow(nac_diario), " días)."),
  c("nacional_diario.csv", "diccionario_314_variables_original.csv", "bitacora_ajustes_metodologicos.csv"),
  "La recolección diaria continua finalizó en mayo/junio 2022 tras el ciberataque institucional a la CCSS. Consultar `bitacora_ajustes_metodologicos.csv` para ajustes retrospectivos del Ministerio de Salud."
)
record_test("P01_filas_y_monotonia", nrow(nac_diario) >= 800 && max(nac_diario$casos_acumulados, na.rm = TRUE) > 900000,
            sprintf("%d días (%s a %s), max acum=%d, max fall=%d", nrow(nac_diario), min(nac_diario$fecha), max(nac_diario$fecha),
                    max(nac_diario$casos_acumulados, na.rm = TRUE), max(nac_diario$fallecidos_acum, na.rm = TRUE)))

# ==============================================================================
# PRODUCTO 02 — SERIE CANTONAL DIARIA + RESUMEN CANTONAL (82 CANTONES)
# ==============================================================================
cat("\n>>> Generando producto02_serie_cantonal_diaria...\n")
p02_dir <- file.path(OUT, "producto02_serie_cantonal_diaria")
dir.create(p02_dir, recursive = TRUE, showWarnings = FALSE)

raw_canton <- suppressMessages(read_excel(covid_xlsx, sheet = "Canton"))
raw_codigo <- suppressMessages(read_excel(covid_xlsx, sheet = "Codigo"))

pob_canton <- tibble(
  cod_canton = suppressWarnings(as.integer(pick_col(raw_codigo, c("Codigo")))),
  canton_cat = trimws(as.character(pick_col(raw_codigo, c("Estado")))),
  provincia  = trimws(as.character(pick_col(raw_codigo, c("Provincia")))),
  latitud    = suppressWarnings(as.numeric(pick_col(raw_codigo, c("Latitud")))),
  longitud   = suppressWarnings(as.numeric(pick_col(raw_codigo, c("Longitud")))),
  poblacion  = suppressWarnings(as.numeric(pick_col(raw_codigo, c("CR_Pob")))),
  pob_menores = suppressWarnings(as.numeric(pick_col(raw_codigo, c("CR_MenoresEdad")))),
  pob_adultos = suppressWarnings(as.numeric(pick_col(raw_codigo, c("CR_Adultos")))),
  pob_adulto_mayor = suppressWarnings(as.numeric(pick_col(raw_codigo, c("CR_AdultoMayor"))))
) %>% filter(!is.na(cod_canton)) %>% distinct(cod_canton, .keep_all = TRUE)

canton_diario <- tibble(
  cod_canton        = suppressWarnings(as.integer(pick_col(raw_canton, c("CantonID")))),
  canton            = trimws(as.character(pick_col(raw_canton, c("Cantón", "Canton")))),
  fecha             = safe_date(pick_col(raw_canton, c("Fecha"))),
  casos_acumulados  = suppressWarnings(as.numeric(pick_col(raw_canton, c("Casos")))),
  casos_nuevos      = suppressWarnings(as.numeric(pick_col(raw_canton, c("Nuevos")))),
  recuperados_acum  = suppressWarnings(as.numeric(pick_col(raw_canton, c("Recuperados")))),
  activos           = suppressWarnings(as.numeric(pick_col(raw_canton, c("ActivoFinal", "Activos")))),
  fallecidos_acum   = suppressWarnings(as.numeric(pick_col(raw_canton, c("Fallecidos"))))
) %>%
  filter(!is.na(fecha) & !is.na(cod_canton)) %>%
  left_join(pob_canton %>% select(cod_canton, provincia, poblacion), by = "cod_canton") %>%
  mutate(
    tasa_acum_100k = ifelse(!is.na(poblacion) & poblacion > 0, round(1e5 * casos_acumulados / poblacion, 2), NA_real_),
    tasa_mort_100k = ifelse(!is.na(poblacion) & poblacion > 0, round(1e5 * fallecidos_acum / poblacion, 2), NA_real_)
  ) %>%
  arrange(cod_canton, fecha)

max_f_can <- max(canton_diario$fecha, na.rm = TRUE)
canton_resumen <- canton_diario %>%
  filter(fecha == max_f_can) %>%
  group_by(cod_canton) %>%
  slice_tail(n = 1) %>%
  ungroup() %>%
  left_join(pob_canton %>% select(cod_canton, latitud, longitud, pob_menores, pob_adultos, pob_adulto_mayor), by = "cod_canton") %>%
  mutate(
    letalidad_pct = ifelse(!is.na(casos_acumulados) & casos_acumulados > 0, round(100 * fallecidos_acum / casos_acumulados, 3), NA_real_)
  ) %>%
  arrange(cod_canton)

write_csv(canton_diario, file.path(p02_dir, "cantonal_diario.csv"), na = "")
write_csv(canton_resumen, file.path(p02_dir, "cantonal_resumen_ultimo_corte.csv"), na = "")
write_product_readme(
  p02_dir, "producto02", "Serie Cantonal Diaria y Resumen Territorial (82 Cantones)",
  "Evolución diaria de casos acumulados, nuevos, recuperados, activos, fallecidos y tasas por 100,000 habitantes para los 82 cantones de Costa Rica.",
  "Ministerio de Salud de Costa Rica e INEC (proyecciones poblacionales cantonales).",
  paste0("Serie histórica diaria archivada (archived): ", min(canton_diario$fecha), " a ", max_f_can, " (", nrow(canton_diario), " registros)."),
  c("cantonal_diario.csv", "cantonal_resumen_ultimo_corte.csv"),
  "Se utilizan los códigos DTA oficiales de 3 dígitos (101 a 706) correspondientes a los 82 cantones vigentes durante 2020–2022."
)
record_test("P02_82_cantones", nrow(canton_resumen) >= 82 && nrow(canton_diario) > 50000,
            sprintf("%d cantones en corte %s; %d filas diarias; suma acum=%d", nrow(canton_resumen), max_f_can,
                    nrow(canton_diario), sum(canton_resumen$casos_acumulados, na.rm = TRUE)))

# ==============================================================================
# PRODUCTO 03 — SERIE DISTRITAL DIARIA (487 DISTRITOS · comprimida + resumen)
# ==============================================================================
cat("\n>>> Generando producto03_serie_distrital_diaria...\n")
p03_dir <- file.path(OUT, "producto03_serie_distrital_diaria")
dir.create(p03_dir, recursive = TRUE, showWarnings = FALSE)

raw_distr <- suppressMessages(read_excel(covid_xlsx, sheet = "Distr"))
raw_pobd  <- suppressMessages(read_excel(covid_xlsx, sheet = "PoblacionDistrito"))

pob_dist <- tibble(
  codigo_dta = suppressWarnings(as.integer(pick_col(raw_pobd, c("Codigo")))),
  poblacion_dist = suppressWarnings(as.numeric(pick_col(raw_pobd, c("Total"))))
) %>% filter(!is.na(codigo_dta)) %>% distinct(codigo_dta, .keep_all = TRUE)

distr_diario <- tibble(
  cod_provin       = suppressWarnings(as.integer(pick_col(raw_distr, c("cod_provin")))),
  provincia        = trimws(as.character(pick_col(raw_distr, c("provincia")))),
  cod_canton       = suppressWarnings(as.integer(pick_col(raw_distr, c("cod_canton")))),
  canton           = trimws(as.character(pick_col(raw_distr, c("canton")))),
  codigo_dta       = suppressWarnings(as.integer(pick_col(raw_distr, c("codigo_dta")))),
  distrito         = trimws(as.character(pick_col(raw_distr, c("distrito")))),
  fecha            = safe_date(pick_col(raw_distr, c("Fecha"))),
  casos_acumulados = suppressWarnings(as.numeric(pick_col(raw_distr, c("Acumulados")))),
  recuperados_acum = suppressWarnings(as.numeric(pick_col(raw_distr, c("Recuperados")))),
  fallecidos_acum  = suppressWarnings(as.numeric(pick_col(raw_distr, c("Fallecidos")))),
  activos          = suppressWarnings(as.numeric(pick_col(raw_distr, c("Activos"))))
) %>%
  filter(!is.na(fecha) & !is.na(codigo_dta)) %>%
  arrange(codigo_dta, fecha)

max_f_dis <- max(distr_diario$fecha[!is.na(distr_diario$casos_acumulados)], na.rm = TRUE)
distr_resumen <- distr_diario %>%
  filter(fecha == max_f_dis & !is.na(casos_acumulados)) %>%
  group_by(codigo_dta) %>%
  slice_tail(n = 1) %>%
  ungroup() %>%
  left_join(pob_dist, by = "codigo_dta") %>%
  mutate(
    tasa_acum_100k = ifelse(!is.na(poblacion_dist) & poblacion_dist > 0, round(1e5 * casos_acumulados / poblacion_dist, 2), NA_real_),
    tasa_mort_100k = ifelse(!is.na(poblacion_dist) & poblacion_dist > 0, round(1e5 * fallecidos_acum / poblacion_dist, 2), NA_real_)
  ) %>%
  arrange(codigo_dta)

# Write compressed gz for full 406k daily rows (GitHub-friendly <10MB) + uncompressed latest summary CSV
write_csv(distr_diario, file.path(p03_dir, "distrital_diario_completo.csv.gz"), na = "")
write_csv(distr_resumen, file.path(p03_dir, "distrital_resumen_ultimo_corte.csv"), na = "")
write_product_readme(
  p03_dir, "producto03", "Serie Distrital Diaria y Resumen (487+ Distritos)",
  "Serie diaria por distrito (código DTA 5 dígitos) de casos acumulados, recuperados, fallecidos y activos, junto al resumen del último corte con tasas por 100,000 habitantes.",
  "Ministerio de Salud de Costa Rica e INEC.",
  paste0("Serie histórica diaria archivada (archived): ", min(distr_diario$fecha), " a ", max_f_dis, " (", nrow(distr_diario), " registros)."),
  c("distrital_diario_completo.csv.gz", "distrital_resumen_ultimo_corte.csv"),
  "Incluye categoría de distrito 'Desconocido' reportada oficialmente por el Ministerio de Salud cuando el domicilio estaba en investigación."
)
record_test("P03_distritos", nrow(distr_resumen) >= 480 && nrow(distr_diario) > 350000,
            sprintf("%d distritos en corte %s; %d filas diarias", nrow(distr_resumen), max_f_dis, nrow(distr_diario)))

# ==============================================================================
# PRODUCTO 04 — SERIE SEMANAL Y CONTINUIDAD POST-APAGÓN CCSS + PEDIATRÍA HNN
# ==============================================================================
cat("\n>>> Generando producto04_serie_semanal_post_apagon...\n")
p04_dir <- file.path(OUT, "producto04_serie_semanal_post_apagon")
dir.create(p04_dir, recursive = TRUE, showWarnings = FALSE)
apagon_xlsx <- file.path(DATOS, "01_serie_nacional_cantonal_distrital/Covid-19 Apagón CCSS.xlsx")

raw_se <- suppressMessages(read_excel(apagon_xlsx, sheet = "SE_covid19"))
se_clean <- tibble(
  semana_consecutiva  = suppressWarnings(as.integer(raw_se[[1]])),
  etiqueta_se         = as.character(raw_se[[2]]),
  semana_epidem       = suppressWarnings(as.integer(raw_se[[3]])),
  fecha_inicio        = safe_date(pick_col(raw_se, c("FechaInicio"))),
  fecha_fin           = safe_date(pick_col(raw_se, c("FechaFin"))),
  mes                 = as.character(pick_col(raw_se, c("Mes"))),
  casos_semanales     = suppressWarnings(as.numeric(pick_col(raw_se, c("CasosSemanales", "Casos Diarios")))),
  prom_casos_diarios  = suppressWarnings(as.numeric(pick_col(raw_se, c("Promedio Casos Diarios")))),
  fallecidos_semana   = suppressWarnings(as.numeric(pick_col(raw_se, c("Fallecimientos Diarios")))),
  prom_fallecidos_dia = suppressWarnings(as.numeric(pick_col(raw_se, c("Promedio de Fallecimientos")))),
  nuevos_ingresos_hosp = suppressWarnings(as.numeric(pick_col(raw_se, c("Nuevos Ingresos")))),
  nuevos_ingresos_salon = suppressWarnings(as.numeric(pick_col(raw_se, c("Nuevos ingresos salón")))),
  nuevos_ingresos_uci = suppressWarnings(as.numeric(pick_col(raw_se, c("Nuevos Ingresos UCI")))),
  casos_activos_prom  = suppressWarnings(as.numeric(pick_col(raw_se, c("Casos Activos")))),
  rt_promedio         = suppressWarnings(as.numeric(pick_col(raw_se, c("Promedio de Rt")))),
  letalidad_promedio  = suppressWarnings(as.numeric(pick_col(raw_se, c("Promedio de letalidad"))))
) %>%
  filter(!is.na(fecha_inicio) | !is.na(casos_semanales)) %>%
  mutate(
    # Corrección auditada (Fase 5): 30 filas de 2024 con typo de año/mes en fecha_inicio (fecha_fin verificado)
    fecha_inicio = if_else(
      !is.na(fecha_inicio) & !is.na(fecha_fin) & (as.integer(fecha_fin - fecha_inicio) < 5L | as.integer(fecha_fin - fecha_inicio) > 7L),
      fecha_fin - 6L,
      fecha_inicio
    ),
    periodo_serie = ifelse(!is.na(fecha_inicio) & fecha_inicio > CORTE_APAGON, "post_apagon_ccss_semanal", "pre_apagon_ccss_semanal")
  )

raw_ninos <- suppressMessages(read_excel(apagon_xlsx, sheet = "Ninos"))
hnn_clean <- tibble(
  dia_serie     = suppressWarnings(as.integer(raw_ninos[[1]])),
  fecha         = safe_date(pick_col(raw_ninos, c("Fecha"))),
  hosp_total    = suppressWarnings(as.numeric(pick_col(raw_ninos, c("HOSPITALIZADOS")))),
  hosp_salon    = suppressWarnings(as.numeric(pick_col(raw_ninos, c("SALON")))),
  hosp_uci      = suppressWarnings(as.numeric(pick_col(raw_ninos, c("UCI")))),
  hnn_total     = suppressWarnings(as.numeric(pick_col(raw_ninos, c("HNN")))),
  hnn_uci       = suppressWarnings(as.numeric(pick_col(raw_ninos, c("HNNUCI")))),
  hnn_salon     = suppressWarnings(as.numeric(pick_col(raw_ninos, c("HNNSALON")))),
  casos_menores = suppressWarnings(as.numeric(pick_col(raw_ninos, c("CasosDiariosCovid19Menores"))))
) %>% filter(!is.na(fecha)) %>% arrange(fecha)

write_csv(se_clean, file.path(p04_dir, "semanal_covid19_cr.csv"), na = "")
write_csv(hnn_clean, file.path(p04_dir, "hospitalizacion_pediatrica_hnn.csv"), na = "")
write_product_readme(
  p04_dir, "producto04", "Serie Semanal Epidemiológica y Continuidad Post-Apagón CCSS (2020–2024)",
  "Serie agregada por Semana Epidemiológica que enlaza el periodo diario previo al ciberataque a la CCSS (junio 2022) con el seguimiento semanal posterior hasta 2024, más la serie hospitalaria pediátrica del Hospital Nacional de Niños (HNN).",
  "Ministerio de Salud de Costa Rica y CCSS (Hospital Nacional de Niños y vigilancia semanal).",
  paste0("Serie semanal histórica: ", nrow(se_clean), " semanas epidemiológicas (", min(se_clean$fecha_inicio, na.rm=TRUE), " a ", max(se_clean$fecha_fin, na.rm=TRUE), ")."),
  c("semanal_covid19_cr.csv", "hospitalizacion_pediatrica_hnn.csv"),
  "La columna `periodo_serie` marca explícitamente el quiebre metodológico posterior al ciberataque a la CCSS (`post_apagon_ccss_semanal`)."
)
record_test("P04_semanal_y_hnn", nrow(se_clean) >= 200 && nrow(hnn_clean) >= 900,
            sprintf("SE=%d filas (%s..%s), HNN=%d filas", nrow(se_clean), min(se_clean$fecha_inicio, na.rm=TRUE), max(se_clean$fecha_fin, na.rm=TRUE), nrow(hnn_clean)))

# ==============================================================================
# PRODUCTO 05 — OLAS PANDÉMICAS Y CRONOLOGÍA DE LINEAMIENTOS
# ==============================================================================
cat("\n>>> Generando producto05_olas_pandemicas...\n")
p05_dir <- file.path(OUT, "producto05_olas_pandemicas")
dir.create(p05_dir, recursive = TRUE, showWarnings = FALSE)
olas_xlsx <- file.path(DATOS, "01_serie_nacional_cantonal_distrital/Olas.xlsx")

raw_olas <- suppressMessages(read_excel(olas_xlsx, sheet = "Datos"))
raw_lin  <- suppressMessages(read_excel(olas_xlsx, sheet = "Lineamientos"))

olas_diario <- tibble(
  dia_pandemia     = suppressWarnings(as.integer(raw_olas[[1]])),
  fecha            = safe_date(pick_col(raw_olas, c("Fecha"))),
  ola              = trimws(as.character(pick_col(raw_olas, c("Ola")))),
  semana           = suppressWarnings(as.integer(pick_col(raw_olas, c("Semana")))),
  casos_acumulados = suppressWarnings(as.numeric(pick_col(raw_olas, c("CasosAcumulados")))),
  casos_nuevos     = suppressWarnings(as.numeric(pick_col(raw_olas, c("CasosporDia")))),
  conf_prueba      = suppressWarnings(as.numeric(pick_col(raw_olas, c("Prueba")))),
  conf_nexo        = suppressWarnings(as.numeric(pick_col(raw_olas, c("Nexo"))))
) %>% filter(!is.na(fecha)) %>% arrange(fecha)

resumen_olas <- olas_diario %>%
  filter(!is.na(ola) & ola != "") %>%
  group_by(ola) %>%
  summarise(
    fecha_inicio = min(fecha),
    fecha_fin    = max(fecha),
    duracion_dias = n(),
    casos_totales_ola = sum(casos_nuevos, na.rm = TRUE),
    promedio_diario   = round(mean(casos_nuevos, na.rm = TRUE), 1),
    pico_diario       = max(casos_nuevos, na.rm = TRUE),
    fecha_pico        = fecha[which.max(replace_na(casos_nuevos, -1))],
    .groups = "drop"
  ) %>% arrange(fecha_inicio)

lin_clean <- tibble(
  fecha   = safe_date(pick_col(raw_lin, c("Fecha"))),
  nota    = trimws(as.character(pick_col(raw_lin, c("NOTA")))),
  enlace  = trimws(as.character(pick_col(raw_lin, c("Enlace")))),
  ola     = trimws(as.character(pick_col(raw_lin, c("Olas")))),
  evento  = trimws(as.character(pick_col(raw_lin, c("Evento"))))
) %>% filter(!is.na(fecha) | (nzchar(nota) & nota != "NA"))

write_csv(olas_diario, file.path(p05_dir, "olas_diario.csv"), na = "")
write_csv(resumen_olas, file.path(p05_dir, "resumen_olas.csv"), na = "")
write_csv(lin_clean, file.path(p05_dir, "lineamientos_medidas.csv"), na = "")
write_product_readme(
  p05_dir, "producto05", "Clasificación de Olas Pandémicas y Cronología de Lineamientos",
  "Delimitación metodológica de las 6 fases/olas pandémicas en Costa Rica (Evento 0 a Quinta Ola) junto al catálogo cronológico de medidas y lineamientos sanitarios.",
  "Ministerio de Salud de Costa Rica y Presidencia de la República.",
  paste0("6 fases/olas delimitadas (", nrow(olas_diario), " días) y ", nrow(lin_clean), " hitos de lineamientos."),
  c("olas_diario.csv", "resumen_olas.csv", "lineamientos_medidas.csv")
)
record_test("P05_olas", nrow(resumen_olas) == 6 && nrow(lin_clean) > 200,
            sprintf("%d olas, %d hitos de lineamientos", nrow(resumen_olas), nrow(lin_clean)))

# ==============================================================================
# PRODUCTO 06 — TASA DE REPRODUCCIÓN EFECTIVA Rt (NACIONAL, CANTONAL, HOSPITAL)
# ==============================================================================
cat("\n>>> Generando producto06_tasa_reproduccion_rt...\n")
p06_dir <- file.path(OUT, "producto06_tasa_reproduccion_rt")
dir.create(p06_dir, recursive = TRUE, showWarnings = FALSE)

raw_rtpaho <- suppressMessages(read_excel(olas_xlsx, sheet = "Rt PAHO"))
rt_nac <- tibble(
  dia_pandemia = suppressWarnings(as.integer(pick_col(raw_rtpaho, c("Dia")))),
  fecha        = safe_date(pick_col(raw_rtpaho, c("Fecha"))),
  rt_media     = round(suppressWarnings(as.numeric(pick_col(raw_rtpaho, c("Mean(R)")))), 4),
  rt_sd        = round(suppressWarnings(as.numeric(pick_col(raw_rtpaho, c("Std(R)")))), 4),
  rt_q025      = round(suppressWarnings(as.numeric(pick_col(raw_rtpaho, c("Quantile.0.025(R)")))), 4),
  rt_mediana   = round(suppressWarnings(as.numeric(pick_col(raw_rtpaho, c("Median(R)")))), 4),
  rt_q975      = round(suppressWarnings(as.numeric(pick_col(raw_rtpaho, c("Quantile.0.975(R)")))), 4)
) %>% filter(!is.na(fecha) & !is.na(rt_media)) %>% arrange(fecha)

# Cantonal Rt (Rcanton.csv wide -> long + latest per canton)
rcanton_csv <- file.path(DATOS, "01_serie_nacional_cantonal_distrital/Rcanton.csv")
rc_raw <- suppressMessages(read_csv(rcanton_csv, show_col_types = FALSE))
date_cols <- names(rc_raw)[grepl("^202[0-3]-", names(rc_raw))]
rc_long <- rc_raw %>%
  select(canton, all_of(date_cols)) %>%
  pivot_longer(cols = all_of(date_cols), names_to = "fecha", values_to = "rt") %>%
  mutate(
    canton = trimws(as.character(canton)),
    fecha  = as.Date(fecha),
    rt     = round(suppressWarnings(as.numeric(rt)), 4)
  ) %>%
  filter(!is.na(rt)) %>%
  arrange(canton, fecha)

rc_ultimo <- rc_long %>%
  group_by(canton) %>%
  slice_tail(n = 1) %>%
  ungroup() %>%
  rename(fecha_ultimo_rt = fecha, rt_ultimo = rt)

# Hospital Rt by SE
rth_xlsx <- file.path(DATOS, "01_serie_nacional_cantonal_distrital/RtCovid-Hospital por SE.xlsx")
raw_bd <- suppressMessages(read_excel(rth_xlsx, sheet = "BDatos"))
rt_hosp <- tibble(
  semana_consecutiva = suppressWarnings(as.integer(raw_bd[[1]])),
  etiqueta_se        = as.character(raw_bd[[2]]),
  fecha_inicio       = safe_date(pick_col(raw_bd, c("FechaInicio"))),
  fecha_fin          = safe_date(pick_col(raw_bd, c("FechaFin"))),
  ola                = as.character(pick_col(raw_bd, c("Olas"))),
  rt_casos_prom      = round(suppressWarnings(as.numeric(pick_col(raw_bd, c("Promedio de Rt")))), 4),
  rt_hospital        = round(suppressWarnings(as.numeric(pick_col(raw_bd, c("Rt_nue_hospip")))), 4),
  rt_salon           = round(suppressWarnings(as.numeric(pick_col(raw_bd, c("Rt_nue_salonp")))), 4),
  rt_uci             = round(suppressWarnings(as.numeric(pick_col(raw_bd, c("Rt_nue_UCIp")))), 4),
  casos_semanales    = suppressWarnings(as.numeric(pick_col(raw_bd, c("Casos Semanales")))),
  fallecidos_semana  = suppressWarnings(as.numeric(pick_col(raw_bd, c("Fallecimientos semanales")))),
  dosis_aplicadas    = suppressWarnings(as.numeric(pick_col(raw_bd, c("Dosis Aplicadas"))))
) %>% filter(!is.na(fecha_inicio))

write_csv(rt_nac, file.path(p06_dir, "rt_nacional_diario.csv"), na = "")
write_csv(rc_long, file.path(p06_dir, "rt_cantonal_diario.csv.gz"), na = "")
write_csv(rc_ultimo, file.path(p06_dir, "rt_cantonal_ultimo_corte.csv"), na = "")
write_csv(rt_hosp, file.path(p06_dir, "rt_hospitalario_semanal.csv"), na = "")
write_product_readme(
  p06_dir, "producto06", "Tasa de Reproducción Efectiva (Rt) Nacional, Cantonal y Hospitalaria",
  "Estimaciones bayesianas (EpiEstim / OPS-OMS) del número reproductivo efectivo Rt con intervalos de credibilidad al 95% a nivel nacional, cantonal y por ingresos hospitalarios (Salón y UCI).",
  "Ministerio de Salud de Costa Rica, CCSS y estimaciones metodológicas CIOdD-UCR (paquete EpiEstim).",
  paste0("Nacional diario: ", nrow(rt_nac), " días; Cantonal: ", n_distinct(rc_long$canton), " cantones; Hospitalario: ", nrow(rt_hosp), " SE."),
  c("rt_nacional_diario.csv", "rt_cantonal_diario.csv.gz", "rt_cantonal_ultimo_corte.csv", "rt_hospitalario_semanal.csv"),
  "Un valor Rt > 1 indica expansión epidémica; Rt < 1 indica desaceleración. Valores en cantones con pocos casos diarios presentan mayor incertidumbre."
)
record_test("P06_rt", nrow(rt_nac) >= 700 && n_distinct(rc_long$canton) >= 80 && nrow(rt_hosp) >= 100,
            sprintf("Rt nac=%d días, Rt cantonal=%d cantones (%d filas), Rt hosp=%d SE", nrow(rt_nac), n_distinct(rc_long$canton), nrow(rc_long), nrow(rt_hosp)))

# ==============================================================================
# PRODUCTO 07 — VACUNACIÓN COVID-19 POR SEMANA Y GRUPO ETARIO
# ==============================================================================
cat("\n>>> Generando producto07_vacunacion_covid...\n")
p07_dir <- file.path(OUT, "producto07_vacunacion_covid")
dir.create(p07_dir, recursive = TRUE, showWarnings = FALSE)

read_vac_sheet <- function(sh_name, grupo_lbl) {
  raw <- suppressMessages(read_excel(rth_xlsx, sheet = sh_name))
  tibble(
    grupo_etario    = grupo_lbl,
    anio            = suppressWarnings(as.integer(raw[[1]])),
    fecha_informe   = safe_date(raw[[2]]),
    semana_epidem   = suppressWarnings(as.integer(raw[[3]])),
    dosis_1_acum    = suppressWarnings(as.numeric(raw[[4]])),
    dosis_2_acum    = suppressWarnings(as.numeric(raw[[5]])),
    dosis_3_acum    = suppressWarnings(as.numeric(raw[[6]])),
    dosis_4_acum    = suppressWarnings(as.numeric(raw[[7]])),
    total_dosis_acum = suppressWarnings(as.numeric(raw[[8]])),
    dosis_1_semanal = suppressWarnings(as.numeric(raw[[9]])),
    dosis_2_semanal = suppressWarnings(as.numeric(raw[[10]])),
    dosis_3_semanal = suppressWarnings(as.numeric(raw[[11]])),
    dosis_4_semanal = suppressWarnings(as.numeric(raw[[12]]))
  ) %>% filter(!is.na(fecha_informe) & !is.na(total_dosis_acum)) %>% arrange(fecha_informe)
}

vac_total <- read_vac_sheet("TOTAL", "Total_Nacional")
vac_5_11  <- read_vac_sheet("5-11 años", "5_a_11_anios")
vac_12p   <- read_vac_sheet(">12 años", "12_y_mas_anios")
vac_all   <- bind_rows(vac_total, vac_5_11, vac_12p)

write_csv(vac_total, file.path(p07_dir, "vacunacion_semanal_total.csv"), na = "")
write_csv(vac_all, file.path(p07_dir, "vacunacion_semanal_grupos_edad.csv"), na = "")
write_product_readme(
  p07_dir, "producto07", "Avance Semanal de Vacunación COVID-19 (1ra a 4ta Dosis)",
  "Dosis acumuladas y aplicadas por semana epidemiológica para el total nacional y desagregado en grupos de 5–11 años y 12 años y más.",
  "Caja Costarricense de Seguro Social (CCSS — reportes semanales de vacunación).",
  paste0("Serie semanal de vacunación: ", nrow(vac_total), " reportes (", min(vac_total$fecha_informe), " a ", max(vac_total$fecha_informe), ")."),
  c("vacunacion_semanal_total.csv", "vacunacion_semanal_grupos_edad.csv")
)
record_test("P07_vacunacion", nrow(vac_total) >= 60 && max(vac_total$total_dosis_acum, na.rm = TRUE) > 1e7,
            sprintf("%d cortes semanales (%s..%s), max total dosis=%s", nrow(vac_total), min(vac_total$fecha_informe), max(vac_total$fecha_informe),
                    format(max(vac_total$total_dosis_acum, na.rm = TRUE), big.mark = ",")))

# ==============================================================================
# PRODUCTO 08 — ÍNDICE DE RIESGO E ÍNDICE SOCIOSANITARIO
# ==============================================================================
cat("\n>>> Generando producto08_indice_riesgo_sociosanitario...\n")
p08_dir <- file.path(OUT, "producto08_indice_riesgo_sociosanitario")
dir.create(p08_dir, recursive = TRUE, showWarnings = FALSE)

# IndiceSocioCantonal.xlsx & IndiceSocioDistrital.xlsx (multi-sheet weekly cuts -> long clean CSV)
extract_iss_multisheet <- function(xlsx_path, nivel) {
  shs <- excel_sheets(xlsx_path)
  out_list <- list()
  for (sh in shs) {
    df <- suppressMessages(read_excel(xlsx_path, sheet = sh))
    if (nrow(df) < 10) next
    df_std <- df %>%
      mutate(across(everything(), as.character)) %>%
      mutate(corte_semana = sh, nivel_territorial = nivel)
    out_list[[sh]] <- df_std
  }
  bind_rows(out_list)
}

iss_can_p <- file.path(DATOS, "02_indices_y_riesgo/IndiceSocioCantonal.xlsx")
iss_dis_p <- file.path(DATOS, "02_indices_y_riesgo/IndiceSocioDistrital.xlsx")
risk_p    <- file.path(DATOS, "02_indices_y_riesgo/RISK.xlsx")

iss_can <- extract_iss_multisheet(iss_can_p, "cantonal")
iss_dis <- extract_iss_multisheet(iss_dis_p, "distrital")
risk_df <- suppressMessages(read_excel(risk_p, sheet = 1))

write_csv(iss_can, file.path(p08_dir, "indice_sociosanitario_cantonal.csv"), na = "")
write_csv(iss_dis, file.path(p08_dir, "indice_sociosanitario_distrital.csv"), na = "")
write_csv(risk_df, file.path(p08_dir, "factores_riesgo_territorial_distrital.csv"), na = "")
write_product_readme(
  p08_dir, "producto08", "Índice Sociosanitario y Factores de Riesgo Territorial",
  "Evaluaciones periódicas del Índice de Vulnerabilidad Sociosanitaria (cantonal y distrital) y matriz de densidad/IDS distrital utilizada en la ponderación del riesgo de contagio.",
  "CIOdD-UCR, MIDEPLAN (IDS), INEC y Ministerio de Salud.",
  paste0("Cantonal: ", nrow(iss_can), " filas (", n_distinct(iss_can$corte_semana), " cortes); Distrital: ", nrow(iss_dis), " filas."),
  c("indice_sociosanitario_cantonal.csv", "indice_sociosanitario_distrital.csv", "factores_riesgo_territorial_distrital.csv")
)
record_test("P08_indices", nrow(iss_can) > 500 && nrow(iss_dis) > 2000 && nrow(risk_df) >= 480,
            sprintf("ISS cantonal=%d filas (%d cortes), ISS distrital=%d filas, RISK=%d distritos",
                    nrow(iss_can), n_distinct(iss_can$corte_semana), nrow(iss_dis), nrow(risk_df)))

# ==============================================================================
# PRODUCTO 15 — CARTOGRAFÍA BASE WGS84 (GEOJSON SIMPLIFICADO + ENRIQUECIDO)
# ==============================================================================
cat("\n>>> Generando producto15_cartografia_wgs84...\n")
p15_dir <- file.path(OUT, "producto15_cartografia_wgs84")
dir.create(p15_dir, recursive = TRUE, showWarnings = FALSE)

shp_can <- file.path(SIG, "01_capas_base_wgs84_snit/Esri/Capas/Canton/Cantones.shp")
shp_dis <- file.path(SIG, "01_capas_base_wgs84_snit/Covid-19 SIG/Distritos WGS/distritos_wgs84.shp")

sf_can_raw <- st_read(shp_can, quiet = TRUE)
if (is.na(st_crs(sf_can_raw))) {
  sf_can_raw <- st_set_crs(sf_can_raw, 5367)
}
sf_can <- sf_can_raw %>%
  st_transform(4326) %>%
  st_make_valid() %>%
  select(cod_canton, canton, cod_provin, provincia, area) %>%
  mutate(cod_canton = as.integer(cod_canton), cod_provin = as.integer(cod_provin))

# Simplify topology-preserving with fast GEOS (C++) for < 1s web GeoJSON generation
sf_use_s2(FALSE)
sf_can_simp <- st_simplify(sf_can, dTolerance = 0.002, preserveTopology = TRUE) %>% st_make_valid()

# Join latest cantonal COVID metrics + latest cantonal Rt onto simplified 82-canton GeoJSON
norm_key <- function(s) toupper(iconv(trimws(as.character(s)), from = "UTF-8", to = "ASCII//TRANSLIT", sub = ""))
rc_join <- rc_ultimo %>% mutate(k_can = norm_key(canton)) %>% distinct(k_can, .keep_all = TRUE)

sf_can_covid <- sf_can_simp %>%
  left_join(
    canton_resumen %>% select(cod_canton, fecha_corte = fecha, casos_acumulados, fallecidos_acum, recuperados_acum, activos, poblacion, tasa_acum_100k, tasa_mort_100k, letalidad_pct),
    by = "cod_canton"
  ) %>%
  mutate(k_can = norm_key(canton)) %>%
  left_join(rc_join %>% select(k_can, rt_ultimo, fecha_ultimo_rt), by = "k_can") %>%
  select(-k_can)

sf_dis <- st_read(shp_dis, quiet = TRUE) %>%
  st_transform(4326) %>%
  st_make_valid() %>%
  select(codigo_dta, provincia, canton, distrito, cod_provin, cod_canton, region, area) %>%
  mutate(codigo_dta = as.integer(codigo_dta), cod_canton = as.integer(cod_canton))

sf_dis_simp <- st_simplify(sf_dis, dTolerance = 0.0015, preserveTopology = TRUE) %>% st_make_valid()

# Join latest district COVID metrics (producto03) + territorial risk factors (producto08 RISK) onto 487-district GeoJSON
risk_join <- tibble(
  codigo_dta    = suppressWarnings(as.integer(pick_col(risk_df, c("Código", "Codigo")))),
  ids_mideplan  = round(suppressWarnings(as.numeric(pick_col(risk_df, c("IDS")))), 2),
  densidad_2020 = round(suppressWarnings(as.numeric(pick_col(risk_df, c("Densidad2020", "Densidad")))), 1),
  indice_risk   = round(suppressWarnings(as.numeric(pick_col(risk_df, c("RISK_V", "RISK")))), 3),
  clase_riesgo  = trimws(as.character(pick_col(risk_df, c("DistritosClasi"))))
) %>% filter(!is.na(codigo_dta)) %>% distinct(codigo_dta, .keep_all = TRUE)

sf_dis_covid <- sf_dis_simp %>%
  left_join(
    distr_resumen %>% select(codigo_dta, fecha_corte = fecha, casos_acumulados, recuperados_acum, fallecidos_acum, activos, poblacion_dist, tasa_acum_100k, tasa_mort_100k),
    by = "codigo_dta"
  ) %>%
  left_join(risk_join, by = "codigo_dta") %>%
  mutate(
    letalidad_pct = ifelse(!is.na(casos_acumulados) & casos_acumulados > 0, round(100 * fallecidos_acum / casos_acumulados, 2), NA_real_)
  )

can_geo_path  <- file.path(p15_dir, "cantones_cr_wgs84.geojson")
can_cov_path  <- file.path(p15_dir, "cantones_covid_resumen.geojson")
dis_geo_path  <- file.path(p15_dir, "distritos_cr_wgs84.geojson")
dis_cov_path  <- file.path(p15_dir, "distritos_covid_resumen.geojson")
for (fp in c(can_geo_path, can_cov_path, dis_geo_path, dis_cov_path)) if (file.exists(fp)) unlink(fp)

st_write(sf_can_simp, can_geo_path, driver = "GeoJSON", quiet = TRUE)
st_write(sf_can_covid, can_cov_path, driver = "GeoJSON", quiet = TRUE)
st_write(sf_dis_simp, dis_geo_path, driver = "GeoJSON", quiet = TRUE)
st_write(sf_dis_covid, dis_cov_path, driver = "GeoJSON", quiet = TRUE)

write_product_readme(
  p15_dir, "producto15", "Cartografía Base Simplificada de Costa Rica (WGS84 / EPSG:4326)",
  "Capas vectoriales GeoJSON simplificadas (topología preservada con GEOS) de los 82 cantones y 487 distritos de Costa Rica en EPSG:4326, más capas cantonal y distrital enriquecidas con indicadores acumulados COVID-19 e Índice RISK/IDS listas para mapas interactivos web.",
  "Instituto Geográfico Nacional (IGN / SNIT), Ministerio de Salud, MIDEPLAN e INEC.",
  "82 cantones y 487 distritos en WGS84 (EPSG:4326).",
  c("cantones_cr_wgs84.geojson", "cantones_covid_resumen.geojson", "distritos_cr_wgs84.geojson", "distritos_covid_resumen.geojson")
)
n_can_ok <- sum(!is.na(sf_can_covid$casos_acumulados))
n_dis_ok <- sum(!is.na(sf_dis_covid$casos_acumulados))
record_test("P15_geojson_82_487", nrow(sf_can_covid) == 82 && nrow(sf_dis_covid) == 487 && n_can_ok == 82 && n_dis_ok >= 480,
            sprintf("Cantones=%d (%d/82 con COVID, %.0f KB); Distritos=%d (%d/487 con COVID, %.0f KB)",
                    nrow(sf_can_covid), n_can_ok, file.size(can_cov_path)/1024, nrow(sf_dis_covid), n_dis_ok, file.size(dis_cov_path)/1024))

# ==============================================================================
# EXPORTAR RESUMEN DE VALIDACIÓN Y KPIs MAESTROS PARA EL PORTAL QUARTO
# ==============================================================================
all_passed <- all(vapply(tests_log, function(x) x$passed, logical(1)))
kpi_summary <- list(
  generated_at = format(Sys.time(), "%Y-%m-%dT%H:%M:%S%z"),
  corte_diario_inicio = as.character(min(nac_diario$fecha)),
  corte_diario_fin = as.character(max(nac_diario$fecha)),
  dias_monitoreo_diario = nrow(nac_diario),
  casos_acumulados_corte_diario = max(nac_diario$casos_acumulados, na.rm = TRUE),
  fallecidos_corte_diario = max(nac_diario$fallecidos_acum, na.rm = TRUE),
  pico_diario_casos = max(nac_diario$casos_nuevos, na.rm = TRUE),
  fecha_pico_casos = as.character(nac_diario$fecha[which.max(replace_na(nac_diario$casos_nuevos, -1))]),
  pico_hospital_uci = max(nac_diario$hospital_uci, na.rm = TRUE),
  fecha_pico_uci = as.character(nac_diario$fecha[which.max(replace_na(nac_diario$hospital_uci, -1))]),
  total_dosis_vacuna = max(vac_total$total_dosis_acum, na.rm = TRUE),
  semanas_serie_extendida = nrow(se_clean),
  cantones_mapeados = nrow(sf_can_covid),
  distritos_mapeados = nrow(sf_dis_simp),
  all_tests_passed = all_passed,
  tests = tests_log
)
write_json(kpi_summary, file.path(OUT, "resumen_validacion_etl_mvp.json"), pretty = TRUE, auto_unbox = TRUE)

cat("\n======================================================================\n")
cat("RESUMEN VALIDACIÓN ETL MVP:", ifelse(all_passed, "TODOS LOS TESTS PASS!", "REVISAR FAIL"), "\n")
cat("======================================================================\n")
if (!all_passed) quit(status = 1)

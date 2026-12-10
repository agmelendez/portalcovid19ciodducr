#!/usr/bin/env Rscript
# ==============================================================================
# PROTOCOLO OFICIAL DE ANONIMIZACIÓN Y SANEAMIENTO (LEY 8968 — COSTA RICA)
# Proyecto: MEGAREPOSITORIO COVID-19 Costa Rica (PortalWebCOVID_CR · CIOdD-UCR)
# Garantía: Nunca modifica el acervo original en `17. COVID 2020`.
#           Opera únicamente sobre `PortalWebCOVID_CR`, aislando crudos con PII
#           en `99_CUARENTENA_AUDITORIA_PRIVACIDAD/` y produciendo bases limpias
#           anonimizadas (.sav + .csv + diccionario) y agregados k>=5.
# ==============================================================================

suppressPackageStartupMessages({
  library(haven)
  library(readxl)
  library(dplyr)
  library(tidyr)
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
Q_DIR  <- file.path(PORTAL, "99_CUARENTENA_AUDITORIA_PRIVACIDAD")
LOG_ROWS <- list()

log_action <- function(accion, origen, destino, detalle) {
  LOG_ROWS[[length(LOG_ROWS) + 1]] <<- data.frame(
    accion = accion, origen = origen, destino = destino, detalle = detalle,
    stringsAsFactors = FALSE
  )
  cat(sprintf("[%s] %s -> %s (%s)\n", accion, origen, destino, detalle))
}

move_to_quarantine <- function(rel_src, q_subdir, motivo) {
  src <- file.path(PORTAL, rel_src)
  if (!file.exists(src)) return(invisible(FALSE))
  dst_dir <- file.path(Q_DIR, q_subdir)
  dir.create(dst_dir, recursive = TRUE, showWarnings = FALSE)
  dst <- file.path(dst_dir, basename(src))
  if (file.exists(dst)) {
    stem <- tools::file_path_sans_ext(basename(src))
    ext  <- tools::file_ext(basename(src))
    dst  <- file.path(dst_dir, paste0(stem, "__desde_publico.", ext))
  }
  ok <- file.rename(src, dst)
  rel_dst <- sub(paste0("^", PORTAL, "/"), "", dst)
  log_action("MOVIDO_A_CUARENTENA", rel_src, rel_dst, motivo)
  invisible(ok)
}

export_dictionary <- function(df, out_csv) {
  dict <- data.frame(
    columna = names(df),
    tipo = vapply(df, function(x) paste(class(x), collapse = "/"), character(1)),
    etiqueta = vapply(df, function(x) {
      l <- attr(x, "label")
      if (is.null(l) || length(l) == 0) "" else paste(as.character(l), collapse = " ")
    }, character(1)),
    valores_no_nulos = vapply(df, function(x) sum(!is.na(x)), integer(1)),
    stringsAsFactors = FALSE
  )
  write.csv(dict, out_csv, row.names = FALSE, fileEncoding = "UTF-8")
}

# Helper: scrub any accidental phone/email pattern inside remaining open-text columns
scrub_text_pii <- function(df) {
  phone_re <- "\\b(?:506[\\s-]?)?[24678]\\d{3}[\\s-]?\\d{4}\\b"
  email_re <- "[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\\.[A-Za-z]{2,}"
  ced_re   <- "\\b[1-9]-\\d{4}-\\d{4}\\b"
  for (cn in names(df)) {
    if (is.character(df[[cn]])) {
      df[[cn]] <- gsub(email_re, "[CORREO_REDACTADO]", df[[cn]], perl = TRUE)
      df[[cn]] <- gsub(ced_re, "[CEDULA_REDACTADA]", df[[cn]], perl = TRUE)
      df[[cn]] <- gsub(phone_re, "[TELEFONO_REDACTADO]", df[[cn]], perl = TRUE)
    }
  }
  df
}

cat("======================================================================\n")
cat("1. RETIRO DE CREDENCIALES Y ARCHIVOS AJENOS CON PII DE PortalWebCOVID_CR\n")
cat("======================================================================\n")
remove_rel <- c(
  "01_DATOS_MAESTROS/01_serie_nacional_cantonal_distrital/original.xlsx",
  "01_DATOS_MAESTROS/01_serie_nacional_cantonal_distrital/Bio XXIII SIMMAC (Responses).xlsx",
  "01_DATOS_MAESTROS/01_serie_nacional_cantonal_distrital/Inscripción al Día Mundial de la Creatividad y la Innovación\u00a0.xlsx",
  "01_DATOS_MAESTROS/01_serie_nacional_cantonal_distrital/Prueba Inventario.xlsx"
)
remove_reasons <- c(
  "CRITICO: Contiene credenciales de servidores/BD OdD (User/Pass/BD NAME) — intacto en original",
  "Fuera de alcance COVID + nombres y CVs de ponentes SIMMAC",
  "Fuera de alcance COVID + nombres y correos electrónicos UNED (evento IA)",
  "Fuera de alcance COVID + cédulas físicas/jurídicas (inventario fuentes radiactivas)"
)
for (i in seq_along(remove_rel)) {
  fp <- file.path(PORTAL, remove_rel[i])
  if (file.exists(fp)) {
    unlink(fp)
    log_action("RETIRADO_DE_PORTAL", remove_rel[i], "(Eliminado solo de copia PortalWebCOVID_CR)", remove_reasons[i])
  }
}

cat("\n======================================================================\n")
cat("2. AISLAMIENTO EN CUARENTENA DE ARCHIVOS CRUDOS CON PII EN PILARES PUBLICOS\n")
cat("======================================================================\n")
# 2a. Visor2.0-Covid19.xlsx (hojas OrdenSanitaria/Funcionarios con teléfonos/resultados)
move_to_quarantine(
  "01_DATOS_MAESTROS/01_serie_nacional_cantonal_distrital/Visor2.0-Covid19.xlsx",
  "04_datos_institucionales_restringidos",
  "Contiene hojas OrdenSanitaria/Funcionarios con resultados clínicos y teléfonos"
)
# 2b. survey_591979 .dat suelto en encuesta_uso_mascarillas_2022
move_to_quarantine(
  "01_DATOS_MAESTROS/06_encuestas_y_estudios_sectoriales/encuesta_uso_mascarillas_2022/survey_591979_SPSS_data_file.dat",
  "02_encuestas_con_campos_telefono",
  "Archivo crudo LimeSurvey .dat con números telefónicos"
)

# 2c. Encuesta Actualidades 2021 (.sav)
act_rel <- "00_GOBERNANZA_Y_METADATOS/oficios_e_institucional/ACTUALIDADES 2021 14 nov.sav"
act_fp  <- file.path(PORTAL, act_rel)
if (file.exists(act_fp)) {
  df_act <- read_sav(act_fp)
  drop_act <- intersect(c("CS13B", "CS14", "CS16", "CS18"), names(df_act))
  df_act_clean <- df_act %>% select(-all_of(drop_act)) %>% scrub_text_pii()
  df_act_clean$id_anonimo <- sprintf("ACT2021_%04d", seq_len(nrow(df_act_clean)))
  out_dir_act <- file.path(PORTAL, "01_DATOS_MAESTROS/06_encuestas_y_estudios_sectoriales/encuesta_actualidades_2021")
  dir.create(out_dir_act, recursive = TRUE, showWarnings = FALSE)
  write_sav(df_act_clean, file.path(out_dir_act, "Actualidades_2021_anonimizada.sav"))
  write.csv(as_factor(df_act_clean), file.path(out_dir_act, "Actualidades_2021_anonimizada.csv"), row.names = FALSE, fileEncoding = "UTF-8")
  export_dictionary(df_act_clean, file.path(out_dir_act, "diccionario_Actualidades_2021.csv"))
  log_action("ANONIMIZADO", act_rel, "01_DATOS_MAESTROS/06_encuestas_y_estudios_sectoriales/encuesta_actualidades_2021/Actualidades_2021_anonimizada.{sav,csv}",
             paste0("Eliminadas ", length(drop_act), " cols PII (", paste(drop_act, collapse=", "), "); ", nrow(df_act_clean), " filas"))
  move_to_quarantine(act_rel, "02_encuestas_con_campos_telefono", "Original .sav con CS13B (Nombre) y CS14 (Teléfono)")
}

# 2d. II Encuesta Nacional COVID-19 Oct 2022 (.sav)
enc2_rel <- "01_DATOS_MAESTROS/06_encuestas_y_estudios_sectoriales/encuesta_nacional_covid_2022/II Covid-19 Oct 2022.sav"
enc2_fp  <- file.path(PORTAL, enc2_rel)
if (file.exists(enc2_fp)) {
  df_e2 <- read_sav(enc2_fp)
  drop_e2 <- intersect(c("q_", "A2", "id", "submitdate", "startdate", "datestamp", "ipaddr", "refurl"), names(df_e2))
  # Keep dates only if needed? Remove A2 (telefono) and q_ (Seed) and open-text comments that might hold names/phones, or scrub comments
  drop_e2 <- intersect(c("q_", "A2", "CS9_comment", "CN2_comment", "V6A_comment"), names(df_e2))
  df_e2_clean <- df_e2 %>% select(-all_of(drop_e2)) %>% scrub_text_pii()
  df_e2_clean$id_anonimo <- sprintf("ENC2_2022_%04d", seq_len(nrow(df_e2_clean)))
  out_dir_e2 <- file.path(PORTAL, "01_DATOS_MAESTROS/06_encuestas_y_estudios_sectoriales/encuesta_nacional_covid_2022")
  write_sav(df_e2_clean, file.path(out_dir_e2, "II_Encuesta_Nacional_COVID19_Oct2022_anonimizada.sav"))
  write.csv(as_factor(df_e2_clean), file.path(out_dir_e2, "II_Encuesta_Nacional_COVID19_Oct2022_anonimizada.csv"), row.names = FALSE, fileEncoding = "UTF-8")
  export_dictionary(df_e2_clean, file.path(out_dir_e2, "diccionario_II_Encuesta_Nacional_COVID19_Oct2022.csv"))
  log_action("ANONIMIZADO", enc2_rel, "01_DATOS_MAESTROS/06_encuestas_y_estudios_sectoriales/encuesta_nacional_covid_2022/II_Encuesta_Nacional_COVID19_Oct2022_anonimizada.{sav,csv}",
             paste0("Eliminadas cols PII (", paste(drop_e2, collapse=", "), "); ", nrow(df_e2_clean), " filas"))
  move_to_quarantine(enc2_rel, "02_encuestas_con_campos_telefono", "Original .sav con A2 (Número telefónico) y Seed")
}

# 2e. Encuesta Uso de Mascarillas Jun 2022 (ISAI SPSS .sav/.xlsx + Cuarentena .sav)
isai_dir_rel <- "02_CODIGO_Y_MODELOS/02_modelos_epidemiologicos_r/Articulos_Insumos/Versiones Finales/ISAI/Öndices de severidad/SPSS"
isai_dir <- file.path(PORTAL, isai_dir_rel)
masc_src_sav <- file.path(isai_dir, "Encuesta_final.sav")
if (!file.exists(masc_src_sav)) {
  masc_src_sav <- file.path(Q_DIR, "02_encuestas_con_campos_telefono/Encuesta Uso de Mascarillas_1.sav")
}
if (file.exists(masc_src_sav)) {
  df_m <- read_sav(masc_src_sav)
  drop_m <- intersect(c("q_", "P2", "P5", "CS8_comment"), names(df_m))
  df_m_clean <- df_m %>% select(-all_of(drop_m)) %>% scrub_text_pii()
  df_m_clean$id_anonimo <- sprintf("MASC_2022_%04d", seq_len(nrow(df_m_clean)))

  out_dir_m <- file.path(PORTAL, "01_DATOS_MAESTROS/06_encuestas_y_estudios_sectoriales/encuesta_uso_mascarillas_2022")
  dir.create(out_dir_m, recursive = TRUE, showWarnings = FALSE)
  write_sav(df_m_clean, file.path(out_dir_m, "Encuesta_Uso_Mascarillas_Jun2022_anonimizada.sav"))
  write.csv(as_factor(df_m_clean), file.path(out_dir_m, "Encuesta_Uso_Mascarillas_Jun2022_anonimizada.csv"), row.names = FALSE, fileEncoding = "UTF-8")
  export_dictionary(df_m_clean, file.path(out_dir_m, "diccionario_Encuesta_Uso_Mascarillas_Jun2022.csv"))
  log_action("ANONIMIZADO", sub(paste0("^", PORTAL, "/"), "", masc_src_sav),
             "01_DATOS_MAESTROS/06_encuestas_y_estudios_sectoriales/encuesta_uso_mascarillas_2022/Encuesta_Uso_Mascarillas_Jun2022_anonimizada.{sav,csv}",
             paste0("Eliminadas cols PII (", paste(drop_m, collapse=", "), ": Seed, Teléfono, Nombre entrevistado); ", nrow(df_m_clean), " filas"))

  # Move ALL raw .sav and .xlsx in ISAI/SPSS with PII to quarantine, and place clean anonymized copy for reproducibility
  if (dir.exists(isai_dir)) {
    isai_raws <- list.files(isai_dir, pattern = "\\.(sav|xlsx)$", full.names = TRUE, ignore.case = TRUE)
    isai_raws <- isai_raws[!grepl("anonimizada", basename(isai_raws), ignore.case = TRUE)]
    for (rf in isai_raws) {
      rel_rf <- sub(paste0("^", PORTAL, "/"), "", rf)
      move_to_quarantine(rel_rf, "02_encuestas_con_campos_telefono/isai_mascarillas_crudos", "Contiene P2 (Teléfono), P5 (Nombre entrevistado) y Seed")
    }
    # Clean accidental copy if re-run
    acc <- file.path(Q_DIR, "02_encuestas_con_campos_telefono/isai_mascarillas_crudos/Encuesta_final_anonimizada.sav")
    if (file.exists(acc)) unlink(acc)
    # Use the fuller 85-col Encuesta_final.sav from quarantine if already moved
    q_final <- file.path(Q_DIR, "02_encuestas_con_campos_telefono/isai_mascarillas_crudos/Encuesta_final.sav")
    if (file.exists(q_final)) {
      df_m <- read_sav(q_final)
      drop_m <- intersect(c("q_", "P2", "P5", "CS8_comment"), names(df_m))
      df_m_clean <- df_m %>% select(-all_of(drop_m)) %>% scrub_text_pii()
      df_m_clean$id_anonimo <- sprintf("MASC_2022_%04d", seq_len(nrow(df_m_clean)))
      write_sav(df_m_clean, file.path(out_dir_m, "Encuesta_Uso_Mascarillas_Jun2022_anonimizada.sav"))
      write.csv(as_factor(df_m_clean), file.path(out_dir_m, "Encuesta_Uso_Mascarillas_Jun2022_anonimizada.csv"), row.names = FALSE, fileEncoding = "UTF-8")
      export_dictionary(df_m_clean, file.path(out_dir_m, "diccionario_Encuesta_Uso_Mascarillas_Jun2022.csv"))
    }
    write_sav(df_m_clean, file.path(isai_dir, "Encuesta_final_anonimizada.sav"))
    write.csv(as_factor(df_m_clean), file.path(isai_dir, "Encuesta_final_anonimizada.csv"), row.names = FALSE, fileEncoding = "UTF-8")
    log_action("REEMPLAZADO_ANONIMO", isai_dir_rel, paste0(isai_dir_rel, "/Encuesta_final_anonimizada.{sav,csv}"),
               "Versión anonimizada dejada para reproducibilidad de analisis_factorial.Rmd y Sintaxis_final.sps")
  }
}

# 2f. Encuesta Impacto COVID-19 PYMES MEIC (Abril 2020) — 2,718 empresas con Nombre empresa/propietario, Teléfono, Correo
meic_dir_rel <- "01_DATOS_MAESTROS/06_encuestas_y_estudios_sectoriales/impacto_economico_meic_bccr"
meic_dir <- file.path(PORTAL, meic_dir_rel)
meic_sav <- file.path(meic_dir, "Encuesta de impacto del COVID-19 en su empresa.sav")
if (file.exists(meic_sav)) {
  df_meic <- read_sav(meic_sav)
  drop_meic <- names(df_meic)[grepl("(@1\\.|@2\\.|@4\\.|@5\\.|nombredelaempresa|nombredelpropietario|tel[eé]fono|correoelectr)", names(df_meic), ignore.case = TRUE)]
  # Also inspect labels for any other PII column
  labs_m <- vapply(df_meic, function(x) { l <- attr(x, "label"); if (is.null(l)) "" else paste(as.character(l), collapse=" ") }, character(1))
  drop_meic_lab <- names(df_meic)[grepl("(1\\. nombre de la empresa|2\\. nombre del propietario|4\\.\\s*tel[eé]fono|5\\.\\s*correo)", labs_m, ignore.case = TRUE)]
  drop_meic <- unique(c(drop_meic, drop_meic_lab))
  df_meic_clean <- df_meic %>% select(-all_of(drop_meic)) %>% scrub_text_pii()
  # Sanitize legacy SPSS variable names (remove @, ¿, accents/symbols) while preserving full question labels
  orig_names <- names(df_meic_clean)
  clean_names <- gsub("[^A-Za-z0-9_]+", "_", orig_names)
  clean_names <- gsub("^_+|_+$", "", clean_names)
  clean_names <- ifelse(is.na(clean_names) | nchar(clean_names) == 0, paste0("VAR_", seq_along(clean_names)), clean_names)
  clean_names <- ifelse(grepl("^[0-9]", clean_names), paste0("P", clean_names), clean_names)
  clean_names <- substr(clean_names, 1, 56)
  clean_names <- make.unique(clean_names, sep = "_")
  names(df_meic_clean) <- clean_names
  df_meic_clean$id_empresa_anonimo <- sprintf("PYME_MEIC_%04d", seq_len(nrow(df_meic_clean)))

  write_sav(df_meic_clean, file.path(meic_dir, "Encuesta_Impacto_COVID19_PYMES_MEIC_Abr2020_anonimizada.sav"))
  write.csv(as_factor(df_meic_clean), file.path(meic_dir, "Encuesta_Impacto_COVID19_PYMES_MEIC_Abr2020_anonimizada.csv"), row.names = FALSE, fileEncoding = "UTF-8")
  export_dictionary(df_meic_clean, file.path(meic_dir, "diccionario_Encuesta_Impacto_COVID19_PYMES_MEIC.csv"))
  log_action("ANONIMIZADO", paste0(meic_dir_rel, "/Encuesta de impacto del COVID-19 en su empresa.sav"),
             paste0(meic_dir_rel, "/Encuesta_Impacto_COVID19_PYMES_MEIC_Abr2020_anonimizada.{sav,csv}"),
             paste0("Eliminadas ", length(drop_meic), " cols PII (", paste(drop_meic, collapse=", "), "); ", nrow(df_meic_clean), " empresas conservando sector/cantón/impacto"))

  # Move ALL 11 raw MEIC survey files with owner/phone/email PII to quarantine
  meic_pii_names <- c(
    "BaseMeic 2020 Covid-19.xlsx",
    "COVID.sav",
    "COVID.xlsx",
    "Copia de Copia de Encuesta de impacto del COVID-19 en su empresa Revis Cecilia Cordero 27 ab.xlsx",
    "Cruce de variables Encuesta de impacto del COVID-19 en su empresa revi Cecilia C.xlsx",
    "Diagnóstico PYME ante COVID-19 al 13 abril.xlsx",
    "Encuesta  COVID-19 MEIC.xlsx",
    "Encuesta de impacto del COVID-19 en su empresa.sav",
    "Encuesta de impacto del COVID-19 en su empresa.xlsx",
    "PYME ante COVID-19 24042020.xlsx",
    "PYME ante COVID-19 al 13 abril AGM.xlsx"
  )
  for (mn in meic_pii_names) {
    move_to_quarantine(file.path(meic_dir_rel, mn), "02_encuestas_con_campos_telefono/meic_pymes_crudos",
                       "Contiene Nombre de empresa, Nombre de propietario(a), Teléfono y Correo electrónico (2,718 registros)")
  }
}

cat("\n======================================================================\n")
cat("3. GENERACIÓN DE TABLAS AGREGADAS K-ANÓNIMAS (k >= 5) DESDE MINSA BASE\n")
cat("======================================================================\n")
minsa_out <- file.path(PORTAL, "01_DATOS_MAESTROS/01_serie_nacional_cantonal_distrital/agregados_k_anonimos_minsa")
dir.create(minsa_out, recursive = TRUE, showWarnings = FALSE)

read_minsa_base <- function(fname, anio_lbl) {
  fp <- file.path(Q_DIR, "01_microdatos_anonimizados_minsa", fname)
  shs <- excel_sheets(fp)
  data_sh <- shs[grepl("BASE", shs, ignore.case = TRUE)][1]
  df <- suppressMessages(read_excel(fp, sheet = data_sh))
  df$ANIO_BASE <- anio_lbl
  # Harmonize core columns
  out <- tibble(
    anio = anio_lbl,
    se = suppressWarnings(as.integer(df[["SEMANA EPIDEMIOLOGICA"]])),
    fecha_pub = as.character(df[["FECHA PUBLICACION"]]),
    provincia = trimws(as.character(df[["PROVINCIA"]])),
    canton = trimws(as.character(df[["CANTON"]])),
    region_ms = trimws(as.character(df[["REGION MINISTERIO DE SALUD"]])),
    sexo = trimws(as.character(df[["SEXO"]])),
    edad_num = suppressWarnings(as.numeric(df[["EDAD"]])),
    factores_riesgo = trimws(as.character(df[["FACTORES DE RIESGO"]])),
    fallecido = trimws(as.character(df[["FALLECIDO"]])),
    hospitalizado = trimws(as.character(df[["HOSPITALIZADO"]])),
    d1 = if ("EC PARTE 1.Fecha_Aplicacion_Primer_Dosis" %in% names(df)) !is.na(df[["EC PARTE 1.Fecha_Aplicacion_Primer_Dosis"]]) else NA,
    d2 = if ("EC PARTE 1.Fecha_Aplicacion_Segunda_Dosis" %in% names(df)) !is.na(df[["EC PARTE 1.Fecha_Aplicacion_Segunda_Dosis"]]) else NA,
    d3 = if ("EC PARTE 1.Fecha_Aplicacion_Tercera_Dosis" %in% names(df)) !is.na(df[["EC PARTE 1.Fecha_Aplicacion_Tercera_Dosis"]]) else NA
  ) %>%
    mutate(
      grupo_edad = case_when(
        is.na(edad_num) ~ "Sin dato",
        edad_num < 18 ~ "0-17",
        edad_num < 30 ~ "18-29",
        edad_num < 45 ~ "30-44",
        edad_num < 60 ~ "45-59",
        edad_num < 75 ~ "60-74",
        TRUE ~ "75+"
      ),
      trimestre = case_when(
        is.na(se) ~ "Sin dato",
        se <= 13 ~ "T1",
        se <= 26 ~ "T2",
        se <= 39 ~ "T3",
        TRUE ~ "T4"
      ),
      es_fallecido = grepl("^s[ií]|^1$", fallecido, ignore.case = TRUE),
      es_hospitalizado = grepl("^s[ií]|^1$", hospitalizado, ignore.case = TRUE),
      esquema_vacuna = case_when(
        anio == 2020 ~ "Pre-vacunacion_2020",
        isTRUE(d3) | (!is.na(d3) & d3) ~ "3_dosis",
        !is.na(d2) & d2 ~ "2_dosis",
        !is.na(d1) & d1 ~ "1_dosis",
        TRUE ~ "0_dosis_o_sin_registro"
      )
    )
  out
}

m20 <- read_minsa_base("BASE ANONIMIZADA CASOS COVID 2020.xlsx", 2020L)
m21 <- read_minsa_base("BASE ANONIMIZADA CASOS COVID 2021.xlsx", 2021L)
m22 <- read_minsa_base("BASE ANONIMIZADA CASOS COVID 2022 AL 5 DE ENERO.xlsx", 2022L)
m_all <- bind_rows(m20, m21, m22)
cat("Total microdatos MINSA consolidados para agregación segura k>=5:", nrow(m_all), "registros\n")

# Strict k>=5 suppression helper: any count 1..4 becomes NA and sets suprimido_k5 = TRUE
apply_k5 <- function(df, count_cols = c("casos", "hospitalizados", "fallecidos")) {
  for (cc in count_cols) {
    if (cc %in% names(df)) {
      flag_col <- paste0(cc, "_suprimido_k5")
      df[[flag_col]] <- !is.na(df[[cc]]) & df[[cc]] > 0 & df[[cc]] < 5
      df[[cc]] <- ifelse(df[[flag_col]], NA_integer_, df[[cc]])
    }
  }
  df
}

# Tabla 1: Año x SE x Provincia x Sexo x Grupo Edad (k >= 5)
t1 <- m_all %>%
  group_by(anio, se, provincia, sexo, grupo_edad) %>%
  summarise(
    casos = n(),
    hospitalizados = sum(es_hospitalizado, na.rm = TRUE),
    fallecidos = sum(es_fallecido, na.rm = TRUE),
    .groups = "drop"
  ) %>%
  apply_k5()
write.csv(t1, file.path(minsa_out, "minsa_casos_se_provincia_sexo_grupoedad_k5.csv"), row.names = FALSE, fileEncoding = "UTF-8")

# Tabla 2: Año x Trimestre x Provincia x Cantón x Sexo x Grupo Edad (k >= 5)
t2 <- m_all %>%
  group_by(anio, trimestre, provincia, canton, sexo, grupo_edad) %>%
  summarise(
    casos = n(),
    hospitalizados = sum(es_hospitalizado, na.rm = TRUE),
    fallecidos = sum(es_fallecido, na.rm = TRUE),
    .groups = "drop"
  ) %>%
  apply_k5()
write.csv(t2, file.path(minsa_out, "minsa_casos_trimestre_canton_sexo_grupoedad_k5.csv"), row.names = FALSE, fileEncoding = "UTF-8")

# Tabla 3: Año x Grupo Edad x Sexo x Presencia Factores de Riesgo (k >= 5)
t3 <- m_all %>%
  mutate(
    tiene_factor_riesgo = ifelse(is.na(factores_riesgo) | factores_riesgo %in% c("", "NO", "NINGUNO", "SIN DATOS", "NA"), "Sin_factor_registrado", "Con_factor_registrado")
  ) %>%
  group_by(anio, grupo_edad, sexo, tiene_factor_riesgo) %>%
  summarise(
    casos = n(),
    hospitalizados = sum(es_hospitalizado, na.rm = TRUE),
    fallecidos = sum(es_fallecido, na.rm = TRUE),
    .groups = "drop"
  ) %>%
  apply_k5()
write.csv(t3, file.path(minsa_out, "minsa_casos_factores_riesgo_edad_k5.csv"), row.names = FALSE, fileEncoding = "UTF-8")

# Tabla 4: Vacunación 2021-2022 x Trimestre x Grupo Edad x Esquema Vacuna (k >= 5)
t4 <- m_all %>%
  filter(anio >= 2021) %>%
  group_by(anio, trimestre, grupo_edad, esquema_vacuna) %>%
  summarise(
    casos = n(),
    hospitalizados = sum(es_hospitalizado, na.rm = TRUE),
    fallecidos = sum(es_fallecido, na.rm = TRUE),
    .groups = "drop"
  ) %>%
  apply_k5()
write.csv(t4, file.path(minsa_out, "minsa_casos_vacunacion_2021_2022_k5.csv"), row.names = FALSE, fileEncoding = "UTF-8")

log_action("AGREGADO_K5", "99_CUARENTENA/01_microdatos_anonimizados_minsa (577,930 filas)",
           "01_DATOS_MAESTROS/01_serie_nacional_cantonal_distrital/agregados_k_anonimos_minsa/ (4 CSV)",
           sprintf("t1=%d filas, t2=%d filas, t3=%d filas, t4=%d filas — toda celda 1<=n<5 suprimida a NA", nrow(t1), nrow(t2), nrow(t3), nrow(t4)))

# Export audit log CSV
log_df <- bind_rows(LOG_ROWS)
log_csv <- file.path(PORTAL, "00_GOBERNANZA_Y_METADATOS/catalogos/registro_anonimizacion_ley8968.csv")
write.csv(log_df, log_csv, row.names = FALSE, fileEncoding = "UTF-8")
cat("\n=== PROTOCOLO COMPLETADO ===\n")
cat("Total de acciones registradas en registro_anonimizacion_ley8968.csv:", nrow(log_df), "\n")

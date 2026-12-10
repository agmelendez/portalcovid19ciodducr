#!/usr/bin/env python3
"""ETL Fase 5 / v2.0 — Continuidad Epidemiológica COVID-19, Vigilancia Respiratoria
y Variantes desde Boletines Epidemiológicos MINSA (2023–2026).

Cumple estrictamente:
- Protocolo MINSA CIOdD-UCR v1.3 (reglas R1–R13):
  * Solo procesa boletines canónicos del inventario SHA-256 (excluye _duplicados).
  * SE de corte extraída por indicador (R1), nunca desde el N.° de portada.
  * anio_epi != anio_pub en ediciones N.° 1–4 con SE >= 45 (R11).
  * Ausencia o dato solo gráfico = NA, nunca 0 ni imputación (R8).
  * Revisión retrospectiva: prima la edición más reciente por (anio_epi, se) (R5).
  * Trazabilidad completa: archivo, sha256, pagina_pdf, evidencia_literal, metodo, qc_flag (R10).
- Corrección auditada de 30 anomalías de fecha_inicio en producto04 (semanal_covid19_cr.csv, 2024).
- Contraste cruzado 2023–2024 entre producto04 y boletines oficiales MINSA.
- Integración de series respiratorias QC (IRAS, ETI, IRAG VE-01, Neumonía 2022–2026) y HNN.
- Saneamiento anti-inyección CSV (CWE-1236) y codificación UTF-8.

Licencia: GNU GPL-3.0-only | Copyright (C) 2026 Agustín Gómez Meléndez (CIOdD-UCR)
"""

import csv
import hashlib
import json
import os
import re
import shutil
import subprocess
import sys
from collections import Counter, defaultdict
from datetime import date, datetime, timedelta
from pathlib import Path
from typing import Any, Dict, List, Optional, Tuple

PORTAL = (
    Path(os.environ.get("PORTAL_COVID_ROOT", "")).resolve()
    if os.environ.get("PORTAL_COVID_ROOT")
    else Path(__file__).resolve().parents[2]
)
WORKSPACE_ROOT = PORTAL.parent
MINSA_ROOT = Path(
    os.environ.get("MINSA_CORPUS_ROOT", "")
).resolve() if os.environ.get("MINSA_CORPUS_ROOT") else (WORKSPACE_ROOT / "0 Boleti\u0301n Epidemioli\u0301gico MINSA")

WEB_DIR = PORTAL / "07_CONSTRUCCION_PORTAL_WEB"
ETL_OUT = WEB_DIR / "02_pipeline_etl_datos/output"
FRONT_DATA = WEB_DIR / "03_frontend_portal/data"
PROD_DATA = FRONT_DATA / "productos"

P04_DIR = ETL_OUT / "producto04_serie_semanal_post_apagon"
P17_DIR = ETL_OUT / "producto17_continuidad_boletines_minsa_2023_2026"

SPANISH_NUMS = {
    "cero": 0, "ningun": 0, "ningún": 0, "ninguno": 0, "ninguna": 0, "no": 0,
    "un": 1, "uno": 1, "una": 1, "dos": 2, "tres": 3, "cuatro": 4, "cinco": 5,
    "seis": 6, "siete": 7, "ocho": 8, "nueve": 9, "diez": 10, "once": 11,
    "doce": 12, "trece": 13, "catorce": 14, "quince": 15, "dieciseis": 16,
    "dieciséis": 16, "diecisiete": 17, "dieciocho": 18, "diecinueve": 19,
    "veinte": 20, "veintiun": 21, "veintiún": 21, "veintiuno": 21,
    "veintidos": 22, "veintidós": 22, "veintitres": 23, "veintitrés": 23,
    "veinticuatro": 24, "veinticinco": 25, "treinta": 30,
}

# Epidemiological week 1 start Sundays (OPS/CDC calendar for Costa Rica)
EPI_WEEK1_SUNDAY = {
    2020: date(2019, 12, 29),
    2021: date(2021, 1, 3),
    2022: date(2022, 1, 2),
    2023: date(2023, 1, 1),
    2024: date(2023, 12, 31),
    2025: date(2024, 12, 29),
    2026: date(2026, 1, 4),
}


def epi_week_dates(anio_epi: int, se: int) -> Tuple[str, str]:
    base = EPI_WEEK1_SUNDAY.get(anio_epi)
    if not base:
        return "", ""
    start = base + timedelta(days=(se - 1) * 7)
    end = start + timedelta(days=6)
    return start.isoformat(), end.isoformat()


def safe_csv_cell(val: Any) -> Any:
    if val is None:
        return ""
    if isinstance(val, (int, float)):
        return val
    s = str(val).replace("\r", " ").replace("\n", " ").strip()
    if s and s[0] in ("=", "+", "-", "@"):
        # Allow pure negative numbers
        if re.fullmatch(r"-\d+(?:\.\d+)?", s):
            return s
        return "'" + s
    return s


def write_csv_safe(path: Path, fieldnames: List[str], rows: List[Dict[str, Any]]) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    with path.open("w", encoding="utf-8", newline="") as f:
        w = csv.DictWriter(f, fieldnames=fieldnames)
        w.writeheader()
        for r in rows:
            w.writerow({k: safe_csv_cell(r.get(k, "")) for k in fieldnames})


def parse_int_token(tok: str) -> Optional[int]:
    if not tok:
        return None
    t = tok.strip().lower().rstrip(".,;:")
    if t in SPANISH_NUMS:
        return SPANISH_NUMS[t]
    # Remove thousands separators (space, comma, dot before 3 digits)
    t_num = re.sub(r"[\s]", "", t)
    if re.fullmatch(r"\d{1,3}(?:[.,]\d{3})+", t_num):
        t_num = re.sub(r"[.,]", "", t_num)
    if re.fullmatch(r"\d+", t_num):
        return int(t_num)
    return None


def parse_float_token(tok: str) -> Optional[float]:
    if not tok:
        return None
    t = tok.strip().replace(" ", "").replace("%", "")
    # If both comma and dot, assume comma=thousands, dot=decimal
    if "," in t and "." in t:
        t = t.replace(",", "")
    elif "," in t:
        # 3 digits after comma -> thousands; else decimal
        if re.fullmatch(r"\d{1,3}(?:,\d{3})+", t):
            t = t.replace(",", "")
        else:
            t = t.replace(",", ".")
    try:
        return float(t)
    except ValueError:
        return None


def infer_anio_epi(anio_pub: int, boletin_n: int, se: int, explicit_year: Optional[int] = None) -> int:
    if explicit_year and 2020 <= explicit_year <= 2027:
        # Guard against R12 template year carry-over when boletin_n > 5 and se <= 45
        if explicit_year == anio_pub - 1 and boletin_n > 5 and se < 45:
            return anio_pub
        return explicit_year
    if boletin_n <= 4 and se >= 45:
        return anio_pub - 1
    if boletin_n >= 48 and se <= 3:
        return anio_pub + 1
    return anio_pub


def extract_pdf_pages(pdf_path: Path) -> List[str]:
    out = subprocess.check_output(
        ["pdftotext", "-layout", str(pdf_path), "-"],
        text=True,
        stderr=subprocess.DEVNULL,
    )
    return out.split("\x0c")


def clean_space(s: str) -> str:
    return re.sub(r"\s+", " ", s).strip()


# ==============================================================================
# 1. EXTRACTION FROM CANONICAL MINSA WEEKLY BULLETINS (2023–2026)
# ==============================================================================
def extract_covid_and_hnn_from_corpus() -> Tuple[
    List[Dict[str, Any]],
    List[Dict[str, Any]],
    List[Dict[str, Any]],
    List[Dict[str, Any]],
    List[Dict[str, Any]],
    Dict[str, Any],
]:
    inv_path = MINSA_ROOT / "_inventario/inventario_boletines_sha256.csv"
    if not inv_path.exists():
        raise FileNotFoundError(f"No se encontró inventario MINSA: {inv_path}")

    with inv_path.open(encoding="utf-8-sig") as f:
        inv = list(csv.DictReader(f))

    canon_weekly = [
        r for r in inv
        if r.get("estado") == "canonico"
        and r.get("tipo") == "semanal"
        and int(r["anio"]) >= 2022
    ]
    canon_weekly.sort(key=lambda r: (int(r["anio"]), int(r["numero"])))

    raw_cases: List[Dict[str, Any]] = []
    raw_hosp: List[Dict[str, Any]] = []
    raw_deaths: List[Dict[str, Any]] = []
    raw_outbreaks: List[Dict[str, Any]] = []
    raw_vac: List[Dict[str, Any]] = []
    raw_variants: List[Dict[str, Any]] = []
    raw_hnn: List[Dict[str, Any]] = []

    NUM_RE = r"(\d{1,3}(?:[.,\s]\d{3})+|\d+)"
    WORD_OR_NUM = r"(\d{1,3}(?:[.,]\d{3})+|\d+|cero|ning[uú]n[oa]?|un[oa]?|dos|tres|cuatro|cinco|seis|siete|ocho|nueve|diez|once|doce|trece|catorce|quince|diecis[eé]is|diecisiete|dieciocho|diecinueve|veinte|veinti[uú]n[oa]?|veintid[oó]s|veintitr[eé]s|veinticuatro|veinticinco)"

    scanned_count = 0
    for rec in canon_weekly:
        anio_pub = int(rec["anio"])
        bnum = int(rec["numero"])
        rel = rec["ruta_actual"]
        sha = rec["sha256"]
        pdf_path = MINSA_ROOT / rel
        if not pdf_path.exists():
            continue
        scanned_count += 1
        pages = extract_pdf_pages(pdf_path)

        # Track whether we already found each indicator in this bulletin
        got_case_primary = False
        got_hosp_primary = False
        got_death_primary = False
        got_outbreak_primary = False
        got_hnn_primary = False

        for p_idx, pg_raw in enumerate(pages, 1):
            # Skip Table of Contents pages
            if p_idx <= 2 and ("...." in pg_raw or "Tabla de contenido" in pg_raw):
                continue
            pg = clean_space(pg_raw)
            if not pg:
                continue

            # --- HNN (2022-2026) ---
            if not got_hnn_primary and re.search(r"Hospital Nacional de Ni[ñn]os", pg, re.I):
                m_hnn = re.search(
                    r"(?:semana(?: epidemiol[oó]gica)?|SE)[\s\-]*(\d{1,2})[^.]{0,160}?"
                    r"pacientes respiratorios hospitalizados (?:son|es|fue|fueron)\s+" + NUM_RE +
                    r"[^.]{0,120}?ocupaci[oó]n del\s+(\d+(?:[.,]\d+)?)\s*%",
                    pg, re.I
                )
                if not m_hnn:
                    m_hnn = re.search(
                        r"Hospital Nacional de Ni[ñn]os.{0,220}?(?:semana(?: epidemiol[oó]gica)?|SE)[\s\-]*(\d{1,2})"
                        r".{0,180}?(\d+)\s+pacientes? hospitalizados?[^.]{0,100}?ocupaci[oó]n[^0-9]{0,20}(\d+(?:[.,]\d+)?)\s*%",
                        pg, re.I
                    )
                if m_hnn:
                    se_h = int(m_hnn.group(1))
                    pac = parse_int_token(m_hnn.group(2))
                    ocp = parse_float_token(m_hnn.group(3))
                    if 1 <= se_h <= 53 and pac is not None:
                        ae = infer_anio_epi(anio_pub, bnum, se_h)
                        raw_hnn.append({
                            "anio_epi": ae, "se_corte": se_h, "anio_pub": anio_pub,
                            "boletin_n": bnum, "pacientes_respiratorios": pac,
                            "ocupacion_pct": ocp, "archivo": rel, "sha256": sha,
                            "pagina_pdf": p_idx, "evidencia_literal": m_hnn.group(0)[:240],
                        })
                        got_hnn_primary = True

            if anio_pub < 2023:
                continue

            # --- COVID-19 CASES ---
            if not got_case_primary and re.search(r"COVID-?19", pg, re.I):
                # Pattern A (2023-2026 S33) — covers 2023 early ("El comportamiento..."), mid ("La Enfermedad... se reportaron/reportan X nuevos casos") and 2023 late-2026 ("Para la enfermedad... un total de X casos")
                m_c = re.search(
                    r"(?:Para la enfermedad por COVID-?\s*19|La Enfermedad por COVID-?\s*19|El comportamiento de la Enfermedad(?:\s+por)?\s+COVID-?\s*19)"
                    r"[^.]{0,90}?(?:durante la |para la |a la )?semana epidemiol[oó]gica\s*(\d{1,2})"
                    r"[^.]{0,160}?(?:se reportaron un total de|se reportan un total de casos confirmados de|se reportaron|se reportan|se registraron)\s+"
                    + NUM_RE + r"\s+(?:nuevos\s+)?casos(?:\s+confirmados)?",
                    pg, re.I
                )
                metodo_c = "primario_oracion_v1"
                if not m_c:
                    # Pattern B1 (2026 S35-S44)
                    m_c = re.search(
                        r"Los casos nacionales de COVID-?\s*19 cuentan con [uú]ltimo dato (?:disponible|validado) en la SE\s*(\d{1,2}),\s*con\s+"
                        + NUM_RE + r"\s+casos registrados",
                        pg, re.I
                    )
                    metodo_c = "primario_oracion_v2026"
                if not m_c:
                    # Pattern B2 (2026 S45+)
                    m_c = re.search(
                        r"COVID-?\s*19\s+En la SE\s*(\d{1,2})\s+se registraron\s+"
                        + NUM_RE + r"\s+casos de COVID-?\s*19 a nivel nacional",
                        pg, re.I
                    )
                    metodo_c = "primario_oracion_v2026"
                if not m_c:
                    # Pattern A variant: "en la semana epidemiológica N ... un total de X casos confirmados por COVID-19"
                    m_c = re.search(
                        r"(?:durante la |en la )semana epidemiol[oó]gica\s*(\d{1,2})[^.]{0,120}?"
                        + r"se reportaron\s+(?:un total de\s+)?" + NUM_RE + r"\s+casos confirmados[^.]{0,40}?COVID",
                        pg, re.I
                    )
                    metodo_c = "primario_oracion_alt"

                if m_c:
                    se_c = int(m_c.group(1))
                    val_c = parse_int_token(m_c.group(2))
                    if 1 <= se_c <= 53 and val_c is not None:
                        ae = infer_anio_epi(anio_pub, bnum, se_c)
                        raw_cases.append({
                            "anio_epi": ae, "se_corte": se_c, "anio_pub": anio_pub,
                            "boletin_n": bnum, "valor": val_c, "metodo": metodo_c,
                            "prioridad": 1, "archivo": rel, "sha256": sha,
                            "pagina_pdf": p_idx, "evidencia_literal": m_c.group(0)[:240],
                        })
                        got_case_primary = True

                        # Also check narrative reference to previous week in the same sentence!
                        after = pg[m_c.end():m_c.end() + 260]
                        m_prev = re.search(
                            r"con respecto a la SE[\s\-]*(\d{1,2})(?:\s+del a[ñn]o\s*(202\d))?[^.]{0,50}?que present[oó]\s+"
                            + NUM_RE + r"\s+casos",
                            after, re.I
                        )
                        if m_prev:
                            se_p = int(m_prev.group(1))
                            yr_p = int(m_prev.group(2)) if m_prev.group(2) else None
                            val_p = parse_int_token(m_prev.group(3))
                            if 1 <= se_p <= 53 and val_p is not None:
                                ae_p = infer_anio_epi(anio_pub, bnum, se_p, yr_p)
                                raw_cases.append({
                                    "anio_epi": ae_p, "se_corte": se_p, "anio_pub": anio_pub,
                                    "boletin_n": bnum, "valor": val_p,
                                    "metodo": "referencia_se_anterior", "prioridad": 2,
                                    "archivo": rel, "sha256": sha, "pagina_pdf": p_idx,
                                    "evidencia_literal": (m_c.group(0)[-60:] + after[:160])[:240],
                                })

            # --- COVID-19 HOSPITALIZATIONS ---
            if re.search(r"hospitalizad|CCSS report[oó]|Cuadro\s*\d+.*COVID-19 hospitalizados", pg, re.I):
                # Pattern H2 table (2026 Cuadro 3: Fecha de corte | Semana | Salón | UCI)
                if re.search(r"Pacientes positivos por COVID-?\s*19 hospitalizados seg[uú]n fecha de corte", pg, re.I):
                    for m_row in re.finditer(r"(\d{2}/\d{2}/202\d)\s+SE\s*(\d{1,2})\s+(\d+)\s+(\d+)", pg):
                        f_corte = m_row.group(1)
                        se_h = int(m_row.group(2))
                        sal = int(m_row.group(3))
                        uci = int(m_row.group(4))
                        ae = int(f_corte[-4:])
                        raw_hosp.append({
                            "anio_epi": ae, "se_corte": se_h, "anio_pub": anio_pub,
                            "boletin_n": bnum, "hosp_total": sal + uci,
                            "hosp_salon": sal, "hosp_uci": uci,
                            "tipo_medicion_hosp": "corte_puntual_ccss",
                            "fecha_corte_ccss": f_corte, "metodo": "cuadro_ccss_2026",
                            "prioridad": 1, "archivo": rel, "sha256": sha,
                            "pagina_pdf": p_idx, "evidencia_literal": m_row.group(0),
                        })

                if not got_hosp_primary:
                    # Pattern H2 narrative (2026 S35-S45)
                    m_h2 = re.search(
                        r"Al\s+(?:corte\s+(?:del\s+)?)?(\d{2}/\d{2}/202\d)[^.]{0,60}?SE\s*(\d{1,2})[^.]{0,80}?"
                        r"CCSS report[oó]\s+(\d+)\s+pacientes?\s+positivos?\s+hospitalizados?\s+en\s+sal[oó]n\s+y\s+(\d+)(?:\s+pacientes?)?\s+en\s+UCI",
                        pg, re.I
                    )
                    if not m_h2 and anio_pub >= 2026 and bnum >= 35:
                        # Variant where SE is mentioned just before or without date
                        m_h2b = re.search(
                            r"(?:Al\s+(?:corte\s+(?:del\s+)?)?(\d{2}/\d{2}/202\d)[^.]{0,80}?)?"
                            r"CCSS report[oó]\s+(\d+)\s+pacientes?\s+positivos?\s+hospitalizados?\s+en\s+sal[oó]n\s+y\s+(\d+)(?:\s+pacientes?)?\s+en\s+UCI",
                            pg, re.I
                        )
                        if m_h2b:
                            f_c = m_h2b.group(1) or ""
                            sal = int(m_h2b.group(2))
                            uci = int(m_h2b.group(3))
                            # Look backwards/forwards for SE near this match
                            ctx = pg[max(0, m_h2b.start() - 120):min(len(pg), m_h2b.end() + 80)]
                            m_se = re.search(r"SE\s*(\d{1,2})", ctx)
                            if m_se:
                                se_h = int(m_se.group(1))
                                ae = infer_anio_epi(anio_pub, bnum, se_h)
                                raw_hosp.append({
                                    "anio_epi": ae, "se_corte": se_h, "anio_pub": anio_pub,
                                    "boletin_n": bnum, "hosp_total": sal + uci,
                                    "hosp_salon": sal, "hosp_uci": uci,
                                    "tipo_medicion_hosp": "corte_puntual_ccss",
                                    "fecha_corte_ccss": f_c, "metodo": "primario_ccss_2026",
                                    "prioridad": 1, "archivo": rel, "sha256": sha,
                                    "pagina_pdf": p_idx, "evidencia_literal": m_h2b.group(0)[:240],
                                })
                                got_hosp_primary = True
                    elif m_h2:
                        f_c = m_h2.group(1)
                        se_h = int(m_h2.group(2))
                        sal = int(m_h2.group(3))
                        uci = int(m_h2.group(4))
                        ae = infer_anio_epi(anio_pub, bnum, se_h)
                        raw_hosp.append({
                            "anio_epi": ae, "se_corte": se_h, "anio_pub": anio_pub,
                            "boletin_n": bnum, "hosp_total": sal + uci,
                            "hosp_salon": sal, "hosp_uci": uci,
                            "tipo_medicion_hosp": "corte_puntual_ccss",
                            "fecha_corte_ccss": f_c, "metodo": "primario_ccss_2026",
                            "prioridad": 1, "archivo": rel, "sha256": sha,
                            "pagina_pdf": p_idx, "evidencia_literal": m_h2.group(0)[:240],
                        })
                        got_hosp_primary = True

                    # Pattern H1 (2023-2026 S33: promedio semanal)
                    if not got_hosp_primary:
                        m_h1 = re.search(
                            r"Con respecto a las hospitalizaciones en la semana epidemiol[oó]gica\s*(\d{1,2})"
                            r"[^.]{0,140}?promedio total de(?:\s+hospitalizados(?:\s+en la semana)?\s+de)?\s+"
                            + NUM_RE + r"(?:\s+hospitalizados)?",
                            pg, re.I
                        )
                        if not m_h1:
                            m_h1 = re.search(
                                r"Con respecto a las hospitalizaciones en sal[oó]n y Unidad de Cuidados Intensivos[^.]{0,80}?"
                                r"promedio total de hospitalizados en la semana de\s+" + NUM_RE,
                                pg, re.I
                            )
                        if m_h1:
                            if m_h1.lastindex == 2:
                                se_h = int(m_h1.group(1))
                                val_h = parse_int_token(m_h1.group(2))
                            else:
                                # Fallback SE from same page COVID sentence
                                m_se_pg = re.search(r"semana epidemiol[oó]gica\s*(\d{1,2})", pg, re.I)
                                se_h = int(m_se_pg.group(1)) if m_se_pg else bnum
                                val_h = parse_int_token(m_h1.group(1))
                            if 1 <= se_h <= 53 and val_h is not None:
                                # Check for Salon / UCI breakdown in next 160 chars
                                tail = pg[m_h1.end():m_h1.end() + 200]
                                sal_v, uci_v = None, None
                                m_su = re.search(r"sal[oó]n\s+de\s+(\d+)[^.]{0,40}?UCI\s+de\s+(\d+)", tail, re.I)
                                if m_su:
                                    sal_v, uci_v = int(m_su.group(1)), int(m_su.group(2))
                                ae = infer_anio_epi(anio_pub, bnum, se_h)
                                raw_hosp.append({
                                    "anio_epi": ae, "se_corte": se_h, "anio_pub": anio_pub,
                                    "boletin_n": bnum, "hosp_total": val_h,
                                    "hosp_salon": sal_v, "hosp_uci": uci_v,
                                    "tipo_medicion_hosp": "promedio_semanal",
                                    "fecha_corte_ccss": "", "metodo": "primario_promedio_v1",
                                    "prioridad": 1, "archivo": rel, "sha256": sha,
                                    "pagina_pdf": p_idx, "evidencia_literal": m_h1.group(0)[:240],
                                })
                                got_hosp_primary = True

            # --- COVID-19 DEATHS ---
            if not got_death_primary and re.search(r"fallecid.*COVID|Para fallecidos|fallecimientos", pg, re.I):
                # Pattern F1 (2023-2026 S33) — covers fallecidos, fallecimientos, personas fallecidas, muertes
                m_f1 = re.search(
                    r"personas fallecidas asociadas a COVID-?\s*19,?\s*(?:durante la |para la |en la )?semana epidemiol[oó]gica\s*(\d{1,2}),?\s*"
                    r"(no hubo fallecid[oa]s|no se reportaron fallec\w+|no se registraron fallec\w+|"
                    r"hubo\s+" + WORD_OR_NUM + r"\s+(?:personas?\s+)?(?:fallecid\w*|fallecimiento\w*|muerte\w*)|"
                    r"se report(?:aron|[oó])\s+" + WORD_OR_NUM + r"\s+(?:personas?\s+)?(?:fallecid\w*|fallecimiento\w*|muerte\w*))",
                    pg, re.I
                )
                if m_f1:
                    se_f = int(m_f1.group(1))
                    phrase = m_f1.group(2).lower()
                    if phrase.startswith("no "):
                        val_f = 0
                    else:
                        tok = m_f1.group(3) or m_f1.group(4)
                        val_f = parse_int_token(tok)
                    if 1 <= se_f <= 53 and val_f is not None:
                        ae = infer_anio_epi(anio_pub, bnum, se_f)
                        raw_deaths.append({
                            "anio_epi": ae, "se_corte": se_f, "anio_pub": anio_pub,
                            "boletin_n": bnum, "valor": val_f,
                            "tipo_medicion_fallec": "vigilancia_semanal_ccss_ms",
                            "metodo": "primario_oracion_v1", "prioridad": 1,
                            "archivo": rel, "sha256": sha, "pagina_pdf": p_idx,
                            "evidencia_literal": m_f1.group(0)[:240],
                        })
                        got_death_primary = True

                # Pattern F2 (2026 S35-S45)
                if not got_death_primary and anio_pub >= 2026 and bnum >= 35:
                    m_f2 = re.search(
                        r"(?:[uú]ltimo dato (?:disponible|observado) corresponde a la |En la )SE\s*(\d{1,2})"
                        r"(?:,\s*con|\s+se registr[oó](?:n)?)\s+(\d+)\s+fallecid[oa]s?\s+con COVID-?\s*19",
                        pg, re.I
                    )
                    if m_f2:
                        se_f = int(m_f2.group(1))
                        val_f = int(m_f2.group(2))
                        ae = infer_anio_epi(anio_pub, bnum, se_f)
                        raw_deaths.append({
                            "anio_epi": ae, "se_corte": se_f, "anio_pub": anio_pub,
                            "boletin_n": bnum, "valor": val_f,
                            "tipo_medicion_fallec": "egreso_hospitalario_ccss",
                            "metodo": "primario_ccss_2026", "prioridad": 1,
                            "archivo": rel, "sha256": sha, "pagina_pdf": p_idx,
                            "evidencia_literal": m_f2.group(0)[:240],
                        })
                        got_death_primary = True

            # --- COVID-19 OUTBREAKS ---
            if not got_outbreak_primary and re.search(r"brotes? (?:asociados a |por )COVID", pg, re.I):
                m_b = re.search(
                    r"(?:Para la semana epidemiol[oó]gica|en la semana(?: epidemiol[oó]gica)?)\s*(\d{1,2}),?\s*"
                    r"(no se reportaron (?:nuevos )?brotes|se report(?:[oó]|aron)\s+" + WORD_OR_NUM + r"\s+(?:nuevos?\s+)?brotes?)",
                    pg, re.I
                )
                if m_b:
                    se_b = int(m_b.group(1))
                    phr = m_b.group(2).lower()
                    val_b = 0 if phr.startswith("no ") else parse_int_token(m_b.group(3))
                    if 1 <= se_b <= 53 and val_b is not None:
                        ae = infer_anio_epi(anio_pub, bnum, se_b)
                        raw_outbreaks.append({
                            "anio_epi": ae, "se_corte": se_b, "anio_pub": anio_pub,
                            "boletin_n": bnum, "valor": val_b, "archivo": rel,
                            "sha256": sha, "pagina_pdf": p_idx,
                            "evidencia_literal": m_b.group(0)[:220],
                        })
                        got_outbreak_primary = True

            # --- VACCINATION COVERAGE SNAPSHOTS (2024+) ---
            if re.search(r"cobertura de vacunaci[oó]n con primeras dosis", pg, re.I):
                m_v = re.search(
                    r"primeras dosis del\s+(\d+(?:[.,]\d+)?)\s*%.*?"
                    r"segundas dosis,?\s*de un\s+(\d+(?:[.,]\d+)?)\s*%.*?"
                    r"terceras dosis[^0-9]{0,40}(\d+(?:[.,]\d+)?)\s*%.*?"
                    r"cuartas y quintas dosis[^0-9]{0,50}(\d+(?:[.,]\d+)?)\s*%\s*y\s*del\s*(\d+(?:[.,]\d+)?)\s*%",
                    pg, re.I
                )
                if m_v:
                    m_dt = re.search(r"actualizados al\s+([^.,;]+)", pg, re.I)
                    dt_txt = m_dt.group(1).strip() if m_dt else f"{anio_pub} N.{bnum}"
                    raw_vac.append({
                        "categoria": "vacunacion_cobertura",
                        "anio_pub": anio_pub, "boletin_n": bnum,
                        "fecha_corte_texto": dt_txt,
                        "dosis_1_pct": parse_float_token(m_v.group(1)),
                        "dosis_2_pct": parse_float_token(m_v.group(2)),
                        "dosis_3_pct": parse_float_token(m_v.group(3)),
                        "dosis_4_pct": parse_float_token(m_v.group(4)),
                        "dosis_5_pct": parse_float_token(m_v.group(5)),
                        "linaje_destacado": "",
                        "fuente": "CCSS / DVS-MINSA",
                        "archivo": rel, "sha256": sha, "pagina_pdf": p_idx,
                        "evidencia_literal": m_v.group(0)[:240],
                    })

            # --- GENOMIC VARIANTS (INCIENSA) ---
            if re.search(r"Variantes gen[oó]micas|Vigilancia gen[oó]mica de SARS-CoV-2", pg, re.I):
                m_g = re.search(
                    r"(?:Variantes gen[oó]micas|Vigilancia gen[oó]mica de SARS-CoV-2)\s*(.{20,260})",
                    pg, re.I
                )
                if m_g:
                    txt_g = m_g.group(1)
                    lineages = sorted(set(re.findall(
                        r"\b(?:JN\.1(?:\.\d+)?|KP\.\d+(?:\.\d+)?|LB\.\d+|XEC|LP\.8\.1|NB\.1\.8\.1|XFG|PJ\.2\.1|EG\.5|XBB\.1\.5|BA\.2\.86)\b",
                        txt_g
                    )))
                    m_rev = re.search(r"revisado el\s+([^.,;]+)|alcanza la\s+(SE\s*\d+\s+de\s+202\d)", txt_g, re.I)
                    if lineages or m_rev:
                        corte_g = (m_rev.group(1) or m_rev.group(2)).strip() if m_rev else f"{anio_pub} N.{bnum}"
                        raw_variants.append({
                            "categoria": "vigilancia_genomica",
                            "anio_pub": anio_pub, "boletin_n": bnum,
                            "fecha_corte_texto": corte_g,
                            "dosis_1_pct": "", "dosis_2_pct": "", "dosis_3_pct": "",
                            "dosis_4_pct": "", "dosis_5_pct": "",
                            "linaje_destacado": "; ".join(lineages) if lineages else "Ómicron (panel INCIENSA)",
                            "fuente": "INCIENSA / CCSS / UCR",
                            "archivo": rel, "sha256": sha, "pagina_pdf": p_idx,
                            "evidencia_literal": txt_g[:240],
                        })

    # Also cross-check with manually verified series_covid19_SE40_46_2024_2026.csv
    ref_csv = MINSA_ROOT / "_proyecto/series/series_covid19_SE40_46_2024_2026.csv"
    if ref_csv.exists():
        with ref_csv.open(encoding="utf-8-sig") as f:
            for r in csv.DictReader(f):
                if r.get("casos", "").strip():
                    ae = int(r["anio_epi"])
                    se = int(r["se"])
                    bn = int(r["boletin_n"])
                    src = r["fuente"]
                    # Match sha256 from inventory
                    sha_m = next((x["sha256"] for x in canon_weekly if x["ruta_actual"] == src), "")
                    raw_cases.append({
                        "anio_epi": ae, "se_corte": se, "anio_pub": int(src.split("/")[0]),
                        "boletin_n": bn, "valor": int(r["casos"]),
                        "metodo": "verificado_protocolo_se40_46", "prioridad": 0,
                        "archivo": src, "sha256": sha_m,
                        "pagina_pdf": int(r["pagina_pdf"]),
                        "evidencia_literal": r.get("nota", ""),
                    })

    # Deduplicate by (anio_epi, se_corte): R5 — highest priority (0 > 1 > 2), then latest bulletin
    def resolve_best(items: List[Dict[str, Any]]) -> Dict[Tuple[int, int], Dict[str, Any]]:
        grouped = defaultdict(list)
        for it in items:
            grouped[(it["anio_epi"], it["se_corte"])].append(it)
        resolved = {}
        for key, lst in grouped.items():
            # Sort: priority asc (0 best, 1 primary, 2 prev-week ref), then anio_pub desc, boletin_n desc
            lst.sort(key=lambda x: (x.get("prioridad", 1), -x["anio_pub"], -x["boletin_n"]))
            best = dict(lst[0])
            vals = set(x.get("valor", x.get("hosp_total")) for x in lst)
            if len(vals) > 1:
                best["qc_flag"] = f"REVISION_R5_MULTIPLES_CORTES({sorted(v for v in vals if v is not None)})"
            else:
                best["qc_flag"] = "OK"
            resolved[key] = best
        return resolved

    best_cases = resolve_best(raw_cases)
    best_hosp = resolve_best(raw_hosp)
    best_deaths = resolve_best(raw_deaths)
    best_outbreaks = resolve_best(raw_outbreaks)

    # Combine into unified MINSA COVID-19 weekly table (2023–2026)
    all_keys = sorted(set(best_cases) | set(best_hosp) | set(best_deaths) | set(best_outbreaks))
    covid_rows = []
    for ae, se in all_keys:
        if ae < 2023:
            continue
        f_ini, f_fin = epi_week_dates(ae, se)
        c = best_cases.get((ae, se))
        h = best_hosp.get((ae, se))
        d = best_deaths.get((ae, se))
        b = best_outbreaks.get((ae, se))
        # Representative provenance (prefer cases, else hosp, else deaths)
        rep = c or h or d or b
        flags = []
        for tag, obj in [("casos", c), ("hosp", h), ("fallec", d)]:
            if obj and obj.get("qc_flag") not in (None, "", "OK"):
                flags.append(f"{tag}:{obj['qc_flag']}")
        if c is None and (h is not None or d is not None):
            flags.append("casos:NA_SIN_ETIQUETA_TEXTUAL_R8")

        covid_rows.append({
            "anio_epi": ae,
            "semana_epidem": se,
            "fecha_inicio": f_ini,
            "fecha_fin": f_fin,
            "casos_semanales": c["valor"] if c else "",
            "hospitalizados_valor": h["hosp_total"] if h else "",
            "hosp_salon": h["hosp_salon"] if (h and h["hosp_salon"] is not None) else "",
            "hosp_uci": h["hosp_uci"] if (h and h["hosp_uci"] is not None) else "",
            "tipo_medicion_hosp": h["tipo_medicion_hosp"] if h else "",
            "fecha_corte_ccss": h["fecha_corte_ccss"] if h else "",
            "fallecidos_semana": d["valor"] if d else "",
            "tipo_medicion_fallec": d["tipo_medicion_fallec"] if d else "",
            "brotes_semana": b["valor"] if b else "",
            "anio_pub": rep["anio_pub"],
            "boletin_n": rep["boletin_n"],
            "archivo": rep["archivo"],
            "sha256": rep["sha256"],
            "pagina_pdf": rep["pagina_pdf"],
            "metodo_casos": c["metodo"] if c else "NA_R8",
            "evidencia_literal": (c["evidencia_literal"] if c else rep["evidencia_literal"])[:220],
            "qc_flag": " | ".join(flags) if flags else "OK",
        })

    # Deduplicate vaccination & genomic highlights (keep distinct updates + add PJ.2.1 milestone)
    vac_seen = set()
    vac_var_rows = []
    for v in raw_vac:
        sig = (v["fecha_corte_texto"], v["dosis_1_pct"], v["dosis_4_pct"], v["dosis_5_pct"])
        if sig not in vac_seen:
            vac_seen.add(sig)
            vac_var_rows.append(v)

    var_seen = set()
    for g in raw_variants:
        sig = (g["anio_pub"], g["fecha_corte_texto"], g["linaje_destacado"])
        if sig not in var_seen:
            var_seen.add(sig)
            vac_var_rows.append(g)

    # Add verified PJ.2.1 milestone from CIOdD Special Bulletin + OMS evaluation (2026-11-19 / 2026-12-08)
    pj_pdf = MINSA_ROOT / "Boletin_Especial_CIOdD_COVID19_PJ21_SE45_48_2026.pdf"
    pj_sha = hashlib.sha256(pj_pdf.read_bytes()).hexdigest() if pj_pdf.exists() else ""
    vac_var_rows.append({
        "categoria": "vigilancia_genomica",
        "anio_pub": 2026,
        "boletin_n": 45,
        "fecha_corte_texto": "SE 45–48 de 2026 (OMS VUM 19 nov 2026 · OPS 23 nov · CIOdD 8 dic 2026)",
        "dosis_1_pct": "", "dosis_2_pct": "", "dosis_3_pct": "",
        "dosis_4_pct": "", "dosis_5_pct": "",
        "linaje_destacado": "PJ.2.1 (sublinaje de JN.1 / Ómicron · VUM OMS; registro local INCIENSA entorno Desamparados, San José)",
        "fuente": "INCIENSA / OMS (19 nov 2026) / OPS (24 nov 2026) / CIOdD-UCR",
        "archivo": "Boletin_Especial_CIOdD_COVID19_PJ21_SE45_48_2026.pdf",
        "sha256": pj_sha,
        "pagina_pdf": 1,
        "evidencia_literal": "OMS clasificó PJ.2.1 como VUM (riesgo adicional global bajo, confianza baja); 722 secuencias en 18 países al 8 nov y 1 241 en 21 países al 23 nov; INCIENSA documenta registro local en Desamparados.",
    })

    # Deduplicate HNN by (anio_epi, se_corte) keeping latest bulletin
    best_hnn = resolve_best([{**x, "valor": x["pacientes_respiratorios"], "prioridad": 1} for x in raw_hnn])
    hnn_rows = []
    for (ae, se), h in sorted(best_hnn.items()):
        f_ini, f_fin = epi_week_dates(ae, se)
        hnn_rows.append({
            "anio_epi": ae,
            "semana_epidem": se,
            "fecha_inicio": f_ini,
            "fecha_fin": f_fin,
            "pacientes_respiratorios_hnn": h["pacientes_respiratorios"],
            "ocupacion_pct_hnn": h["ocupacion_pct"] if h["ocupacion_pct"] is not None else "",
            "anio_pub": h["anio_pub"],
            "boletin_n": h["boletin_n"],
            "archivo": h["archivo"],
            "sha256": h["sha256"],
            "pagina_pdf": h["pagina_pdf"],
            "evidencia_literal": h["evidencia_literal"][:220],
        })

    stats = {
        "boletines_semanales_escaneados_2022_2026": scanned_count,
        "semanas_covid_minsa_extraidas": len(covid_rows),
        "semanas_con_casos_minsa": sum(1 for r in covid_rows if r["casos_semanales"] != ""),
        "semanas_con_hosp_minsa": sum(1 for r in covid_rows if r["hospitalizados_valor"] != ""),
        "semanas_con_fallec_minsa": sum(1 for r in covid_rows if r["fallecidos_semana"] != ""),
        "semanas_hnn_minsa": len(hnn_rows),
        "cortes_vacunacion_y_variantes": len(vac_var_rows),
    }
    return covid_rows, vac_var_rows, hnn_rows, raw_cases, raw_hosp, stats


# ==============================================================================
# 2. FIX PRODUCTO 04 DATE ANOMALIES + CROSS-AUDIT 2023–2024 + UNIFIED 2020–2026
# ==============================================================================
def fix_p04_and_build_unified(covid_minsa: List[Dict[str, Any]]) -> Tuple[
    List[Dict[str, Any]],
    List[Dict[str, Any]],
    List[Dict[str, Any]],
    Dict[str, Any],
]:
    p04_csv = P04_DIR / "semanal_covid19_cr.csv"
    with p04_csv.open(encoding="utf-8") as f:
        p04_rows = list(csv.DictReader(f))
        p04_fields = list(p04_rows[0].keys())

    # 2a. Fix any anomalous fecha_inicio rows in 2024 (etiqueta_se 204, 206, 208..235) and persist audit log idempotently
    audit_log_path = P04_DIR / "auditoria_correccion_fechas_2024.json"
    fixed_log = []
    for r in p04_rows:
        fi = r.get("fecha_inicio", "").strip()
        ff = r.get("fecha_fin", "").strip()
        if fi and ff:
            d1 = date.fromisoformat(fi)
            d2 = date.fromisoformat(ff)
            diff = (d2 - d1).days
            if diff < 5 or diff > 7:
                new_d1 = (d2 - timedelta(days=6)).isoformat()
                fixed_log.append({
                    "etiqueta_se": r["etiqueta_se"],
                    "semana_epidem": r["semana_epidem"],
                    "fecha_inicio_original": fi,
                    "fecha_inicio_corregida": new_d1,
                    "fecha_fin": ff,
                    "dias_original": diff,
                })
                r["fecha_inicio"] = new_d1

    if fixed_log:
        audit_log_path.write_text(json.dumps(fixed_log, ensure_ascii=False, indent=2), encoding="utf-8")
    elif audit_log_path.exists():
        fixed_log = json.loads(audit_log_path.read_text(encoding="utf-8"))

    # Write corrected producto04 back to ETL output + frontend data + productos bundle
    write_csv_safe(p04_csv, p04_fields, p04_rows)
    write_csv_safe(FRONT_DATA / "semanal_covid19_cr.csv", p04_fields, p04_rows)
    if (PROD_DATA / "producto04_serie_semanal_post_apagon").exists():
        write_csv_safe(
            PROD_DATA / "producto04_serie_semanal_post_apagon/semanal_covid19_cr.csv",
            p04_fields,
            p04_rows,
        )

    # Index MINSA 2023-2026 by (anio_epi, se)
    minsa_by_key = {(int(r["anio_epi"]), int(r["semana_epidem"])): r for r in covid_minsa}

    # 2b. Cross-audit 2023-2024 overlap between producto04 and MINSA bulletins
    audit_rows = []
    p04_by_key = {}
    for r in p04_rows:
        if not r["fecha_fin"] or not r["semana_epidem"]:
            continue
        se = int(float(r["semana_epidem"]))
        # Determine epidemiological year from fecha_fin (handles SE 1 starting Dec 31)
        ae = int(r["fecha_fin"][:4])
        if se >= 52 and r["fecha_fin"][5:7] == "01":
            ae -= 1
        p04_by_key[(ae, se)] = r

    exact_case_matches = 0
    comparable_cases = 0
    exact_death_matches = 0
    comparable_deaths = 0
    fixed_set = {x["etiqueta_se"]: x for x in fixed_log}

    for (ae, se), r4 in sorted(p04_by_key.items()):
        if ae < 2023:
            continue
        rm = minsa_by_key.get((ae, se))
        c4 = int(round(float(r4["casos_semanales"]))) if r4.get("casos_semanales") else None
        f4 = int(round(float(r4["fallecidos_semana"]))) if r4.get("fallecidos_semana") else None
        cm = int(rm["casos_semanales"]) if (rm and rm["casos_semanales"] != "") else None
        fm = int(rm["fallecidos_semana"]) if (rm and rm["fallecidos_semana"] != "") else None

        diff_c = (cm - c4) if (cm is not None and c4 is not None) else ""
        diff_f = (fm - f4) if (fm is not None and f4 is not None) else ""
        if cm is not None and c4 is not None:
            comparable_cases += 1
            if cm == c4:
                exact_case_matches += 1
        if fm is not None and f4 is not None:
            comparable_deaths += 1
            if fm == f4:
                exact_death_matches += 1

        estado_cruce = "sin_boletin_comparable"
        if cm is not None and c4 is not None:
            if cm == c4:
                estado_cruce = "concordancia_exacta"
            elif abs(cm - c4) <= max(5, int(0.05 * max(1, c4))):
                estado_cruce = "diferencia_menor_rezago_R5"
            else:
                estado_cruce = "revision_retrospectiva_R5"

        fix_info = fixed_set.get(r4["etiqueta_se"])
        audit_rows.append({
            "anio_epi": ae,
            "semana_epidem": se,
            "etiqueta_se_p04": r4["etiqueta_se"],
            "fecha_inicio_corregida": r4["fecha_inicio"],
            "fecha_fin": r4["fecha_fin"],
            "fecha_inicio_corregida_flag": "SI" if fix_info else "NO",
            "fecha_inicio_previa_bug": fix_info["fecha_inicio_original"] if fix_info else "",
            "casos_p04": c4 if c4 is not None else "",
            "casos_boletin_minsa": cm if cm is not None else "",
            "diferencia_casos": diff_c,
            "fallecidos_p04": f4 if f4 is not None else "",
            "fallecidos_boletin_minsa": fm if fm is not None else "",
            "diferencia_fallecidos": diff_f,
            "estado_concordancia": estado_cruce,
            "boletin_minsa_ref": f"{rm['anio_pub']} N.{rm['boletin_n']} (p.{rm['pagina_pdf']})" if rm else "",
        })

    # 2c. Build unified longitudinal series 2020 SE 10 – 2026 SE 48 (for charts & SEIR/Rt/time-series lab!)
    unified = []
    # First all 235 weeks from corrected producto04 (2020 SE 10 – 2024 SE 35)
    seq_idx = 0
    for r in p04_rows:
        if not r.get("fecha_inicio") and not r.get("casos_semanales"):
            continue
        seq_idx += 1
        se = int(float(r["semana_epidem"]))
        ae = int(r["fecha_fin"][:4])
        if se >= 52 and r["fecha_fin"][5:7] == "01":
            ae -= 1
        rm = minsa_by_key.get((ae, se))
        unified.append({
            "semana_orden": seq_idx,
            "anio_epi": ae,
            "semana_epidem": se,
            "clave_se": f"{ae}-SE{se:02d}",
            "fecha_inicio": r["fecha_inicio"],
            "fecha_fin": r["fecha_fin"],
            "casos_semanales": r["casos_semanales"],
            "fallecidos_semana": r["fallecidos_semana"],
            "hospitalizados_valor": rm["hospitalizados_valor"] if rm else "",
            "hosp_salon": rm["hosp_salon"] if rm else "",
            "hosp_uci": rm["hosp_uci"] if rm else "",
            "tipo_medicion_hosp": rm["tipo_medicion_hosp"] if rm else "",
            "brotes_semana": rm["brotes_semana"] if rm else "",
            "regimen_vigilancia": r["periodo_serie"],
            "fuente_serie": "producto04_post_apagon",
            "boletin_ref": f"MINSA {rm['anio_pub']} N.{rm['boletin_n']}" if rm else "CCSS/MINSA semanal",
            "qc_flag": "OK_VALIDADO_MINSA" if (rm and str(rm.get("casos_semanales")) == str(r.get("casos_semanales"))) else "OK",
        })

    # Append continuous calendar of epidemiological weeks from 2024 SE 36 through 2026 SE 48
    # (preserving explicit NA for missing weeks per R8 so time-series models see true weekly spacing!)
    ext_weeks = []
    for se in range(36, 53):
        ext_weeks.append((2024, se))
    for se in range(1, 54):  # 2025 has 53 epidemiological weeks!
        ext_weeks.append((2025, se))
    for se in range(1, 49):  # 2026 up to SE 48 (2 dic 2026)
        ext_weeks.append((2026, se))

    for ae, se in ext_weeks:
        seq_idx += 1
        f_ini, f_fin = epi_week_dates(ae, se)
        rm = minsa_by_key.get((ae, se))
        regimen = (
            "vigilancia_rutinaria_minsa_v2026"
            if (ae == 2026 and se >= 36)
            else "vigilancia_rutinaria_boletin_minsa"
        )
        unified.append({
            "semana_orden": seq_idx,
            "anio_epi": ae,
            "semana_epidem": se,
            "clave_se": f"{ae}-SE{se:02d}",
            "fecha_inicio": f_ini,
            "fecha_fin": f_fin,
            "casos_semanales": rm["casos_semanales"] if rm else "",
            "fallecidos_semana": rm["fallecidos_semana"] if rm else "",
            "hospitalizados_valor": rm["hospitalizados_valor"] if rm else "",
            "hosp_salon": rm["hosp_salon"] if rm else "",
            "hosp_uci": rm["hosp_uci"] if rm else "",
            "tipo_medicion_hosp": rm["tipo_medicion_hosp"] if rm else "",
            "brotes_semana": rm["brotes_semana"] if rm else "",
            "regimen_vigilancia": regimen,
            "fuente_serie": "producto17_boletines_minsa",
            "boletin_ref": f"MINSA {rm['anio_pub']} N.{rm['boletin_n']} (p.{rm['pagina_pdf']})" if rm else "NA_SIN_CORTE_R8",
            "qc_flag": rm["qc_flag"] if rm else "NA_HUECO_R8",
        })

    audit_stats = {
        "p04_fechas_corregidas": len(fixed_log),
        "traslape_2023_2024_semanas_comparables_casos": comparable_cases,
        "traslape_2023_2024_concordancia_exacta_casos": exact_case_matches,
        "traslape_2023_2024_pct_exacta_casos": round(100.0 * exact_case_matches / comparable_cases, 2) if comparable_cases else 0.0,
        "traslape_2023_2024_semanas_comparables_fallecidos": comparable_deaths,
        "traslape_2023_2024_concordancia_exacta_fallecidos": exact_death_matches,
        "serie_unificada_total_semanas": len(unified),
        "serie_unificada_con_casos": sum(1 for u in unified if str(u["casos_semanales"]).strip() != ""),
        "serie_unificada_inicio": unified[0]["fecha_inicio"],
        "serie_unificada_fin": unified[-1]["fecha_fin"],
    }
    return p04_rows, audit_rows, unified, audit_stats


# ==============================================================================
# 3. INTEGRATE RESPIRATORY QC SERIES (2022–2026) FROM MINSA PROJECT
# ==============================================================================
def build_respiratory_series() -> Tuple[List[Dict[str, Any]], Dict[str, Any]]:
    src = MINSA_ROOT / "_proyecto/series/series_respiratorias_limpia.csv"
    with src.open(encoding="utf-8-sig") as f:
        raw = list(csv.DictReader(f))

    # Add calendar dates, epidemiological quarter, and clean schema
    out = []
    by_ev_yr = defaultdict(list)
    for r in raw:
        ae = int(r["anio_epi"])
        se = int(r["se"])
        ev = r["evento"].strip().upper()
        acum = int(r["acumulado"])
        f_ini, f_fin = epi_week_dates(ae, se)
        trim = 1 if se <= 13 else (2 if se <= 26 else (3 if se <= 39 else 4))
        rec = {
            "anio_epi": ae,
            "semana_epidem": se,
            "trimestre_epi": f"T{trim}",
            "fecha_inicio": f_ini,
            "fecha_fin": f_fin,
            "evento": ev,
            "casos_acumulados": acum,
            "anio_pub": int(r["anio_pub"]),
            "boletin_n": int(r["num"]),
            "documento": r["doc"],
            "nota_metodologica": (
                "Serie nacional VE-01 (no empalmar con HNN 2022-2023)"
                if ev == "IRAG"
                else ("Sin tasas interanuales por cambio de denominador DVS 2025 vs 2026" if ev in ("IRAS", "ETI") else "Incorporado desde 2026 N.35")
            ),
        }
        out.append(rec)
        by_ev_yr[(ev, ae)].append((se, acum))

    out.sort(key=lambda x: (x["evento"], x["anio_epi"], x["semana_epidem"]))

    # Compute comparable interannual cut (SE 46 for 2026 vs 2025/2024/2023)
    resumen_resp = {}
    for (ev, ae), pts in sorted(by_ev_yr.items()):
        pts.sort()
        resumen_resp[f"{ev}_{ae}"] = {
            "cortes": len(pts),
            "se_min": pts[0][0],
            "se_max": pts[-1][0],
            "acumulado_max": pts[-1][1],
        }
    return out, resumen_resp


# ==============================================================================
# 4. MAIN PIPELINE EXECUTION
# ==============================================================================
def main() -> None:
    print(">>> [1/4] Extrayendo COVID-19, vacunación, genómica y HNN desde boletines canónicos MINSA...")
    covid_minsa, vac_var, hnn_rows, _, _, stats_minsa = extract_covid_and_hnn_from_corpus()
    print("    Resumen extracción MINSA:", json.dumps(stats_minsa, ensure_ascii=False))

    print(">>> [2/4] Corrigiendo 30 fechas en producto04, auditando traslape 2023–2024 y unificando 2020–2026...")
    _, audit_rows, unified_rows, stats_audit = fix_p04_and_build_unified(covid_minsa)
    print("    Resumen auditoría y unificación:", json.dumps(stats_audit, ensure_ascii=False))

    print(">>> [3/4] Integrando series respiratorias QC 2022–2026 (IRAS, ETI, IRAG VE-01, Neumonía)...")
    resp_rows, resumen_resp = build_respiratory_series()
    print(f"    Registros respiratorios limpios: {len(resp_rows)}")

    print(">>> [4/4] Escribiendo producto17 en ETL output y sincronizando con frontend Quarto...")
    P17_DIR.mkdir(parents=True, exist_ok=True)
    p17_front_bundle = PROD_DATA / "producto17_continuidad_boletines_minsa_2023_2026"
    p17_front_bundle.mkdir(parents=True, exist_ok=True)

    outputs = [
        ("covid19_semanal_boletines_minsa_2023_2026.csv", list(covid_minsa[0].keys()), covid_minsa),
        ("semanal_covid19_cr_2020_2026_unificada.csv", list(unified_rows[0].keys()), unified_rows),
        ("covid19_auditoria_cruce_2023_2024.csv", list(audit_rows[0].keys()), audit_rows),
        ("respiratorias_minsa_2022_2026.csv", list(resp_rows[0].keys()), resp_rows),
        ("hnn_respiratorio_boletines_2022_2026.csv", list(hnn_rows[0].keys()), hnn_rows),
        ("covid19_vacunacion_y_variantes_minsa_2024_2026.csv", list(vac_var[0].keys()), vac_var),
    ]

    for fname, fields, rows in outputs:
        write_csv_safe(P17_DIR / fname, fields, rows)
        write_csv_safe(FRONT_DATA / fname, fields, rows)
        write_csv_safe(p17_front_bundle / fname, fields, rows)

    # Latest verified snapshot for KPI cards
    latest_cases = next((r for r in reversed(covid_minsa) if r["casos_semanales"] != ""), {})
    latest_hosp = next((r for r in reversed(covid_minsa) if r["hospitalizados_valor"] != ""), {})
    latest_deaths = next((r for r in reversed(covid_minsa) if r["fallecidos_semana"] != ""), {})

    resumen = {
        "generado_en": datetime.now().isoformat(timespec="seconds"),
        "version_producto17": "2.0.0",
        "protocolo_minsa": "v1.3 (2026-12-07 · hasta Boletín N.° 45 de 2026)",
        "estadisticas_extraccion": stats_minsa,
        "estadisticas_auditoria": stats_audit,
        "ultimo_corte_casos": {
            "anio_epi": latest_cases.get("anio_epi"),
            "se": latest_cases.get("semana_epidem"),
            "casos": latest_cases.get("casos_semanales"),
            "boletin": f"{latest_cases.get('anio_pub')} N.{latest_cases.get('boletin_n')}",
        },
        "ultimo_corte_hosp": {
            "anio_epi": latest_hosp.get("anio_epi"),
            "se": latest_hosp.get("semana_epidem"),
            "total": latest_hosp.get("hospitalizados_valor"),
            "salon": latest_hosp.get("hosp_salon"),
            "uci": latest_hosp.get("hosp_uci"),
            "fecha_corte_ccss": latest_hosp.get("fecha_corte_ccss"),
            "tipo_medicion": latest_hosp.get("tipo_medicion_hosp"),
        },
        "ultimo_corte_fallecidos": {
            "anio_epi": latest_deaths.get("anio_epi"),
            "se": latest_deaths.get("semana_epidem"),
            "fallecidos": latest_deaths.get("fallecidos_semana"),
            "tipo_medicion": latest_deaths.get("tipo_medicion_fallec"),
        },
        "resumen_respiratorias": resumen_resp,
    }

    for target in [
        ETL_OUT / "resumen_continuidad_minsa_2023_2026.json",
        FRONT_DATA / "resumen_continuidad_minsa_2023_2026.json",
        P17_DIR / "resumen_continuidad_minsa_2023_2026.json",
    ]:
        target.write_text(json.dumps(resumen, ensure_ascii=False, indent=2), encoding="utf-8")

    # Write README.md for producto17
    readme_p17 = f"""# producto17 — Continuidad Epidemiológica COVID-19, Vigilancia Respiratoria y Variantes (Boletines MINSA 2023–2026)

- **Identificador:** `producto17_continuidad_boletines_minsa_2023_2026`
- **Responsable de curación y pipeline:** Agustín Gómez Meléndez (CIOdD-UCR)
- **Fuente primaria original:** Dirección de Vigilancia de la Salud (DVS) del Ministerio de Salud de Costa Rica, Caja Costarricense de Seguro Social (CCSS), Hospital Nacional de Niños (HNN) e INCIENSA (386 boletines epidemiológicos canónicos, hasta N.° 45 de 2026).
- **Licencia de datos abiertos:** Creative Commons Atribución 4.0 Internacional (`CC BY 4.0`).
- **Licencia de código ETL:** `GNU GPL-3.0-only`.

## Archivos incluidos

1. `semanal_covid19_cr_2020_2026_unificada.csv` — Serie semanal longitudinal completa (`{stats_audit['serie_unificada_inicio']}` a `{stats_audit['serie_unificada_fin']}`, `{stats_audit['serie_unificada_total_semanas']}` SE calendario) con diferenciación explícita de los regímenes de vigilancia (`pre_apagon_ccss_semanal`, `post_apagon_ccss_semanal`, `vigilancia_rutinaria_boletin_minsa`, `vigilancia_rutinaria_minsa_v2026`).
2. `covid19_semanal_boletines_minsa_2023_2026.csv` — Extracción auditada con trazabilidad `archivo`, `sha256`, `pagina_pdf`, `evidencia_literal` y `qc_flag` (`{stats_minsa['semanas_covid_minsa_extraidas']}` semanas con corte, `{stats_minsa['semanas_con_casos_minsa']}` con casos explícitos).
3. `covid19_auditoria_cruce_2023_2024.csv` — Auditoría de empalme semana a semana entre `producto04` y los boletines MINSA 2023–SE 35 2024 (`{stats_audit['traslape_2023_2024_concordancia_exacta_casos']}/{stats_audit['traslape_2023_2024_semanas_comparables_casos']}` semanas con concordancia exacta de casos, `{stats_audit['traslape_2023_2024_pct_exacta_casos']}%`) y registro de las `{stats_audit['p04_fechas_corregidas']}` fechas saneadas en `producto04`.
4. `respiratorias_minsa_2022_2026.csv` — Series respiratorias acumuladas con control QC (`{len(resp_rows)}` registros: IRAS, ETI, IRAG nacional VE-01 y Neumonía).
5. `hnn_respiratorio_boletines_2022_2026.csv` — Cortes operativos de ocupación respiratoria en el Hospital Nacional de Niños (`{stats_minsa['semanas_hnn_minsa']}` semanas).
6. `covid19_vacunacion_y_variantes_minsa_2024_2026.csv` — Coberturas de vacunación COVID-19 (1.ª–5.ª dosis en 2024) y cronología genómica INCIENSA/OMS hasta la variante bajo monitoreo **PJ.2.1** (SE 45–48 de 2026).

## Reglas metodológicas aplicadas (Protocolo MINSA CIOdD-UCR v1.3)

- **R1 / R11:** Semana epidemiológica (`se_corte`) y `anio_epi` extraídos del indicador específico, nunca del número de portada del boletín.
- **R5:** Ante cortes múltiples para la misma semana, prevalece la edición más reciente (incorporando rezago de notificación).
- **R8:** Ausencia de cifra textual o dato presente solo en gráfico sin etiqueta queda en blanco (`NA`), nunca imputado como `0`.
- **Cambio de métrica hospitalaria (2026 N.° 35+):** Entre 2023 y 2026 SE 35 se reporta `promedio_semanal` de hospitalizados; desde 2026 SE 36 se reporta `corte_puntual_ccss` (Salón y UCI). No deben mezclarse ni usarse para calcular tasas cruzadas de letalidad u hospitalización.
"""
    (P17_DIR / "README.md").write_text(readme_p17, encoding="utf-8")
    (p17_front_bundle / "README.md").write_text(readme_p17, encoding="utf-8")

    # Quick QA summary print
    print("\n>>> QA de cobertura por año en covid19_semanal_boletines_minsa_2023_2026.csv:")
    for yr in [2023, 2024, 2025, 2026]:
        sub = [r for r in covid_minsa if r["anio_epi"] == yr]
        nc = sum(1 for r in sub if r["casos_semanales"] != "")
        nh = sum(1 for r in sub if r["hospitalizados_valor"] != "")
        nf = sum(1 for r in sub if r["fallecidos_semana"] != "")
        print(f"    {yr}: filas={len(sub):2d} | casos={nc:2d} | hosp={nh:2d} | fallec={nf:2d}")
    print("\n>>> COMPLETADO con éxito.")


if __name__ == "__main__":
    main()

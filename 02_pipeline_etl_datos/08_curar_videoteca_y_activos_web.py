#!/usr/bin/env python3
"""Curación operativa pre-despliegue (local + GitHub Pages):
1. Cura videoteca_eventos.json excluyendo documentos de trabajo, reuniones internas,
   entrevistas/prensa de trabajo, grabaciones Zoom crudas y duplicados técnicos;
   conserva únicamente eventos públicos generales, congresos, premios VI-UCR,
   cápsulas divulgativas oficiales CIOdD-UCR y animaciones cartográficas.
2. Mantiene videoteca_youtube_urls.json (editable) para enlazar videos en YouTube.
3. Optimiza las 206 piezas de galeria_mapas_infografias.json dentro de
   assets/galeria/ (JPEG máx. 1400px + GIFs) para que la galería funcione 100%
   autocontenida en local y en GitHub Pages.
4. Sincroniza los archivos completos de los 16 Productos de Datos Abiertos en
   data/productos/ (con saneamiento anti-inyección CSV) y genera
   data/productos_descargas.json y data/config_entorno.json.

Licencia: GNU GPL-3.0-only | CIOdD-UCR (100% local, no modifica acervo original)
"""
import csv
import json
import os
import re
import shutil
import subprocess
from datetime import datetime
from pathlib import Path

PORTAL = (
    Path(os.environ.get("PORTAL_COVID_ROOT", "")).resolve()
    if os.environ.get("PORTAL_COVID_ROOT")
    else Path(__file__).resolve().parents[2]
)
WEB = PORTAL / "07_CONSTRUCCION_PORTAL_WEB"
ETL_OUT = WEB / "02_pipeline_etl_datos/output"
FRONT = WEB / "03_frontend_portal"
FRONT_DATA = FRONT / "data"
GAL_OUT = FRONT / "assets/galeria"
PROD_DATA_OUT = FRONT_DATA / "productos"

# Reglas explícitas de exclusión de documentos de trabajo / entrevistas / reuniones internas / duplicados
VIDEO_EXCLUSION_RULES = [
    ("reunion_interna", re.compile(r"reuni[oó]n|sesi[oó]n cluster|cambios metodolog|proyecto sistematizaci", re.I)),
    ("capacitacion_zoom_trabajo", re.compile(r"GMT202012\d+.*Plan-de-Ca", re.I)),
    ("entrevista_o_prensa_trabajo", re.compile(
        r"TV[- ]?Sur|Para NC1|Multimedios|Tiempos de pandemia|Comentario Daniel Salas|"
        r"Conferencia de prensa|Menci[oó]n - Conferencia|Datos PZ al 14 mayo|"
        r"Comportamiento Zona Sur|Comportamiento mundial pandemia|Impacto covid-19 en CR|"
        r"An[aá]lisis COVID-19 20 Oct|Actualizaci[oó]n Informe CIOdD al 24 Feb|"
        r"Actualizaci[oó]n Covid-19 al 3 Mayo|Datos Covid-19 al 3 Mayo|"
        r"Situaci[oó]n Epidemiol[oó]gica al 21 Enero|"
        r"^002\. Video|^003\. Proyecciones",
        re.I,
    )),
    ("crudo_sin_titulo", re.compile(r"^(IMG_\d+|zoom_\d+|video\d+)$", re.I)),
    ("fuera_de_alcance_vih", re.compile(r"\bVIH\b", re.I)),
    ("duplicado_tecnico", re.compile(r"Video 6\. Medidas de Contenci[oó]n\s+\.mp4$|Dos A[nñ]os del Covid-19 en CR\.m4a$|Resultados 2 encuesta covid-19\.mp4$", re.I)),
]

# Títulos editoriales pulidos para videos curados
CLEAN_TITLES = {
    "VIDEO 1. GILBERT MELVIN GUANER_Edit.mp4": "I Congreso (Video 1): Análisis Estadístico y Modelado — Dr. Gilbert Brenes, M.Sc. Melvin Lizano y Dr. Guaner Rojas",
    "VIDEO 2. Dr. Luis Rosero-B_Edit_1.mp4": "I Congreso (Video 2): Ponencia Magistral — Dr. Luis Rosero-Bixby",
    "Video 3. Dr Juan Jose Romero_Edit.mp4": "I Congreso (Video 3): Epidemiología y Evolución de la Pandemia — Dr. Juan José Romero",
    "Video 4 Agustín Gómez.mp4": "I Congreso (Video 4): Observatorio del Desarrollo y Gestión de Datos — MSI. Agustín Gómez Meléndez",
    "VIDEO 5. Gestión Institucional.mp4": "I Congreso (Video 5): Gestión Institucional ante la Pandemia",
    "Video 6. Medidas de Contención.mp4": "I Congreso (Video 6): Medidas de Contención Sanitaria",
    "Video 7. Simulación.mp4": "I Congreso (Video 7): Modelado y Simulación Matemática",
    "Video 8. Covid-19 Asistentes.mp4": "I Congreso (Video 8): Experiencia de Personas Asistentes de Investigación",
    "Canal UCR protocolos.mp4": "I Congreso: Cápsula Canal UCR — Protocolos y Ciencia Abierta",
    "Rodolfo Romero Docente e Investigardor de la UCR.mp4": "I Congreso: Gestión del Riesgo Territorial — Ing. Rodolfo Romero Redondo",
    "GMT20210315-220911_Lecciones-_1920x1120.mp4": "I Congreso: Sesión Completa «Lecciones Aprendidas a un Año del COVID-19» (15 mar 2021)",
    "Observatorio del desarrollo_Master HD.mp4": "I Congreso: Video Institucional Máster HD — Observatorio del Desarrollo (CIOdD-UCR)",
    "Lecciones a un año del Covid-19 en Costa Rica.mp4": "I Congreso: Síntesis «Lecciones a un Año del COVID-19 en Costa Rica»",
    "2 años Covid-19.mp4": "II Congreso: Video Inaugural «Dos Años de COVID-19 en Costa Rica»",
    "Dos Años del Covid-19 en CR.mp4": "II Congreso: Síntesis Audiovisual «Dos Años del COVID-19 en CR»",
    "Lecciones Aprendidas 2 años de Covid-19 Actividad 3 Marzo.mp4": "II Congreso: Actividad Central «Lecciones Aprendidas a 2 Años» (3 mar 2022)",
    "Análisis Epidemiológico Covid19 2 años Alta.mp4": "II Congreso: Mesa de Análisis Epidemiológico (2 Años de COVID-19)",
    "El papel de los medios de Comunicación Alta.mp4": "II Congreso: Mesa «El Papel de los Medios de Comunicación»",
    "El proceso de Vacunación Alta.mp4": "II Congreso: Mesa «El Proceso de Vacunación en Costa Rica»",
    "Metodos y modelos Alta.mp4": "II Congreso: Mesa «Métodos y Modelos Matemáticos y Estadísticos»",
    "009. Video premio VI-017_Guaner Rojas_2020-12-09 a la(s) 11.38.19.mov": "Premio Vicerrectoría de Investigación UCR (VI-017) — Dr. Guaner Rojas Rojas",
    "011. Video Premio VI-022_9_12_2020.mov": "Premio Vicerrectoría de Investigación UCR (VI-022) — Proyecto COVID-19 CIOdD-UCR",
    "plataforma prototipo covid 19 m de salud ucr.mp4": "Presentación Institucional: Prototipo de Plataforma COVID-19 (Ministerio de Salud – UCR)",
    "Video informativo-016-Tasa Rt-17-10-2020.mov": "Cápsula Explicativa CIOdD-UCR: ¿Qué es la Tasa de Reproducción Efectiva (Rt)?",
    "SEAIR Epidemic Spreading modeling of Covid19 for Costa Rica.mp4": "Ponencia Científica: SEAIR Epidemic Spreading Modeling of COVID-19 for Costa Rica (SIMMAC)",
    "4 ola Covid-19.mp4": "Cápsula Divulgativa CIOdD-UCR: Análisis de la 4.ª Ola COVID-19",
    "Proceso Hospitalización Covid-19.mp4": "Cápsula Divulgativa CIOdD-UCR: Dinámica del Proceso de Hospitalización",
    "Indice Sociosanitario Covid-19.mp4": "Cápsula Divulgativa CIOdD-UCR: Índice Sociosanitario COVID-19",
    "5 ola Covid-19 CIODD-UCR.mp4": "Cápsula Divulgativa CIOdD-UCR: Análisis de la 5.ª Ola COVID-19",
    "Comportamiento Fallecimientos Covid-19.mp4": "Cápsula Divulgativa CIOdD-UCR: Comportamiento de Fallecimientos por COVID-19",
    "Estado actual Covid-19 en CR ante Hackeo CCSS.mp4": "Cápsula Divulgativa CIOdD-UCR: Estado del COVID-19 ante la Ruptura Estadística (Hackeo CCSS)",
    "Datos Encuesta Mascarilla.mp4": "Presentación de Resultados: Encuesta Nacional sobre Uso de Mascarillas (Jun 2022)",
    "Modelo 7 ola mundo y CR a 2022-2023.mp4": "Cápsula Divulgativa CIOdD-UCR: Escenarios de 7.ª Ola en el Mundo y Costa Rica (2022–2023)",
    "Video COVID-19 SE41 CIOdD.mp4": "Boletín Audiovisual CIOdD-UCR: Situación Epidemiológica Semana Epidemiológica 41 (2022)",
    "Aspectos Metodológicos de la II Encuesta Covid-19 CR.mp4": "Presentación Pública: Aspectos Metodológicos de la II Encuesta Nacional COVID-19 (2022)",
    "Resultados II Encuesta Covid-19 CR.mp4": "Presentación Pública: Resultados de la II Encuesta Nacional COVID-19 (Oct 2022)",
    "Uso mascarilla II Encuesta Covid-19 CIOdD-UCr.mp4": "Presentación Pública: Uso de Mascarilla en la II Encuesta Nacional COVID-19",
    "Reporte Covid-19 Internamientos.mp4": "Boletín Audiovisual CIOdD-UCR: Reporte de Internamientos COVID-19 (Feb 2023)",
    "Tendencia 2023 Covid-19.mp4": "Boletín Audiovisual CIOdD-UCR: Tendencias Epidemiológicas COVID-19 en 2023",
    "Escenario Covid-19 CR 2023 CIOdD.mp4": "Presentación Pública CIOdD-UCR: Escenario COVID-19 Costa Rica 2023",
    "Rt-Agosto.mp4": "Animación Cartográfica: Evolución Territorial de Rt (Agosto 2020 · Corte 1)",
    "RTAgosto3.mp4": "Animación Cartográfica: Evolución Territorial de Rt (Agosto 2020 · Corte 2)",
    "R-t Evolución4.mp4": "Animación Cartográfica: Evolución Territorial de Rt (Agosto 2020 · Corte 3)",
    "RTAgosto29.mp4": "Animación Cartográfica: Evolución Territorial de Rt (29 de agosto de 2020)",
    "Mortalidad y Morbilidad 2021.mp4": "Animación Cartográfica: Mortalidad y Morbilidad Cantonal 2021",
    "Indice de Riesgo de Contagio por Covid-19 - SD 480p.mov": "Animación Cartográfica: Índice de Riesgo de Contagio por COVID-19 (2020–2022)",
}


def classify_video_collection(rel: str, fname: str) -> str:
    low = rel.lower()
    if "01_congreso_1_anio_covid" in low or "lecciones a un año" in fname.lower():
        return "I Congreso: 1 Año de COVID-19 (Mar 2021)"
    if "02_congreso_2_anios_covid" in low:
        return "II Congreso: 2 Años de COVID-19 (Mar 2022)"
    if "premio" in fname.lower():
        return "Premios Vicerrectoría de Investigación UCR (Dic 2020)"
    if "04_cartografia_y_sig" in low:
        return "Animaciones Cartográficas (Rt y Riesgo)"
    return "Eventos Generales y Cápsulas Divulgativas CIOdD-UCR"


def slug_id(fname: str) -> str:
    s = re.sub(r"[^a-zA-Z0-9]+", "-", Path(fname).stem).strip("-").lower()
    return s[:64]


def curate_videoteca():
    """Re-escanea las carpetas audiovisuales fuente (idempotente) y aplica la curación."""
    src_roots = [
        PORTAL / "06_MEMORIA_AUDIOVISUAL_Y_GRAFICOS",
        PORTAL / "04_CARTOGRAFIA_Y_SIG",
    ]
    vid_exts = {".mp4", ".mov", ".m4v", ".m4a", ".webm", ".avi"}

    # Preservar URLs de YouTube ya cargadas por el usuario
    yt_map_path = FRONT_DATA / "videoteca_youtube_urls.json"
    existing_yt = {}
    if yt_map_path.exists():
        try:
            raw_yt = json.loads(yt_map_path.read_text(encoding="utf-8"))
            for row in raw_yt.get("videos", []):
                if row.get("id") and row.get("youtube_url"):
                    existing_yt[row["id"]] = row["youtube_url"].strip()
                if row.get("archivo") and row.get("youtube_url"):
                    existing_yt[row["archivo"]] = row["youtube_url"].strip()
        except Exception:
            pass

    curated = []
    excluded = []
    seen_rel = set()

    for root in src_roots:
        if not root.exists():
            continue
        for p in sorted(root.rglob("*")):
            if not p.is_file() or p.suffix.lower() not in vid_exts:
                continue
            rel = p.relative_to(PORTAL).as_posix()
            if rel in seen_rel:
                continue
            seen_rel.add(rel)

            fname = p.name
            stem = p.stem
            mb = round(p.stat().st_size / (1024 * 1024), 1)
            mtime = datetime.fromtimestamp(p.stat().st_mtime)
            date_s = mtime.strftime("%Y-%m-%d")
            year_s = mtime.strftime("%Y")

            excl_reason = None
            for reason, rx in VIDEO_EXCLUSION_RULES:
                if rx.search(fname) or rx.search(stem):
                    excl_reason = reason
                    break

            if excl_reason:
                excluded.append({
                    "archivo": fname,
                    "rel": rel,
                    "mb": mb,
                    "fecha": date_s,
                    "motivo_exclusion": excl_reason,
                })
                continue

            vid_id = slug_id(fname)
            yt_url = existing_yt.get(vid_id) or existing_yt.get(fname) or ""
            col = classify_video_collection(rel, fname)
            title = CLEAN_TITLES.get(fname, stem.strip())
            curated.append({
                "id": vid_id,
                "t": title,
                "c": col,
                "d": date_s,
                "y": year_s,
                "ext": p.suffix.lstrip(".").lower(),
                "mb": mb,
                "f": fname,
                "rel": rel,
                "yt": yt_url,
            })

    curated.sort(key=lambda x: (x["c"], x["d"], x["t"]))

    # Escribir catálogo curado para el portal
    (FRONT_DATA / "videoteca_eventos.json").write_text(
        json.dumps(curated, ensure_ascii=False, indent=2), encoding="utf-8"
    )

    # Escribir plantilla editable de URLs de YouTube
    yt_template = {
        "_instrucciones": (
            "Pegue la URL pública de YouTube en el campo 'youtube_url' para cada evento que ya "
            "esté publicado en YouTube (ej. https://www.youtube.com/watch?v=...). Luego vuelva a "
            "ejecutar 08_curar_videoteca_y_activos_web.py y re-compile Quarto. Los videos con URL "
            "mostrarán el botón 'Ver en YouTube' tanto en local como en GitHub Pages."
        ),
        "actualizado": datetime.now().strftime("%Y-%m-%d"),
        "total_curados": len(curated),
        "total_con_youtube": sum(1 for v in curated if v["yt"]),
        "videos": [
            {
                "id": v["id"],
                "coleccion": v["c"],
                "titulo": v["t"],
                "archivo": v["f"],
                "youtube_url": v["yt"],
            }
            for v in curated
        ],
    }
    yt_map_path.write_text(json.dumps(yt_template, ensure_ascii=False, indent=2), encoding="utf-8")

    # Escribir registro auditable de excluidos en ETL output (no en _site)
    excl_report = {
        "fecha_curacion": datetime.now().strftime("%Y-%m-%d %H:%M:%S"),
        "criterio": "Exclusión de entrevistas/prensa de trabajo, reuniones internas, grabaciones Zoom de trabajo, archivos crudos sin título, fuera de alcance VIH y duplicados técnicos. Solo permanecen eventos generales públicos, congresos, premios VI-UCR, cápsulas divulgativas oficiales CIOdD-UCR y animaciones cartográficas.",
        "total_curados": len(curated),
        "total_excluidos": len(excluded),
        "excluidos": excluded,
    }
    (ETL_OUT / "videoteca_excluidos_documentos_trabajo.json").write_text(
        json.dumps(excl_report, ensure_ascii=False, indent=2), encoding="utf-8"
    )
    print(f"[Videoteca] Curados: {len(curated)} videos públicos ({round(sum(v['mb'] for v in curated)/1024, 2)} GB) | Excluidos como trabajo/entrevistas: {len(excluded)}")
    return curated, excluded


def optimize_gallery():
    """Genera copias web optimizadas de los 206 mapas/infografías dentro de assets/galeria/."""
    gal_json_path = FRONT_DATA / "galeria_mapas_infografias.json"
    items = json.loads(gal_json_path.read_text(encoding="utf-8"))
    GAL_OUT.mkdir(parents=True, exist_ok=True)

    total_out_bytes = 0
    converted = 0
    copied_gifs = 0
    reused = 0

    for idx, it in enumerate(items, start=1):
        rel = it["rel"]
        src = PORTAL / rel
        if not src.exists():
            continue
        ext = src.suffix.lower()
        if ext == ".gif":
            out_name = f"g{idx:03d}.gif"
            dst = GAL_OUT / out_name
            if not dst.exists() or dst.stat().st_mtime < src.stat().st_mtime:
                shutil.copy2(src, dst)
                copied_gifs += 1
            else:
                reused += 1
        else:
            out_name = f"g{idx:03d}.jpg"
            dst = GAL_OUT / out_name
            if not dst.exists() or dst.stat().st_mtime < src.stat().st_mtime:
                # Optimizar con sips nativo de macOS (máx 1400 px lado mayor, JPEG calidad 80)
                cmd = [
                    "/usr/bin/sips",
                    "-Z", "1400",
                    "-s", "format", "jpeg",
                    "-s", "formatOptions", "80",
                    str(src),
                    "--out", str(dst),
                ]
                res = subprocess.run(cmd, capture_output=True, text=True)
                if res.returncode != 0 or not dst.exists():
                    shutil.copy2(src, dst)
                converted += 1
            else:
                reused += 1

        it["web"] = f"assets/galeria/{out_name}"
        if dst.exists():
            total_out_bytes += dst.stat().st_size

    gal_json_path.write_text(json.dumps(items, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    print(
        f"[Galería] {len(items)} piezas web listas en assets/galeria/ "
        f"({total_out_bytes / 1e6:.1f} MB total · convertidas={converted}, gifs={copied_gifs}, reusadas={reused})"
    )
    return total_out_bytes


def sanitize_csv_copy(src: Path, dst: Path):
    """Copia un CSV saneando cualquier celda que inicie con =, +, @ (SEC-08)."""
    dst.parent.mkdir(parents=True, exist_ok=True)
    with open(src, "r", encoding="utf-8", errors="replace", newline="") as fin, \
         open(dst, "w", encoding="utf-8", newline="") as fout:
        reader = csv.reader(fin)
        writer = csv.writer(fout)
        for row in reader:
            clean = [
                ("'" + cell) if (cell and cell[0] in ("=", "+", "@")) else cell
                for cell in row
            ]
            writer.writerow(clean)


def sync_full_products():
    """Sincroniza todos los archivos de datos de los 16 productos en data/productos/
    y genera data/productos_descargas.json para descarga directa en local y GitHub Pages.
    """
    dp = json.loads((FRONT_DATA / "datapackage.json").read_text(encoding="utf-8"))
    PROD_DATA_OUT.mkdir(parents=True, exist_ok=True)
    existing_root_data = {p.name for p in FRONT_DATA.iterdir() if p.is_file()}

    catalog = {}
    copied_count = 0
    total_bytes = 0

    for res in dp.get("resources", []):
        prod_name = res["name"]
        prod_dir = ETL_OUT / prod_name
        entries = []
        if prod_dir.exists():
            for p in sorted(prod_dir.iterdir()):
                if not p.is_file() or p.name.startswith("."):
                    continue
                if p.suffix.lower() not in {".csv", ".gz", ".geojson", ".json", ".md"}:
                    continue
                # Si el archivo ya existe en data/<nombre>, enlazarlo directo para no duplicarlo
                if p.name in existing_root_data:
                    rel_web = f"data/{p.name}"
                    sz = (FRONT_DATA / p.name).stat().st_size
                else:
                    dst = PROD_DATA_OUT / prod_name / p.name
                    dst.parent.mkdir(parents=True, exist_ok=True)
                    if p.suffix.lower() == ".csv":
                        sanitize_csv_copy(p, dst)
                    else:
                        shutil.copy2(p, dst)
                    copied_count += 1
                    rel_web = f"data/productos/{prod_name}/{p.name}"
                    sz = dst.stat().st_size
                    total_bytes += sz

                entries.append({
                    "file": p.name,
                    "href": rel_web,
                    "kb": round(sz / 1024, 1),
                    "ext": "".join(p.suffixes).lstrip(".").upper(),
                })
        catalog[prod_name] = entries

    (FRONT_DATA / "productos_descargas.json").write_text(
        json.dumps(catalog, ensure_ascii=False, indent=2), encoding="utf-8"
    )
    print(f"[Productos] Sincronizados {copied_count} archivos adicionales en data/productos/ ({total_bytes / 1e6:.2f} MB nuevos)")


def ensure_env_config():
    """Crea (sin sobreescribir valores personalizados) data/config_entorno.json."""
    cfg_path = FRONT_DATA / "config_entorno.json"
    if cfg_path.exists():
        print("[Config] data/config_entorno.json ya existe (preservado).")
        return
    cfg = {
        "_descripcion": "Configuración de rutas externas para despliegue en GitHub Pages / servidor institucional UCR. Deje vacías las bases externas que aún no estén publicadas; el portal detecta automáticamente si corre en local (PortalWebCOVID_CR) o en web.",
        "modo": "auto",
        "github_code_base": "",
        "kerwa_base_url": "",
        "youtube_channel_url": "https://www.youtube.com/@centroinvestigacionobserva465",
        "external_assets_base": "",
        "contacto_solicitud": "https://odd.ucr.ac.cr/",
    }
    cfg_path.write_text(json.dumps(cfg, ensure_ascii=False, indent=2), encoding="utf-8")
    print("[Config] Creado data/config_entorno.json")


def main():
    curate_videoteca()
    optimize_gallery()
    sync_full_products()
    ensure_env_config()
    print("\nCuración operativa y preparación de activos web completada.")


if __name__ == "__main__":
    main()

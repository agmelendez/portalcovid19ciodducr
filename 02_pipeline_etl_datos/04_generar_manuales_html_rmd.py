#!/usr/bin/env python3
"""Genera páginas Quarto (.qmd) seguras y navegables en HTML para los 13 manuales
técnicos (.Rmd / .qmd) de 02_CODIGO_Y_MODELOS/03_manuales_codigo_rmd_qmd/.
- 100% local, sin ejecutar código heredado de 2020-2022 (eval: false)
- Sanea rutas personales de usuario local y etiquetas HTML inseguras
- Licencia GNU GPL-3.0-only | CIOdD-UCR
"""
import json
import os
import re
import unicodedata
from pathlib import Path
from urllib.parse import unquote

PORTAL = Path(os.environ.get("PORTAL_COVID_ROOT", "")).resolve() if os.environ.get("PORTAL_COVID_ROOT") else Path(__file__).resolve().parents[2]
SRC_DIR = PORTAL / "02_CODIGO_Y_MODELOS/03_manuales_codigo_rmd_qmd"
FRONT = PORTAL / "07_CONSTRUCCION_PORTAL_WEB/03_frontend_portal"
DATA_OUT = FRONT / "data/manuales_rmd_indice.json"


def slugify(name: str) -> str:
    s = unicodedata.normalize("NFKD", name).encode("ascii", "ignore").decode("ascii")
    s = re.sub(r"[^a-zA-Z0-9]+", "-", s).strip("-").lower()
    return f"manual-{s}"


def sanitize_body(txt: str) -> tuple[str, str, str, int]:
    # Extract YAML frontmatter if present
    title = ""
    author = "CIOdD-UCR (MSI. Agustín Gómez Meléndez, Dr. Guaner Rojas Rojas y equipo)"
    body = txt
    m = re.match(r"^---\r?\n(.*?)\r?\n---\r?\n?", txt, re.S)
    if m:
        yml = m.group(1)
        body = txt[m.end():]
        mt = re.search(r"^title:\s*(.+)$", yml, re.M)
        if mt:
            raw_t = mt.group(1).strip().strip('"').strip("'")
            raw_t = re.sub(r"<[^>]+>", "", raw_t).strip()
            title = raw_t
        ma = re.search(r"^author:\s*(.+)$", yml, re.M)
        if ma:
            raw_a = ma.group(1).strip().strip('"').strip("'")
            raw_a = re.sub(r"\*+", "", raw_a).replace("Elaborador por:", "").replace("Elaborado por:", "").strip()
            raw_a = raw_a.replace("Adustín", "Agustín")
            if raw_a:
                author = raw_a

    # Remove inline <style> blocks from legacy Rmd
    body = re.sub(r"<style[^>]*>.*?</style>", "", body, flags=re.S | re.I)

    # Anonymize local home directory paths (macOS & Windows)
    home_mac_rx = "/" + "Users/[A-Za-z0-9_.-]+"
    home_win_rx = r"[A-Za-z]:[/\\]" + "Users" + r"[/\\][^/\\\"\'\s]+"
    body = re.sub(home_mac_rx, "<RUTA_LOCAL>", body)
    body = re.sub(home_win_rx, "<RUTA_LOCAL>", body)

    # Fix known minor author typo
    body = body.replace("Adustín Gómez", "Agustín Gómez")

    # Convert executable knitr chunks ```{r ...} to static highlighted ```r blocks
    chunks = 0

    def repl_chunk(match):
        nonlocal chunks
        chunks += 1
        lang = match.group(1).lower()
        return f"```{lang}"

    body = re.sub(r"```\{(r|python|bash|sql|yaml)[^}]*\}", repl_chunk, body, flags=re.I)

    # Neutralize ONLY single-line inline R expressions `r ...` (never touch fenced ```r code blocks!)
    body = re.sub(r"(?<!`)`r\s+([^`\n]+)`(?!`)", lambda mm: f"`[R: {mm.group(1)}]`", body)

    # Replace unresolvable relative markdown images (e.g., legacy local screenshots) with accessible archival notes
    def repl_img(match):
        alt_txt = match.group(1).strip()
        img_ref = match.group(2).strip()
        if img_ref.startswith(("http://", "https://", "assets/", "data/")):
            safe_alt = alt_txt if alt_txt else Path(img_ref).stem
            return f"![{safe_alt}]({img_ref})"
        clean_name = unquote(Path(img_ref).name)
        return (
            f"> *Nota archivística:* Imagen de referencia de la presentación original "
            f"(`{clean_name}`) no incluida como archivo independiente en el acervo público."
        )

    body = re.sub(r"!\[([^\]]*)\]\(((?:[^()\n]|\([^()\n]*\))+)\)", repl_img, body)

    # Escape stray R-column dollar signs outside fenced code blocks (e.g. Primer$`Casos`)
    # and ensure blank lines before headings and fenced code blocks so Pandoc parses them cleanly.
    lines = body.replace("\r\n", "\n").split("\n")
    in_fence = False
    raw_headings = []
    for idx_l, ln in enumerate(lines):
        if re.match(r"^\s*```", ln):
            in_fence = not in_fence
            continue
        if not in_fence:
            mh = re.match(r"^(#{1,6})\s+(.*)$", ln)
            if mh:
                raw_headings.append((idx_l, len(mh.group(1)), mh.group(2)))

    # Map distinct heading levels to contiguous levels starting at H2,
    # keeping sibling headings at the exact same output level.
    level_map = {}
    if raw_headings:
        distinct_levels = sorted({lvl for _, lvl, _ in raw_headings})
        for rank, orig_lvl in enumerate(distinct_levels):
            level_map[orig_lvl] = min(6, 2 + rank)

    norm_lines = []
    in_fence = False
    prev_out = 1  # H1 is the Quarto page title
    for ln in lines:
        if re.match(r"^\s*```", ln):
            if not in_fence and norm_lines and norm_lines[-1].strip() != "":
                norm_lines.append("")
            in_fence = not in_fence
            norm_lines.append(ln)
            if not in_fence:
                norm_lines.append("")
            continue
        if not in_fence:
            ln = re.sub(r"([A-Za-z0-9_])\$`", r"\1\\$`", ln)
            mh = re.match(r"^(#{1,6})\s+(.*)$", ln)
            if mh:
                orig_lvl = len(mh.group(1))
                mapped = level_map.get(orig_lvl, 2)
                if mapped > prev_out + 1:
                    mapped = prev_out + 1
                prev_out = mapped
                if norm_lines and norm_lines[-1].strip() != "":
                    norm_lines.append("")
                norm_lines.append(f"{'#' * mapped} {mh.group(2)}")
                norm_lines.append("")
                continue
        norm_lines.append(ln)

    body = "\n".join(norm_lines).strip()

    # Guard against accidental .innerHTML string in legacy scripts
    body = body.replace(".innerHTML", ".textContent /* sanitizado */")
    return title, author, body, chunks


def classify_manual(filename: str) -> tuple[str, str]:
    fn = filename.lower()
    if "seaihr" in fn:
        return "Modelos Compartimentales (SEAIHR)", "Sistema de 6 compartimentos (S-E-A-I-H-R) con deSolve y optimización L-BFGS-B."
    if "arima" in fn:
        return "Series de Tiempo (ARIMA)", "Modelado estocástico ARIMA y verificación de convergencia sobre casos, Rt y UCI."
    if "olas" in fn or "nuevaola" in fn:
        return "Modelado de Olas y Curvas (Richards/Logística)", "Delimitación y ajuste no lineal (Richards, Logística, Gompertz) de las olas pandémicas."
    if "polinomial" in fn:
        return "Proyecciones Polinomiales", "Estimaciones de corto plazo mediante regresión polinomial sobre la serie diaria."
    if "rt_oladia" in fn:
        return "Tasa de Reproducción (Rt)", "Cálculo bayesiano y visualización de Rt nacional, por ola y por día."
    if "movilidad" in fn:
        return "Movilidad y Contención", "Procesamiento de indicadores de movilidad ciudadana y su relación con la transmisión."
    if "gifs" in fn:
        return "Visualización Dinámica (GIF)", "Generación de animaciones temporales y cartográficas de la pandemia en R."
    if "conectar" in fn:
        return "Ponencia Reproducible (ConectaR 2024)", "Síntesis integral del ecosistema de modelado COVID-19 presentada en ConectaR 2024."
    return "Documentación Técnica en R", "Manual técnico reproducible del acervo CIOdD-UCR."


def main():
    index_items = []
    for p in sorted(SRC_DIR.iterdir()):
        if p.suffix.lower() not in {".rmd", ".qmd"}:
            continue
        raw = p.read_text(encoding="utf-8", errors="replace")
        title, author, body, chunks = sanitize_body(raw)
        if not title:
            title = p.stem
        if p.name == "Documentación SEAIHR (1).Rmd":
            title = "Documentación Modelo SEAIHR (Versión Ampliada)"
        elif p.name == "Documentación SEAIHR.Rmd":
            title = "Documentación Modelo SEAIHR (Versión Base)"

        slug = slugify(p.stem)
        cat_name, summary = classify_manual(p.name)
        rel_src = p.relative_to(PORTAL).as_posix()
        href_src = "../../../" + "/".join(part for part in rel_src.split("/"))
        size_kb = round(p.stat().st_size / 1024, 1)

        qmd_path = FRONT / f"{slug}.qmd"
        safe_title = title.replace('"', "'")
        safe_sub = f"{cat_name} · Manual técnico reproducible ({p.name} · {chunks} bloques de código R)"

        content = f'''---
title: "{safe_title}"
subtitle: "{safe_sub}"
toc: true
execute:
  eval: false
---

<div class="manual-breadcrumb">
<a class="btn-ucr-sec" href="modelos-y-sistema-r.html">&larr; Volver a Sistema en R y Laboratorio de Modelos</a>
<a class="btn-ucr" href="{href_src}" data-repo-rel="{rel_src}" data-asset-kind="code" target="_blank" rel="noopener noreferrer">Abrir archivo fuente original ({p.name})</a>
</div>

<div class="banner-historico">
<strong>Manual histórico curado del CIOdD-UCR (GPL-3.0-only):</strong> {summary}<br>
<strong>Autoría registrada:</strong> {author} · <strong>Bloques de código:</strong> {chunks} · <strong>Nota técnica:</strong> Este documento se renderiza en HTML de solo lectura preservando íntegramente el código R original (con rutas personales locales sustituidas por <code>&lt;RUTA_LOCAL&gt;</code> en cumplimiento de la auditoría de ciberseguridad SEC-07).
</div>

{body}
'''
        qmd_path.write_text(content, encoding="utf-8")
        index_items.append({
            "slug": slug,
            "html": f"{slug}.html",
            "title": title,
            "file": p.name,
            "cat": cat_name,
            "summary": summary,
            "author": author,
            "chunks": chunks,
            "kb": size_kb,
            "rel": rel_src
        })

    DATA_OUT.write_text(json.dumps(index_items, ensure_ascii=False, indent=2), encoding="utf-8")
    print(f"Generados {len(index_items)} manuales HTML Quarto y {DATA_OUT.name}")


if __name__ == "__main__":
    main()

#!/usr/bin/env python3
"""Auditoría Automatizada Fase 4: QA Integral, WCAG 2.2 AA (CI-10-2025), Enlaces,
Contraste de Paleta, Editorial y Validación Cruzada de Cifras.
Ejecución 100% local sobre PortalWebCOVID_CR/07_CONSTRUCCION_PORTAL_WEB.
"""
import json
import os
import re
import sys
from collections import Counter, defaultdict
from html.parser import HTMLParser
from pathlib import Path
from urllib.parse import unquote, urlparse

PORTAL = Path(os.environ.get("PORTAL_COVID_ROOT", "")).resolve() if os.environ.get("PORTAL_COVID_ROOT") else Path(__file__).resolve().parents[2]
WEB = PORTAL / "07_CONSTRUCCION_PORTAL_WEB"
SITE = WEB / "03_frontend_portal/_site"
FRONT = WEB / "03_frontend_portal"
ETL_OUT = WEB / "02_pipeline_etl_datos/output"


def srgb_to_lin(c: float) -> float:
    c = c / 255.0
    return c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4


def rel_lum(hex_color: str) -> float:
    h = hex_color.lstrip("#")
    if len(h) == 3:
        h = "".join(ch * 2 for ch in h)
    r, g, b = int(h[0:2], 16), int(h[2:4], 16), int(h[4:6], 16)
    return 0.2126 * srgb_to_lin(r) + 0.7152 * srgb_to_lin(g) + 0.0722 * srgb_to_lin(b)


def contrast_ratio(fg: str, bg: str) -> float:
    l1, l2 = rel_lum(fg), rel_lum(bg)
    hi, lo = max(l1, l2), min(l1, l2)
    return (hi + 0.05) / (lo + 0.05)


class PageAuditor(HTMLParser):
    def __init__(self, filename: str):
        super().__init__(convert_charrefs=True)
        self.filename = filename
        self.html_lang = None
        self.title_text = ""
        self.in_title = False
        self.headings = []  # (level, text)
        self.curr_heading = None
        self.ids = Counter()
        self.imgs_missing_alt = []
        self.links = []  # (href, text, aria_label, target, rel)
        self.curr_link = None
        self.buttons = []  # (text, aria_label, title)
        self.curr_button = None
        self.inputs = []  # (tag, id, type, aria_label, aria_labelledby, has_label_ancestor)
        self.labels_for = set()
        self.label_depth = 0
        self.landmarks = Counter()
        self.tables = []
        self.curr_table = None
        self.svgs = []
        self.in_svg_depth = 0
        self.has_skip_link = False
        self.dialogs = []
        self.aria_live_count = 0
        self.in_script_or_style = 0

    def handle_starttag(self, tag, attrs):
        a = dict(attrs)
        if tag in ("script", "style"):
            self.in_script_or_style += 1
            return
        if self.in_script_or_style > 0:
            return

        if tag == "html":
            self.html_lang = a.get("lang")
        if tag == "title":
            self.in_title = True

        el_id = a.get("id")
        if el_id:
            self.ids[el_id] += 1

        role = (a.get("role") or "").strip().lower()
        if tag in ("header", "nav", "main", "footer", "aside"):
            self.landmarks[tag] += 1
        if role in ("banner", "navigation", "main", "contentinfo", "search", "complementary"):
            self.landmarks[f"role={role}"] += 1

        if a.get("aria-live") or role in ("status", "alert"):
            self.aria_live_count += 1

        if tag in ("h1", "h2", "h3", "h4", "h5", "h6"):
            self.curr_heading = [int(tag[1]), ""]

        if tag == "img":
            if "alt" not in a:
                self.imgs_missing_alt.append(a.get("src", "(sin src)"))

        if tag == "svg":
            self.in_svg_depth += 1
            if self.in_svg_depth == 1:
                self.svgs.append({
                    "aria_hidden": a.get("aria-hidden"),
                    "role": a.get("role"),
                    "aria_label": a.get("aria-label"),
                    "aria_labelledby": a.get("aria-labelledby"),
                    "has_title": False,
                })

        if tag == "a":
            cls = a.get("class") or ""
            if "skip-link" in cls:
                self.has_skip_link = True
            self.curr_link = {
                "href": a.get("href", ""),
                "text": "",
                "aria_label": a.get("aria-label", ""),
                "aria_hidden": (a.get("aria-hidden") or "").lower(),
                "tabindex": a.get("tabindex", ""),
                "title": a.get("title", ""),
                "target": a.get("target", ""),
                "rel": a.get("rel", ""),
                "has_img_alt": False,
                "cls": cls,
            }

        if tag == "img" and self.curr_link is not None:
            if (a.get("alt") or "").strip():
                self.curr_link["has_img_alt"] = True

        if tag == "button":
            self.curr_button = {
                "text": "",
                "aria_label": a.get("aria-label", ""),
                "title": a.get("title", ""),
                "aria_labelledby": a.get("aria-labelledby", ""),
                "cls": a.get("class", ""),
            }

        if tag == "label":
            self.label_depth += 1
            if a.get("for"):
                self.labels_for.add(a["for"])

        if tag in ("input", "select", "textarea"):
            itype = (a.get("type") or "text").lower()
            if itype not in ("hidden", "submit", "button", "reset"):
                self.inputs.append({
                    "tag": tag,
                    "id": a.get("id", ""),
                    "type": itype,
                    "aria_label": a.get("aria-label", ""),
                    "aria_labelledby": a.get("aria-labelledby", ""),
                    "title": a.get("title", ""),
                    "wrapped_in_label": self.label_depth > 0,
                })

        if tag == "table":
            self.curr_table = {"th": 0, "th_scope": 0, "caption": False}
        if self.curr_table is not None:
            if tag == "th":
                self.curr_table["th"] += 1
                if a.get("scope"):
                    self.curr_table["th_scope"] += 1
            elif tag == "caption":
                self.curr_table["caption"] = True

        if tag == "dialog":
            self.dialogs.append({
                "id": a.get("id", ""),
                "aria_label": a.get("aria-label", ""),
                "aria_labelledby": a.get("aria-labelledby", ""),
            })

    def handle_endtag(self, tag):
        if tag in ("script", "style"):
            self.in_script_or_style = max(0, self.in_script_or_style - 1)
            return
        if self.in_script_or_style > 0:
            return
        if tag == "title":
            self.in_title = False
        if tag in ("h1", "h2", "h3", "h4", "h5", "h6") and self.curr_heading:
            self.headings.append((self.curr_heading[0], " ".join(self.curr_heading[1].split())))
            self.curr_heading = None
        if tag == "a" and self.curr_link is not None:
            self.curr_link["text"] = " ".join(self.curr_link["text"].split())
            self.links.append(self.curr_link)
            self.curr_link = None
        if tag == "button" and self.curr_button is not None:
            self.curr_button["text"] = " ".join(self.curr_button["text"].split())
            self.buttons.append(self.curr_button)
            self.curr_button = None
        if tag == "label":
            self.label_depth = max(0, self.label_depth - 1)
        if tag == "table" and self.curr_table is not None:
            self.tables.append(self.curr_table)
            self.curr_table = None
        if tag == "svg" and self.in_svg_depth > 0:
            self.in_svg_depth -= 1

    def handle_data(self, data):
        if self.in_script_or_style > 0:
            return
        if self.in_title:
            self.title_text += data
        if self.curr_heading is not None:
            self.curr_heading[1] += data
        if self.curr_link is not None:
            self.curr_link["text"] += data
        if self.curr_button is not None:
            self.curr_button["text"] += data


def main():
    findings = []  # (category, severity, page, message)

    def add(cat, sev, page, msg):
        findings.append({"category": cat, "severity": sev, "page": page, "message": msg})

    html_files = sorted(SITE.glob("*.html"))
    if not html_files:
        print("ERROR: No compiled HTML files found in", SITE)
        sys.exit(1)

    all_page_ids = {}
    all_parsed = {}

    for hf in html_files:
        txt = hf.read_text(encoding="utf-8", errors="ignore")
        p = PageAuditor(hf.name)
        p.feed(txt)
        all_parsed[hf.name] = p
        all_page_ids[hf.name] = set(p.ids.keys())

        # 1. HTML lang & title (WCAG 3.1.1 & 2.4.2)
        if not p.html_lang:
            add("WCAG-3.1.1", "ALTA", hf.name, "Falta atributo lang en <html>")
        if not p.title_text.strip():
            add("WCAG-2.4.2", "ALTA", hf.name, "Falta <title> descriptivo")

        # 2. Skip link & landmarks (WCAG 2.4.1)
        if not p.has_skip_link:
            add("WCAG-2.4.1", "MEDIA", hf.name, "Falta enlace skip-link")
        if p.landmarks["main"] == 0 and p.landmarks["role=main"] == 0:
            add("WCAG-1.3.1", "ALTA", hf.name, "Falta landmark <main>")
        if p.landmarks["role=banner"] == 0 and p.landmarks["header"] == 0:
            add("WCAG-1.3.1", "MEDIA", hf.name, "Falta landmark banner/header")
        if p.landmarks["role=contentinfo"] == 0 and p.landmarks["footer"] == 0:
            add("WCAG-1.3.1", "MEDIA", hf.name, "Falta landmark contentinfo/footer")

        # 3. Heading hierarchy (WCAG 1.3.1 & 2.4.6)
        h1s = [t for lvl, t in p.headings if lvl == 1]
        if len(h1s) == 0:
            add("WCAG-1.3.1", "ALTA", hf.name, "No existe encabezado H1")
        elif len(h1s) > 1:
            add("WCAG-1.3.1", "BAJA", hf.name, f"Múltiples H1 ({len(h1s)}): {h1s}")
        prev = 0
        for lvl, htxt in p.headings:
            if prev > 0 and lvl > prev + 1:
                add("WCAG-1.3.1", "MEDIA", hf.name, f"Salto de nivel de encabezado H{prev} -> H{lvl} ('{htxt[:50]}')")
            prev = lvl

        # 4. Duplicate IDs (WCAG 4.1.1 / ARIA references)
        dups = [k for k, v in p.ids.items() if v > 1]
        if dups:
            add("WCAG-4.1.1", "ALTA", hf.name, f"IDs duplicados: {dups[:8]}")

        # 5. Images missing alt (WCAG 1.1.1)
        for src in p.imgs_missing_alt:
            add("WCAG-1.1.1", "ALTA", hf.name, f"Imagen sin atributo alt: {src}")

        # 6. Inputs without accessible label (WCAG 1.3.1 / 4.1.2)
        for inp in p.inputs:
            has_lbl = (
                inp["wrapped_in_label"]
                or (inp["id"] and inp["id"] in p.labels_for)
                or bool(inp["aria_label"].strip())
                or bool(inp["aria_labelledby"].strip())
                or bool(inp["title"].strip())
            )
            if not has_lbl:
                add("WCAG-1.3.1", "ALTA", hf.name, f"Control <{inp['tag']} id='{inp['id']}'> sin etiqueta accesible")

        # 7. Buttons without accessible name (WCAG 4.1.2)
        for b in p.buttons:
            if not (b["text"] or b["aria_label"].strip() or b["aria_labelledby"].strip() or b["title"].strip()):
                # ignore Quarto's internal bootstrap/copy buttons if they have aria-label injected at runtime? Check class
                add("WCAG-4.1.2", "MEDIA", hf.name, f"Botón sin nombre accesible (class='{b['cls']}')")

        # 8. Links without accessible name + unsafe target=_blank
        for lk in p.links:
            if "anchorjs-link" in lk["cls"] or "header-section-number" in lk["cls"]:
                continue
            if lk["aria_hidden"] == "true" and lk["tabindex"] == "-1":
                continue
            if not (lk["text"] or lk["aria_label"].strip() or lk["title"].strip() or lk["has_img_alt"]):
                add("WCAG-2.4.4", "MEDIA", hf.name, f"Enlace sin texto/aria-label (href='{lk['href']}', class='{lk['cls']}')")
            if lk["target"] == "_blank" and "noopener" not in lk["rel"].lower():
                add("SEGURIDAD-UX", "BAJA", hf.name, f"Enlace target=_blank sin rel=noopener: {lk['href']}")

        # 9. Tables without <th> or scope
        for idx_t, tb in enumerate(p.tables, 1):
            if tb["th"] == 0:
                add("WCAG-1.3.1", "MEDIA", hf.name, f"Tabla #{idx_t} sin celdas de encabezado <th>")
            elif tb["th_scope"] < tb["th"]:
                add("WCAG-1.3.1", "BAJA", hf.name, f"Tabla #{idx_t} tiene {tb['th'] - tb['th_scope']} <th> sin atributo scope")

        # 10. Dialogs without accessible name
        for dlg in p.dialogs:
            if not (dlg["aria_label"] or dlg["aria_labelledby"]):
                add("WCAG-4.1.2", "ALTA", hf.name, f"<dialog id='{dlg['id']}'> sin aria-label o aria-labelledby")

        # 11. Editorial consistency checks (stale version strings)
        if "PMV v1.2" in txt or "PMV v1.3" in txt:
            if "PMV v1.2" in txt:
                add("EDITORIAL", "BAJA", hf.name, "Referencia desactualizada a 'PMV v1.2' en HTML compilado")

        # 11b. Escaped HTML inside <pre><code> (Pandoc 4-space indented HTML bug)
        esc_rx = re.compile(
            r"<pre[^>]*><code[^>]*>.*?&lt;(?:div|select|label|input|option|span|button|table|h[1-6])\b",
            re.S | re.I,
        )
        esc_hits = esc_rx.findall(txt)
        if esc_hits:
            add("HTML-ESCAPADO", "CRITICA", hf.name, f"{len(esc_hits)} bloque(s) HTML escapados por sangría de 4+ espacios en Markdown")

        # 12. Broken internal links & missing local assets/data
        for lk in p.links:
            href = lk["href"].strip()
            if not href or href.startswith(("http://", "https://", "mailto:", "tel:", "javascript:")):
                continue
            if href.startswith("#"):
                frag = unquote(href[1:])
                if frag and frag not in p.ids and frag not in ("ucr-a11y-fab", "quarto-document-content"):
                    add("ENLACE-INTERNO", "MEDIA", hf.name, f"Ancla interna inexistente: #{frag}")
                continue
            parsed = urlparse(href)
            rel_path = unquote(parsed.path)
            target_file = (SITE / rel_path).resolve()
            if not target_file.exists():
                # allow relative links to parent repository assets (../../...) if they exist on disk
                if not target_file.exists():
                    add("ENLACE-ROTO", "ALTA", hf.name, f"Archivo enlazado no existe: {href}")
            elif parsed.fragment and target_file.suffix == ".html" and target_file.name in all_page_ids:
                # checked in second pass below
                pass

    # Second pass: cross-page fragment links
    for fname, p in all_parsed.items():
        for lk in p.links:
            href = lk["href"].strip()
            if not href or href.startswith(("http://", "https://", "mailto:", "tel:", "javascript:", "#")):
                continue
            parsed = urlparse(href)
            if parsed.fragment and parsed.path.endswith(".html"):
                tname = Path(unquote(parsed.path)).name
                if tname in all_page_ids and unquote(parsed.fragment) not in all_page_ids[tname]:
                    add("ENLACE-ANCLA", "MEDIA", fname, f"Ancla '{parsed.fragment}' no existe en {tname}")

    # 13. Check all JS files for innerHTML, external fetch, or missing local data files
    for jsf in sorted((FRONT / "assets").glob("*.js")):
        jtxt = jsf.read_text(encoding="utf-8", errors="ignore")
        if ".innerHTML" in jtxt:
            add("SEGURIDAD-JS", "ALTA", jsf.name, "Uso de .innerHTML en script JS")
        for m in re.finditer(r'["\'](data/[A-Za-z0-9_./-]+\.(?:json|csv|geojson))["\']', jtxt):
            dpath = SITE / m.group(1)
            if not dpath.exists():
                add("DATOS-JS", "ALTA", jsf.name, f"Recurso referenciado en JS no existe en _site/: {m.group(1)}")

    # 14. Palette contrast audit (WCAG 2.2 AA: >= 4.5:1 normal text, >= 3.0:1 large/UI)
    palette_pairs = [
        ("Cintillo UCR (#FFFFFF / #005da4)", "#FFFFFF", "#005da4", 4.5),
        ("Texto principal (#1A1A1A / #FFFFFF)", "#1A1A1A", "#FFFFFF", 4.5),
        ("Encabezados (#004488 / #FFFFFF)", "#004488", "#FFFFFF", 4.5),
        ("Texto secundario (#4A4A4A / #FFFFFF)", "#4A4A4A", "#FFFFFF", 4.5),
        ("Pie UCR (#FFFFFF / #323232)", "#FFFFFF", "#323232", 4.5),
        ("Enlaces sobre blanco (#005da4 / #FFFFFF)", "#005da4", "#FFFFFF", 4.5),
        ("Alerta Café 2 (#7b3400 / #FFFFFF)", "#7b3400", "#FFFFFF", 4.5),
        ("Alerta Café 3 (#670000 / #FFFFFF)", "#670000", "#FFFFFF", 4.5),
        ("Verde 4 UCR (#008641 / #FFFFFF)", "#008641", "#FFFFFF", 4.5),
        ("Badge archived (#004488 / #EAF5FC)", "#004488", "#EAF5FC", 4.5),
        ("Badge post-apagon (#7b3400 / #FFF4E8)", "#7b3400", "#FFF4E8", 4.5),
        ("Badge vigente (#006631 / #E8F6EE)", "#006631", "#E8F6EE", 4.5),
        ("Badge k-anon (#5C1A4A / #F4EFF7)", "#5C1A4A", "#F4EFF7", 4.5),
        ("Badge licencia (#262626 / #F2F2F2)", "#262626", "#F2F2F2", 4.5),
        ("Alto contraste énfasis (#FFD700 / #000000)", "#FFD700", "#000000", 7.0),
        ("Alto contraste texto (#FFFFFF / #000000)", "#FFFFFF", "#000000", 7.0),
    ]
    contrast_results = []
    for label, fg, bg, req in palette_pairs:
        cr = contrast_ratio(fg, bg)
        ok = cr >= req
        contrast_results.append({"pair": label, "fg": fg, "bg": bg, "ratio": round(cr, 2), "min": req, "passed": ok})
        if not ok:
            add("WCAG-1.4.3", "ALTA", "styles/ucr-ciodd.scss", f"Contraste insuficiente en {label}: {cr:.2f}:1 < {req}:1")

    # 15. Cross-validation of official ETL KPIs against rendered index.html & datos-abiertos.html
    mvp = json.loads((ETL_OUT / "resumen_validacion_etl_mvp.json").read_text(encoding="utf-8"))
    f3 = json.loads((ETL_OUT / "resumen_validacion_etl_fase3.json").read_text(encoding="utf-8"))
    dp = json.loads((ETL_OUT / "datapackage.json").read_text(encoding="utf-8"))
    idx_txt = (SITE / "index.html").read_text(encoding="utf-8", errors="ignore")
    da_txt = (SITE / "datos-abiertos.html").read_text(encoding="utf-8", errors="ignore")

    expected_in_index = [
        ("Casos acumulados corte diario", f"{mvp['casos_acumulados_corte_diario']:,}"),
        ("Fallecimientos corte diario", f"{mvp['fallecidos_corte_diario']:,}"),
        ("Pico diario casos", f"{mvp['pico_diario_casos']:,}"),
        ("Pico UCI", str(mvp["pico_hospital_uci"])),
        ("Total dosis vacunas", f"{mvp['total_dosis_vacuna']:,}"),
        ("82 cantones / 487 distritos", "82 / 487"),
        ("816 días monitoreo", "816"),
    ]
    kpi_checks = []
    for lbl, expected in expected_in_index:
        found = expected in idx_txt
        kpi_checks.append({"metric": lbl, "expected": expected, "verified_in_index": found})
        if not found:
            add("CIFRAS-CRUCE", "ALTA", "index.html", f"Cifra oficial '{lbl}' ({expected}) no encontrada en index.html")

    # Check 17 products in datapackage.json and datos-abiertos.html (including producto17 continuity)
    dp_prods = len(dp.get("resources", []))
    prod_missing_html = [f"producto{i:02d}" for i in range(1, 18) if f"producto{i:02d}" not in da_txt]
    if dp_prods < 17:
        add("CIFRAS-CRUCE", "ALTA", "datapackage.json", f"Solo {dp_prods} recursos en datapackage.json (se esperaban >= 17)")
    if prod_missing_html:
        add("CIFRAS-CRUCE", "ALTA", "datos-abiertos.html", f"Productos ausentes en datos-abiertos.html: {prod_missing_html}")

    # Check bilingual pages presence (Fase 4 target)
    en_pages = sorted(SITE.glob("en-*.html"))
    has_i18n_js = (SITE / "assets/ucr-i18n.js").exists()

    # Summarize
    sev_counts = Counter(f["severity"] for f in findings)
    cat_counts = Counter(f["category"] for f in findings)
    report = {
        "total_html_pages": len(html_files),
        "english_native_pages": len(en_pages),
        "bilingual_switcher_present": has_i18n_js,
        "datapackage_resources": dp_prods,
        "etl_mvp_passed": mvp.get("all_tests_passed", False),
        "etl_fase3_passed": f3.get("todas_aprobadas", False),
        "kpi_cross_checks": kpi_checks,
        "contrast_checks": contrast_results,
        "severity_counts": dict(sev_counts),
        "category_counts": dict(cat_counts),
        "findings": findings,
    }

    out_json = ETL_OUT / "resumen_auditoria_qa_wcag22_fase4.json"
    out_json.write_text(json.dumps(report, ensure_ascii=False, indent=2), encoding="utf-8")

    print(f"=== AUDITORÍA QA + WCAG 2.2 AA + CIFRAS (FASE 4) ===")
    print(f"Páginas HTML auditadas: {len(html_files)} (Nativas EN: {len(en_pages)} · Switcher i18n: {has_i18n_js})")
    print(f"Productos DataPackage: {dp_prods} · ETL MVP: {mvp.get('all_tests_passed')} · ETL Fase 3: {f3.get('todas_aprobadas')}")
    print(f"Hallazgos por severidad: {dict(sev_counts)}")
    print(f"Hallazgos por categoría: {dict(cat_counts)}")
    print("\n--- Detalle de hallazgos (máx 60) ---")
    for f in findings[:60]:
        print(f"  [{f['severity']:5s}] {f['category']:15s} | {f['page']:35s} | {f['message']}")
    if len(findings) > 60:
        print(f"  ... ({len(findings) - 60} hallazgos adicionales en {out_json.name})")

    high_or_crit = sev_counts.get("ALTA", 0) + sev_counts.get("CRITICA", 0)
    sys.exit(0 if high_or_crit == 0 else 1)


if __name__ == "__main__":
    main()

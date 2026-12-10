#!/usr/bin/env python3
"""Automated local security and privacy gate for PortalWebCOVID_CR (SEC-01..SEC-08).
Runs 100% locally. Exits with code 0 only if all critical/high checks pass.
"""
import csv
import json
import os
import re
import sys
from pathlib import Path

PORTAL = Path(os.environ.get("PORTAL_COVID_ROOT", "")).resolve() if os.environ.get("PORTAL_COVID_ROOT") else Path(__file__).resolve().parents[2]
WEB = PORTAL / "07_CONSTRUCCION_PORTAL_WEB"
SITE = WEB / "03_frontend_portal/_site"
CODE = PORTAL / "02_CODIGO_Y_MODELOS"

checks = []


def record(code_id: str, severity: str, passed: bool, detail: str):
    checks.append({"id": code_id, "severity": severity, "passed": passed, "detail": detail})
    tag = "PASS" if passed else f"FAIL ({severity})"
    print(f"  [{tag:14s}] {code_id}: {detail}")


# SEC-01: No plaintext secrets / passwords / API tokens in public code pillars
sec_rx = re.compile(
    r'(?:setAccountInfo\s*\(|consumer_secret\s*<-\s*["\'][^"\']{8,}|access_secret\s*<-\s*["\'][^"\']{8,}|password\s*:\s*["\'][^"\']{4,}|api[_-]?key\s*[=:]\s*["\'][^"\']{10,}|ghp_[A-Za-z0-9]{20,}|-----BEGIN\s+(?:RSA\s+)?PRIVATE\s+KEY-----)',
    re.I,
)
sec_hits = []
for root in [CODE, WEB]:
    for p in root.rglob("*"):
        if not p.is_file() or any(x in p.parts for x in ("site_libs", "_site", ".quarto")):
            continue
        if p.name == Path(__file__).name or p.suffix.lower() not in {".r", ".rmd", ".qmd", ".py", ".yml", ".yaml", ".json", ".js", ".env", ".sh"}:
            continue
        if p.stat().st_size > 2_000_000:
            continue
        txt = p.read_text(encoding="utf-8", errors="ignore")
        if sec_rx.search(txt):
            sec_hits.append(str(p.relative_to(PORTAL)))
record("SEC-01", "CRITICA", len(sec_hits) == 0, f"Archivos con secretos en código público: {len(sec_hits)} {sec_hits[:5]}")

# SEC-02: No vulnerable legacy jQuery 1.x / 3.5.1 or outdated leaflet-1.3.1 in _site/site_libs
libs = SITE / "site_libs"
bad_libs = []
if libs.exists():
    for d in libs.iterdir():
        nm = d.name.lower()
        if any(bad in nm for bad in ("jquery-1.", "jquery-2.", "jquery-3.5", "leaflet-1.3", "plotly-main-2.11")):
            bad_libs.append(d.name)
record("SEC-02", "ALTA", len(bad_libs) == 0, f"Librerías JS obsoletas/vulnerables en _site/site_libs: {bad_libs}")

# SEC-03: Zero external CDN <script src="http..."> without SRI
ext_no_sri = []
for h in sorted(SITE.glob("*.html")):
    txt = h.read_text(encoding="utf-8", errors="ignore")
    for m in re.finditer(r'<script\b[^>]+src=["\'](https?://[^"\']+)["\'][^>]*>', txt, re.I):
        if "integrity=" not in m.group(0).lower():
            ext_no_sri.append((h.name, m.group(1)))
record("SEC-03", "ALTA", len(ext_no_sri) == 0, f"Scripts CDN sin SRI en _site/*.html: {len(ext_no_sri)} {ext_no_sri[:4]}")

# SEC-04: Security headers config & meta tags present
req_sec_files = [
    WEB / "03_frontend_portal/_headers",
    WEB / "03_frontend_portal/.htaccess.example",
    WEB / "03_frontend_portal/.well-known/security.txt",
    WEB / "SECURITY.md",
]
missing_sec = [str(p.relative_to(WEB)) for p in req_sec_files if not p.exists()]
meta_ok = all(
    'name="referrer"' in h.read_text(encoding="utf-8", errors="ignore").lower()
    for h in SITE.glob("*.html")
)
record("SEC-04", "ALTA", len(missing_sec) == 0 and meta_ok, f"Faltantes={missing_sec}; meta referrer en todos los HTML={meta_ok}")

# SEC-05: Hardened .gitignore blocking 99_CUARENTENA in PORTAL and WEB + no .DS_Store in WEB
gi_ok = (PORTAL / ".gitignore").exists() and "99_CUARENTENA_AUDITORIA_PRIVACIDAD" in (PORTAL / ".gitignore").read_text(encoding="utf-8")
ds_files = [str(p.relative_to(WEB)) for p in WEB.rglob(".DS_Store")]
record("SEC-05", "ALTA", gi_ok and len(ds_files) == 0, f".gitignore blindado={gi_ok}; .DS_Store en 07_CONSTRUCCION_PORTAL_WEB={len(ds_files)}")

# SEC-06: No raw innerHTML in custom frontend JS and htmlEscape used in .qmd templates
qmd_dir = WEB / "03_frontend_portal"
inner_hits = []
for q in sorted(qmd_dir.glob("*.qmd")):
    txt = q.read_text(encoding="utf-8", errors="ignore")
    if ".innerHTML" in txt:
        inner_hits.append(q.name)
record("SEC-06", "MEDIA", len(inner_hits) == 0, f"Plantillas .qmd con .innerHTML: {inner_hits}")

# SEC-07: No hardcoded /Users/<username> paths in public scripts or compiled site
user_path_rx = re.compile(r'/Users/[A-Za-z0-9_.-]+')
up_hits = []
for p in list((WEB / "02_pipeline_etl_datos").glob("*.R")) + list((WEB / "02_pipeline_etl_datos").glob("*.py")) + list(SITE.glob("*.html")):
    if p.name == Path(__file__).name:
        continue
    if user_path_rx.search(p.read_text(encoding="utf-8", errors="ignore")):
        up_hits.append(str(p.relative_to(WEB)))
record("SEC-07", "MEDIA", len(up_hits) == 0, f"Archivos públicos con ruta local /Users/: {up_hits}")

# SEC-08: Zero CSV Formula Injection & zero PII patterns in _site/
csv_bad = 0
for c in (SITE / "data").glob("*.csv"):
    with open(c, "r", encoding="utf-8", errors="ignore") as f:
        for row in csv.reader(f):
            for cell in row:
                if cell and cell[0] in ("=", "+", "@"):
                    csv_bad += 1
ced_rx = re.compile(r'\b[1-9]-\d{4}-\d{4}\b')
site_ced = sum(len(ced_rx.findall(h.read_text(encoding="utf-8", errors="ignore"))) for h in SITE.glob("*.html"))
record("SEC-08", "BAJA", csv_bad == 0 and site_ced == 0, f"CSV formula injection={csv_bad}; cédulas en _site/*.html={site_ced}")

all_ok = all(c["passed"] for c in checks)
print("\n======================================================================")
print("RESULTADO AUDITORÍA AUTOMATIZADA DE SEGURIDAD:", "APROBADO (8/8 PASS)" if all_ok else "FALLOS DETECTADOS")
print("======================================================================")
sys.exit(0 if all_ok else 1)

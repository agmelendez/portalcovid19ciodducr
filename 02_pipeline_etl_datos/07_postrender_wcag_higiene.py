#!/usr/bin/env python3
"""Post-render WCAG 2.2 AA static HTML hygiene for Quarto _site/*.html.
- Removes empty Quarto navbar-brand-logo <a> elements (WCAG 2.4.4 / 4.1.2)
- Adds scope="col" to static <thead><th> elements lacking scope (WCAG 1.3.1)
- Keeps decorative Pandoc code-line anchors (#cb*) out of screen readers/tab order
Runs 100% locally.
"""
import os
import re
from pathlib import Path

PORTAL = Path(os.environ.get("PORTAL_COVID_ROOT", "")).resolve() if os.environ.get("PORTAL_COVID_ROOT") else Path(__file__).resolve().parents[2]
SITE = PORTAL / "07_CONSTRUCCION_PORTAL_WEB/03_frontend_portal/_site"

EMPTY_LOGO_RX = re.compile(
    r'<a\b[^>]*class="[^"]*navbar-brand-logo[^"]*"[^>]*>\s*</a>\s*',
    re.I,
)
THEAD_RX = re.compile(r'(<thead\b[^>]*>)(.*?)(</thead>)', re.S | re.I)
TH_NO_SCOPE_RX = re.compile(r'<th\b(?![^>]*\bscope=)([^>]*)>', re.I)
CB_ANCHOR_RX = re.compile(r'<a\b([^>]*href="#cb[^"]*"[^>]*)></a>', re.I)


def clean_html(txt: str) -> str:
    txt = EMPTY_LOGO_RX.sub("", txt)

    def fix_thead(m):
        inner = TH_NO_SCOPE_RX.sub(r'<th scope="col"\1>', m.group(2))
        return m.group(1) + inner + m.group(3)

    txt = THEAD_RX.sub(fix_thead, txt)

    def fix_cb(m):
        attrs = m.group(1)
        if "aria-hidden" not in attrs.lower():
            attrs += ' aria-hidden="true"'
        if "tabindex" not in attrs.lower():
            attrs += ' tabindex="-1"'
        return f"<a{attrs}></a>"

    txt = CB_ANCHOR_RX.sub(fix_cb, txt)
    return txt


def main():
    if not SITE.exists():
        return
    fixed = 0
    for hf in sorted(SITE.glob("*.html")):
        orig = hf.read_text(encoding="utf-8", errors="ignore")
        new = clean_html(orig)
        if new != orig:
            hf.write_text(new, encoding="utf-8")
            fixed += 1
    print(f"[post-render WCAG 2.2] Higiene HTML aplicada en {fixed} páginas de _site/")


if __name__ == "__main__":
    main()

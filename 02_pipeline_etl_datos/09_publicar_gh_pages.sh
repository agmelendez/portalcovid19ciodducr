#!/usr/bin/env bash
# Construye o actualiza la rama gh-pages a partir de 03_frontend_portal/_site/
# sin modificar ni cambiar la rama actual (main) en el árbol de trabajo.
# Uso: bash 02_pipeline_etl_datos/09_publicar_gh_pages.sh
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(cd "${SCRIPT_DIR}/.." && pwd)"
SITE_DIR="${REPO_ROOT}/03_frontend_portal/_site"

if [[ ! -d "${SITE_DIR}" || ! -f "${SITE_DIR}/index.html" ]]; then
  echo "ERROR: No se encontró ${SITE_DIR}/index.html. Ejecute 'quarto render 03_frontend_portal' primero." >&2
  exit 1
fi

if [[ ! -f "${SITE_DIR}/.nojekyll" ]]; then
  touch "${SITE_DIR}/.nojekyll"
fi

TMP_INDEX="$(mktemp -t ghpages_index.XXXXXX)"
rm -f "${TMP_INDEX}"
cleanup() { rm -f "${TMP_INDEX}"; }
trap cleanup EXIT

cd "${REPO_ROOT}"

GIT_INDEX_FILE="${TMP_INDEX}" git --work-tree="${SITE_DIR}" add -A -- .
TREE_HASH="$(GIT_INDEX_FILE="${TMP_INDEX}" git write-tree)"

MSG="Despliegue GitHub Pages ($(date '+%Y-%m-%d %H:%M')) — Portal COVID-19 CR CIOdD-UCR"

if git rev-parse --verify refs/heads/gh-pages >/dev/null 2>&1; then
  PARENT="$(git rev-parse refs/heads/gh-pages)"
  COMMIT_HASH="$(git commit-tree "${TREE_HASH}" -p "${PARENT}" -m "${MSG}")"
else
  COMMIT_HASH="$(git commit-tree "${TREE_HASH}" -m "${MSG}")"
fi

git update-ref refs/heads/gh-pages "${COMMIT_HASH}"
echo "Rama gh-pages actualizada al commit ${COMMIT_HASH}."
echo "Para publicar en GitHub Pages ejecute: git push origin gh-pages"

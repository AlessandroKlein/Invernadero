#!/usr/bin/env bash
# Crea un release en GitHub con tag versionado (sin eliminar releases anteriores).
# Uso: ./make-release.sh <version> [notas-de-release]
# Ejemplo: ./make-release.sh v1.2.3 "Corrección de OTA y mejora de dashboard"
# Requiere: gh CLI autenticado (gh auth login) y remoto origin configurado.

set -e

VERSION="${1:?Falta el número de versión. Uso: ./make-release.sh v1.2.3 [notas]}"
NOTES="${2:-Release automático $VERSION}"

REPO_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$REPO_DIR"

if ! command -v gh >/dev/null 2>&1; then
    echo "ERROR: 'gh' CLI no está instalado. Instala desde https://cli.github.com/"
    exit 1
fi

# Verificar que estamos en un repo git con remoto origin
if ! git remote get-url origin >/dev/null 2>&1; then
    echo "ERROR: No hay remoto 'origin' configurado."
    exit 1
fi

# Asegurar que el working tree está limpio (o al menos commitear lo pendiente)
if [ -n "$(git status --porcelain)" ]; then
    echo "Working tree tiene cambios pendientes. Comiteando antes del release..."
    git add -A
    git commit -m "chore: preparando release $VERSION"
fi

# Crear tag annotated (sin sobrescribir si ya existe)
if git rev-parse "$VERSION" >/dev/null 2>&1; then
    echo "ADVERTENCIA: el tag $VERSION ya existe. No se crea release duplicado."
    exit 0
fi

git tag -a "$VERSION" -m "$VERSION: $NOTES"
git push origin "$VERSION"

# Crear release en GitHub (no borra releases previos)
gh release create "$VERSION" --repo "$(git remote get-url origin | sed 's#.*github.com[:/]##; s#\.git$##')" \
    --title "$VERSION" \
    --notes "$NOTES" \
    --generate-notes

echo "=== Release $VERSION creado en GitHub ==="

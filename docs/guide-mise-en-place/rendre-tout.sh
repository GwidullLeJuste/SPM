#!/usr/bin/env bash
# Rend les deux guides de mise en place en PDF : bash rendre-tout.sh [dossier de sortie]
set -euo pipefail
ICI="$(cd "$(dirname "$0")" && pwd)"
SORTIE="${1:-/mnt/project-files/guides}"
mkdir -p "$SORTIE"
node "$ICI/render.js" "$ICI/ludwig.html" "$SORTIE/mise-en-place-application-spm-ludwig.pdf" "SPM · Mise en place de l'application SPM · Ludwig"
node "$ICI/render.js" "$ICI/secretaire.html" "$SORTIE/mise-en-place-application-spm-secretaire.pdf" "SPM · Mise en place de l'application SPM · Secrétaire"
echo "PDF rendus dans $SORTIE"

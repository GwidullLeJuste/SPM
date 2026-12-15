#!/usr/bin/env bash
# Essai de restauration (à faire une fois par mois) : prouve que les sauvegardes marchent.
#
#  1. Restaure la dernière sauvegarde de la base dans une base SÉPARÉE « essai-AAAAMMJJ »
#     (la base en service n'est jamais touchée).
#  2. Affiche où la regarder, puis l'efface après confirmation.
#  3. Note la date de l'essai : l'écran « Sauvegardes » de l'appli l'affiche.
#
# Usage : scripts/essai-restauration.sh <id-du-projet-firebase> [bucket-des-fichiers]
# Prérequis : gcloud connecté avec un compte propriétaire du projet (gcloud auth login).
set -euo pipefail

PROJET="${1:?Indiquez l identifiant du projet Firebase (ex. spm-bons)}"
BUCKET="${2:-${PROJET}.firebasestorage.app}"
ESSAI="essai-$(date +%Y%m%d)"

g() { gcloud --project="${PROJET}" "$@"; }

echo "1/3 Dernière sauvegarde de la base…"
DERNIERE="$(g firestore backups list --format='value(name,snapshotTime)' \
  | sort -k2 | tail -n 1 | cut -f1)"
if [[ -z "${DERNIERE}" ]]; then
  echo "Aucune sauvegarde trouvée : lancer d'abord scripts/sauvegardes.sh ${PROJET}" >&2
  exit 1
fi
echo "    ${DERNIERE}"

echo "2/3 Restauration dans la base séparée « ${ESSAI} » (quelques minutes)…"
g firestore databases restore --source-backup="${DERNIERE}" --destination-database="${ESSAI}"
echo
echo "Ouvrir la console Firebase → Firestore → base « ${ESSAI} » et vérifier quelques bons"
echo "récents (client, adresse, photos, PDF)."
read -r -p "La restauration est-elle bonne ? (oui/non) " BON
read -r -p "Effacer la base d'essai « ${ESSAI} » maintenant ? (oui/non) " EFFACER
if [[ "${EFFACER}" == "oui" ]]; then
  g firestore databases delete --database="${ESSAI}" --quiet
fi

echo "3/3 Date de l'essai notée pour l'appli…"
RESULTAT="echec"
[[ "${BON}" == "oui" ]] && RESULTAT="ok"
printf '{"date":"%s","resultat":"%s","sauvegarde":"%s"}\n' \
  "$(date -u +%Y-%m-%dT%H:%M:%SZ)" "${RESULTAT}" "${DERNIERE}" \
  | g storage cp - "gs://${BUCKET}/sauvegardes/essais/$(date -u +%Y%m%dT%H%M%SZ).json" \
    --content-type=application/json
echo "Terminé (${RESULTAT})."

#!/usr/bin/env bash
# Essai de restauration (à faire une fois par mois) : prouve que les sauvegardes marchent.
#
#  1. Restaure la dernière sauvegarde de la base dans une base SÉPARÉE « essai-AAAAMMJJ »
#     (la base en service n'est jamais touchée).
#  2. Affiche où la regarder, puis l'efface après confirmation.
#  3. Copie de secours (Pays-Bas) : réimporte le dernier export dans une autre base séparée
#     « essai-secours-AAAAMMJJ » (puis l'efface après confirmation), relit la dernière copie
#     des comptes de connexion, et vérifie un échantillon de fichiers (lisibles, présents
#     dans la copie de secours). Rien n'est écrit dans la base ni dans les fichiers en service.
#  4. Note la date de l'essai : l'écran « Sauvegardes » de l'appli l'affiche.
#
# Usage : scripts/essai-restauration.sh <id-du-projet-firebase> [bucket-des-fichiers]
# Prérequis : gcloud connecté avec un compte propriétaire du projet (gcloud auth login).
set -euo pipefail

PROJET="${1:?Indiquez l identifiant du projet Firebase (ex. spm-bons)}"
BUCKET="${2:-${PROJET}.firebasestorage.app}"
ESSAI="essai-$(date +%Y%m%d)"
ESSAI_SECOURS="essai-secours-$(date +%Y%m%d)"
SECOURS_BASE="${PROJET}-secours-base"
SECOURS_FICHIERS="${PROJET}-secours-fichiers"
ECHANTILLON="${ECHANTILLON:-5}"
PROBLEMES=0

g() { gcloud --project="${PROJET}" "$@"; }

echo "1/4 Dernière sauvegarde de la base…"
DERNIERE="$(g firestore backups list --format='value(name,snapshotTime)' \
  | sort -k2 | tail -n 1 | cut -f1)"
if [[ -z "${DERNIERE}" ]]; then
  echo "Aucune sauvegarde trouvée : lancer d'abord scripts/sauvegardes.sh ${PROJET}" >&2
  exit 1
fi
echo "    ${DERNIERE}"

echo "2/4 Restauration dans la base séparée « ${ESSAI} » (quelques minutes)…"
g firestore databases restore --source-backup="${DERNIERE}" --destination-database="${ESSAI}"
echo
echo "Ouvrir la console Firebase → Firestore → base « ${ESSAI} » et vérifier quelques bons"
echo "récents (client, adresse, photos, PDF)."
read -r -p "La restauration est-elle bonne ? (oui/non) " BON
read -r -p "Effacer la base d'essai « ${ESSAI} » maintenant ? (oui/non) " EFFACER
if [[ "${EFFACER}" == "oui" ]]; then
  g firestore databases delete --database="${ESSAI}" --quiet
fi

echo "3/4 Copie de secours (Pays-Bas)…"
# Dernier export complet : le dossier qui contient son « .overall_export_metadata »
EXPORT="$(g storage ls "gs://${SECOURS_BASE}/**.overall_export_metadata" 2>/dev/null \
  | sed -E "s#^gs://${SECOURS_BASE}/([^/]+)/.*#\1#" | sort | tail -n 1 || true)"
if [[ -z "${EXPORT}" ]]; then
  echo "    PROBLÈME : aucun export complet dans gs://${SECOURS_BASE}" >&2
  PROBLEMES=$((PROBLEMES + 1))
else
  echo "    export ${EXPORT} → base séparée « ${ESSAI_SECOURS} » (quelques minutes)…"
  g firestore databases create --database="${ESSAI_SECOURS}" --location=europe-west1 >/dev/null
  if g firestore import "gs://${SECOURS_BASE}/${EXPORT}" --database="${ESSAI_SECOURS}"; then
    echo "    Ouvrir la console → Firestore → base « ${ESSAI_SECOURS} » et vérifier quelques bons."
    read -r -p "    L'export de secours est-il bon ? (oui/non) " BON_SECOURS
    [[ "${BON_SECOURS}" == "oui" ]] || PROBLEMES=$((PROBLEMES + 1))
  else
    echo "    PROBLÈME : import de l'export de secours impossible" >&2
    PROBLEMES=$((PROBLEMES + 1))
  fi
  read -r -p "    Effacer la base d'essai « ${ESSAI_SECOURS} » maintenant ? (oui/non) " EFFACER
  if [[ "${EFFACER}" == "oui" ]]; then
    g firestore databases delete --database="${ESSAI_SECOURS}" --quiet
  fi
fi

# Comptes de connexion (fonction exportComptes) : la dernière copie se relit et n'est pas vide
COMPTES="$(g storage ls "gs://${SECOURS_BASE}/comptes/" 2>/dev/null | sort | tail -n 1 || true)"
if [[ -z "${COMPTES}" ]]; then
  echo "    PROBLÈME : aucune copie des comptes de connexion (comptes/)" >&2
  PROBLEMES=$((PROBLEMES + 1))
else
  N="$( (g storage cat "${COMPTES}" || true) | grep -o '"localId"' | wc -l | tr -d ' ')"
  echo "    comptes : ${COMPTES##*/} (${N} comptes)"
  if [[ "${N}" -lt 1 ]]; then
    echo "    PROBLÈME : copie des comptes vide ou illisible" >&2
    PROBLEMES=$((PROBLEMES + 1))
  fi
fi

# Échantillon de fichiers de plus d'un jour : lisibles, et présents dans la copie de secours
HIER="$(date -u -d '1 day ago' +%Y-%m-%dT%H:%M:%S 2>/dev/null || date -u -v-1d +%Y-%m-%dT%H:%M:%S)"
CHOISIS="$(g storage ls --recursive -l "gs://${BUCKET}/**" 2>/dev/null \
  | awk -v hier="${HIER}" '$1 ~ /^[0-9]+$/ && substr($2, 1, 19) < hier { print $3 }' \
  | grep -v -E "^gs://${BUCKET}/(uploads|sauvegardes)/" | shuf -n "${ECHANTILLON}" || true)"
if [[ -z "${CHOISIS}" ]]; then
  echo "    (aucun fichier de plus d'un jour à vérifier)"
fi
while IFS= read -r OBJ; do
  [[ -z "${OBJ}" ]] && continue
  CHEMIN="${OBJ#gs://${BUCKET}/}"
  # Premier octet seulement : prouve que le fichier se lit, sans tout télécharger
  if ! g storage cat --range=0-0 "${OBJ}" >/dev/null 2>&1; then
    echo "    PROBLÈME : fichier illisible : ${CHEMIN}" >&2
    PROBLEMES=$((PROBLEMES + 1))
  elif ! g storage cat --range=0-0 "gs://${SECOURS_FICHIERS}/${CHEMIN}" >/dev/null 2>&1; then
    echo "    PROBLÈME : absent de la copie de secours : ${CHEMIN}" >&2
    PROBLEMES=$((PROBLEMES + 1))
  else
    echo "    fichier ok (en service et en secours) : ${CHEMIN}"
  fi
done <<<"${CHOISIS}"

echo "4/4 Date de l'essai notée pour l'appli…"
RESULTAT="echec"
[[ "${BON}" == "oui" && "${PROBLEMES}" -eq 0 ]] && RESULTAT="ok"
printf '{"date":"%s","resultat":"%s","sauvegarde":"%s"}\n' \
  "$(date -u +%Y-%m-%dT%H:%M:%SZ)" "${RESULTAT}" "${DERNIERE}" \
  | g storage cp - "gs://${BUCKET}/sauvegardes/essais/$(date -u +%Y%m%dT%H%M%SZ).json" \
    --content-type=application/json
echo "Terminé (${RESULTAT})."

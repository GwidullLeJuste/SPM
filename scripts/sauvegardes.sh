#!/usr/bin/env bash
# Sauvegardes automatiques en ligne (à lancer une fois, à la mise en service).
#
#  - Base de données : sauvegarde complète chaque nuit, gardée 30 jours, stockée par
#    Google dans le projet Firebase (aucune copie sur un ordinateur ou un téléphone).
#    Restauration possible dans une base séparée pour récupérer un document effacé.
#  - Fichiers (photos, PDF, tickets, cachet) : un fichier effacé ou remplacé reste
#    récupérable 30 jours (« suppression réversible » du stockage).
#
# Usage : scripts/sauvegardes.sh <id-du-projet-firebase>
# Prérequis : gcloud connecté avec un compte propriétaire du projet (gcloud auth login).
set -euo pipefail

PROJET="${1:?Indiquez l identifiant du projet Firebase (ex. spm-bons)}"
BUCKET="${2:-${PROJET}.firebasestorage.app}"

echo "Projet : ${PROJET}"
echo "1/3 Sauvegarde quotidienne de la base (30 jours)…"
if gcloud firestore backups schedules list --project="${PROJET}" --database='(default)' --format='value(name)' | grep -q .; then
  echo "    déjà en place :"
  gcloud firestore backups schedules list --project="${PROJET}" --database='(default)'
else
  gcloud firestore backups schedules create --project="${PROJET}" --database='(default)' \
    --recurrence=daily --retention=30d
fi

echo "2/3 Restauration à la minute près sur 7 jours (en plus des sauvegardes)…"
gcloud firestore databases update --project="${PROJET}" --database='(default)' \
  --enable-pitr

echo "3/3 Fichiers effacés ou remplacés récupérables 30 jours (gs://${BUCKET})…"
gcloud storage buckets update "gs://${BUCKET}" --project="${PROJET}" \
  --soft-delete-duration=30d

echo
echo "Terminé. Vérifier :"
echo "  gcloud firestore backups list --project=${PROJET} --format='table(name,snapshotTime,state)'"

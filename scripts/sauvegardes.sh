#!/usr/bin/env bash
# Sauvegardes automatiques en ligne (à lancer une fois, à la mise en service).
# Relançable sans risque : ce qui est déjà en place est laissé tel quel.
#
# Dans le projet Firebase (Belgique, europe-west1) :
#  1. Base : sauvegarde complète chaque nuit, gardée 30 jours.
#  2. Base : sauvegarde chaque dimanche, gardée 14 semaines (maximum Google).
#  3. Base : retour en arrière à la minute près sur 7 jours.
#  4. Fichiers (photos, PDF, tickets, cachet) : un fichier effacé ou remplacé reste
#     récupérable 30 jours. Les envois temporaires (dossier uploads/, lecture d'un PDF de
#     bon) s'effacent d'eux-mêmes après 7 jours (règle de cycle de vie du bucket).
#
# Copie de secours, dans une AUTRE région d'Europe (Pays-Bas, europe-west4), dans deux
# buckets où rien ne peut être effacé avant 30 jours (rétention) :
#  5. Base : export complet chaque nuit à 2 h (gardé 30 jours) → gs://<projet>-secours-base
#     + comptes de connexion (Firebase Auth) chaque nuit à 1 h 45, par la fonction
#     exportComptes → gs://<projet>-secours-base/comptes/ (gardés 30 jours)
#  6. Fichiers : nouveaux fichiers copiés chaque nuit (jamais écrasés) → gs://<projet>-secours-fichiers
#     Pas de règle d'effacement par âge sur ce bucket : c'est une copie des fichiers EN
#     SERVICE (pas des copies datées) ; effacer après 30 jours supprimerait des copies de
#     fichiers toujours utilisés (recopiés la nuit suivante). Le versionnage n'est pas possible
#     avec une rétention. Un fichier effacé dans l'appli reste donc dans cette copie.
#
# Copie hors de Google, sur l'ordinateur du bureau (voir sauvegarde-locale/) :
#  7. Compte « copie-bureau » : lecture seule des fichiers et des exports, et dépôt du
#     compte rendu de chaque copie de nuit (dossier sauvegardes/copie-locale/ uniquement).
#
# Usage : scripts/sauvegardes.sh <id-du-projet-firebase> [bucket-des-fichiers]
#   VERROUILLER=oui scripts/sauvegardes.sh <id>   verrouille en plus la rétention des
#   deux buckets de secours : DÉFINITIF, plus personne (même un propriétaire) ne peut
#   raccourcir les 30 jours ni effacer ces buckets avant ce délai.
# Prérequis : gcloud connecté avec un compte propriétaire du projet (gcloud auth login).
set -euo pipefail

PROJET="${1:?Indiquez l identifiant du projet Firebase (ex. spm-bons)}"
BUCKET="${2:-${PROJET}.firebasestorage.app}"
REGION_SECOURS="europe-west4"
REGION_PLANIF="europe-west1"
SECOURS_BASE="${PROJET}-secours-base"
SECOURS_FICHIERS="${PROJET}-secours-fichiers"
COMPTE_SECOURS="sauvegarde-secours@${PROJET}.iam.gserviceaccount.com"
TACHE_BASE="secours-base-quotidien"
COMPTE_BUREAU="copie-bureau@${PROJET}.iam.gserviceaccount.com"
TACHE_FICHIERS="secours-fichiers-quotidien"

g() { gcloud --project="${PROJET}" --quiet "$@"; }

echo "Projet : ${PROJET}"
NUMERO="$(g projects describe "${PROJET}" --format='value(projectNumber)')"

echo "1/9 Sauvegarde quotidienne de la base (30 jours)…"
PLANNINGS="$(g firestore backups schedules list --database='(default)' --format=json)"
if grep -q '"dailyRecurrence"' <<<"${PLANNINGS}"; then
  echo "    déjà en place"
else
  g firestore backups schedules create --database='(default)' --recurrence=daily --retention=30d
fi

echo "2/9 Sauvegarde hebdomadaire de la base (14 semaines)…"
if grep -q '"weeklyRecurrence"' <<<"${PLANNINGS}"; then
  echo "    déjà en place"
else
  g firestore backups schedules create --database='(default)' --recurrence=weekly \
    --day-of-week=SUN --retention=14w
fi

echo "3/9 Restauration à la minute près sur 7 jours…"
g firestore databases update --database='(default)' --enable-pitr

echo "4/9 Fichiers effacés ou remplacés récupérables 30 jours (gs://${BUCKET})…"
g storage buckets update "gs://${BUCKET}" --soft-delete-duration=30d
echo "    envois temporaires (uploads/) effacés après 7 jours"
CYCLE_UPLOADS="$(mktemp)"
printf '%s' '{"rule":[{"action":{"type":"Delete"},"condition":{"age":7,"matchesPrefix":["uploads/"]}}]}' >"${CYCLE_UPLOADS}"
g storage buckets update "gs://${BUCKET}" --lifecycle-file="${CYCLE_UPLOADS}"
rm -f "${CYCLE_UPLOADS}"

echo "5/9 Buckets de secours aux Pays-Bas (${REGION_SECOURS}), rétention 30 jours…"
g services enable cloudscheduler.googleapis.com storagetransfer.googleapis.com \
  firestore.googleapis.com iam.googleapis.com
for B in "${SECOURS_BASE}" "${SECOURS_FICHIERS}"; do
  if g storage buckets describe "gs://${B}" --format='value(name)' >/dev/null 2>&1; then
    echo "    gs://${B} existe déjà"
  else
    g storage buckets create "gs://${B}" --location="${REGION_SECOURS}" \
      --default-storage-class=NEARLINE --uniform-bucket-level-access \
      --public-access-prevention --retention-period=30d --soft-delete-duration=30d
  fi
done
CYCLE="$(mktemp)"
trap 'rm -f "${CYCLE}"' EXIT
# Exports de la base et des comptes : 30 jours (comme la rétention), puis effacés
printf '%s' '{"rule":[{"action":{"type":"Delete"},"condition":{"age":30}}]}' >"${CYCLE}"
g storage buckets update "gs://${SECOURS_BASE}" --lifecycle-file="${CYCLE}"

echo "6/9 Export de la base chaque nuit à 2 h vers gs://${SECOURS_BASE}…"
if ! g iam service-accounts describe "${COMPTE_SECOURS}" >/dev/null 2>&1; then
  g iam service-accounts create sauvegarde-secours \
    --display-name="Sauvegarde de secours (export de la base chaque nuit)"
fi
g projects add-iam-policy-binding "${PROJET}" --member="serviceAccount:${COMPTE_SECOURS}" \
  --role=roles/datastore.importExportAdmin --condition=None >/dev/null
# L'export est écrit par l'agent de service Firestore : il doit pouvoir écrire dans le bucket.
g beta services identity create --service=firestore.googleapis.com >/dev/null
g storage buckets add-iam-policy-binding "gs://${SECOURS_BASE}" \
  --member="serviceAccount:service-${NUMERO}@gcp-sa-firestore.iam.gserviceaccount.com" \
  --role=roles/storage.objectAdmin >/dev/null
TACHE_ARGS=(
  --location="${REGION_PLANIF}" --schedule="0 2 * * *" --time-zone="Europe/Paris"
  --uri="https://firestore.googleapis.com/v1/projects/${PROJET}/databases/(default):exportDocuments"
  --http-method=POST --headers=Content-Type=application/json
  --message-body="{\"outputUriPrefix\":\"gs://${SECOURS_BASE}\"}"
  --oauth-service-account-email="${COMPTE_SECOURS}"
  --oauth-token-scope="https://www.googleapis.com/auth/datastore"
)
if g scheduler jobs describe "${TACHE_BASE}" --location="${REGION_PLANIF}" >/dev/null 2>&1; then
  g scheduler jobs update http "${TACHE_BASE}" "${TACHE_ARGS[@]}"
else
  g scheduler jobs create http "${TACHE_BASE}" "${TACHE_ARGS[@]}"
fi

echo "7/9 Copie des nouveaux fichiers chaque nuit vers gs://${SECOURS_FICHIERS}…"
g transfer authorize --add-missing >/dev/null
if g transfer jobs describe "transferJobs/${TACHE_FICHIERS}" >/dev/null 2>&1; then
  echo "    déjà en place"
else
  # « never » : une copie déjà faite n'est jamais écrasée (et ne peut pas l'être : rétention).
  g transfer jobs create "gs://${BUCKET}" "gs://${SECOURS_FICHIERS}" \
    --name="transferJobs/${TACHE_FICHIERS}" \
    --description="Copie de secours quotidienne des fichiers SPM" \
    --schedule-repeats-every=1d --overwrite-when=never --exclude-prefixes=uploads/
fi

echo "8/9 Compte de la copie sur l'ordinateur du bureau (lecture seule)…"
if ! g iam service-accounts describe "${COMPTE_BUREAU}" >/dev/null 2>&1; then
  g iam service-accounts create copie-bureau \
    --display-name="Copie de nuit sur l'ordinateur du bureau (lecture seule)"
fi
for B in "${BUCKET}" "${SECOURS_BASE}"; do
  g storage buckets add-iam-policy-binding "gs://${B}" --member="serviceAccount:${COMPTE_BUREAU}" \
    --role=roles/storage.objectViewer >/dev/null
done
# Les droits limités à un dossier demandent l'accès uniforme (sans effet sur l'appli).
g storage buckets update "gs://${BUCKET}" --uniform-bucket-level-access >/dev/null
# Seul droit d'écriture : déposer (sans pouvoir effacer ni remplacer) le compte rendu de la copie.
g storage buckets add-iam-policy-binding "gs://${BUCKET}" --member="serviceAccount:${COMPTE_BUREAU}" \
  --role=roles/storage.objectCreator \
  --condition="expression=resource.name.startsWith('projects/_/buckets/${BUCKET}/objects/sauvegardes/copie-locale/'),title=compte-rendu-copie-bureau" >/dev/null

echo "9/9 Droits du serveur : état des sauvegardes (écran « Sauvegardes ») et copie des comptes…"
COMPTE_SERVEUR="${NUMERO}-compute@developer.gserviceaccount.com"
for ROLE in roles/datastore.backupsViewer roles/datastore.viewer roles/storagetransfer.viewer; do
  g projects add-iam-policy-binding "${PROJET}" --member="serviceAccount:${COMPTE_SERVEUR}" \
    --role="${ROLE}" --condition=None >/dev/null
done
g storage buckets add-iam-policy-binding "gs://${SECOURS_BASE}" \
  --member="serviceAccount:${COMPTE_SERVEUR}" --role=roles/storage.objectViewer >/dev/null
echo "    copie des comptes de connexion (fonction exportComptes) : lecture des comptes avec"
echo "    les empreintes des mots de passe, dépôt dans comptes/ du bucket de secours seulement"
g projects add-iam-policy-binding "${PROJET}" --member="serviceAccount:${COMPTE_SERVEUR}" \
  --role=roles/firebaseauth.viewer --condition=None >/dev/null
g storage buckets add-iam-policy-binding "gs://${SECOURS_BASE}" --member="serviceAccount:${COMPTE_SERVEUR}" \
  --role=roles/storage.objectCreator \
  --condition="expression=resource.name.startsWith('projects/_/buckets/${SECOURS_BASE}/objects/comptes/'),title=copie-des-comptes" >/dev/null

if [[ "${VERROUILLER:-}" == "oui" ]]; then
  echo "Verrouillage DÉFINITIF de la rétention de 30 jours…"
  for B in "${SECOURS_BASE}" "${SECOURS_FICHIERS}"; do
    g storage buckets update "gs://${B}" --lock-retention-period
  done
fi

echo
echo "Terminé. Vérifier :"
echo "  gcloud firestore backups list --project=${PROJET} --format='table(name,snapshotTime,state)'"
echo "  gcloud scheduler jobs run ${TACHE_BASE} --location=${REGION_PLANIF} --project=${PROJET}   (export d'essai)"
echo "  gcloud storage ls gs://${SECOURS_BASE} gs://${SECOURS_FICHIERS} --project=${PROJET}"
echo "Clé du compte copie-bureau (à faire sur l ordinateur du bureau, jamais dans le dépôt) :"
echo "  gcloud iam service-accounts keys create <dossier-protégé>/copie-bureau.json --iam-account=${COMPTE_BUREAU} --project=${PROJET}"
echo "Puis faire un essai de restauration : scripts/essai-restauration.sh ${PROJET}"

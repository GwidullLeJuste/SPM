# Sauvegardes

Toutes les sauvegardes restent **en ligne, dans le projet Firebase de SPM** (serveurs
Google en Europe, mêmes accès que la base). Rien n'est copié sur un ordinateur ou un
téléphone.

| Quoi | Comment | Durée |
|---|---|---|
| Base de données (bons, attestations, devis, factures, annuaire, agenda, paramètres) | Sauvegarde complète automatique chaque nuit | 30 jours |
| Base de données, à la minute près | Restauration à un instant précis | 7 jours |
| Fichiers (photos, PDF, tickets, cachet) | Un fichier effacé ou remplacé reste récupérable | 30 jours |

En plus, chaque attestation et devis garde l'historique de ses versions (jamais
effacé), et les PDF sont copiés dans le Google Drive de l'entreprise.

## Mise en place (une seule fois)

```bash
gcloud auth login
scripts/sauvegardes.sh <id-du-projet-firebase>
```

## Récupérer des données

Lister les sauvegardes :

```bash
gcloud firestore backups list --project=<projet>
```

Restaurer une sauvegarde **dans une base séparée** (la base en service n'est pas
touchée), puis recopier seulement ce qui manque :

```bash
gcloud firestore databases restore --project=<projet> \
  --source-backup=<nom-de-la-sauvegarde> --destination-database=restauration-aaaammjj
```

Récupérer un fichier effacé :

```bash
gcloud storage ls --soft-deleted gs://<projet>.firebasestorage.app/reports/
gcloud storage restore gs://<projet>.firebasestorage.app/<chemin>#<génération>
```

# Sauvegardes

Les données de SPM (bons, attestations, devis, factures, annuaire, agenda, photos, PDF) sont
gardées en **3 copies à 2 endroits** : chez Google (Belgique, plus une copie de secours aux
Pays-Bas) et **au bureau**, hors de Google. Rien n'est gardé sur les téléphones.

| Quoi | Où | Quand | Gardé |
|---|---|---|---|
| Base de données | Google, Belgique | Chaque nuit | 30 jours |
| Base de données | Google, Belgique | Chaque dimanche | 14 semaines |
| Base de données, à la minute près | Google, Belgique | En continu | 7 jours |
| Fichiers effacés ou remplacés | Google, Belgique (corbeille) | En continu | 30 jours |
| Copie de secours de la base | Google, **Pays-Bas** | Chaque nuit, 2 h | 6 mois, **ineffaçable 30 jours** |
| Copie de secours des fichiers | Google, **Pays-Bas** | Chaque nuit | Toujours, **ineffaçable 30 jours** |
| Copie chiffrée de tout | **Ordinateur du bureau + disque externe** | Chaque nuit, 2 h 30 | Fichiers : toujours ; base : 30 nuits |

En plus, chaque attestation et devis garde l'historique de ses versions (jamais effacé), et
les PDF sont copiés dans le Google Drive de l'entreprise.

**Protection**

- Chiffrement : chez Google, tout est chiffré sur disque et pendant les transferts. Au bureau,
  la copie est chiffrée en AES-256 avec un mot de passe de sauvegarde (noté sur papier, au coffre).
- Fichier abîmé : chaque copie du bureau porte un sceau, un fichier abîmé est repéré
  (`node restaurer.mjs <disque> --verifier`) ; on reprend alors la même copie sur l'autre disque
  ou chez Google.
- Effacement par erreur ou malveillance : les copies de secours ne peuvent pas être effacées
  avant 30 jours (rétention, verrouillable pour de bon : `VERROUILLER=oui`).
- Accès : seuls les propriétaires du projet Google (2 comptes, validation en deux étapes)
  voient les sauvegardes. L'ordinateur du bureau a un accès en lecture seule.
- L'écran **Sauvegardes** de l'appli (patron, roue dentée → « Sauvegardes des données ») montre
  chaque copie en vert / orange / rouge.

**Coût** : quelques centimes à 2 € par mois chez Google la première année, plus un disque dur
externe (environ 60 à 80 €, une fois).

## Mise en place (une seule fois)

```bash
gcloud auth login
scripts/sauvegardes.sh <id-du-projet-firebase>
# Optionnel, définitif : plus personne ne peut effacer une copie de secours avant 30 jours
VERROUILLER=oui scripts/sauvegardes.sh <id-du-projet-firebase>
```

Puis, sur l'ordinateur du bureau : `sauvegarde-locale/README.md`.

## Essai de restauration (chaque mois)

```bash
scripts/essai-restauration.sh <id-du-projet-firebase>
```

Restaure la dernière sauvegarde dans une base séparée, laisse vérifier, l'efface, puis note la
date (affichée dans l'écran Sauvegardes : orange après 35 jours sans essai).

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

Revenir à une minute précise des 7 derniers jours (dans une base séparée) :

```bash
gcloud firestore databases clone --project=<projet> --source-database='(default)' \
  --snapshot-time=2027-01-15T09:30:00Z --destination-database=restauration-aaaammjj
```

Depuis la copie de secours (Pays-Bas), si les sauvegardes de Belgique manquent :

```bash
gcloud firestore import gs://<projet>-secours-base/<dossier-de-l-export> \
  --project=<projet> --database=restauration-aaaammjj
```

Récupérer un fichier effacé :

```bash
gcloud storage ls --soft-deleted gs://<projet>.firebasestorage.app/reports/
gcloud storage restore gs://<projet>.firebasestorage.app/<chemin>#<génération>
# ou depuis la copie de secours
gcloud storage cp gs://<projet>-secours-fichiers/<chemin> gs://<projet>.firebasestorage.app/<chemin>
```

Sans Google du tout : `sauvegarde-locale/restaurer.mjs` déchiffre la copie du bureau dans un
dossier lisible (PDF et photos directement, export de la base à réimporter).

# Copie de nuit sur l'ordinateur du bureau

Chaque nuit, ce petit programme copie **toutes les données SPM** (photos, PDF, tickets, cachet,
le dernier export complet de la base, et les copies des comptes de connexion `comptes/…`
déposées par la fonction `exportComptes`) sur l'ordinateur du bureau **et** sur un disque dur
externe. C'est la copie **hors de Google** : si le compte Google ou Internet ne marche plus,
les données restent au bureau.

- **Chiffré** (AES-256) : sans le mot de passe de sauvegarde, les fichiers sont illisibles,
  même les noms. Un disque externe perdu ou volé ne montre rien.
- **Rien n'est jamais effacé** : un fichier supprimé ou modifié en ligne garde ses versions dans
  la copie (20 au plus ; au-delà, le compte rendu le signale). La base : les 30 derniers exports.
- **Disques protégés** : les envois temporaires (`uploads/`) ne sont pas copiés ; 20 Go au plus par
  nuit (la suite la nuit d'après) ; la copie s'arrête s'il reste moins de 5 Go libres (signalé).
- **Fichier abîmé repéré** : chaque fichier porte un sceau ; `--verifier` relit tout.
- **Rien sur les téléphones.**
- L'écran « Sauvegardes » de l'appli affiche le résultat de la dernière copie.

> Plus tard, ce programme sera intégré à l'appli d'ordinateur installable (Windows et Mac).

## Mise en place (une fois, sur l'ordinateur du bureau)

Prérequis : `scripts/sauvegardes.sh <projet>` déjà lancé (il crée le compte `copie-bureau`).

1. Installer Node.js 22, puis dans ce dossier : `npm ci`.
2. Créer un dossier **privé** (ex. `C:\SPM\prive`), hors de tout dossier synchronisé.
3. Y mettre la clé du compte `copie-bureau` (lecture seule) :
   `gcloud iam service-accounts keys create C:\SPM\prive\copie-bureau.json --iam-account=copie-bureau@<projet>.iam.gserviceaccount.com`
4. Y écrire le **mot de passe de sauvegarde** (16 caractères ou plus) dans
   `mot-de-passe-sauvegarde.txt`, et le noter **sur papier, au coffre** : sans lui, la copie
   ne peut pas être relue.
5. Copier `config.exemple.json` en `config.json` et l'adapter (projet, dossiers, lettre du
   disque externe).
6. Premier essai : `node sauvegarder.mjs` (la première fois, tout est téléchargé : long).
7. Activer le chiffrement du disque de l'ordinateur (BitLocker sur Windows, FileVault sur Mac).

## Lancer chaque nuit

**Windows** (2 h du matin ; si l'ordinateur était éteint, au prochain démarrage) — dans un
terminal administrateur :

```bat
schtasks /Create /TN "SPM sauvegarde" /SC DAILY /ST 02:30 /RL HIGHEST ^
  /TR "\"C:\Program Files\nodejs\node.exe\" C:\SPM\sauvegarde-locale\sauvegarder.mjs C:\SPM\sauvegarde-locale\config.json"
```

Puis dans le Planificateur de tâches : tâche « SPM sauvegarde » → Paramètres → cocher
« Exécuter la tâche dès que possible si un démarrage planifié est manqué ».

**Mac** : créer `~/Library/LaunchAgents/fr.spm.sauvegarde.plist` (lancé à 2 h 30, ou au
réveil si le Mac dormait), puis `launchctl load ~/Library/LaunchAgents/fr.spm.sauvegarde.plist` :

```xml
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict>
  <key>Label</key><string>fr.spm.sauvegarde</string>
  <key>ProgramArguments</key><array>
    <string>/usr/local/bin/node</string>
    <string>/Users/Shared/SPM/sauvegarde-locale/sauvegarder.mjs</string>
    <string>/Users/Shared/SPM/sauvegarde-locale/config.json</string>
  </array>
  <key>StartCalendarInterval</key><dict><key>Hour</key><integer>2</integer><key>Minute</key><integer>30</integer></dict>
</dict></plist>
```

Le disque externe doit rester branché. S'il ne l'est pas, la copie se fait quand même sur
l'ordinateur et l'appli affiche « partiel ».

## Récupérer des données

```bash
# Tout relire et repérer un fichier abîmé (rien n'est écrit)
node restaurer.mjs E:\ --verifier
# Déchiffrer dans un dossier lisible (dernière version, ou celle d'avant une date)
node restaurer.mjs E:\ C:\SPM\restauration
node restaurer.mjs E:\ C:\SPM\restauration --date 2027-03-14
```

- `fichiers/` : les photos et PDF, à leur chemin d'origine, directement lisibles.
- `fichiers/comptes/` : les comptes de connexion, à remettre avec `firebase auth:import`
  (voir `docs/SAUVEGARDES.md` ; paramètres de hachage au coffre).
- `base/<export>/` : l'export de la base. Pour le remettre en ligne (dans une base séparée
  d'abord) : le déposer dans un bucket puis
  `gcloud firestore import gs://<bucket>/<export> --database=<base-de-restauration>`.

## Tests

```bash
npm test
```

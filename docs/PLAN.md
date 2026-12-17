# SPM — Application Bons de travaux (iOS / Android)

## Architecture

| Couche | Choix |
|---|---|
| App mobile | Expo (React Native, TypeScript, Expo Router) — un seul code pour iOS et Android, build via EAS |
| Authentification | Firebase Auth (email + mot de passe), rôle en custom claim : `admin`, `ouvrier`, `secretaire` |
| Données | Cloud Firestore (temps réel, hors-ligne) |
| Fichiers | Firebase Storage, puis copie automatique dans Google Drive |
| Backend | Cloud Functions for Firebase v2 (Node 22, région europe-west1) |
| Extraction PDF/photo | Sur le téléphone, sans IA ni coût : PDF → images de pages, OCR ML Kit (hors-ligne), puis lecteur à règles par bailleur (Erilia, Batigère, CDC Habitat…) ; l'ouvrier vérifie et corrige le formulaire pré-rempli |
| Google Drive | Drive partagé "SPM Interventions" via compte de service, + Google Sheet "Suivi SPM" |
| Agenda téléphone | `expo-calendar` : chaque ouvrier synchronise SES rendez-vous dans un calendrier "SPM" de son téléphone |
| Invitations | Cloud Function `inviteUser` : crée le compte, envoie par e-mail un lien sécurisé pour choisir son mot de passe |
| PDF attestation/devis | `expo-print` (HTML → PDF) sur le téléphone, envoyé dans Storage puis Drive |

Contrat de données : `app/src/types/models.ts` (copie : `functions/src/partage/models.ts, générée par functions/scripts/partage.js`).

## Formats

- **Téléphone et tablette : portrait uniquement** (orientation verrouillée).
- **Ordinateur : version web** (même code, Expo web), hébergée sur Firebase Hosting (`https://<projet>.web.app`), utilisée surtout par les secrétaires : barre latérale à gauche, contenu centré, souris et clavier.
- Fonctions propres au téléphone (agenda du téléphone, appareil photo, lecture OCR sur l'appareil) : sur ordinateur, import de fichiers et saisie manuelle ; lecture des PDF qui contiennent du texte possible dans le navigateur.

## Pages

- **Connexion**
- **Accueil** : bons en retard, regroupés par ville (secteur d'intervention), puis bons du jour / à planifier ; bouton « Nouveau bon » (import PDF / photo / appareil photo)
- **Calendrier** : RDV par jour/semaine, filtre par ouvrier ; bouton « Ajouter à mon agenda »
- **Attestations & Devis** : liste, création pré-remplie depuis un bon ou depuis un PDF/photo, génération PDF
- **Annuaire** : recherche unique (bon de travaux, locataire, résidence, gestionnaire, devis, code d'accès, téléphone) ; fiches avec Waze, Appeler/SMS, codes à copier, documents (BT et devis, jamais d'attestation). Alimenté automatiquement à chaque nouveau bon et devis finalisé ; import de l'« Annuaire SPM » existant
- **Notes de frais** : photo du ticket de caisse (montant, date, fournisseur pré-remplis sans IA), choix « Carte de la société » ou « Avancé par l'ouvrier – à rembourser », lien optionnel vers un bon ; la compta voit tout, valide et marque « remboursé » ; classement Drive par mois + onglet « Frais » du tableau Suivi SPM
- **Admin** (admin seulement) : utilisateurs, invitations, rôles
- Fiches : détail d'un bon, création d'un bon, détail / édition d'un document

## Découpage en tâches (agents)

Vague 1 (en parallèle, fichiers disjoints)
- T1 Config Firebase : `firebase.json`, `firestore.rules`, `storage.rules`, `firestore.indexes.json`
- T2 Fonction Drive : `functions/src/drive/**` (dossiers, copie des fichiers, Google Sheet de suivi)
- T3 Lecteur de bons sans IA : `app/src/lib/bonParser/**` + `app/src/services/ocr.ts` (remplace l'extraction par IA)
- T4 Fonction utilisateurs + e-mail d'invitation : `functions/src/users/**`
- T5 App : auth + navigation (`src/services/auth.ts`, `src/app/_layout.tsx`, `src/app/(tabs)/_layout.tsx`, `src/app/login.tsx`)
- T6 App : couche de données (`src/services/workOrders.ts`, `reports.ts`, `users.ts`, `extraction.ts`, `uploads.ts`) + logique pure (`src/lib/dates.ts`, `src/lib/overdue.ts`) avec tests

Vague 2 (après la vague 1)
- T7 Écran Accueil
- T8 Création / détail d'un bon (import + pré-remplissage)
- T9 Calendrier + synchronisation agenda du téléphone
- T10 Attestations & Devis + génération PDF
- T11 Écran Admin
- T13 Écran Annuaire + fiche contact
- T14 Fonction annuaire (alimentation automatique) + script d'import de l'Annuaire SPM existant
- T16 Lecteur de tickets de caisse sans IA (`app/src/lib/receiptParser/**`)
- T17 Écrans Notes de frais (envoi + suivi compta)
- T18 Fonction Drive : notes de frais (dossier par mois + onglet Frais)
- T12 Documentation (installation, guide secrétaires, guide ouvriers)

Vague 3 : revue de code et intégration (chef de projet).

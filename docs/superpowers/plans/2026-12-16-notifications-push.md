# Notifications push pour toute l'application : plan de réalisation

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Chaque personne est prévenue sur son téléphone de tout ce qui la concerne, peut couper des thèmes et retrouve ses notifications dans l'appli.

**Architecture:** Tout part du serveur (`functions/src/notifications/`). Chaque cas est une fonction pure testée dans `messages.ts`, déclenchée par un `onDocumentWritten` ou un `onSchedule`. `envoyer()` écrit l'historique `users/{uid}/notifications`, lit `users/{uid}.notifications` (préférences) et envoie par le service d'Expo. L'appli lit l'historique et les préférences (Firebase ou démo).

**Tech Stack:** Firebase Functions v2 (Node 22, TS, jest), Firestore rules (tests `tests/rules`, émulateur), Expo SDK (voir `app/package.json`), expo-notifications.

**Spec:** `docs/superpowers/specs/2026-12-16-notifications-push-design.md`

## Global Constraints

- Types communs déjà posés (tâche 0, faite) : `ThemeNotification`, `THEMES_NOTIFICATION`, `PreferencesNotifications { coupes, silence }`, `NotificationRecue { id, theme, titre, corps, url, creeLe, lu }`, `AppUser.notifications?`, `Evenement.updatedBy?`, dans `app/src/types/models.ts` ET `functions/src/shared/models.ts`.
- Historique : `users/{uid}/notifications/{id}`, champs écrits par le serveur : `theme, titre, corps, url, creeLe (number), lu (false), supprimeLe (Timestamp = creeLe + 30 j)`.
- Silence : de 20 h à 7 h, et samedi et dimanche, heure `Europe/Paris`.
- Jamais de nom ni de téléphone de locataire dans le texte ; jamais prévenir celui qui fait la modification (`updatedBy`).
- Textes en français, même ton que `messages.ts`. Code et commentaires en français comme l'existant.
- Région `europe-west1` (déjà globale). Ne rien changer à l'Excel du comptable.
- Avant de finir : `npx tsc --noEmit` et `npx expo lint` dans `app/` ; `npx tsc --noEmit` et `npx jest` dans `functions/`.

## Review Focus

1. Personne sans préférences (`notifications` absent) : elle reçoit tout, aucune erreur.
2. Événement d'agenda avec `assignedTo` vide (toute l'équipe) : toute l'équipe active est prévenue, sauf l'auteur de la modification.
3. Écriture du serveur sans `updatedBy` (connecteur, montre) : la notification part quand même vers les bonnes personnes.
4. Silence à 19 h 59, 20 h 00, 6 h 59 et 7 h 00, en heure d'été et d'hiver, plus samedi et dimanche : la frontière est juste.
5. Un téléphone désinscrit (DeviceNotRegistered) ne bloque ni l'historique ni les autres envois.

---

### Task 1: Envoi avec historique, préférences et silence (functions)

**Files:**
- Create: `functions/src/notifications/envoi.ts` (fonctions pures)
- Create: `functions/src/notifications/envoi.test.ts`
- Modify: `functions/src/notifications/messages.ts` (`Notif` reçoit `theme: ThemeNotification` ; chaque constructeur existant le renseigne : bon→`rdv`, facture/relance→`factures`, commande→`commandes`, rappel→`rappels`)
- Modify: `functions/src/notifications/index.ts` (`envoyer`)

**Interfaces:**
- Produces: `enSilence(ms: number): boolean` ; `doitPousser(prefs: PreferencesNotifications | undefined, theme: ThemeNotification, ms: number): boolean` ; `envoyer(notifs: Notif[]): Promise<number>` inchangé en signature (renvoie le nombre de messages poussés).

- [ ] Tests `envoi.test.ts` : `enSilence` vrai à 20:00 et 06:59 Paris, faux à 19:59 et 07:00 (une date en janvier, une en juillet), vrai samedi 12:00 et dimanche 12:00 ; `doitPousser(undefined,"rdv",lundi10h)` vrai ; thème dans `coupes` → faux ; `silence:true` un lundi à 21 h → faux, à 10 h → vrai.
- [ ] Les lancer : échec attendu. Écrire `envoi.ts` (Intl, fuseau `Europe/Paris`). Tests au vert.
- [ ] `envoyer` : pour chaque uid actif, une écriture d'historique (lot `batch`), puis messages Expo seulement si `doitPousser`. Champ `badge` = nombre de non lues (requête `count()` sur `lu == false`, après l'écriture). Garder la suppression des jetons `DeviceNotRegistered`.
- [ ] Mettre à jour `messages.test.ts` pour le champ `theme`. `npx tsc --noEmit && npx jest` au vert. Commit.

### Task 2: Nouveaux cas (functions)

**Files:**
- Modify: `functions/src/notifications/messages.ts`, `messages.test.ts`, `index.ts`
- Modify: `functions/src/index.ts` (exports)

**Interfaces:**
- Consumes: `Notif` avec `theme`, `envoyer` (Task 1).
- Produces (fonctions pures) :
  - `notifsHeures(id: string, avant: SemaineNotif | null, apres: SemaineNotif | null, bureau: string[]): Notif[]` (thème `heures`, url `/heures`)
  - `notifsEvenement(id: string, avant: EvtNotif | null, apres: EvtNotif | null, equipe: string[], now: number): Notif[]` (thème `agenda`, url `/calendrier?evenement=<id>` ; `assignedTo` vide = `equipe`)
  - `notifsAbsence(avant: AbsenceNotif | null, apres: AbsenceNotif | null, noms: Record<string,string>): Notif[]` (thème `agenda`, url `/calendrier`)
  - `notifsBonSuivi(id: string, avant: Bon | null, apres: Bon | null, bureau: string[]): Notif[]` (thème `documents` pour l'urgence créée → bureau ; thème `rdv` pour « bon confié » sans rendez-vous → nouveaux `assignedTo`)
  - `notifsDocument(id: string, avant: DocNotif | null, apres: DocNotif | null, bureau: string[]): Notif[]` (thème `documents`, url `/document/<id>` : `finalise` → bureau sauf auteur, titre « Attestation à envoyer » / « Devis à envoyer », « · travaux à reprendre » si `etatIntervention === "a_reprendre"` ; `envoye` → auteur ; `suiteDevis` `accepte`/`refuse` → auteur)
  - `texteSauvegardes(pire: "orange" | "rouge", patron: boolean): { titre: string; corps: string }`
- Triggers : `notifierHeures` (`heures/{id}`), `notifierEvenement` (`evenements/{id}`), `notifierAbsence` (`absences/{id}`), `notifierDocument` (`reports/{id}`) ; `notifierBon` appelle aussi `notifsBonSuivi`. Planifiés : `rappelHeures` (`0 17 * * 5`, Paris, thème `rappels`, url `/heures`), `alerteSauvegardes` (`0 8 * * *`, Paris : rouge chaque jour, orange seulement le lundi ; patron url `/sauvegardes`, secrétaires url `/`). Réutiliser `evaluerSauvegardes` + `lireEtatBrut` (exporter ce dernier depuis `sauvegardes/index.ts` s'il ne l'est pas).
- Destinataires « bureau » pour les heures : patron + secrétaires seulement (pas `droitsSecretaire`). `rappelDuSoir` et `rappelHeures` : `ouvrier` actifs + `admin` avec `technicien: true`.

- [ ] Pour chaque fonction pure : tests d'abord dans `messages.test.ts` (au minimum : signature → bureau ; validation → technicien ; réouverture → technicien ; évènement assignedTo vide → équipe sauf `updatedBy` ; évènement passé → rien ; déplacé → « Événement déplacé » ; absence avec remplaçant → remplaçant ; urgence créée par la secrétaire → bureau sauf elle ; bon confié sans RDV → nouveau technicien seulement ; finalise avec a_reprendre ; envoyé → auteur ; devis accepté → auteur ; `updatedBy` absent → envoi quand même), échec, code, vert.
- [ ] Triggers et planifiés dans `index.ts`, exports dans `functions/src/index.ts`. `npx tsc --noEmit && npx jest` au vert. Commit.

### Task 3: Règles Firestore

**Files:**
- Modify: `firestore.rules`, `tests/rules/firestore.test.mjs`

- [ ] Tests : la personne peut écrire `notifications: {coupes:["agenda"], silence:true}` sur son propre `users/{uid}` ; refusé avec un thème inconnu ou plus de 8 éléments ; refusé sur le compte d'un autre (sauf patron qui garde ses droits actuels) ; `users/{uid}/notifications/{id}` : lecture et suppression par la personne seule, mise à jour limitée à `lu` (bool), création refusée à tous les clients ; `evenements` accepte `updatedBy` égal à l'auteur de la requête.
- [ ] Règles. Lancer `cd tests/rules && npm ci && npx firebase emulators:exec --only firestore "node --test firestore.test.mjs"` (ou la commande de `tests/rules/package.json`) ; si l'émulateur ne peut pas démarrer (pas de Java/réseau), le dire. Commit.

### Task 4: Appli : données (Firebase + démo)

**Files:**
- Modify: `app/src/services/notifications.ts`, `notifications.web.ts`, `demo/notifications.ts`, `demo/store.ts` (+ `demo/seed.ts` : 6 à 8 notifications d'exemple, dont 3 non lues), `services/evenements.ts` + `demo/evenements.ts` (écrire `updatedBy`)
- Create: `app/src/hooks/use-notifications.ts`, `app/src/lib/notifications.ts` (+ `notifications.test.ts`)

**Interfaces:**
- Produces :
  - services : `ecouterNotifications(uid: string, cb: (n: NotificationRecue[]) => void): () => void` (30 derniers jours, plus récentes d'abord) ; `marquerLue(uid: string, id: string): Promise<void>` ; `toutMarquerLu(uid: string, ids: string[]): Promise<void>` ; `enregistrerPreferences(uid: string, p: PreferencesNotifications): Promise<void>` ; existants gardés.
  - hook : `useNotifications(): { liste: NotificationRecue[]; nonLues: number; chargement: boolean }`.
  - lib : `LIBELLES_THEMES: Record<ThemeNotification, { titre: string; detail: string }>` ; `themesPourRole(user: Pick<AppUser,"role"|"droitsSecretaire"|"technicien">): ThemeNotification[]` (technicien : rdv, agenda, documents, factures, commandes, heures, rappels ; secrétaire : rdv, agenda, documents, factures, commandes, heures, sauvegardes ; patron : tous ; `technicien`/`droitsSecretaire` ajoutent les thèmes de l'autre rôle) ; `grouperParJour(liste: NotificationRecue[], now: number): { titre: string; items: NotificationRecue[] }[]` (« Aujourd'hui », « Hier », puis date longue).
  - Badge de l'icône remis à jour (`Notifications.setBadgeCountAsync(nonLues)`) sur iOS/Android.
- [ ] Tests `lib/notifications.test.ts` pour `themesPourRole` et `grouperParJour` d'abord, puis code. `npx tsc --noEmit`, `npx expo lint`, `npx jest src/lib/notifications.test.ts` au vert. Commit.

### Task 5: Écrans : variantes (captures), choix de Ludwig, version finale

- [ ] 2 à 4 variantes de la cloche + liste + réglages, captures téléphone 390 px (démo web, `deviceScaleFactor: 1` pour soi, 2 pour Ludwig) dans `captures/notifications/`.
- [ ] Question à Ludwig, variante recommandée en premier.
- [ ] Version retenue : cloche (mobile à côté de la roue, ordinateur dans la barre latérale), écran `app/src/app/notifications.tsx`, réglages (ligne « Notifications » dans `components/ui/settings-sheet.tsx`). Lint + tsc. Commit.

### Task 6: Documentation Firebase

- [ ] `docs/guide-firebase/guide.html` : nouvelle partie « Notifications » (règle TTL `supprimeLe` sur le groupe `notifications`, nouvelles fonctions, coût négligeable) ; `docs/DEPLOIEMENT.md` ; `CLAUDE.md`. PDF rendu vers `/mnt/project-files/guides/mise-en-place-firebase.pdf` et envoyé à Ludwig. Commit.

### Task 7: Revue de toute la branche, puis push

- [ ] Revue de code (skill code-review) ; corrections ; push sur `claude/wizardly-newton-8f7uzv`.

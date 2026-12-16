# Notifications push pour toute l'application : plan de réalisation

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Chaque personne est prévenue par une notification push sur son téléphone de tout ce qui la concerne (pas d'écran dans l'appli).

**Architecture:** Tout part du serveur (`functions/src/notifications/`). Chaque cas est une fonction pure testée dans `messages.ts`, déclenchée par un `onDocumentWritten` ou un `onSchedule`. `envoyer()` envoie par le service d'Expo (inchangé).

**Tech Stack:** Firebase Functions v2 (Node 22, TS, jest), Firestore rules (tests `tests/rules`, émulateur), Expo SDK (voir `app/package.json`), expo-notifications.

**Spec:** `docs/superpowers/specs/2026-12-16-notifications-push-design.md`

## Global Constraints

- Périmètre (Ludwig, 16/12) : **uniquement les notifications push**. Aucun écran, aucun historique, aucune préférence enregistrée.
- Types communs posés (tâche 0) : `ThemeNotification`, `THEMES_NOTIFICATION`, `Evenement.updatedBy?`, dans `app/src/types/models.ts` ET `functions/src/shared/models.ts`.
- Notifications explicites : locataire, téléphone, adresse, n° de bon, objet — choix de Ludwig 16/12 (remplace l'ancienne règle « jamais de nom ni de téléphone de locataire ») ; jamais prévenir celui qui fait la modification (`updatedBy`).
- Textes en français, même ton que `messages.ts`. Code et commentaires en français comme l'existant.
- Région `europe-west1` (déjà globale). Ne rien changer à l'Excel du comptable.
- Avant de finir : `npx tsc --noEmit` et `npx expo lint` dans `app/` ; `npx tsc --noEmit` et `npx jest` dans `functions/`.

## Review Focus

1. Événement d'agenda avec `assignedTo` vide (toute l'équipe) : toute l'équipe active est prévenue, sauf l'auteur de la modification.
2. Écriture du serveur sans `updatedBy` (connecteur, montre) : la notification part quand même vers les bonnes personnes.
3. Écriture qui ne change rien d'utile (ex. `updatedAt` seul) : aucune notification.
4. Événement ou rendez-vous déjà passé : aucune notification.
5. Fuseau Europe/Paris pour les planifiés (vendredi 17 h, 8 h) et l'heure dans les textes, été comme hiver.

---

### Task 1: Thème sur chaque notification (functions)

**Files:** Modify `functions/src/notifications/messages.ts`, `messages.test.ts`.

- [ ] `Notif` reçoit `theme: ThemeNotification` ; chaque constructeur existant le renseigne (bon→`rdv`, facture/relance→`factures`, commande→`commandes`, rappel→`rappels`). Tests mis à jour. `npx tsc --noEmit && npx jest` au vert. Commit.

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

### Task 3: `updatedBy` sur les événements (règles + appli)

**Files:** Modify `firestore.rules`, `tests/rules/firestore.test.mjs`, `app/src/services/evenements.ts`, `app/src/services/demo/evenements.ts`.

- [ ] Test règles : création et modification d'un événement acceptées avec `updatedBy == request.auth.uid`, refusées avec `updatedBy` d'un autre. Règles. Lancer les tests (commande de `tests/rules/package.json`) ; si l'émulateur ne démarre pas, le dire.
- [ ] L'appli écrit `updatedBy: uid` à chaque création/modification d'événement (Firebase et démo). `npx tsc --noEmit`, `npx expo lint`. Commit.

### Task 4: Documentation Firebase

- [ ] `docs/guide-firebase/guide.html` : partie « Notifications » (liste des fonctions, aucun réglage à faire, coût négligeable) ; `docs/DEPLOIEMENT.md` (fonctions à déployer) ; `CLAUDE.md`. PDF rendu vers `/mnt/project-files/guides/mise-en-place-firebase.pdf` et envoyé à Ludwig. Commit.

### Task 5: Revue de toute la branche, puis push (branche puis `main`, demandé par Ludwig)

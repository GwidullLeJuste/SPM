# Notifications push pour toute l'application — conception (16/12/2026)

## Pourquoi

Ludwig veut que chaque personne de l'équipe soit prévenue sur son téléphone de tout ce qui
la concerne dans l'appli, sans devoir ouvrir chaque écran. Il veut aussi que chacun puisse
couper ce qui ne l'intéresse pas et retrouver une notification ratée.

## Ce qui existe déjà (gardé tel quel)

`functions/src/notifications/` envoie déjà ces notifications via le service d'Expo : rendez-vous des bons (nouveau, déplacé,
retiré), factures (nouvelle, remboursée, refusée), demandes de remboursement, commandes
de matériel, rappel de 18 h. Les jetons des téléphones sont dans `users/{uid}/appareils`.
Toucher une notification ouvre `data.url`.

## Choix de Ludwig (16/12)

- Nouveaux cas : **heures, agenda, bons et documents, sauvegardes** (toutes les options
  recommandées). Sauvegardes : **patron et secrétaires**.
- **Réglages par thème** pour chaque personne, et « silence le soir et le week-end ».
- **Historique dans l'appli** : une cloche avec une pastille, et la liste des 30 derniers jours.
- Le **patron marqué « technicien »** reçoit aussi les rappels des techniciens.

## Approches envisagées

1. **Tout côté serveur, dans le module existant** (retenue) : chaque cas est une fonction
   pure dans `messages.ts` (testée), déclenchée par un `onDocumentWritten` ou un `onSchedule`.
   `envoyer()` écrit l'historique, lit les préférences et envoie. Cela marche aussi pour les
   écritures du connecteur Claude et de la montre, et une seule logique sert à tout le monde.
2. Notifications envoyées depuis le téléphone qui fait la modification : envoi plus rapide,
   mais rien ne part pour les écritures du serveur (connecteur, montre), une personne
   hors ligne retarde l'envoi, et les règles d'accès deviennent compliquées. Écartée.
3. Firebase Cloud Messaging en direct à la place du service d'Expo : il faudrait reprendre
   l'enregistrement des téléphones. Ça n'apporte rien ici. Écartée.

## Thèmes (clé → libellé)

| clé | libellé | contenu |
|---|---|---|
| `rdv` | Rendez-vous | rendez-vous des bons (existant), bon confié sans rendez-vous |
| `agenda` | Agenda et absences | réunions, retours SAV, retraits ; absences avec remplaçant |
| `documents` | Bons et documents | bon urgent, attestation/devis validé, envoyé, suite du devis, travaux à reprendre |
| `factures` | Factures et remboursements | existant |
| `commandes` | Commandes de matériel | existant |
| `heures` | Heures | semaine signée, validée, rouverte |
| `rappels` | Rappels | 18 h (existant) ; vendredi 17 h « semaine pas signée » |
| `sauvegardes` | Sauvegardes | défaut de sauvegarde (patron et secrétaires) |

## Données

- `users/{uid}.notifications` (facultatif) : `{ coupes: Theme[]; silence: boolean }`.
  La personne le modifie elle-même (ajouté à la liste des champs qu'elle peut changer dans
  `firestore.rules`). Par défaut, rien n'est coupé et le silence est désactivé.
- `users/{uid}/notifications/{id}` (historique) : `{ theme, titre, corps, url, creeLe: number,
  lu: boolean, supprimeLe: Timestamp }`. Seul le serveur crée ; la personne lit, passe `lu`
  à vrai et peut supprimer. Effacement automatique après 30 jours par la règle TTL Firestore
  sur `supprimeLe` (groupe de collections `notifications`), un réglage Firebase à faire :
  guide et `DEPLOIEMENT.md`.
- Evenement reçoit `updatedBy` (uid de la dernière personne qui l'a modifié), comme les bons,
  pour ne pas prévenir celui qui fait la modification.

## Envoi (`envoyer`)

Pour chaque destinataire actif : écrire l'historique (toujours, même si le thème est coupé),
puis envoyer au téléphone sauf si le thème est coupé, ou si le silence est activé et qu'on est
entre 20 h et 7 h, ou le samedi ou le dimanche (heure de Paris). Le compteur de l'icône de
l'appli (`badge`) donne le nombre de notifications non lues. Comme aujourd'hui, ni nom ni
téléphone de locataire dans le texte.

## Nouveaux cas

- **Heures** (`heures/{uid}_{lundi}`) : `brouillon→signee` → bureau (patron + secrétaires ;
  pas les techniciens qui ont les droits de secrétaire, ils ne voient pas les heures) ;
  `→validee` → le technicien ; retour à `brouillon` depuis `signee`/`validee` → le technicien.
  Vendredi 17 h (`rappels`) : techniciens actifs (et patron-technicien) dont la semaine en
  cours n'est pas signée.
- **Agenda** (`evenements`) : ajouté, déplacé, retiré, personnes ajoutées ou retirées ; même
  logique que les bons. `assignedTo` vide = toute l'équipe active. Jamais celui qui modifie.
  **Absences** : nouvelle absence avec un remplaçant → le remplaçant ; absence saisie par le
  bureau pour quelqu'un → cette personne.
- **Bons et documents** : bon urgent créé → bureau (sauf l'auteur) ; bon confié à quelqu'un
  sans rendez-vous → les nouveaux techniciens ; attestation ou devis validé (`finalise`) →
  bureau (sauf l'auteur), avec « travaux à reprendre » dans le titre si
  `etatIntervention = a_reprendre` ; document marqué envoyé au bailleur → son auteur ; suite du
  devis `accepte` / `refuse` → son auteur.
- **Sauvegardes** : chaque matin à 8 h, `evaluerSauvegardes` ; si une ligne est rouge → patron
  et secrétaires, chaque jour tant que ça dure ; si le pire est orange → seulement le lundi.
  Le patron ouvre l'écran Sauvegardes ; la secrétaire, qui n'a pas cet écran, lit « prévenez
  le patron ».
- **Patron-technicien** : `rappelDuSoir` et le rappel du vendredi prennent aussi les comptes
  `admin` avec `technicien: true`.

## Écrans (visuels : variantes avec captures, Ludwig choisit)

- Cloche à côté de la roue dentée (mobile) et dans la barre latérale (ordinateur), avec une
  pastille donnant le nombre de non lues.
- Écran `/notifications` : liste des 30 derniers jours, regroupée par jour, non lues en
  évidence ; toucher une ligne la marque lue et ouvre l'écran ; « Tout marquer comme lu ».
- Réglages : écran ou section « Notifications » ouvert depuis Paramètres (la feuille
  de chaque personne) et depuis la liste, avec un interrupteur par thème (seuls les thèmes de
  son rôle) et « Silence le soir et le week-end ».
- Mode démo : historique d'exemple en mémoire, réglages enregistrés localement.

## Hors sujet

Notifications sur ordinateur (navigateur), sons personnalisés, canaux Android par thème,
notification locale pour les modifications refusées hors ligne.

## Laissé au constructeur

Le texte exact des messages (même ton que l'existant), la découpe des fichiers, les tests.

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
- **Seulement les notifications push sur le téléphone** (16/12, après avoir vu les maquettes) :
  pas de cloche, pas de liste, pas d'écran de réglages dans l'appli. Les réglages par thème et
  l'historique, d'abord acceptés, sont abandonnés, et leurs maquettes supprimées.
- Le **patron marqué « technicien »** reçoit aussi les rappels des techniciens.

## Approches envisagées

1. **Tout côté serveur, dans le module existant** (retenue) : chaque cas est une fonction
   pure dans `messages.ts` (testée), déclenchée par un `onDocumentWritten` ou un `onSchedule`.
   `envoyer()` envoie. Cela marche aussi pour les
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

- Chaque notification porte un thème (tableau ci-dessus), qui sert au regroupement dans le
  code et à de futurs réglages ; rien n'est enregistré.
- Evenement reçoit `updatedBy` (uid de la dernière personne qui l'a modifié), comme les bons,
  pour ne pas prévenir celui qui fait la modification.
- Celui qui modifie (`acteurDe`) : le compte de l'appli donné par les déclencheurs
  `onDocumentWrittenWithAuthContext` (`authType = app_user`) ; sinon `updatedBy` s'il change dans
  cette écriture, ou l'auteur d'un nouveau document. Il est passé aux fonctions de message
  (bons, agenda, absences, heures, documents), suppressions comprises.

## Envoi (`envoyer`)

Aux personnes actives, par le service d'Expo. Notifications explicites : locataire, téléphone,
adresse, n° de bon, objet — choix de Ludwig 16/12 (l'ancienne règle « ni nom ni téléphone de
locataire » est retirée). Titre = l'action et la date (« Nouveau rendez-vous · jeu. 17 déc. à
09:00 ») ; texte = la fiche du bon (`ficheBon`) : « BT … · bailleur (· URGENT) », locataire ·
téléphone, « Sur place : … », adresse complète — résidence, CP ville, objet entier. Documents,
retours SAV (`sav` ou `workOrderId`) et commandes liés à un bon relisent ce bon ; autre
événement : titre, lieu et première ligne des notes.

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
  sans rendez-vous (bon `a_planifier`, `en_cours` ou `devis_a_faire`) → les nouveaux
  techniciens ; rien pour un bon créé avec une date de plus de 7 jours (bon repris de l'Excel) ; attestation ou devis validé (`finalise`) →
  bureau (sauf l'auteur), avec « travaux à reprendre » dans le titre si
  `etatIntervention = a_reprendre` ; document marqué envoyé au bailleur → son auteur ; suite du
  devis `accepte` / `refuse` → son auteur.
- **Sauvegardes** : chaque matin à 8 h, `evaluerSauvegardes` ; si une ligne est rouge → patron
  et secrétaires, chaque jour tant que ça dure ; si une ligne est grise (impossible à lire) →
  « illisible », chaque jour ; si le pire est orange → seulement le lundi (`niveauSauvegardes`).
  Le patron ouvre l'écran Sauvegardes ; la secrétaire, qui n'a pas cet écran, lit « prévenez
  le patron ».
- **Patron-technicien** : `rappelDuSoir` et le rappel du vendredi prennent aussi les comptes
  `admin` avec `technicien: true`.

## Hors sujet

Écrans dans l'appli (cloche, liste, réglages, silence), Notifications sur ordinateur (navigateur), sons personnalisés, canaux Android par thème,
notification locale pour les modifications refusées hors ligne.

## Laissé au constructeur

Le texte exact des messages (même ton que l'existant), la découpe des fichiers, les tests.

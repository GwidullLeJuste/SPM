# Connecteur Claude et ChatGPT (piloter SPM Bons depuis le chat)

Un serveur MCP distant, dans la Cloud Function `connecteur` (europe-west1), derrière Firebase Hosting.
La personne l'ajoute une fois dans Claude ou ChatGPT et se connecte avec **son** compte SPM : l'assistant a exactement
les droits de ce compte, rien de plus.

## Ce que Claude peut faire

| Outil | Effet |
|---|---|
| `qui_suis_je`, `techniciens`, `agenda`, `chercher_bons`, `voir_bon`, `chercher_codes_bpu`, `photos_du_bon` | Lecture seule |
| `programmer_rdv` | Fixer ou déplacer le RDV d'un bon (refus si technicien absent, alerte si conflit) |
| `retirer_rdv` | Le bon repasse « à planifier » |
| `creer_urgence` | Urgence sans bon (`URG-…`), avec ou sans RDV |
| `rediger_attestation` | Brouillon d'attestation (constat, travaux, lignes du BPU du bailleur, prix pris du BPU ; prix montrés au bureau seul). Complète le brouillon déjà ouvert dans l'appli (photos gardées) |
| `modifier_attestation` | Texte, date ou codes BPU d'un **brouillon** |
| `rediger_devis` | Brouillon de devis d'un bon : constat, travaux proposés, lignes du BPU (prix montrés au bureau seul, TVA 10 %), n° donné par le compteur de l'appli. Complète le brouillon déjà ouvert ; un devis de plus seulement avec `nouveau` |
| `modifier_devis` | Texte ou codes BPU d'un **brouillon** de devis |
| `signalements`, `voir_signalement` | **Patron seul** : bugs et demandes de modification envoyés depuis l'appli (texte, appareil, capture) |
| `traiter_signalement` | **Patron seul** : marquer lu / fait / pas retenu, avec une réponse lue par l'auteur (notifié). Utilisé par l'agent quotidien (`docs/agent-quotidien/`) |

Chaque écriture se fait en deux temps : sans `confirmer`, l'outil renvoie un aperçu ; Claude le montre
et ne rappelle avec `confirmer: true` qu'après le « oui » de la personne. Attestation ou devis déjà là : la `version` de l'aperçu est obligatoire (un brouillon
ouvert par un collègue entre-temps n'est jamais réécrit sans avoir été montré).

**Restent dans l'appli** : signatures, validation et envoi au bailleur, ajout de photos,
factures, devis sans bon (depuis l'annuaire), ligne de devis hors BPU, postes d'un devis, documents déjà validés, ce que le compte n'a pas le droit de faire.
Les photos envoyées dans le chat ne vont pas dans l'appli (un connecteur ajouté par adresse ne reçoit
pas de fichiers) : Claude les lit pour rédiger, mais il faut les ajouter dans l'appli.

## Sécurité

- OAuth 2.1 + PKCE S256, enregistrement dynamique du client. Adresses de retour : `https://claude.ai/api/mcp/auth_callback`,
  `https://claude.com/api/mcp/auth_callback`, ChatGPT (`https://chatgpt.com/connector_platform_oauth_redirect` et
  `https://chatgpt.com/connector/oauth/<id>`), et `http://localhost:*` (Claude Code) seulement.
- Mot de passe vérifié par Firebase Auth. 5 essais par e-mail et par quart d'heure.
- Jeton d'accès 1 h, jeton de rafraîchissement 30 jours, tournant ; réutilisé = connexion coupée.
- Seuls des hachages SHA-256 sont gardés (collections `connecteurClients`, `connecteurCodes`,
  `connecteurJetons`, `connecteurEssais`, fermées dans `firestore.rules`).
- Compte désactivé, rôle retiré ou mot de passe changé (`tokensValidAfterTime`) = accès coupé.
- Fonction appelable `connecteurCouper` : efface les accès Claude de son propre compte.
- Droits vérifiés dans `functions/src/connecteur/outils.ts`, calqués sur `firestore.rules`
  (l'Admin SDK passe outre les règles : toute nouvelle écriture doit y être vérifiée).

## Mise en place (une fois, quand Firebase est créé)

1. Paramètres de la fonction (`functions/.env.<projet>` ou invite au déploiement) :
   - `SPM_WEB_API_KEY` = `apiKey` de la config web Firebase (la même que `EXPO_PUBLIC_FIREBASE_API_KEY`) ;
   - `CONNECTEUR_URL` = `https://<projet>.web.app` (adresse Hosting) ;
   - `CONNECTEUR_PAGE` = `A` ou `B` (modèle de la page de connexion, `B` par défaut).
2. Déployer : `firebase deploy --only functions:connecteur,functions:connecteurCouper,firestore:rules,hosting`.
   Les « rewrites » de `firebase.json` envoient `/mcp`, `/oauth/**` et `/.well-known/oauth-*` à la fonction.
3. Firestore > TTL : ajouter une règle de suppression sur le champ `supprimeLe` pour
   `connecteurClients`, `connecteurCodes`, `connecteurJetons` et `connecteurEssais`
   (ménage automatique ; un client sans jeton depuis 30 jours s'efface).
   L'enregistrement de clients (`/oauth/register`, public) est limité à 10 par heure et par
   adresse IP et 100 par heure en tout ; les essais de mot de passe à 5 par e-mail et par IP
   (30 par e-mail toutes IP confondues) par quart d'heure.
4. Dans Claude (claude.ai, ordinateur) : Paramètres > Connecteurs > Ajouter un connecteur personnalisé,
   adresse `https://<projet>.web.app/mcp`, puis « Se connecter » et taper son e-mail et mot de passe SPM.
   Le connecteur suit ensuite le compte Claude sur téléphone.
5. Dans ChatGPT (chatgpt.com, sur ordinateur) : Plugins (`https://chatgpt.com/plugins`) > « + » > « Add custom MCP server »,
   même adresse, authentification « OAuth », puis se connecter avec son compte SPM. Dans une conversation : `@` puis SPM Bons.
   D'après l'aide d'OpenAI lue le 22/12 : ChatGPT **Business, Enterprise ou Edu**, **sur le web seulement** (pas l'appli
   téléphone) ; en Business, un administrateur l'ajoute. Rien n'est écrit pour Free, Go, Plus et Pro : à essayer.
   ChatGPT demande aussi sa propre confirmation avant chaque écriture. Jamais essayé avec le vrai ChatGPT.
6. Essai : « Qu'est-ce que j'ai demain ? », puis « Mets le bon 1234 jeudi 10 h avec Romain »,
   « Fais un devis sur le bon 1234 : remplacement du treuil ».

## Essayer sans vraie base

`cd functions && npx -y tsx scripts/connecteur-demo.ts` lance le connecteur en local avec des données
inventées (comptes `ludwig@spm-demo.fr`, `romain@spm-demo.fr`, `bureau@spm-demo.fr`, mot de passe `demo`).
Pour Claude Code : `claude mcp add --transport http spm-demo http://localhost:8787/mcp`.
La démo web publique (GitHub Pages) n'a pas de serveur : le connecteur n'y est pas branché.

## Coût

Inclus dans l'offre gratuite de Cloud Functions à la taille de SPM (quelques centaines d'appels par jour).

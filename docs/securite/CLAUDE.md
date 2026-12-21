# À FAIRE EN PREMIER : failles de sécurité (projet SPM)

**Règle de Ludwig (21/12) :** au début de **chaque** session, avant toute autre tâche, corriger les
failles qui restent ci-dessous, une à la fois, dans l'ordre. Ensuite seulement, faire ce qui est demandé.
Ce fichier est **tenu à jour** : chaque commit qui corrige une faille la retire d'ici (et met son état
à jour dans `failles.md`). Une nouvelle faille trouvée est ajoutée ici et dans `failles.md` tout de suite.
Copie gardée dans les fichiers du projet Claude (`/mnt/project-files/securite/CLAUDE.md`) : la
recopier après chaque changement quand ce dossier existe.

- Détail de chaque faille (scénario, endroit du code, correction conseillée) : `docs/securite/failles.md`.
- Consignes du projet : `CLAUDE.md` à la racine (réponses en français, mots simples).
- Mise en place d'une session sur un autre compte : début de `failles.md`.

## Skills à utiliser (déjà dans le dépôt, `.claude/skills/`)

1. `failles-en-premier` : rappelle cette règle au début de chaque tâche.
2. `systematic-debugging` : comprendre la faille et vérifier qu'elle est toujours là.
3. `test-driven-development` : écrire d'abord un test qui échoue, puis la correction la plus petite.
4. `verification-before-completion` : lancer les tests avant de dire « fini ».
5. Relecture de sécurité : skill `security-review` s'il existe ; sinon `/claude-security` → « Scan
   changes » ; sinon un sous-agent indépendant (qui n'a pas écrit le code).
6. `ponytail` : la plus petite correction qui règle tout le problème, avec son test.
7. `find-skills` : si aucun de ces skills ne convient et qu'un autre aiderait vraiment, le chercher et le
   **proposer** à Ludwig (jamais l'installer sans son accord ; lire tout son SKILL.md avant).

Méthode complète (tests des règles, des fonctions, de l'appli, commit, envoi sur `main`) :
« Comment travailler » dans `failles.md`.

## Restent à faire (ordre)

1. **N1 + N4 : corrigées, pas encore sur `main`** (commit 81b0575, branche `claude/dazzling-knuth-59huuw`).
   Reste : relancer les tests des règles, relecture de sécurité, état dans `failles.md`, note du `CLAUDE.md`
   (plantages : pas de mot de passe temporaire ; session montre jamais « récente »), puis envoyer sur `main`.
2. **N5** : PDF du serveur : taille totale des photos bornée par document, photos lues une à une,
   chemins en double retirés, un essai raté ne reprend pas une place du quota du jour (`functions/src/pdf/`).
3. **F18** : n° de devis en double dans un même lot : exiger `getAfter(compteur).dernierDevis == id du document`.
4. **F30** : image de signature venue d'un site extérieur : seulement `data:image/…` (règles + `attestationHtml`).
5. **F31** : `assignedTo` sans limite en modification : `listeBornee(…, 20)` (bons et événements) et
   écriture par paquets dans `functions/src/commandes`.
6. **F32** : compte rendu de la sauvegarde locale en clair sur le disque : seulement des nombres et des
   types d'erreur, sans chemin de fichier.
7. **F34** : plantages : clé de regroupement calculée par le serveur + limite par personne et par jour.
8. **F35** : annuaire : `docs`, `bons`, `codes` en ajout seulement pour les techniciens, `storagePath` vérifié.
9. **F36** : Storage : créer un fichier dans `reports/{id}/` ou `sources/{id}/` seulement si on peut modifier
   ce document ou ce bon (`firestore.get`).
10. **Points faibles vus en relecture** (liste dans `failles.md`) : photo remplaçable après validation,
    `suiteDevis` et statut d'un bon non contrôlés à la création, PDF des heures qui plante sur un motif
    inconnu, aperçu sans `sandbox` / sans CSP, `statusLabel("toString")`, `formatRdv` sur NaN, etc.

## À la mise en service seulement

- **F16** (et la fin de **F17**) : adresse IP fiable derrière Firebase Hosting, méthode dans `failles.md`.
- **F4** en partie : pas de quota de volume par personne dans `uploads/` (effacé après 7 jours).

## Ne pas corriger sans Ludwig

Limites choisies par Ludwig : section « Limites connues » de `failles.md`.

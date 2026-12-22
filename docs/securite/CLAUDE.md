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

Toutes les failles du scan et les points faibles sont corrigés (22/12), sauf la section suivante et :

1. **Session de la montre** (faible, `failles.md`, « Points vus en relecture ») : demander le mot de passe pour
   associer l'Apple Watch. Gêne à l'usage : à proposer à Ludwig avant.

## À la mise en service seulement

- **F16** (et la fin de **F17**) : adresse IP fiable derrière Firebase Hosting, méthode dans `failles.md`.
- **F4** en partie : pas de quota de volume par personne dans `uploads/` (effacé après 7 jours).

## Ne pas corriger sans Ludwig

Limites choisies par Ludwig : section « Limites connues » de `failles.md`.

---
name: suivi
description: Tenir à jour SUIVI.md, le fichier qui permet à une autre session de reprendre le travail sans rien redemander. À utiliser en arrivant sur le dépôt, avant de commencer un travail long, après chaque morceau terminé, et quand la personne dit « reprends », « mets à jour le suivi », « j'ai peu de tokens », « où en es-tu », « continue le travail ».
---

# Suivi du travail en cours

La session peut s'arrêter à tout moment, par exemple quand il n'y a plus de tokens. `SUIVI.md`, à la racine du dépôt, doit toujours suffire à une nouvelle session pour continuer.

## En arrivant, ou quand on demande de reprendre
1. Lire `CLAUDE.md` s'il existe (les règles), puis `SUIVI.md` (où on en est).
2. Vérifier avec `git log`, `git status` et `git fetch` que le fichier dit vrai : une autre session a pu avancer.
3. Reprendre à « Étape suivante », sans refaire ce qui est fait ni reposer une question déjà réglée.

S'il n'y a pas de `SUIVI.md`, le créer au premier travail long. Si le dépôt a déjà un fichier qui joue ce rôle, l'utiliser au lieu d'en créer un second.

## Quand l'écrire
- **Avant** de commencer un travail long : la demande et les étapes prévues.
- Après chaque morceau terminé, chaque décision de la personne, chaque résultat de contrôle.
- Tout de suite quand la personne dit qu'il lui reste peu de tokens.

Enregistrer et pousser à chaque fois, sinon le fichier est perdu avec la session. Suivre les règles du dépôt pour la branche. Commit séparé si possible, message court.

## Ce qu'il contient
```markdown
# SUIVI : où en est le travail
Dernière mise à jour : <date, heure, sujet>

## Travail en cours
**Demande** : ce que la personne a demandé, avec ses mots importants.
**Où on en est** : ce qui est fait, ce qui est commencé, sur quelle branche.
**Étape suivante** : une action précise, à faire tout de suite.
**Pour continuer** : fichiers, commandes, sources, liens, pièges déjà rencontrés.
**Décidé** : choix de la personne et choses refusées, à ne pas reproposer.

## En attente
Ce qui dépend de quelqu'un ou d'une machine, et comment le vérifier.

## Reste à faire
Les sujets pas encore commencés.
```

## Retirer ce qui est terminé
- Un travail fini, vérifié et en ligne **sort du fichier** : l'historique Git le garde. Pas de liste « Fait ».
- Avant de le retirer, ranger ce qui sert encore : une règle durable va dans `CLAUDE.md`, un reste va dans « Reste à faire ».
- Fini mais à confirmer par la personne : le garder en une ligne dans « En attente ».
- Le fichier tient en une page ou deux. S'il s'allonge, il contient du terminé ou des détails inutiles.

## Règles
- N'écrire que ce qui est vrai et vérifié : « fait » seulement si c'est fait, sinon « commencé » ou « pas testé ».
- Écrire pour quelqu'un qui n'a pas lu la conversation : noms de fichiers et commandes en entier.
- **Jamais de mot de passe, de clé, ni de donnée personnelle** : le dépôt peut être public.
- Écrire dans la langue de la personne.
- Les règles de `CLAUDE.md` passent avant ce skill, par exemple si elles demandent de garder la liste de ce qui est fait.

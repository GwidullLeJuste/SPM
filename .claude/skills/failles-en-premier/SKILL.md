---
name: failles-en-premier
description: Use at the start of EVERY task in the SPM repository (code, docs, guides, design, questions that lead to changes) - Ludwig's rule is to fix the remaining security flaws listed in docs/securite/CLAUDE.md first, one at a time, before doing anything else.
---

# Failles en premier (règle de Ludwig, 21/12)

1. Lire `docs/securite/CLAUDE.md` (liste à jour des failles qui restent, dans l'ordre).
2. S'il en reste : corriger la première, avec la méthode de `docs/securite/failles.md`
   (« Comment travailler ») et les skills `systematic-debugging`, `test-driven-development`,
   `verification-before-completion`, puis une relecture de sécurité indépendante.
3. Dans le même commit : retirer la faille de `docs/securite/CLAUDE.md`, mettre son état dans
   `failles.md`. Recopier `docs/securite/CLAUDE.md` dans `/mnt/project-files/securite/CLAUDE.md`
   si ce dossier existe.
4. Dire à Ludwig, en mots simples, ce qui a été corrigé et combien il en reste.
5. Ensuite seulement, faire la tâche demandée. Si Ludwig dit explicitement de ne pas corriger
   maintenant (pause, autre urgence), suivre sa demande et lui rappeler le nombre de failles restantes.

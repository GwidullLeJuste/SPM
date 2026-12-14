# Refonte SPM : moins à remplir, plus envie de s'en servir

## Pourquoi
- Romain (technicien) ne veut rien remplir : chaque écran doit lui dire quoi faire **maintenant** avec **un seul gros bouton**, et tout ce qui peut être deviné doit être pré-rempli.
- Les secrétaires (Samantha, Justine, souvent sur ordinateur) doivent voir leur travail à traiter tout de suite et agir en lot.
- Utilisable par un néophyte : mots simples, une action principale par écran, pas de jargon.

## Règles qui restent (docs/DESIGN.md)
Pas d'emoji ; zones tactiles ≥ 52 px ; texte courant ≥ 17 (jamais < 15, même dans l'agenda) ;
couleurs uniquement via les jetons (`useDesign()` / `useTheme()`) ; thèmes de couleur au choix conservés ;
les 4 combinaisons (avec/sans verre × clair/sombre) doivent rester correctes ; français simple.

## Style retenu : « Bleu SPM sobre, feuille de route »
Maquette : `2026-12-14-maquette-ma-journee.png`.
- Hiérarchie par la taille et le poids, pas par des liserés de couleur. La couleur sert aux **états** (rouge en retard, vert fait, orange attention) et à **l'action principale** (accent du thème).
- L'élément « maintenant » (intervention en cours / suivante) est une carte pleine couleur d'accent, texte `onPrimary`, avec un bouton blanc (fond `card`, texte accent) très haut (≥ 60 px).
- Cartes sans ombre en style iOS sans verre, rayon 16, grandes marges (16–20), titres d'écran 30 gras.
- Heures et chiffres en gras, `fontVariant: ['tabular-nums']`.
- Listes : une ligne = heure/titre + 1 sous-titre ; actions secondaires dans la fiche, pas sur la ligne.

## Variantes comparées
A « Feuille de route » bleu SPM (retenue) ; B « Signalisation chantier » jaune sécurité (écartée : se confond
avec l'orange d'alerte et ignore les thèmes de couleur) ; C iOS actuel épuré (écartée : garde la hiérarchie plate).

## Tâches (agents) — fichiers disjoints
| # | Sujet | Fichiers |
|---|---|---|
| T1 | Jetons et briques communes | `src/constants/theme.ts`, `src/components/ui/**`, `src/app/(tabs)/_layout.tsx` |
| T2 | Accueil technicien « Ma journée » + Je commence / Terminé | `src/app/(tabs)/index.tsx`, nouveaux `src/components/ma-journee*.tsx`, `src/lib/statut-intervention.ts` (+ test) |
| T3 | Signature mémorisée, photos multiples, pré-remplissage | `src/components/signature-field.tsx`, `src/components/photo-section.tsx`, `src/app/document/nouveau.tsx`, `src/lib/attestation.ts` |
| T4 | Attestation : date en un geste, bouton « Terminer » fixe qui amène au champ manquant | `src/app/document/[id].tsx` |
| T5 | Agenda lisible | `src/app/(tabs)/calendrier.tsx`, `src/components/day-timeline.tsx` |
| T6 | Documents des secrétaires | `src/app/(tabs)/documents.tsx` |
| T7 | Saisie d'un bon : scanner d'abord | `src/app/bon/nouveau.tsx` |
| T8 (après T2) | Fiche bon réordonnée + Je commence / Terminé | `src/app/bon/[id].tsx` |

/**
 * Bailleurs (et donneurs d'ordre) proposés dans l'appli, avec le délai par défaut d'un bon
 * en jours. Leur logo est dans `components/bulle-bailleur.tsx`.
 */
export const BAILLEURS = [
  { nom: "Erilia", delai: 15 },
  { nom: "CDC Habitat", delai: 10 },
  { nom: "Batigère", delai: 15 },
  { nom: "Fac-Habitat", delai: 15 },
  { nom: "Crous", delai: 15 },
  { nom: "Régie Parcs d'Azur", delai: 15 },
  { nom: "Enedis", delai: 15 },
  { nom: "Métropole Nice", delai: 15 },
] as const;

export const NOMS_BAILLEURS: string[] = BAILLEURS.map((b) => b.nom);

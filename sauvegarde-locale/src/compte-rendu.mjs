/** Compte rendu d'une copie de nuit : sans nom de fichier ni donnée de locataire. */
export function etatGlobal(destinations, fichiers, base) {
  const reussies = destinations.filter((d) => d.etat === "ok").length;
  if (reussies === 0) return "echec";
  const problemes =
    reussies < destinations.length || fichiers.erreurs.length > 0 || base.erreurs.length > 0;
  return problemes ? "partiel" : "ok";
}

export function texteCompteRendu(cr) {
  const lignes = [
    `Copie de sauvegarde SPM du ${cr.fin}`,
    `État : ${cr.etat === "ok" ? "OK" : cr.etat === "partiel" ? "PARTIEL (voir ci-dessous)" : "ÉCHEC"}`,
    `Fichiers : ${cr.fichiers.copies} nouveaux copiés, ${cr.fichiers.total} en ligne, ${cr.fichiers.erreurs.length} erreur(s)`,
    `Base : ${cr.base.export ?? "aucun export"}${cr.base.copie ? " (nouvelle copie)" : ""}`,
    ...cr.destinations.map((d, i) => `Disque ${i + 1} : ${d.etat}${d.message ? ` (${d.message})` : ""}`),
    ...cr.fichiers.erreurs.slice(0, 20),
    ...cr.base.erreurs,
  ];
  return `${lignes.join("\n")}\n`;
}

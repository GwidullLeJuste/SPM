import {
  cleAutreCompte,
  cleDuCompte,
  definirCompteStockage,
  prefixeFichiersCompte,
  fichierAEffacer,
} from "./compte";

const nomFichier = (cle: string) =>
  `${cle.replace(/[^\w.-]+/g, "_").slice(0, 150)}.json`;

describe("données gardées rangées par compte", () => {
  afterEach(() => definirCompteStockage(null));

  it("sans compte connecté, rien n'est lu ni gardé", () => {
    definirCompteStockage(null);
    expect(cleDuCompte("workOrders|tous")).toBeNull();
    expect(cleAutreCompte("compte-a|workOrders|tous")).toBe(true);
  });

  it("deux comptes n'ont jamais le même fichier", () => {
    definirCompteStockage("abc");
    const a = nomFichier(cleDuCompte("workOrders|tous")!);
    definirCompteStockage("abcd");
    const b = nomFichier(cleDuCompte("workOrders|tous")!);
    expect(a).not.toBe(b);
    expect(a.startsWith(prefixeFichiersCompte("abc", nomFichier))).toBe(true);
    expect(b.startsWith(prefixeFichiersCompte("abc", nomFichier))).toBe(false);
  });

  it("une écriture tardive d'un ancien compte est reconnue", () => {
    definirCompteStockage("b");
    expect(cleAutreCompte("compte-a|users|tous")).toBe(true);
    expect(cleAutreCompte("compte-ab|users|tous")).toBe(true);
    expect(cleAutreCompte("compte-b|users|tous")).toBe(false);
    expect(cleAutreCompte("file-envoi")).toBe(false);
  });

  it("efface les données des autres comptes et d'avant, garde les fichiers communs", () => {
    const p = prefixeFichiersCompte("moi", nomFichier);
    expect(fichierAEffacer("compte-moi_workOrders_tous.json", p)).toBe(false);
    expect(fichierAEffacer("compte-moi_workOrders_tous.json.bak", p)).toBe(false);
    expect(fichierAEffacer("compte-autre_workOrders_tous.json", p)).toBe(true);
    expect(fichierAEffacer("compte-moi2_users.json", p)).toBe(true);
    expect(fichierAEffacer("workOrders_tous.json", p)).toBe(true);
    for (const c of [
      "file-envoi.json",
      "file-envoi.json.bak",
      "file-refusee.json",
      "plantages-envoyes.json.tmp",
      "session.json",
      "session.json.illisible-123",
    ])
      expect(fichierAEffacer(c, p)).toBe(false);
  });
});

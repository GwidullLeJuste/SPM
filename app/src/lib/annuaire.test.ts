/**
 * Annuaire : fiches de test entièrement inventées.
 */
import {
  filterContacts,
  fromLegacy,
  sortContacts,
  villeOf,
  type LegacyEntry,
} from "./annuaire";

const LEGACY: LegacyEntry[] = [
  {
    cat: "Locataires",
    n: "Mme Martin Claire",
    sub: "Bât B, logt 31 · Résidence Les Jardins Fictifs · Gest. Paul Durand",
    addr: "12 Avenue des Essais, 06400 Cannes",
    tels: [{ l: "Portable", n: "06 00 00 00 07" }],
    b: "Erilia",
    codes: [{ l: "Bât B", c: "1234A" }],
    docs: [
      {
        t: "BT",
        n: "BT 2026 135790",
        d: "02/11/2026",
        o: "Volet roulant bloqué",
        f: "docs/BT-2026-135790.pdf",
      },
      {
        t: "Attestation",
        n: "Attestation BT 2026 135790",
        f: "docs/Attestation.pdf",
      },
    ],
  },
  {
    cat: "Résidences",
    n: "Les Jardins Fictifs",
    sub: "Gest. Paul Durand",
    addr: "",
    nav: "12 Avenue des Essais, 06400 Cannes",
    tels: [],
    b: "Erilia",
  },
  {
    cat: "Locataires",
    n: "DUPONT",
    sub: "Logt 4 · Résidence Le Test",
    tels: [],
    b: "CDC Habitat",
    bons: [{ t: "BT", n: "BT 99999", o: "(sept. 2026)" }],
  },
  {
    cat: "Fournisseurs",
    n: "Quincaillerie Exemple",
    sub: "",
    addr: "1 rue X, 06000 Nice",
    tels: [],
    b: "Tous",
  },
  { cat: "Inconnue", n: "ignorée" },
];

describe("annuaire", () => {
  const list = fromLegacy(LEGACY, "annuaire/", 0);

  test("conversion", () => {
    expect(list).toHaveLength(4);
    const c = list[0];
    expect(c.ville).toBe("Cannes");
    expect(c.residence).toBe("Les Jardins Fictifs");
    expect(c.codes).toEqual([{ label: "Bât B", code: "1234A" }]);
    // jamais d'attestation dans l'annuaire
    expect(c.docs).toEqual([
      {
        type: "BT",
        numero: "BT 2026 135790",
        date: "2026-11-02",
        objet: "Volet roulant bloqué",
        storagePath: "annuaire/docs/BT-2026-135790.pdf",
      },
    ]);
    expect(list[1].adresse).toBe("12 Avenue des Essais, 06400 Cannes");
    expect(list[2].bons).toEqual([
      { type: "BT", numero: "BT 99999", objet: "sept. 2026" },
    ]);
    expect(list[3].bailleur).toBeUndefined();
    expect(fromLegacy(LEGACY, "annuaire/", 0)[0].id).toBe(c.id);
  });

  test("recherche : nom, téléphone collé, code, n° de bon, sans accents", () => {
    expect(filterContacts(list, { q: "martin" })).toHaveLength(1);
    expect(filterContacts(list, { q: "0600000007" })).toHaveLength(1);
    expect(filterContacts(list, { q: "1234a" })).toHaveLength(1);
    expect(filterContacts(list, { q: "135790" })).toHaveLength(1);
    expect(filterContacts(list, { q: "99999" })).toHaveLength(1);
    expect(filterContacts(list, { q: "jardins cannes" })).toHaveLength(2);
    expect(filterContacts(list, { cat: "Résidences" })).toHaveLength(1);
    // un fournisseur (tous bailleurs) reste visible avec un filtre bailleur
    expect(
      filterContacts(list, { bailleur: "Erilia" }).map((c) => c.nom),
    ).toEqual([
      "Mme Martin Claire",
      "Les Jardins Fictifs",
      "Quincaillerie Exemple",
    ]);
  });

  test("tri sans civilité et ville", () => {
    expect(sortContacts(list).map((c) => c.nom)[0]).toBe("DUPONT");
    expect(villeOf("5 rue X, 06110 Le Cannet")).toBe("Le Cannet");
  });
});

import type { Contact, WorkOrder } from "@/types/models";

import { normaliserBon, normaliserContact } from "./donnees-sures";
import {
  bonMontre,
  lireRecherche,
  trouverBons,
  trouverContacts,
} from "./montre-recherche";

// Données inventées
const bon = (id: string, p: Partial<WorkOrder> = {}): WorkOrder =>
  ({
    id,
    numeroBon: `2026 ${id}`,
    bailleur: "Bailleur test",
    residence: "Résidence Test",
    adresse: { rue: "1 rue de l'Exemple", codePostal: "06000", ville: "Nice" },
    lieuType: "logement_occupe",
    locataire: { nom: "Mme Exemplé", telephone: "+33 6 00 00 00 01" },
    objet: "Volet bloqué",
    status: "facture",
    assignedTo: ["T1"],
    rdv: null,
    createdAt: 1,
    ...p,
  }) as WorkOrder;
const fiche = (p: Partial<Contact>): Contact =>
  ({
    id: "c",
    cat: "Gestionnaires",
    nom: "M. Zoé",
    sub: "Agence",
    adresse: "",
    ville: "Nice",
    tels: [{ label: "Fixe", numero: "0400000000" }],
    codes: [],
    docs: [],
    searchText: "m. zoe agence nice",
    ...p,
  }) as Contact;

it("lit la recherche dictée ; refuse le vide et le trop long", () => {
  expect(lireRecherche({ q: " Les  Oliviers. " })).toBe("Les Oliviers");
  for (const q of ["", " a ", "?!", 12, "x".repeat(101)])
    expect(lireRecherche({ q })).toBeNull();
  expect(lireRecherche(null)).toBeNull();
});

it("bons : accents ignorés, récents d'abord, 12 au plus", () => {
  const l = Array.from({ length: 14 }, (_, i) => bon(`b${i}`, { createdAt: i }));
  const r = trouverBons(l, "exemple");
  expect(r.bons.map((b) => b.id).slice(0, 2)).toEqual(["b13", "b12"]);
  expect(r).toMatchObject({ plus: true });
  expect(r.bons).toHaveLength(12);
  expect(trouverBons(l, "introuvable")).toEqual({ bons: [], plus: false });
});

it("annuaire : numéro à appeler, sans les documents BPU", () => {
  const r = trouverContacts([fiche({}), fiche({ id: "x", cat: "BPU" })], "zoé");
  expect(r.contacts).toHaveLength(1);
  expect(r.contacts[0]).toMatchObject({
    adresse: "Nice",
    tels: [{ label: "Fixe", tel: "0400000000" }],
  });
});

it("fiche d'un bon sans rendez-vous : statut écrit, rien à commencer", () => {
  const e = { uid: "T1", contacts: [], nomDe: () => "Romain", now: 5 };
  expect(bonMontre(bon("b"), e)).toMatchObject({
    heure: "",
    debut: 5,
    etat: "Facturé",
    techs: "Romain",
    peutCommencer: false,
    peutTerminer: false,
  });
  expect(bonMontre(bon("b", { status: "a_planifier" }), e).peutCommencer).toBe(
    true,
  );
});

it("documents mal remplis : jamais de plantage, que du texte vers la montre", () => {
  const b = normaliserBon(
    { locataire: { nom: "Zoé", telephone: 600000001 }, numeroBon: 12 },
    "b",
  );
  const e = { uid: "T1", contacts: [], nomDe: () => "", now: 5 };
  expect(trouverBons([b, normaliserBon({}, "vide")], "zoe").bons).toHaveLength(1);
  expect(typeof bonMontre(b, e).titre).toBe("string");
  const c = normaliserContact(
    { searchText: "zoe", codes: [{ code: 1234 }], mail: 3, noteAcces: 4 },
    "c",
  );
  expect(trouverContacts([c], "zoe").contacts[0]).toMatchObject({
    nom: "",
    mail: "3",
    note: "4",
    codes: [{ label: "Code", code: "1234" }],
  });
});

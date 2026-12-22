import type { Commande, Contact, WorkOrder } from "@/types/models";

import {
  actionPermise,
  donneesMontre,
  lireAction,
  type EntreesMontre,
} from "./montre";

// Données inventées
const NOW = new Date(2026, 11, 14, 10, 0).getTime();
const h = (heure: number) => new Date(2026, 11, 14, heure).getTime();

const bon = (id: string, p: Partial<WorkOrder> = {}): WorkOrder =>
  ({
    id,
    numeroBon: `2026 ${id}`,
    bailleur: "Bailleur test",
    residence: "Résidence Test",
    adresse: { rue: "1 rue de l'Exemple", codePostal: "06000", ville: "Nice" },
    lieuType: "logement_occupe",
    locataire: { nom: "M. Test Alpha", telephone: "+33 (0)6 00 00 00 01" },
    objet: "Volet bloqué",
    status: "planifie",
    assignedTo: ["T1"],
    rdv: { start: h(14), end: h(15) },
    createdBy: "a",
    createdAt: 0,
    updatedAt: 0,
    ...p,
  }) as WorkOrder;

const cmd = (p: Partial<Commande>): Commande => ({
  id: "c",
  materiel: "Moteur de volet",
  quantite: 1,
  urgent: false,
  statut: "a_recuperer",
  demandePar: "T1",
  createdAt: 0,
  updatedAt: 0,
  ...p,
});

const residence = {
  id: "r",
  cat: "Résidences",
  nom: "Résidence Test",
  bailleur: "Bailleur test",
  sub: "",
  adresse: "",
  ville: "Nice",
  tels: [{ label: "Gardien", num: "06 00 00 00 02" }],
  codes: [{ label: "Portail", code: "4321" }],
  noteAcces: "Badge au bureau",
  docs: [],
  searchText: "",
  createdAt: 0,
  updatedAt: 0,
} as unknown as Contact;

const entrees = (p: Partial<EntreesMontre> = {}): EntreesMontre => ({
  uid: "T1",
  role: "ouvrier",
  prenom: "Romain",
  bons: [],
  evenements: [],
  commandes: [],
  reports: [],
  ouverts: [],
  tousBons: [],
  contacts: [residence],
  nomDe: () => "",
  now: NOW,
  ...p,
});

describe("donneesMontre", () => {
  it("ajoute les codes d'accès, l'état, les actions et le seul téléphone du bon", () => {
    const d = donneesMontre(
      entrees({
        bons: [
          bon("b1"),
          bon("b2", {
            status: "en_cours",
            rdv: { start: h(9), end: h(11) },
          }),
        ],
      }),
    );
    expect(d.rdvs.map((r) => [r.bonId, r.statut])).toEqual([
      ["b2", "en_cours"],
      ["b1", "a_faire"],
    ]);
    expect(d.rdvs[1].codes).toEqual([{ label: "Portail", code: "4321" }]);
    expect(d.rdvs[1].notes).toEqual(["Badge au bureau"]);
    expect(d.rdvs[1]).toMatchObject({
      peutCommencer: true,
      peutTerminer: false,
    });
    expect(d.rdvs[0]).toMatchObject({
      peutCommencer: false,
      peutTerminer: true,
    });
    // Le numéro du locataire du bon, rien de l'annuaire (le gardien finit par 02)
    expect(d.rdvs[1].telephone).toBe("+33600000001");
    const texte = JSON.stringify(d);
    expect(texte).not.toContain("0600000002");
    expect(texte).not.toContain("06 00 00 00");
    expect(texte).not.toContain("spmbons:");
  });

  it("le bureau voit l'équipe sans pouvoir commencer à la place du technicien", () => {
    const d = donneesMontre(
      entrees({ uid: "A", role: "admin", bons: [bon("b1")] }),
    );
    expect(d.bureau).toBe(true);
    expect(d.rdvs[0].peutCommencer).toBe(false);
  });

  it("matériel : récupérable par celui qui va le chercher", () => {
    const d = donneesMontre(
      entrees({
        commandes: [
          cmd({ id: "c1", recuperateur: "T1" }),
          cmd({ id: "c2", demandePar: "T2", equipe: ["T1"] }),
        ],
      }),
    );
    expect(d.materiel.map((m) => [m.id, m.peutRecuperer])).toEqual([
      ["c1", true],
      ["c2", false],
    ]);
  });

  it("déconnecté : rien", () => {
    const d = donneesMontre(
      entrees({ uid: "", prenom: "", bons: [bon("b1")] }),
    );
    expect(d.rdvs).toEqual([]);
    expect(d.pour).toBe("");
  });
});

describe("actions de la montre", () => {
  it("lireAction refuse ce qui est mal formé", () => {
    expect(lireAction({ type: "commencer", bonId: "b1" })).toEqual({
      type: "commencer",
      bonId: "b1",
    });
    expect(lireAction({ type: "recuperer", commandeId: "c1" })).toEqual({
      type: "recuperer",
      commandeId: "c1",
    });
    expect(lireAction({ type: "supprimer", bonId: "b1" })).toBeNull();
    expect(lireAction({ type: "terminer", bonId: "../x" })).toBeNull();
    expect(lireAction({ type: "terminer" })).toBeNull();
    expect(lireAction("commencer")).toBeNull();
  });

  it("actionPermise revérifie sur les données de l'iPhone", () => {
    const ctx = {
      uid: "T1",
      role: "ouvrier" as const,
      bons: [bon("b1"), bon("b2", { assignedTo: ["T2"] })],
      commandes: [cmd({ id: "c1", recuperateur: "T2", demandePar: "T2" })],
    };
    expect(actionPermise({ type: "commencer", bonId: "b1" }, ctx)).toBeNull();
    expect(actionPermise({ type: "terminer", bonId: "b1" }, ctx)).toBe(
      "L'intervention n'est pas en cours.",
    );
    expect(actionPermise({ type: "commencer", bonId: "b2" }, ctx)).toBe(
      "Intervention déjà commencée.",
    );
    expect(actionPermise({ type: "commencer", bonId: "zz" }, ctx)).toBe(
      "Intervention introuvable.",
    );
    expect(
      actionPermise({ type: "recuperer", commandeId: "c1" }, ctx),
    ).not.toBeNull();
    expect(
      actionPermise({ type: "commencer", bonId: "b1" }, { ...ctx, uid: "" }),
    ).toBe("Connectez-vous sur l'iPhone.");
  });
});

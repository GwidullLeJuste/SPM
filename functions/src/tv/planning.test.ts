import type { Evenement, WorkOrder } from "../partage/models";
import { codeDe, planningTv } from "./planning";

const h = (heure: number) => Date.UTC(2026, 11, 21, heure - 1);

it("classe par technicien sans rien de privé", () => {
  const bon = {
    id: "b",
    status: "planifie",
    residence: "Résidence Test",
    adresse: { rue: "1 rue Secrète", ville: "Nice" },
    bailleur: "Erilia",
    objet: "Appeler M. Test au 06 00 00 00 01",
    locataire: { nom: "M. Test", telephone: "0600000001" },
    urgence: true,
    assignedTo: ["T1"],
    rdv: { start: h(9), end: h(10) },
  } as unknown as WorkOrder;
  const evt = { id: "e", titre: "Médecin", assignedTo: [], rdv: { start: h(8), end: h(9) } } as unknown as Evenement;
  const c = planningTv([bon], [evt], new Map([["T1", "Romain Durand"]]));
  expect(c.map((x) => x.nom)).toEqual(["Non attribué", "Romain"]);
  expect(c[1].rdvs[0]).toEqual({
    heure: "09:00", fin: "10:00", titre: "Résidence Test · Nice", detail: "Erilia", urgent: true, etat: "",
  });
  const texte = JSON.stringify(c);
  for (const prive of ["M. Test", "0600000001", "06 00", "Secrète", "Médecin", "Durand"]) expect(texte).not.toContain(prive);
});

it("donne un code stable de 16 caractères, différent d'une clé à l'autre", () => {
  expect(codeDe("a".repeat(43))).toMatch(/^[A-Z2-9]{16}$/);
  expect(codeDe("a".repeat(43))).toBe(codeDe("a".repeat(43)));
  expect(codeDe("a".repeat(43))).not.toBe(codeDe("b".repeat(43)));
});

it("cache une résidence qui ressemble à un nom ou à une adresse, et garde les retours SAV", () => {
  const bon = (residence: string) =>
    ({ id: residence, status: "planifie", residence, adresse: { ville: "Nice" }, locataire: { nom: "Durand" }, assignedTo: [], rdv: { start: h(9), end: h(10) } }) as unknown as WorkOrder;
  const sav = { id: "s", sav: true, workOrderId: "b", assignedTo: [], rdv: { start: h(11), end: h(12) } } as unknown as Evenement;
  const [c] = planningTv(["Chez Mme Martin", "Chemin des Pins", "12 Les Lys", "Villa Durand", "Les Mimosas"].map(bon), [sav], new Map());
  expect(c.rdvs.map((r) => r.titre)).toEqual(["Nice", "Nice", "Nice", "Nice", "Les Mimosas · Nice", "Retour SAV"]);
});

import { suggererTechnicien } from "./suggestion-technicien";

const MAINTENANT = new Date(2026, 11, 14, 12).getTime();
const jour = (j: number) => new Date(2026, 11, j, 9).getTime();

const bon = (
  id: string,
  residence: string,
  rue: string,
  ville: string,
  assignedTo: string[] = [],
  debut: number | null = null,
) => ({
  id,
  residence,
  adresse: { rue, ville },
  assignedTo,
  rdv: debut === null ? null : { start: debut, end: debut + 3_600_000 },
});

const cible = bon("x", "Les Jardins", "12 avenue des Fleurs, Bât B", "Cannes");
const tous = ["romain", "ludwig", "phillipe"];

describe("suggererTechnicien", () => {
  it("le plus récent passé à la même résidence", () => {
    const s = suggererTechnicien(
      cible,
      [
        bon("a", "Les Jardins", "1 rue Y", "Cannes", ["ludwig"], jour(2)),
        bon("b", "les jardins ", "1 rue Y", "Cannes", ["romain"], jour(10)),
        bon("c", "Autre", "3 rue Z", "Cannes", ["phillipe"], jour(12)),
      ],
      tous,
      MAINTENANT,
    );
    expect(s).toEqual({ uid: "romain", raison: "residence", date: jour(10) });
  });
  it("même adresse sans nom de résidence", () => {
    const s = suggererTechnicien(
      bon("x", "", "12 Avenue des Fleurs, Apt 3", "Cannes"),
      [bon("a", "", "12 avenue des fleurs", "Cannes", ["ludwig"], jour(5))],
      tous,
      MAINTENANT,
    );
    expect(s?.uid).toBe("ludwig");
    expect(s?.raison).toBe("residence");
  });
  it("sinon le plus récent dans la même ville", () => {
    const s = suggererTechnicien(
      cible,
      [
        bon("a", "Autre", "3 rue Z", "Cannes", ["ludwig"], jour(3)),
        bon("b", "Autre", "4 rue Z", "CANNES", ["phillipe"], jour(8)),
        bon("c", "Autre", "5 rue Z", "Nice", ["romain"], jour(13)),
      ],
      tous,
      MAINTENANT,
    );
    expect(s).toEqual({ uid: "phillipe", raison: "ville", date: jour(8) });
  });
  it("ignore les rendez-vous à venir, le bon lui-même et les personnes non assignables", () => {
    const s = suggererTechnicien(
      cible,
      [
        bon("a", "Les Jardins", "", "Cannes", ["romain"], jour(20)),
        bon("x", "Les Jardins", "", "Cannes", ["romain"], jour(5)),
        bon("b", "Les Jardins", "", "Cannes", ["ancien", "ludwig"], jour(6)),
        bon("c", "Les Jardins", "", "Cannes", [], jour(7)),
      ],
      tous,
      MAINTENANT,
    );
    expect(s?.uid).toBe("ludwig");
  });
  it("rien trouvé : pas de suggestion", () => {
    expect(
      suggererTechnicien(
        cible,
        [bon("a", "Autre", "3 rue Z", "Nice", ["romain"], jour(3))],
        tous,
        MAINTENANT,
      ),
    ).toBeNull();
  });
});

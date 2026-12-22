import { equipeChangee, equipeRdv } from "./equipe";

describe("équipe d’un rendez-vous", () => {
  it("personnes assignées, « tous » pour un événement d’équipe", () => {
    expect(equipeRdv(["R", "L", "R"], "bon")).toEqual(["R", "L"]);
    expect(equipeRdv([], "bon")).toEqual([]);
    expect(equipeRdv([], "evenement")).toEqual(["tous"]);
  });
  it("20 personnes au plus (règle des commandes, F31)", () => {
    expect(equipeRdv(Array.from({ length: 30 }, (_, i) => `u${i}`), "bon")).toHaveLength(20);
  });
  it("mise à jour seulement si les personnes changent", () => {
    expect(
      equipeChangee("bon", { assignedTo: ["R"] }, { assignedTo: ["R"] }),
    ).toBeNull();
    expect(
      equipeChangee(
        "bon",
        { assignedTo: ["R", "L"] },
        { assignedTo: ["L", "R"] },
      ),
    ).toBeNull();
    expect(
      equipeChangee("bon", { assignedTo: ["R"] }, { assignedTo: ["L"] }),
    ).toEqual(["L"]);
    expect(
      equipeChangee("evenement", { assignedTo: ["R"] }, { assignedTo: [] }),
    ).toEqual(["tous"]);
    expect(equipeChangee("bon", { assignedTo: ["R"] }, undefined)).toBeNull();
  });
});

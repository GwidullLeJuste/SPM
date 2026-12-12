import type { WorkOrder } from "@/types/models";

import { enCeMoment } from "./en-ce-moment";

const H = (h: number, m = 0) => new Date(2026, 11, 14, h, m).getTime();
const bon = (
  id: string,
  start: number,
  end: number,
  p: Partial<WorkOrder> = {},
) =>
  ({
    id,
    rdv: { start, end },
    assignedTo: ["u1"],
    status: "planifie",
    ...p,
  }) as WorkOrder;

describe("enCeMoment", () => {
  const bons = [
    bon("a", H(8), H(9)),
    bon("b", H(9), H(10, 30)),
    bon("c", H(14), H(15)),
    bon("autre", H(9), H(10), { assignedTo: ["u2"] }),
  ];
  it("le créneau qui contient l’heure, puis le suivant", () => {
    const r = enCeMoment(bons, "u1", H(9, 20));
    expect(r.actuel?.id).toBe("b");
    expect(r.prochain?.id).toBe("c");
  });
  it("entre deux rendez-vous : rien en cours, le prochain", () => {
    const r = enCeMoment(bons, "u1", H(12));
    expect(r.actuel).toBeNull();
    expect(r.prochain?.id).toBe("c");
  });
  it("un bon marqué en cours passe devant", () => {
    const r = enCeMoment(
      [...bons, bon("d", H(7), H(8), { status: "en_cours" })],
      "u1",
      H(9, 20),
    );
    expect(r.actuel?.id).toBe("d");
  });
  it("ignore les bons terminés et les autres jours", () => {
    const r = enCeMoment(
      [
        bon("t", H(9), H(10), { status: "termine" }),
        bon("demain", H(9) + 86400000, H(10) + 86400000),
      ],
      "u1",
      H(9, 30),
    );
    expect(r).toEqual({ actuel: null, prochain: null });
  });
});

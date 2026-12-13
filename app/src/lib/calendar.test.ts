import {
  makeSlot,
  monthGrid,
  parseDateFr,
  rangeFor,
  shift,
  weekDays,
  weekTitle,
} from "./calendar";

describe("calendar", () => {
  test("semaine du lundi au dimanche", () => {
    expect(weekDays("2026-12-12")).toEqual([
      "2026-12-07",
      "2026-12-08",
      "2026-12-09",
      "2026-12-10",
      "2026-12-11",
      "2026-12-12",
      "2026-12-13",
    ]);
    expect(weekTitle("2026-12-12")).toBe("7 – 13 déc. 2026");
  });

  test("grille de décembre 2026 : 5 semaines, commence le lundi 30 novembre", () => {
    const g = monthGrid("2026-12-12");
    expect(g).toHaveLength(5);
    expect(g[0][0]).toEqual({ iso: "2026-11-30", day: 30, inMonth: false });
    expect(g[4][3].iso).toBe("2026-12-31");
  });

  test("navigation", () => {
    expect(shift("2026-12-12", "mois", 1)).toBe("2027-01-01");
    expect(shift("2026-12-12", "semaine", -1)).toBe("2026-12-05");
    expect(shift("2026-12-31", "jour", 1)).toBe("2027-01-01");
  });

  test("plage de la vue jour = 24 h", () => {
    const [a, b] = rangeFor("2026-12-12", "jour");
    expect(new Date(a).getDate()).toBe(12);
    expect(new Date(b).getDate()).toBe(13);
  });

  test("créneau", () => {
    const s = makeSlot("2026-12-14", "09:30", 90);
    expect(new Date(s.start).getHours()).toBe(9);
    expect(new Date(s.start).getMinutes()).toBe(30);
    expect(s.end - s.start).toBe(90 * 60_000);
  });

  test("saisie de date française", () => {
    expect(parseDateFr("14/12/2026")).toBe("2026-12-14");
    expect(parseDateFr("3/1/27")).toBe("2027-01-03");
    expect(parseDateFr("14/12", "2026-06-01")).toBe("2026-12-14");
    expect(parseDateFr("31/02/2026")).toBeNull();
    expect(parseDateFr("demain")).toBeNull();
  });
});

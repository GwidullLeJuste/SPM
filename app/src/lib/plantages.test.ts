import {
  autoriserEnvoi,
  decrirePlantage,
  ecranSansId,
  empreinte,
  nettoyerMessage,
  PLANTAGE_DELAI_MS,
  PLANTAGES_PAR_JOUR,
} from "./plantages";

describe("decrirePlantage", () => {
  it("garde le nom, le message et le début de la pile, sans paramètres d'adresse", () => {
    const e = new TypeError(
      "Cannot read properties of undefined (reading 'nom')",
    );
    e.stack = [
      "TypeError: Cannot read properties of undefined (reading 'nom')",
      ...Array.from(
        { length: 30 },
        (_, i) =>
          `    at f${i} (https://spm.web.app/entry.js?token=SECRET#x:1:${i})`,
      ),
    ].join("\n");
    const { texte, plantage } = decrirePlantage(e, "/bons/bt-lp-1234", "ecran");
    expect(texte.startsWith("TypeError: Cannot read properties")).toBe(true);
    expect(plantage.nom).toBe("TypeError");
    expect(plantage.pile.split("\n")).toHaveLength(15);
    expect(plantage.pile).not.toContain("SECRET");
    expect(plantage.pile).not.toContain("TypeError:");
    expect(plantage.ecran).toBe("/bons/:id");
    expect(plantage.source).toBe("ecran");
    expect(plantage.empreinte).toMatch(/^[0-9a-f]{16}$/);
  });

  it("même erreur au même endroit = même empreinte, même si la colonne bouge", () => {
    const a = new Error("x");
    a.stack = "Error: x\n    at f (app.js:10:5)";
    const b = new Error("x");
    b.stack = "Error: x\n    at f (app.js:12:9)";
    const c = new Error("y");
    c.stack = "Error: y\n    at f (app.js:10:5)";
    const ea = decrirePlantage(a, "/", "global").plantage.empreinte;
    expect(decrirePlantage(b, "/x", "global").plantage.empreinte).toBe(ea);
    expect(decrirePlantage(c, "/", "global").plantage.empreinte).not.toBe(ea);
  });

  it("n'envoie pas le contenu d'une valeur lancée qui n'est pas une erreur", () => {
    const { texte } = decrirePlantage(
      "Mme Dupont 06 12 34 56 78",
      null,
      "promesse",
    );
    expect(texte).not.toContain("Dupont");
    expect(decrirePlantage(undefined, null, "promesse").texte).toContain(
      "undefined",
    );
    expect(decrirePlantage({ message: 42 }, null, "global").texte).toContain(
      "sans message",
    );
  });

  it("coupe les messages trop longs", () => {
    const { texte } = decrirePlantage(
      new Error("a".repeat(5000)),
      "/",
      "global",
    );
    expect(texte.length).toBeLessThanOrEqual(562);
  });
});

describe("nettoyerMessage", () => {
  it("retire e-mails, numéros et valeurs entre guillemets", () => {
    const m = nettoyerMessage(
      'Échec pour jean.dupont@exemple.fr au 06 12 34 56 78 : "12 rue des Lilas" invalide',
    );
    expect(m).not.toMatch(/dupont|06 12|Lilas/);
    expect(m).toContain("[e-mail]");
    expect(m).toContain("[n°]");
  });
});

describe("ecranSansId", () => {
  it("remplace les identifiants", () => {
    expect(ecranSansId("/(tabs)/bons")).toBe("/(tabs)/bons");
    expect(ecranSansId("/rapports/aZ9kQ2x?x=1")).toBe("/rapports/:id");
    expect(ecranSansId("/contacts/" + "a".repeat(40))).toBe("/contacts/:id");
    expect(ecranSansId(null)).toBe("?");
  });
});

describe("autoriserEnvoi", () => {
  const t0 = 1_800_000_000_000;
  it("même empreinte : une fois par 24 h", () => {
    let r = autoriserEnvoi(undefined, "a", t0);
    expect(r.ok).toBe(true);
    r = autoriserEnvoi(r.etat, "a", t0 + 1000);
    expect(r.ok).toBe(false);
    expect(autoriserEnvoi(r.etat, "b", t0 + 2000).ok).toBe(true);
    expect(autoriserEnvoi(r.etat, "a", t0 + PLANTAGE_DELAI_MS + 1).ok).toBe(
      true,
    );
  });
  it(`${PLANTAGES_PAR_JOUR} envois par jour au plus`, () => {
    let etat;
    for (let i = 0; i < PLANTAGES_PAR_JOUR; i++) {
      const r = autoriserEnvoi(etat, `e${i}`, t0 + i);
      expect(r.ok).toBe(true);
      etat = r.etat;
    }
    expect(autoriserEnvoi(etat, "autre", t0 + 100).ok).toBe(false);
    expect(autoriserEnvoi(etat, "autre", t0 + PLANTAGE_DELAI_MS + 100).ok).toBe(
      true,
    );
  });
  it("supporte un état abîmé", () => {
    const abime = { derniers: { a: "x" }, envois: "n" } as never;
    expect(autoriserEnvoi(abime, "a", t0).ok).toBe(true);
  });
});

it("empreinte stable", () => {
  expect(empreinte("abc")).toBe(empreinte("abc"));
  expect(empreinte("abc")).not.toBe(empreinte("abd"));
});

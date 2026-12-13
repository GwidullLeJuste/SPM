import {
  destinataireMessage,
  heureParlee,
  jourParle,
  messageRendezVous,
  smsAvecTexte,
} from "./message-locataire";

const now = new Date(2026, 11, 14, 8, 0).getTime();
const rdv = {
  start: new Date(2026, 11, 14, 10, 0).getTime(),
  end: new Date(2026, 11, 14, 11, 30).getTime(),
};
const wo = {
  rdv,
  objet: "Volet roulant bloqué chambre.",
  bailleur: "Erilia",
  locataire: { nom: "Mme Exemple", telephone: "06 00 00 11 22" },
  contactSurPlace: null,
};

describe("message au locataire", () => {
  it("heure et jour parlés", () => {
    expect(heureParlee(rdv.start)).toBe("10 h");
    expect(heureParlee(rdv.end)).toBe("11 h 30");
    expect(jourParle(rdv.start, now)).toBe("aujourd'hui");
    expect(jourParle(new Date(2026, 11, 15, 9).getTime(), now)).toBe("demain");
    expect(jourParle(new Date(2026, 11, 17, 9).getTime(), now)).toBe(
      "le jeudi 17 décembre",
    );
  });

  it("message complet", () => {
    const m = messageRendezVous(
      wo,
      { sigle: "S.P.M.", telIntervention: "0600000099" },
      now,
    );
    expect(m).toBe(
      "Bonjour Mme Exemple,\nla société SPM passera aujourd'hui entre 10 h et 11 h 30 pour : Volet roulant bloqué chambre à la demande de Erilia.\nEn cas d'empêchement, merci de nous prévenir au 06 00 00 00 99.\nCordialement, SPM",
    );
  });

  it("parties communes : le gardien", () => {
    const d = destinataireMessage({
      locataire: undefined,
      contactSurPlace: {
        role: "Gardien",
        nom: "M. Gardien",
        telephone: "0600000055",
      },
    } as never);
    expect(d).toEqual({ nom: "M. Gardien", telephone: "0600000055" });
    expect(
      destinataireMessage({
        locataire: { nom: "X" },
        contactSurPlace: null,
      } as never),
    ).toBeNull();
  });

  it("lien SMS prérempli", () => {
    expect(smsAvecTexte("06 00 00 11 22", "a b", "ios")).toBe(
      "sms:0600001122&body=a%20b",
    );
    expect(smsAvecTexte("06 00 00 11 22", "a b", "android")).toBe(
      "sms:0600001122?body=a%20b",
    );
  });
});

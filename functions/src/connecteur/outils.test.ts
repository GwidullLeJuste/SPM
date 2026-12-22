import { parisVersMs, plusJours, jourIso } from "./dates";
import { DEMO, depotDemo } from "./depot-demo";
import { ModifieEntreTemps } from "./depot";
import { creerOutils, Refus } from "./outils";

const NOW = Date.UTC(2026, 11, 15, 17, 0); // mardi 15/12/2026, 18:00 à Nice
const today = jourIso(NOW);
const demain = plusJours(today, 1);

function monter(role: "ouvrier" | "secretaire" | "admin" = "ouvrier", uid: string = DEMO.ludwig) {
  const depot = depotDemo(NOW);
  return { depot, o: creerOutils(depot, { uid, role }, () => NOW) };
}

/** Version donnée par l'aperçu, à renvoyer avec confirmer */
const versionDe = async (apercu: Promise<{ texte: string }>) => Number(/version (\d+)/.exec((await apercu).texte)?.[1]);

describe("lecture", () => {
  it("agenda de demain, avec les rendez-vous et l'événement", async () => {
    const { o } = monter();
    const r = await o.agenda({ du: demain });
    expect(r.texte).toContain("bon 1235");
    expect(r.texte).toContain("bon 1236");
    expect(r.texte).toContain("Récupérer commande");
    const seul = await o.agenda({ du: demain, technicien: "romain" });
    expect(seul.texte).toContain("bon 1236");
    expect(seul.texte).not.toContain("bon 1235");
  });
  it("même n° chez deux bailleurs : demande le bailleur", async () => {
    const { depot, o } = monter();
    const b = (await depot.bonsParNumero("1234"))[0];
    const { id: _id, ...copie } = b;
    await depot.creerBon({ ...copie, bailleur: "CDC Habitat" });
    await expect(o.voir_bon({ numero_bon: "1234" })).rejects.toThrow(/précisant le bailleur/);
    expect((await o.voir_bon({ numero_bon: "1234", bailleur: "cdc" })).texte).toContain("CDC Habitat");
  });
  it("cherche un bon par locataire", async () => {
    const { o } = monter();
    expect((await o.chercher_bons({ texte: "martin" })).texte).toContain("Bon 1234");
  });
  it("qui_suis_je présente un technicien comme technicien", async () => {
    const { o } = monter();
    const r = await o.qui_suis_je();
    expect(r.texte).toContain("Ludwig (technicien)");
    expect(r.texte).toContain("mardi 15/12/2026");
  });
  it("photos du bon", async () => {
    const { o } = monter();
    const r = await o.photos_du_bon({ numero_bon: "1237" });
    expect(r.images).toHaveLength(2);
    expect(r.texte).toContain("avant");
  });
});

describe("rendez-vous", () => {
  it("aperçu d'abord, puis enregistre après confirmation", async () => {
    const { o, depot } = monter();
    const apercu = await o.programmer_rdv({ numero_bon: "1234", date: demain, heure: "10:00" });
    expect(apercu.texte).toContain("APERÇU");
    expect((await depot.bonsParNumero("1234"))[0]?.rdv).toBeNull();
    const ok = await o.programmer_rdv({ numero_bon: "1234", date: demain, heure: "10:00", confirmer: true });
    expect(ok.texte).toContain("C'est fait");
    const b = (await depot.bonsParNumero("1234"))[0];
    expect(b?.rdv?.start).toBe(parisVersMs(demain, "10:00"));
    expect(b?.assignedTo).toEqual([DEMO.ludwig]);
    expect(b?.status).toBe("planifie");
    expect(b?.updatedBy).toBe(DEMO.ludwig);
  });
  it("signale un conflit d'horaire", async () => {
    const { o } = monter();
    const r = await o.programmer_rdv({ numero_bon: "1234", date: demain, heure: "09:30" });
    expect(r.texte).toContain("a déjà le bon 1235");
  });
  it("refuse un technicien absent", async () => {
    const { o } = monter();
    await expect(
      o.programmer_rdv({ numero_bon: "1234", date: plusJours(today, 3), heure: "10:00", techniciens: ["Romain"] }),
    ).rejects.toThrow(/absent/);
  });
  it("motif d'absence (donnée de santé) : au bureau seulement", async () => {
    const args = { numero_bon: "1234", date: plusJours(today, 3), heure: "10:00", techniciens: ["Romain"] };
    await expect(monter().o.programmer_rdv(args)).rejects.toThrow(/absent ce jour-là \(du /);
    await expect(monter("secretaire", DEMO.bureau).o.programmer_rdv(args)).rejects.toThrow(/\(congés du /);
  });
  it("refuse un bon facturé, et un technicien sur un bon à régulariser", async () => {
    const { o, depot } = monter();
    const b = (await depot.bonsParNumero("1234"))[0];
    await depot.majBon(b!.id, { status: "facture" });
    await expect(o.programmer_rdv({ numero_bon: "1234", date: demain, heure: "15:00" })).rejects.toBeInstanceOf(Refus);
    await depot.majBon(b!.id, { status: "a_regulariser" });
    await expect(o.programmer_rdv({ numero_bon: "1234", date: demain, heure: "15:00" })).rejects.toThrow(/bureau/);
    const bureau = creerOutils(depot, { uid: DEMO.bureau, role: "secretaire" }, () => NOW);
    await expect(
      bureau.programmer_rdv({ numero_bon: "1234", date: demain, heure: "15:00", techniciens: ["Ludwig"] }),
    ).resolves.toBeTruthy();
  });
  it("déplace un rendez-vous et garde le technicien", async () => {
    const { o, depot } = monter();
    const r = await o.programmer_rdv({ numero_bon: "1236", date: plusJours(today, 2), heure: "08:00", confirmer: true });
    expect(r.texte).toContain("Ancien RDV");
    expect((await depot.bonsParNumero("1236"))[0]?.assignedTo).toEqual([DEMO.romain]);
  });
  it("retire un rendez-vous", async () => {
    const { o, depot } = monter();
    await o.retirer_rdv({ numero_bon: "1235", confirmer: true });
    const b = (await depot.bonsParNumero("1235"))[0];
    expect(b?.rdv).toBeNull();
    expect(b?.status).toBe("a_planifier");
  });
});

describe("urgence", () => {
  it("crée une urgence comme l'appli", async () => {
    const { o, depot } = monter();
    const base = {
      bailleur: "Erilia",
      rue: "3 rue de France",
      ville: "Nice",
      lieu: "logement_occupe" as const,
      locataire_nom: "Mme Dupont",
      objet: "Fuite sous l'évier",
      date: demain,
      heure: "16:00",
    };
    expect((await o.creer_urgence(base)).texte).toContain("APERÇU");
    await o.creer_urgence({ ...base, confirmer: true });
    const l = await depot.bonsOuverts(50);
    const u = l.find((w) => w.urgence);
    expect(u?.numeroBon).toBe("URG-20261215-180000");
    expect(u).toMatchObject({ createdBy: DEMO.ludwig, status: "planifie", delaiJours: 1, locataire: { nom: "Mme Dupont" } });
  });
  it("demande le locataire d'un logement occupé", async () => {
    const { o } = monter();
    await expect(
      o.creer_urgence({ bailleur: "Erilia", rue: "x", ville: "Nice", lieu: "logement_occupe", objet: "y" }),
    ).rejects.toThrow(/locataire/);
  });
  it("refuse un texte trop long (même limite que les règles)", async () => {
    const { o } = monter();
    await expect(
      o.creer_urgence({ bailleur: "Erilia", rue: "x", ville: "Nice", lieu: "parties_communes", objet: "y".repeat(5001) }),
    ).rejects.toThrow(/trop long/);
  });
});

describe("attestation", () => {
  it("technicien : garde le prix déjà posé par le bureau", async () => {
    const { o, depot } = monter();
    const l = { code: "SE1-4", designation: "x", quantite: 1, unite: "u", prixUnitaireHT: 7 };
    await depot.majDocument("r1", { lignes: [l] });
    const a = { id: "r1", lignes: [{ code: "SE1-4", quantite: 3 }, { code: "ME5-11", quantite: 1 }], confirmer: true };
    const apercu = await o.modifier_attestation({ ...a, confirmer: false });
    const version = Number(/version[^0-9]*(\d+)/i.exec(apercu.texte)?.[1]);
    await o.modifier_attestation({ ...a, version });
    const lignes = (await depot.document("r1"))?.lignes ?? [];
    expect(lignes[0]).toMatchObject({ quantite: 3, prixUnitaireHT: 7 });
    expect(lignes[1].prixUnitaireHT).toBeGreaterThan(0);
  });
  it("complète le brouillon ouvert avec les prix du BPU", async () => {
    const { o, depot } = monter();
    const a = {
      numero_bon: "1237",
      constat: "Treuil du volet du séjour cassé.",
      travaux_realises: "Remplacement du treuil, essais OK.",
      lignes: [
        { code: "SE1-4", quantite: 1 },
        { code: "me5-11", quantite: 1 },
      ],
    };
    const apercu = await o.rediger_attestation(a);
    // Technicien : jamais de prix ; bureau : prix du BPU
    expect(apercu.texte).not.toContain("€");
    expect((await o.chercher_codes_bpu({ bailleur: "Erilia" })).texte).not.toMatch(/€|%/);
    const bureau = monter("secretaire", DEMO.bureau).o;
    expect((await bureau.rediger_attestation(a)).texte).toContain("Total HT 155,00 €");
    expect((await bureau.rediger_attestation(a)).texte).toContain("TTC 170,50 €");
    expect((await bureau.chercher_codes_bpu({ bailleur: "Erilia" })).texte).toContain("€");
    await o.rediger_attestation({ ...a, confirmer: true, version: await versionDe(o.rediger_attestation(a)) });
    const r = await depot.document("r1");
    expect(r).toMatchObject({ totalHT: 155, totalTTC: 170.5, bpuId: "erilia-2027", status: "brouillon" });
    expect(r?.photos).toHaveLength(2);
    expect(r?.lignes[1]).toMatchObject({ code: "ME5-11", prixUnitaireHT: 115 });
  });
  it("crée un brouillon s'il n'y en a pas", async () => {
    const { o, depot } = monter();
    await o.rediger_attestation({
      numero_bon: "1235",
      constat: "c",
      travaux_realises: "t",
      lignes: [{ code: "ME2-7", quantite: 1 }],
      confirmer: true,
    });
    const docs = await depot.documentsDuBon("b2");
    expect(docs[0]).toMatchObject({ type: "attestation", authorId: DEMO.ludwig, status: "brouillon", totalHT: 100 });
  });
  it("technicien pas prévu sur le bon : pas de nouvelle attestation (N6)", async () => {
    const { o, depot } = monter("ouvrier", DEMO.romain);
    const a = { numero_bon: "1234", constat: "c", travaux_realises: "t", lignes: [{ code: "ME2-7", quantite: 1 }] };
    await expect(o.rediger_attestation({ ...a, confirmer: true })).rejects.toThrow(/pas prévu sur ce bon/);
    expect(await depot.documentsDuBon("b1")).toHaveLength(0);
    // le bureau, oui
    await monter("secretaire", DEMO.bureau).o.rediger_attestation({ ...a, confirmer: true });
  });
  it("bon sans bailleur : jamais le BPU d'un autre", async () => {
    const { o, depot } = monter("secretaire", DEMO.bureau);
    await depot.majBon("b2", { bailleur: "" });
    await expect(o.rediger_devis({ numero_bon: "1235", travaux_proposes: "t", lignes: [{ code: "SE1-4", quantite: 1 }] })).rejects.toThrow(/Pas de BPU/);
  });
  it("refuse un code absent du BPU", async () => {
    const { o } = monter();
    await expect(
      o.rediger_attestation({ numero_bon: "1235", constat: "c", travaux_realises: "t", lignes: [{ code: "XX9", quantite: 1 }] }),
    ).rejects.toThrow(/XX9/);
  });
  it("ne touche pas à un document validé ni au brouillon d'un autre", async () => {
    const { o, depot } = monter("ouvrier", DEMO.romain);
    await expect(o.modifier_attestation({ id: "r1", constat: "x" })).rejects.toThrow(/pas à toi/);
    await depot.majDocument("r1", { status: "finalise" });
    const l = monter();
    await l.depot.majDocument("r1", { status: "finalise" });
    await expect(l.o.modifier_attestation({ id: "r1", constat: "x" })).rejects.toThrow(/validé/);
  });
  it("modifie les codes d'un brouillon", async () => {
    const { o, depot } = monter();
    const m = { id: "r1", lignes: [{ code: "ME5-12", quantite: 2 }] };
    await expect(o.modifier_attestation({ ...m, confirmer: true })).rejects.toThrow(/aperçu/);
    await o.modifier_attestation({ ...m, confirmer: true, version: await versionDe(o.modifier_attestation(m)) });
    expect(await depot.document("r1")).toMatchObject({ totalHT: 150, totalTTC: 165 });
  });
});

describe("devis", () => {
  const a = {
    numero_bon: "1235",
    travaux_proposes: "Remplacement du treuil.",
    lignes: [{ code: "SE1-4", quantite: 1 }, { code: "ME5-11", quantite: 2 }],
  };
  it("aperçu, puis brouillon numéroté avec les prix du BPU", async () => {
    const { o, depot } = monter("secretaire", DEMO.bureau);
    const apercu = await o.rediger_devis(a);
    expect(apercu.texte).toContain("APERÇU");
    expect(apercu.texte).toContain("Total HT 270,00 €");
    expect(await depot.documentsDuBon("b2")).toHaveLength(0);
    const fait = await o.rediger_devis({ ...a, confirmer: true });
    expect(fait.texte).toContain("D1001");
    expect((await depot.documentsDuBon("b2"))[0]).toMatchObject({
      type: "devis",
      status: "brouillon",
      numeroDevis: "D1001",
      numeroDevisN: 1001,
      authorId: DEMO.bureau,
      dateIntervention: today,
      constat: "Fenêtre de la chambre qui ferme mal",
      totalHT: 270,
      totalTTC: 297,
    });
  });
  it("technicien : jamais de prix, et seulement sur ses bons", async () => {
    const { o } = monter();
    expect((await o.rediger_devis(a)).texte).not.toContain("€");
    expect((await o.rediger_devis({ ...a, confirmer: true })).texte).not.toContain("€");
    await expect(o.rediger_devis({ ...a, numero_bon: "1236" })).rejects.toThrow(/pas prévu sur ce bon/);
  });
  it("brouillon déjà là : complété, même n° ; un deuxième seulement sur demande", async () => {
    const { o, depot } = monter("secretaire", DEMO.bureau);
    await o.rediger_devis({ ...a, confirmer: true });
    // Brouillon arrivé entre l'aperçu et le « oui » : jamais réécrit sans avoir été montré
    await expect(o.rediger_devis({ ...a, constat: "Autre", confirmer: true })).rejects.toThrow(/aperçu/);
    const id = (await depot.documentsDuBon("b2"))[0].id;
    await depot.majDocument(id, { postes: [{ titre: "Cuisine", description: "Volet bloqué" }] });
    expect((await o.rediger_devis(a)).texte).toContain("effacés : Cuisine : Volet bloqué");
    await o.rediger_devis({ ...a, constat: "Autre", confirmer: true, version: await versionDe(o.rediger_devis(a)) });
    let l = await depot.documentsDuBon("b2");
    expect(l).toHaveLength(1);
    expect(l[0]).toMatchObject({ constat: "Autre", numeroDevis: "D1001" });
    await o.rediger_devis({ ...a, nouveau: true, confirmer: true });
    l = await depot.documentsDuBon("b2");
    expect(l.map((r) => r.numeroDevis)).toEqual(["D1001", "D1002"]);
    // Deux brouillons : lequel ?
    await expect(o.rediger_devis(a)).rejects.toThrow(/modifier_devis/);
  });
  it("devis déjà validé : jamais touché, nouveau devis seulement sur demande", async () => {
    const { o, depot } = monter("secretaire", DEMO.bureau);
    await o.rediger_devis({ ...a, confirmer: true });
    const id = (await depot.documentsDuBon("b2"))[0].id;
    await depot.majDocument(id, { status: "finalise" });
    await expect(o.rediger_devis({ ...a, confirmer: true })).rejects.toThrow(/nouveau = true/);
    await expect(o.modifier_devis({ id, constat: "x", confirmer: true })).rejects.toThrow(/validé/);
  });
  it("modifie un brouillon ; pas une attestation, ni le devis d'un autre", async () => {
    const { o, depot } = monter("secretaire", DEMO.bureau);
    await o.rediger_devis({ ...a, confirmer: true });
    const id = (await depot.documentsDuBon("b2"))[0].id;
    const m = { id, lignes: [{ code: "ME5-12", quantite: 2 }] };
    expect((await o.modifier_devis(m)).texte).toContain("APERÇU");
    expect((await depot.document(id))?.totalHT).toBe(270);
    await o.modifier_devis({ ...m, confirmer: true, version: await versionDe(o.modifier_devis(m)) });
    expect(await depot.document(id)).toMatchObject({ totalHT: 150, totalTTC: 165, numeroDevis: "D1001" });
    await expect(o.modifier_devis({ id: "r1", constat: "x" })).rejects.toThrow(/introuvable/);
    const romain = creerOutils(depot, { uid: DEMO.romain, role: "ouvrier" }, () => NOW);
    await expect(romain.modifier_devis({ id, constat: "x" })).rejects.toThrow(/pas à toi/);
  });
});

describe("modifié en même temps dans l'appli", () => {
  it("refuse d'écrire si le bon a changé depuis l'aperçu", async () => {
    const { depot, o } = monter("secretaire", DEMO.bureau);
    const apercu = await o.programmer_rdv({ numero_bon: "1234", date: demain, heure: "10:00", techniciens: ["Romain"] });
    const version = Number(/version (\d+)/.exec(apercu.texte)?.[1]);
    expect(Number.isFinite(version)).toBe(true);
    const b = (await depot.bonsParNumero("1234"))[0];
    await depot.majBon(b!.id, { notes: "changé au bureau", updatedAt: version + 1 });
    await expect(
      o.programmer_rdv({ numero_bon: "1234", date: demain, heure: "10:00", techniciens: ["Romain"], confirmer: true, version }),
    ).rejects.toBeInstanceOf(ModifieEntreTemps);
    const ok = await o.programmer_rdv({
      numero_bon: "1234",
      date: demain,
      heure: "10:00",
      techniciens: ["Romain"],
      confirmer: true,
      version: version + 1,
    });
    expect(ok.texte).toContain("C'est fait");
  });
});

describe("signalements", () => {
  it("réservés au patron", async () => {
    const { o } = monter("secretaire", DEMO.bureau);
    await expect(o.signalements({})).rejects.toThrow(Refus);
    await expect(o.traiter_signalement({ id: "sig1", statut: "fait", confirmer: true })).rejects.toThrow(Refus);
  });
  it("le patron liste ceux à regarder, voit le détail et la capture", async () => {
    const { o } = monter("admin");
    const l = await o.signalements({});
    expect(l.texte).toContain("[sig1] BUG");
    expect(l.texte).not.toContain("sig2");
    expect((await o.signalements({ tous: true })).texte).toContain("sig2");
    const d = await o.voir_signalement({ id: "sig1" });
    expect(d.texte).toContain("iPhone 15");
    expect(d.images).toHaveLength(1);
  });
  it("aperçu puis classement avec réponse", async () => {
    const { o, depot } = monter("admin");
    const ap = await o.traiter_signalement({ id: "sig1", statut: "fait", reponse: "Corrigé" });
    expect(ap.texte).toContain("APERÇU");
    expect((await depot.signalement("sig1"))?.statut).toBe("nouveau");
    await o.traiter_signalement({ id: "sig1", statut: "fait", reponse: "Corrigé", confirmer: true });
    const r = await depot.signalement("sig1");
    expect(r?.statut).toBe("fait");
    expect(r?.reponse).toBe("Corrigé");
    expect(r?.traiteLe).toBe(NOW);
  });
});

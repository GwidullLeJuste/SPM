/** Attestation de la montre : demandes vérifiées, droits, et parcours complet sur une base en mémoire. */
import type { Report, WorkOrder } from "../partage/models";

type Doc = Record<string, unknown>;
const base = new Map<string, Doc>();
let numero = 0;

const instantane = (chemin: string) => {
  const d = base.get(chemin);
  return { exists: !!d, id: chemin.split("/").pop()!, data: () => d && structuredClone(d), get: (k: string) => d?.[k] };
};
const doc = (chemin: string) => ({
  chemin,
  id: chemin.split("/").pop()!,
  get: async () => instantane(chemin),
  collection: (c: string) => collection(`${chemin}/${c}`),
});
const requete = (col: string, ok: (d: Doc) => boolean = () => true) => ({
  where: (k: string, op: string, v: unknown) =>
    requete(col, (d) => ok(d) && (op === "in" ? (v as unknown[]).includes(d[k]) : d[k] === v)),
  get: async () => ({
    docs: [...base.keys()]
      .filter((c) => c.startsWith(`${col}/`) && !c.slice(col.length + 1).includes("/") && ok(base.get(c)!))
      .map(instantane),
  }),
});
const collection = (col: string) => ({ ...requete(col), doc: (id = `n${++numero}`) => doc(`${col}/${id}`) });

jest.mock("firebase-admin/firestore", () => ({
  getFirestore: () => ({
    doc,
    collection,
    runTransaction: async (f: (t: unknown) => Promise<unknown>) => {
      const ecrits: (() => void)[] = [];
      const r = await f({
        get: (x: { get: () => Promise<unknown> }) => {
          if (ecrits.length) throw new Error("lecture après écriture");
          return x.get();
        },
        set: (d: { chemin: string }, v: Doc) => ecrits.push(() => base.set(d.chemin, v)),
        update: (d: { chemin: string }, v: Doc) =>
          ecrits.push(() => base.set(d.chemin, { ...base.get(d.chemin), ...v })),
      });
      ecrits.forEach((e) => e());
      return r;
    },
  }),
}));

import { lireRecu, Perimee, peutModifier, Refus, signatairesDuBon, type AttestationMontre, type Moi } from "./attestation";
import { traiter } from "./attestation-serveur";
import { jourIso } from "../connecteur/dates";

const moi: Moi = { uid: "u1", role: "ouvrier", nom: "Ludwig P" };
const trace = { largeur: 300, hauteur: 200, traits: [[1, 2, 3, 4, 5, 6, 7, 8, 9, 10]] };
const bon = {
  numeroBon: "4321",
  bailleur: "Erilia",
  residence: "Les Oliviers",
  adresse: { rue: "1 rue X", ville: "Nice" },
  lieuType: "logement_occupe",
  locataire: { nom: "Mme Durand", telephone: "0600000000" },
  objet: "Volet bloqué",
  status: "en_cours",
  assignedTo: ["u1"],
  createdBy: "bureau",
  rdv: { start: Date.UTC(2026, 11, 24, 9), end: Date.UTC(2026, 11, 24, 10) },
};

let etat: AttestationMontre;
const faire = async (d: Doc, qui = moi) => {
  const r = lireRecu({ bonId: "b1", id: etat?.id ?? "", version: etat?.version ?? 0, ...d });
  if (!r) throw new Error("demande refusée à la lecture");
  const rep = await traiter(r, qui);
  if ("codes" in rep) return rep;
  etat = rep;
  return rep;
};
const document = () => base.get(`reports/${etat.id}`) as unknown as Report;

beforeEach(() => {
  base.clear();
  etat = undefined as never;
  base.set("workOrders/b1", structuredClone(bon));
  base.set("bpu/erilia-2027", {
    bailleur: "Erilia",
    nom: "Nouveau BPU Erilia 2027",
    lignes: [
      { code: "ME5-12", designation: "Manivelle", unite: "U", prixHT: 12 },
      { code: "ME2-7", designation: "Remise en jeu volet roulant", unite: "U", prixHT: 90 },
    ],
  });
});

describe("demande de la montre", () => {
  const ok = { bonId: "b1", id: "", version: 0 };
  it("refuse ce qui n'est pas attendu", () => {
    for (const d of [
      null,
      { ...ok, type: "effacer" },
      { type: "ouvrir" },
      { ...ok, type: "texte", champ: "status", texte: "x" },
      { ...ok, type: "texte", champ: "constat", texte: "x".repeat(5001) },
      { ...ok, type: "photo", categorie: "avant", gopro: "../../x.JPG" },
      { ...ok, type: "quantite", rang: 0, quantite: Infinity },
      { ...ok, type: "avis", note: 6, texte: "" },
      { ...ok, type: "signer", qui: "autre", nom: "x", image: "https://exemple.fr/x.png" },
      { ...ok, type: "signer", qui: "autre", nom: "x", trace: { ...trace, traits: [[1, 2]] } },
      { ...ok, type: "signer", qui: "autre", nom: "x", trace: { ...trace, traits: [["<script>", 2]] } },
      { ...ok, type: "signer", qui: "autre", nom: "x", trace: { ...trace, traits: [[NaN, 2, 1, 1, 1, 1, 1, 1, 1, 1]] } },
    ])
      expect(lireRecu(d)).toBeNull();
  });

  it("fait l'image de la signature à partir des points", () => {
    const r = lireRecu({ ...ok, type: "signer", qui: "autre", nom: "x", trace });
    expect(r?.demande).toMatchObject({ image: expect.stringMatching(/^data:image\/svg\+xml/) });
  });

  it("serre l'image sur le tracé, même signé dans un coin de l'écran", () => {
    const coin = { largeur: 400, hauteur: 480, traits: [[100, 300, 200, 310, 250, 340, 280, 300, 300, 320]] };
    const r = lireRecu({ ...ok, type: "signer", qui: "autre", nom: "x", trace: coin });
    const svg = decodeURIComponent((r?.demande as { image: string }).image);
    expect(svg).toContain('viewBox="0 0 216 76"');
    expect(svg).toContain("M8 18L108 28");
  });
});

describe("saisies gardées sans réseau", () => {
  const cle = "6F9619FF-8B86-D011-B42D-00C04FC964FF";
  const cle2 = "7F9619FF-8B86-D011-B42D-00C04FC964FF";

  it("clé et heure contrôlées", () => {
    const ok = { bonId: "b1", id: "", version: 0, type: "etat", aReprendre: true };
    expect(lireRecu({ ...ok, cle, le: 5 })).toMatchObject({ cle, le: 5 });
    for (const d of [{ cle: "x" }, { cle: 5 }, { cle: "a/".repeat(20) }, { le: "hier" }, { le: Infinity }])
      expect(lireRecu({ ...ok, ...d })).toBeNull();
  });

  it("réponse perdue puis renvoi : enregistrée une seule fois, même à la création", async () => {
    await faire({ type: "ouvrir" });
    const avant = etat;
    await faire({ type: "code", code: "ME5-12", cle });
    const id = etat.id;
    etat = avant; // la montre n'a rien reçu
    await faire({ type: "code", code: "ME5-12", cle });
    expect(etat).toMatchObject({ id, lignes: [{ quantite: 1 }] });
    await faire({ type: "code", code: "ME5-12", cle: cle2 });
    expect(etat.lignes[0].quantite).toBe(2);
    expect([...base.keys()].filter((k) => k.startsWith("reports/"))).toHaveLength(1);
  });

  it("réponse perdue, puis modifiée ailleurs : signalé une fois, jamais enregistrée deux fois", async () => {
    await faire({ type: "ouvrir" });
    const avant = etat;
    await faire({ type: "code", code: "ME5-12", cle });
    base.set(`reports/${etat.id}`, { ...document(), constat: "ailleurs", updatedAt: etat.version + 5 });
    etat = avant;
    await expect(faire({ type: "code", code: "ME5-12", cle })).rejects.toThrow(Perimee);
    await faire({ type: "ouvrir" });
    await faire({ type: "code", code: "ME5-12", cle });
    expect(etat).toMatchObject({ constat: "ailleurs", lignes: [{ quantite: 1 }] });
  });

  it("clé déjà vue : un compte sans droit sur le bon reste refusé", async () => {
    await faire({ type: "code", code: "ME5-12", cle });
    await expect(faire({ type: "code", code: "ME5-12", cle }, { uid: "u9", role: "ouvrier", nom: "X" })).rejects.toThrow(Refus);
  });

  it("signature : heure de la saisie, jamais future ni trop ancienne", async () => {
    const h = Date.now() - 3_600_000;
    await faire({ type: "signer", qui: "locataire", nom: "", trace, le: h });
    expect(document().signature?.signedAt).toBe(h);
    for (const le of [Date.now() + 9e6, 5]) {
      await faire({ type: "signer", qui: "intervenant", nom: "", trace, le });
      expect(Math.abs(document().intervenant!.signedAt! - Date.now())).toBeLessThan(5000);
    }
  });

  it("quantité : suit le code si les lignes ont bougé, refusée s'il a disparu", async () => {
    await faire({ type: "code", code: "ME5-12" });
    await faire({ type: "code", code: "ME2-7" });
    await faire({ type: "quantite", rang: 0, quantite: 4, code: "ME2-7" });
    expect(etat.lignes.map((l) => l.quantite)).toEqual([1, 4]);
    await expect(faire({ type: "quantite", rang: 0, quantite: 4, code: "ABSENT" })).rejects.toThrow(Refus);
  });

  it("signataires de la tournée : ceux du bon, sans téléphone", () => {
    const l = signatairesDuBon(bon as unknown as WorkOrder);
    expect(l.map((x) => [x.cle, x.nom])).toEqual([["locataire", "Mme Durand"], ["autre", ""]]);
    expect(JSON.stringify(l)).not.toContain("0600000000");
  });
});

describe("droits", () => {
  it("bon d'un autre : refusé, même en lecture", async () => {
    base.set("workOrders/b1", { ...bon, assignedTo: ["u2"] });
    await expect(faire({ type: "ouvrir" })).rejects.toThrow(Refus);
  });

  it("brouillon signé d'un collègue : jamais repris par un technicien prévu sur le bon", () => {
    const r = { type: "attestation", status: "brouillon", authorId: "u2", signature: { image: "x" } } as Report;
    expect(peutModifier(r, bon as unknown as WorkOrder, moi)).toBe(false);
    expect(peutModifier({ ...r, signature: null }, bon as unknown as WorkOrder, moi)).toBe(true);
    expect(peutModifier({ ...r, status: "finalise", authorId: "u1" }, bon as unknown as WorkOrder, moi)).toBe(false);
  });

  it("signature d'un autre intervenant : gardée", async () => {
    await faire({ type: "texte", champ: "constat", texte: "x" });
    base.set(`reports/${etat.id}`, { ...document(), intervenant: { uid: "u2", nom: "Romain", image: "data:image/x", signedAt: 1 } });
    await expect(faire({ type: "signer", qui: "intervenant", nom: "", trace })).rejects.toThrow(/Romain/);
  });
});

describe("parcours", () => {
  it("ouvrir ne crée rien et reprend le bon", async () => {
    await faire({ type: "ouvrir" });
    expect(etat).toMatchObject({ id: "", validee: false, constat: "Volet bloqué", jaiSigne: false });
    expect([...base.keys()].some((k) => k.startsWith("reports/"))).toBe(false);
  });

  it("de A à Z, sans prix ni téléphone sur la montre", async () => {
    await faire({ type: "ouvrir" });
    await faire({ type: "texte", champ: "constat", texte: " Sangle cassée " });
    expect(document()).toMatchObject({ type: "attestation", authorId: "u1", constat: "Sangle cassée", dateIntervention: "2026-12-24" });
    const codes = (await faire({ type: "chercher", mots: "manivelle" })) as { codes: unknown[] };
    expect(codes.codes).toEqual([{ code: "ME5-12", designation: "Manivelle", unite: "U" }]);
    await faire({ type: "code", code: "ME5-12" });
    expect(etat.travaux).toMatch(/manivelle neuve/);
    await faire({ type: "code", code: "ME2-7" });
    expect(etat.travaux).toMatch(/Remise en jeu/); // suit les codes tant que rien n'est écrit
    await faire({ type: "texte", champ: "travaux", texte: "Mon texte" });
    await faire({ type: "quantite", rang: 1, quantite: 0 });
    expect(etat.travaux).toBe("Mon texte");
    await faire({ type: "photo", categorie: "apres", gopro: "100GOPRO/GOPR0001.JPG" });
    await faire({ type: "photo", categorie: "apres", gopro: "100GOPRO/GOPR0001.JPG" });
    expect(document().photos).toHaveLength(1);
    expect(document().photoPaths[0]).toMatch(new RegExp(`^reports/${etat.id}/photos/apres-u1-\\d+-\\w+\\.jpg$`));
    await faire({ type: "avis", note: 5, texte: "Merci" });
    await expect(faire({ type: "valider" })).rejects.toThrow(/la signature, votre signature/);
    await faire({ type: "signer", qui: "locataire", nom: "", trace });
    await faire({ type: "signer", qui: "intervenant", nom: "", trace });
    expect(etat.manques).toEqual([]);
    await faire({ type: "valider" });

    expect(etat.validee).toBe(true);
    expect(document()).toMatchObject({ status: "finalise", signature: { nom: "Mme Durand", signataire: "locataire" }, avisLocataire: { note: 5 } });
    expect(base.get("workOrders/b1")).toMatchObject({ status: "termine", updatedBy: "u1" });
    const versions = [...base].filter(([k]) => k.includes("/versions/")).map(([, v]) => v);
    expect(versions).toEqual([expect.objectContaining({ motif: "validation", savedBy: "u1" })]);
    expect(JSON.stringify([...base].filter(([k]) => k.startsWith("reports/")))).not.toMatch(/prixUnitaireHT|totalHT/);
    expect(JSON.stringify(etat)).not.toMatch(/prix|0600000000|data:image/);
    await expect(faire({ type: "texte", champ: "constat", texte: "x" })).rejects.toThrow(/Déjà validée/);
  });

  it("à reprendre : ce qui reste est exigé et le bon reste en cours", async () => {
    await faire({ type: "etat", aReprendre: true });
    expect(etat.manques).toContain("ce qui reste à faire");
    await faire({ type: "texte", champ: "reste", texte: "Poser la lame" });
    await faire({ type: "texte", champ: "travaux", texte: "Dépose" });
    await faire({ type: "signer", qui: "autre", nom: "M. Voisin", trace });
    await faire({ type: "signer", qui: "intervenant", nom: "", trace });
    await faire({ type: "photo", categorie: "apres", gopro: "100GOPRO/GOPR0001.JPG" });
    await faire({ type: "valider" });
    expect(base.get("workOrders/b1")).toMatchObject({ status: "en_cours" });
  });

  it("modifiée ailleurs entre-temps : rien n'est écrasé", async () => {
    await faire({ type: "texte", champ: "constat", texte: "ici" });
    base.set(`reports/${etat.id}`, { ...document(), constat: "ailleurs", updatedAt: etat.version + 5, updatedBy: "u9" });
    await expect(faire({ type: "texte", champ: "constat", texte: "encore" })).rejects.toThrow(Perimee);
    expect(document().constat).toBe("ailleurs");
    await faire({ type: "ouvrir" });
    await faire({ type: "texte", champ: "constat", texte: "relu" });
    expect([...base.keys()].filter((k) => k.includes("/versions/"))).toHaveLength(1);
  });

  it("deux créations en même temps : une seule attestation", async () => {
    await faire({ type: "ouvrir" });
    const vide = etat;
    await faire({ type: "texte", champ: "constat", texte: "un" });
    etat = vide;
    await expect(faire({ type: "texte", champ: "constat", texte: "deux" })).rejects.toThrow(Perimee);
  });

  it("jamais validée sans photo (choix de Ludwig 25/12)", async () => {
    await faire({ type: "texte", champ: "travaux", texte: "Fait" });
    await faire({ type: "signer", qui: "locataire", nom: "", trace });
    await faire({ type: "signer", qui: "intervenant", nom: "", trace });
    await expect(faire({ type: "valider" })).rejects.toThrow(/au moins une photo/);
    expect(document().status).not.toBe("finalise");
  });

  it("bon facturé : son statut ne bouge pas", async () => {
    base.set("workOrders/b1", { ...bon, status: "facture" });
    await faire({ type: "texte", champ: "travaux", texte: "Fait" });
    await faire({ type: "signer", qui: "locataire", nom: "", trace });
    await faire({ type: "signer", qui: "intervenant", nom: "", trace });
    await faire({ type: "photo", categorie: "apres", gopro: "100GOPRO/GOPR0001.JPG" });
    await faire({ type: "valider" });
    expect(base.get("workOrders/b1")?.status).toBe("facture");
  });

  const versions = () => [...base].filter(([k]) => k.includes("/versions/")).map(([, v]) => v as Doc & { data: Report });
  const valider = async (qui = moi) => {
    await faire({ type: "texte", champ: "travaux", texte: "Fait" }, qui);
    await faire({ type: "signer", qui: "locataire", nom: "", trace }, qui);
    if (!etat.jaiSigne) await faire({ type: "signer", qui: "intervenant", nom: "", trace }, qui);
    await faire({ type: "photo", categorie: "apres", gopro: "100GOPRO/GOPR0001.JPG" }, qui);
    await faire({ type: "valider" }, qui);
  };
  const rouvrir = async (de: Doc = {}) => {
    base.set(`reports/${etat.id}`, { ...document(), status: "brouillon", ...de });
    await faire({ type: "ouvrir" });
  };

  it("photos oubliées, même personne : l'ancienne version est remplacée", async () => {
    await valider();
    await rouvrir({ envoyeLe: 5, updatedBy: "secretaire" });
    await faire({ type: "photo", categorie: "avant", gopro: "100GOPRO/GOPR0002.JPG" });
    await faire({ type: "valider" });
    expect(versions()).toHaveLength(1);
    expect(versions()[0]).toMatchObject({ motif: "validation", savedBy: "u1", data: { photos: [{ kind: "apres" }, { kind: "avant" }] } });
    expect(document().revision).toBeUndefined();
    expect(document().aRenvoyer?.motif).toBe("Modifié après l'envoi.");
  });

  it("une autre personne : nouvelle version, l'ancienne reste telle quelle", async () => {
    await valider();
    await rouvrir();
    const autre: Moi = { uid: "u2", role: "admin", nom: "Romain" };
    await faire({ type: "texte", champ: "constat", texte: "corrigé" }, autre);
    await faire({ type: "valider" }, autre);
    expect(document().revision).toMatchObject({ n: 2, parNom: "Romain" });
    const v = versions();
    expect(v.filter((x) => x.motif === "validation").map((x) => [x.savedBy, x.data.constat])).toEqual([
      ["u1", "Volet bloqué"],
      ["u2", "corrigé"],
    ]);
    // Rouverte par le bureau : le technicien revoit la sienne, et ne peut pas écrire par-dessus
    await rouvrir();
    expect(etat).toMatchObject({ constat: "Volet bloqué", validee: true });
    await expect(faire({ type: "texte", champ: "constat", texte: "écrasé" })).rejects.toThrow(Refus);
    await expect(faire({ type: "texte", champ: "constat", texte: "écrasé", version: document().updatedAt })).rejects.toThrow(Refus);
    expect(document().constat).toBe("corrigé");
    // Le premier la rouvre lui-même et la reprend : troisième version, rien n'est réécrit
    await rouvrir({ updatedBy: "u1" });
    await faire({ type: "texte", champ: "constat", texte: "encore" });
    await faire({ type: "valider" });
    expect(document().revision?.n).toBe(3);
    expect(versions().filter((x) => x.motif === "validation")).toHaveLength(3);
  });

  it("deux attestations sur le bon : celle ouverte sur la montre reste la même", async () => {
    await faire({ type: "texte", champ: "constat", texte: "ici" });
    const id = etat.id;
    base.set("reports/autre", { ...document(), constat: "autre visite", updatedAt: etat.version + 50 });
    await faire({ type: "texte", champ: "constat", texte: "encore" });
    expect(etat).toMatchObject({ id, constat: "encore", date: "2026-12-24" });
    expect(base.get("reports/autre")?.constat).toBe("autre visite");
  });

  it("codes repris du devis accepté : le compte-rendu est déjà rempli", async () => {
    base.set("reports/d1", {
      type: "devis",
      workOrderId: "b1",
      status: "finalise",
      suiteDevis: "accepte",
      lignes: [{ code: "ME5-12", designation: "Manivelle", quantite: 1, unite: "U" }],
      photos: [],
      createdAt: 1,
      updatedAt: 1,
    });
    await faire({ type: "ouvrir" });
    expect(etat.lignes).toHaveLength(1);
    expect(etat.travaux).toMatch(/manivelle neuve/);
  });
});

describe("devis", () => {
  const devis = (d: Doc, qui = moi) => faire({ genre: "devis", ...d }, qui);
  const cle = "6F9619FF-8B86-D011-B42D-00C04FC964FF";
  beforeEach(() => base.set("compteurs/devis", { prochain: 1250 }));

  it("ni signature, ni avis, ni photo « après »", () => {
    const ok = { bonId: "b1", id: "", version: 0, genre: "devis" };
    for (const d of [
      { type: "etat", aReprendre: true },
      { type: "avis", note: 5, texte: "" },
      { type: "signer", qui: "autre", nom: "x", trace },
      { type: "texte", champ: "defauts", texte: "x" },
      { type: "photo", categorie: "apres", gopro: "100GOPRO/GOPR0001.JPG" },
      { type: "ouvrir", genre: "facture" },
    ])
      expect(lireRecu({ ...ok, ...d })).toBeNull();
    expect(lireRecu({ ...ok, type: "ouvrir" })).toMatchObject({ genre: "devis" });
  });

  it("de l'ouverture à la validation : numéro du compteur donné une seule fois, bon inchangé", async () => {
    await devis({ type: "ouvrir" });
    expect(etat).toMatchObject({ id: "", constat: "Volet bloqué", numero: "", manques: ["les travaux proposés", "au moins une ligne de prix", "au moins une photo"] });
    expect(base.get("compteurs/devis")).toEqual({ prochain: 1250 });
    const vide = etat;
    await devis({ type: "code", code: "ME5-12", cle });
    etat = vide; // réponse perdue
    await devis({ type: "code", code: "ME5-12", cle });
    expect(etat).toMatchObject({ numero: "D1250", lignes: [{ code: "ME5-12", quantite: 1 }], travaux: "" });
    expect(base.get("compteurs/devis")).toMatchObject({ prochain: 1251, dernierDevis: etat.id, updatedBy: "u1" });
    await expect(devis({ type: "valider" })).rejects.toThrow(/travaux proposés/);
    await devis({ type: "texte", champ: "travaux", texte: "Remplacer le tablier" });
    await devis({ type: "photo", categorie: "avant", gopro: "100GOPRO/GOPR0001.JPG" });
    await devis({ type: "valider" });
    expect(etat).toMatchObject({ validee: true, numero: "D1250" });
    const d = document();
    expect(d).toMatchObject({ type: "devis", status: "finalise", numeroDevis: "D1250", numeroDevisN: 1250, authorId: "u1", workOrderId: "b1" });
    for (const k of ["signature", "intervenant", "etatIntervention", "versionValidee", "contenuPar"]) expect(d).not.toHaveProperty(k);
    expect(JSON.stringify(d)).not.toContain("prixHT");
    expect(base.get("compteurs/devis")).toMatchObject({ prochain: 1251 });
    expect(base.get("workOrders/b1")!.status).toBe("en_cours");
    const versions = [...base].filter(([k]) => k.includes("/versions/"));
    expect(versions).toHaveLength(1);
    expect(versions[0][1]).toMatchObject({ motif: "validation", savedBy: "u1", data: { numeroDevis: "D1250" } });
    await expect(devis({ type: "code", code: "ME2-7" })).rejects.toThrow(/Devis déjà validé/);
  });

  it("commencé sans réseau : daté du jour de la saisie, pas de l'envoi", async () => {
    const hier = Date.now() - 86_400_000;
    await devis({ type: "texte", champ: "constat", texte: "x", cle, le: hier });
    expect(document().dateIntervention).toBe(jourIso(hier));
    expect(document().createdAt).toBeGreaterThan(hier);
  });

  it("numérotation pas réglée : brouillon gardé, validation refusée avec la raison", async () => {
    base.delete("compteurs/devis");
    await devis({ type: "code", code: "ME5-12" });
    await devis({ type: "texte", champ: "travaux", texte: "x" });
    await devis({ type: "photo", categorie: "avant", gopro: "100GOPRO/GOPR0001.JPG" });
    await expect(devis({ type: "valider" })).rejects.toThrow(/numérotation/);
    base.set("compteurs/devis", { prochain: 7 });
    await devis({ type: "valider" });
    expect(etat.numero).toBe("D7");
  });

  it("séparé de l'attestation du même bon ; brouillon d'un autre gardé dans l'historique", async () => {
    await faire({ type: "texte", champ: "constat", texte: "attestation" });
    const attestation = etat.id;
    etat = undefined as never;
    await devis({ type: "ouvrir" });
    expect(etat).toMatchObject({ id: "", constat: "Volet bloqué" });
    await devis({ type: "texte", champ: "constat", texte: "devis" });
    expect(etat.id).not.toBe(attestation);
    await devis({ type: "texte", champ: "constat", texte: "devis 2" });
    const versions = () => [...base.keys()].filter((k) => k.includes("/versions/")).length;
    expect(versions()).toBe(0);
    await devis({ type: "texte", champ: "constat", texte: "bureau" }, { uid: "s1", role: "secretaire", nom: "Bureau" });
    expect(versions()).toBe(1);
    expect(document()).toMatchObject({ authorId: "u1", updatedBy: "s1", constat: "bureau" });
    await expect(devis({ type: "ouvrir" }, { uid: "u9", role: "ouvrier", nom: "X" })).rejects.toThrow(Refus);
  });
});

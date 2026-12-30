/**
 * Attestations et devis relus sur la montre (option « Apple Watch »), et marqués envoyés au bailleur.
 * Mêmes droits que l'appli : chacun lit, le technicien revoit son attestation telle qu'il l'a validée,
 * seul le bureau marque « envoyé ». Aucun prix ne va sur la montre.
 */
import { getFirestore } from "firebase-admin/firestore";
import { getStorage } from "firebase-admin/storage";

import { groupeDe, groupesDocuments, lieuDocument, patchEnvoi, titreDocument } from "../partage/documents-envoi";
import { epochMsOuNull, normaliserDocument } from "../partage/donnees-sures";
import type { Report, ReportType, ReportVersion } from "../partage/models";
import { versionDuTechnicien } from "../partage/version-technicien";
import { Perimee, Refus, type Moi } from "./attestation";

type DemandeDocuments =
  | { type: "liste"; genre: ReportType }
  | { type: "lire"; id: string }
  /** `version` : updatedAt du document relu ; changé ailleurs depuis : rien n'est marqué */
  | { type: "envoi"; id: string; envoye: boolean; version: number };

const id = (v: unknown): v is string => typeof v === "string" && /^[A-Za-z0-9_-]{1,128}$/.test(v);

/** Lit une demande de la montre ; null si elle est mal formée */
export function lireDocuments(brut: unknown): DemandeDocuments | null {
  if (!brut || typeof brut !== "object") return null;
  const d = brut as Record<string, unknown>;
  switch (d.type) {
    case "liste":
      return d.genre === "attestation" || d.genre === "devis" ? { type: d.type, genre: d.genre } : null;
    case "lire":
      return id(d.id) ? { type: d.type, id: d.id } : null;
    case "envoi":
      return id(d.id) && typeof d.envoye === "boolean" && typeof d.version === "number" && Number.isFinite(d.version)
        ? { type: d.type, id: d.id, envoye: d.envoye, version: d.version }
        : null;
    default:
      return null;
  }
}

const UN_AN = 365 * 86_400_000;
/** Lignes montrées par groupe : au-delà, l'iPhone */
const PAR_GROUPE = 30;
const editeur = (m: Moi) => m.role !== "ouvrier";

/** Le serveur tourne en UTC : date de Nice */
const JOUR = new Intl.DateTimeFormat("fr-FR", { timeZone: "Europe/Paris", day: "2-digit", month: "2-digit", year: "numeric" });
const jourDe = (iso: string) => iso.split("-").reverse().join("/");
const nom = (r: Report) => (r.type === "devis" ? "Devis" : "Attestation");
const numero = (r: Report) => (r.type === "devis" && r.numeroDevis ? `Devis ${r.numeroDevis}` : r.numeroBon ? `Bon ${r.numeroBon}` : "");

function etat(r: Report): string {
  if (r.status === "brouillon") return "Brouillon";
  const le = epochMsOuNull(r.envoyeLe);
  if (r.status === "envoye") return le ? `Envoyé au bailleur le ${JOUR.format(le)}` : "Envoyé au bailleur";
  return r.aRenvoyer ? `À renvoyer au bailleur. ${r.aRenvoyer.motif ?? ""}`.trim() : "À envoyer au bailleur";
}

/** Liste de choix (types, lieux) en texte court ; jamais autre chose que du texte */
const liste = (l: unknown): string =>
  Array.isArray(l) ? l.filter((x): x is string => typeof x === "string").map((x) => x.trim()).filter(Boolean).join(", ") : "";

/** Contenu du document, une rubrique par titre ; les vides ne sont pas montrées */
function rubriques(r: Report): { titre: string; texte: string }[] {
  const devis = r.type === "devis";
  const l: [string, string | undefined][] = [
    ["Objet", r.objet],
    ["Type", liste(r.typesElement)],
    ["Lieu", liste(r.lieux)],
    ["Adresse", [r.residence, r.adresse?.rue, r.adresse?.ville].filter(Boolean).join(", ")],
    ["Défauts déjà présents", r.defautsConstates],
    ["Constat", r.constat],
    [devis ? "Travaux proposés" : "Travaux réalisés", r.travauxRealises],
    ...(r.postes ?? []).map((p): [string, string] => [p?.titre || "Poste", p?.description ?? ""]),
    ["Reste à faire", r.etatIntervention === "a_reprendre" ? r.resteAFaire || "À reprendre" : ""],
    ["Codes", r.lignes.map((x) => `${x.quantite} × ${[x.code, x.designation].filter(Boolean).join(" ")}`).join("\n")],
    [
      "Mesures",
      (r.mesures ?? [])
        .map((m) => [m?.element, [m?.largeur, m?.hauteur].filter(Boolean).join(" × "), m?.note].filter(Boolean).join(", "))
        .filter(Boolean)
        .join("\n"),
    ],
    ["Avis du locataire", [r.avisLocataire?.note ? `${r.avisLocataire.note} sur 5` : "", r.avisLocataire?.texte].filter(Boolean).join(". ")],
    ["Photos", r.photos?.length ? String(r.photos.length) : ""],
    ["Intervenant", r.intervenant?.nom ? `${r.intervenant.nom}${r.intervenant.image ? ", a signé" : ""}` : ""],
    ["Signé par", r.signature?.image ? r.signature.nom || "Signature sans nom" : ""],
  ];
  return l.flatMap(([titre, texte]) => {
    const t = typeof texte === "string" ? texte.trim() : "";
    return t ? [{ titre, texte: t }] : [];
  });
}

/** Photos prises depuis la montre et pas encore copiées : le PDF ne les contient pas */
async function surLaGopro(r: Report): Promise<number> {
  const chemins = (r.photos ?? []).filter((p) => p?.gopro && typeof p.path === "string" && p.path).map((p) => p.path);
  const la = await Promise.all(
    // Dans le doute (panne du stockage), la photo est comptée comme arrivée, comme dans l'appli
    chemins.map((c) => getStorage().bucket().file(c).exists().then(([x]) => x, () => true)),
  );
  return la.filter((x) => !x).length;
}

export async function traiterDocuments(d: DemandeDocuments, moi: Moi): Promise<object> {
  const db = getFirestore();
  const docs = db.collection("reports");

  if (d.type === "liste") {
    // Les 12 derniers mois, comme l'appli ; ni photos ni signatures à lire ici
    const s = await docs
      .where("type", "==", d.genre)
      .where("createdAt", ">=", Date.now() - UN_AN)
      .orderBy("createdAt", "desc")
      .select("type", "status", "numeroBon", "numeroDevis", "residence", "adresse", "locataire", "envoyeLe", "aRenvoyer", "dateIntervention", "createdAt", "updatedAt")
      .get();
    const tous = s.docs.map((x) => normaliserDocument(x.data(), x.id));
    const quand = (r: Report) => (r.status === "envoye" ? (epochMsOuNull(r.envoyeLe) ?? r.updatedAt) : r.updatedAt);
    return {
      groupes: groupesDocuments(editeur(moi)).flatMap((g) => {
        const l = tous.filter((r) => groupeDe(r) === g.id).sort((a, b) => quand(b) - quand(a));
        if (!l.length) return [];
        return [{
          id: g.id,
          titre: g.titre,
          total: l.length,
          documents: l.slice(0, PAR_GROUPE).map((r) => ({
            id: r.id,
            titre: titreDocument(r),
            lieu: lieuDocument(r),
            detail: [numero(r), jourDe(r.dateIntervention)].filter(Boolean).join(" · "),
            // Le technicien ne voit pas les retouches du bureau (version-technicien)
            aRenvoyer: editeur(moi) && r.status === "finalise" && !!r.aRenvoyer,
          })),
        }];
      }),
    };
  }

  const ref = docs.doc(d.id);
  if (d.type === "lire") {
    const s = await ref.get();
    if (!s.exists) throw new Refus("Document introuvable. Il a peut-être été supprimé.");
    const r = normaliserDocument(s.data(), s.id);
    let vue = r;
    if (!editeur(moi) && r.type === "attestation") {
      const v = await ref.collection("versions").where("savedBy", "==", moi.uid).where("motif", "==", "validation").get();
      const sienne = versionDuTechnicien(r, moi.uid, v.docs.map((x) => ({ ...x.data(), id: x.id }) as ReportVersion));
      if (sienne) vue = normaliserDocument(sienne, r.id);
    }
    const action = !editeur(moi) || r.status === "brouillon" ? "" : r.status === "envoye" ? "annuler" : "envoyer";
    return {
      id: r.id,
      titre: titreDocument(vue),
      sous: [nom(vue), numero(vue), jourDe(vue.dateIntervention)].filter(Boolean).join(" · "),
      etat: etat(vue),
      rubriques: rubriques(vue),
      version: r.updatedAt,
      action,
      surGopro: action === "envoyer" ? await surLaGopro(r) : 0,
    };
  }

  if (!editeur(moi)) throw new Refus("Le bureau marque les documents envoyés.");
  await db.runTransaction(async (t) => {
    const s = await t.get(ref);
    if (!s.exists) throw new Refus("Document introuvable. Il a peut-être été supprimé.");
    const r = normaliserDocument(s.data(), s.id);
    if (r.status === "brouillon") throw new Refus("Encore en brouillon : il faut d'abord le valider.");
    // Déjà fait (réponse perdue, ou quelqu'un d'autre)
    if ((r.status === "envoye") === d.envoye) return;
    if (r.updatedAt !== d.version) throw new Perimee();
    const quand = Math.max(Date.now(), r.updatedAt + 1);
    t.update(ref, { ...patchEnvoi(d.envoye, quand), updatedAt: quand, updatedBy: moi.uid });
  });
  return { ok: true };
}

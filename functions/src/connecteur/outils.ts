/**
 * Ce que Claude ou ChatGPT peut faire avec le connecteur, au nom du compte connecté.
 *
 * Les droits reprennent ceux de l'appli (firestore.rules) : l'Admin SDK passe outre les règles,
 * donc chaque écriture est vérifiée ici. Une écriture ne se fait que si `confirmer` est vrai :
 * sans lui, l'outil renvoie un aperçu, que l'assistant montre avant de demander « je valide ? ».
 * Les signatures, l'envoi au bailleur et la validation des documents restent dans l'appli.
 */
import type {
  AppUser,
  Bpu,
  BpuLine,
  ContactSurPlace,
  LieuType,
  Report,
  ReportLine,
  WorkOrder,
  WorkOrderStatus,
} from "../partage/models";
import { cheminDuDocument, cheminSous } from "../shared/chemins";
import type { RoleMontre } from "../montre/regles";
import {
  creneauLisible,
  debutJour,
  heure,
  jourIso,
  jourLisible,
  numeroUrgence,
  parisVersMs,
  plusJours,
} from "./dates";
import { ModifieEntreTemps, type Depot, type Photo, type Signalement } from "./depot";

export type Moi = { uid: string; role: RoleMontre };
export type Resultat = { texte: string; images?: Photo[] };

/** Demande refusée : le message est dit tel quel à la personne. */
export class Refus extends Error {}

const TVA_DEFAUT = 10;
const DUREE_DEFAUT = 60;
const MAX_PHOTOS = 6;

const STATUTS: Record<WorkOrderStatus, string> = {
  a_planifier: "à planifier",
  planifie: "planifié",
  en_cours: "en cours",
  termine: "terminé",
  devis_a_faire: "devis à faire",
  a_regulariser: "à régulariser",
  facture: "facturé",
  paye: "payé",
  annule: "annulé",
};

const LIEUX: Record<LieuType, string> = {
  logement_occupe: "logement occupé",
  logement_vide: "logement vide",
  parties_communes: "parties communes",
};

/** Version de la fiche lue (updatedAt), donnée dans l'aperçu et vérifiée à l'écriture. */
function verifierVersion(lu: { updatedAt?: number }, attendue?: number): number {
  const v = lu.updatedAt ?? 0;
  if (attendue !== undefined && attendue !== v) throw new ModifieEntreTemps();
  return v;
}
/**
 * Document déjà là : version de l'aperçu obligatoire. Sans elle, un brouillon ouvert par un collègue
 * entre l'aperçu et le « oui » serait réécrit sans que la personne l'ait vu.
 */
function versionDocument(lu: Report, attendue?: number): number {
  if (attendue === undefined)
    throw new Refus("Un brouillon existe déjà : rien n'a été enregistré. Refais l'aperçu sans confirmer, montre-le, puis renvoie sa version.");
  return verifierVersion(lu, attendue);
}
const ligneVersion = (lu: { updatedAt?: number }) =>
  `(version ${lu.updatedAt ?? 0} : à renvoyer avec confirmer = true)`;

const APERCU =
  "APERÇU : rien n'est encore enregistré. Montre ceci à la personne et demande-lui de valider. " +
  "Rappelle l'outil avec confirmer = true seulement après son « oui ».";

const normaliser = (s: string) =>
  s
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();

const arrondi = (n: number) => Math.round(n * 100) / 100;
const euros = (n: number) => `${arrondi(n).toFixed(2).replace(".", ",")} €`;

function totaux(lignes: Pick<ReportLine, "quantite" | "prixUnitaireHT">[], taux: number) {
  const totalHT = arrondi(lignes.reduce((s, l) => s + arrondi((l.quantite || 0) * (l.prixUnitaireHT || 0)), 0));
  return { totalHT, totalTTC: arrondi(totalHT + arrondi((totalHT * taux) / 100)) };
}

const estEditeur = (m: Moi) => m.role === "admin" || m.role === "secretaire";

/** Libellé du compte : jamais de rôle « patron » donné à un technicien de terrain. */
function libelleRole(u: AppUser): string {
  if (u.role === "ouvrier" || u.technicien) return "technicien";
  return u.role === "secretaire" || u.afficheSecretaire ? "secrétaire" : "bureau";
}

const estTechnicien = (u: AppUser) => u.active !== false && (u.role === "ouvrier" || u.technicien === true);

export function creerOutils(depot: Depot, moi: Moi, maintenant: () => number = Date.now) {
  let cacheUsers: AppUser[] | null = null;
  const users = async () => (cacheUsers ??= await depot.utilisateurs());
  const nomDe = async (uid: string) => (await users()).find((u) => u.uid === uid)?.displayName || "?";
  const noms = async (uids: string[]) =>
    uids.length ? (await Promise.all(uids.map(nomDe))).join(", ") : "personne";

  /** « Romain », « moi » -> uid d'un technicien actif */
  async function technicien(nom: string): Promise<AppUser> {
    const n = normaliser(nom);
    const l = await users();
    if (n === "moi") {
      const u = l.find((x) => x.uid === moi.uid);
      if (u) return u;
    }
    const trouves = l.filter(
      (u) => u.active !== false && (normaliser(u.displayName) === n || normaliser(u.displayName).split(" ")[0] === n),
    );
    if (trouves.length !== 1) {
      const tech = l.filter(estTechnicien).map((u) => u.displayName);
      throw new Refus(
        trouves.length
          ? `Plusieurs comptes s'appellent « ${nom} ». Précise le nom complet.`
          : `Personne ne s'appelle « ${nom} ». Techniciens : ${tech.join(", ") || "aucun"}.`,
      );
    }
    return trouves[0];
  }

  /** Bon par son n° ; deux bailleurs peuvent avoir le même n° : il faut alors préciser le bailleur. */
  async function bonExige(numero: string, bailleur?: string): Promise<WorkOrder> {
    const tous = await depot.bonsParNumero(numero);
    if (!tous.length) throw new Refus(`Aucun bon n° ${numero}. Vérifie le numéro (ou cherche avec chercher_bons).`);
    const b = normaliser(bailleur ?? "");
    const l = b && tous.length > 1 ? tous.filter((w) => normaliser(w.bailleur ?? "").includes(b)) : tous;
    if (l.length === 1) return l[0];
    const bailleurs = [...new Set(tous.map((w) => w.bailleur || "bailleur ?"))].join(", ");
    throw new Refus(`Plusieurs bons portent le n° ${numero} (${bailleurs}). Redemande en précisant le bailleur.`);
  }

  async function bonLisible(w: WorkOrder, detail = false): Promise<string> {
    const l = [
      `Bon ${w.numeroBon}${w.urgence ? " (urgence)" : ""} · ${w.bailleur || "bailleur ?"}${w.residence ? ` · ${w.residence}` : ""}`,
      `  Adresse : ${w.adresse.rue}, ${w.adresse.codePostal ?? ""} ${w.adresse.ville}`.replace(/ +/g, " "),
      `  ${w.lieuType === "parties_communes" ? `Endroit : ${w.endroit || "parties communes"}` : `Locataire : ${w.locataire?.nom ?? "aucun (" + LIEUX[w.lieuType] + ")"}${w.locataire?.telephone ? ` · ${w.locataire.telephone}` : ""}`}`,
      `  Objet : ${w.objet || "?"}`,
      `  Statut : ${STATUTS[w.status] ?? w.status}${w.dateEcheance ? ` · échéance ${w.dateEcheance}` : ""}`,
      `  RDV : ${w.rdv ? `${creneauLisible(w.rdv)} avec ${await noms(w.assignedTo)}` : "pas de rendez-vous"}`,
    ];
    if (detail) {
      if (w.contactSurPlace) l.push(`  Gestionnaire : ${w.contactSurPlace.nom}${w.contactSurPlace.telephone ? ` · ${w.contactSurPlace.telephone}` : ""}`);
      if (w.notes) l.push(`  Notes : ${w.notes}`);
    }
    return l.join("\n");
  }

  /** Planifier ou retirer un RDV : mêmes limites que l'appli. */
  function peutPlanifier(w: WorkOrder) {
    if (["facture", "paye", "annule"].includes(w.status))
      throw new Refus(`Le bon ${w.numeroBon} est ${STATUTS[w.status]} : on ne touche plus à son rendez-vous depuis le chat.`);
    if (w.status === "a_regulariser" && !estEditeur(moi))
      throw new Refus(`Le bon ${w.numeroBon} est à régulariser : c'est le bureau qui le replanifie.`);
  }

  function peutModifierDocument(r: Report) {
    if (r.status !== "brouillon")
      throw new Refus(
        `Ce document est déjà ${r.status === "envoye" ? "envoyé" : "validé"} : modifie-le dans l'appli (une nouvelle version sera gardée).`,
      );
    const intervenant = r.intervenant?.uid === moi.uid;
    if (!estEditeur(moi) && r.authorId !== moi.uid && !intervenant)
      throw new Refus("Ce brouillon n'est pas à toi : ton compte ne peut pas le modifier.");
  }

  /** Nouveau document : seulement sur un bon où l'on est prévu ou qu'on a créé (comme firestore.rules, N6) */
  function peutCreerDocument(w: WorkOrder) {
    if (!estEditeur(moi) && !(w.assignedTo ?? []).includes(moi.uid) && w.createdBy !== moi.uid)
      throw new Refus(`Tu n'es pas prévu sur ce bon : ajoute-toi au bon ${w.numeroBon} dans l'appli, puis recommence.`);
  }

  /** Brouillon vide rempli avec les infos du bon (comme reportFromWorkOrder dans l'appli) */
  const documentDuBon = (w: WorkOrder, type: Report["type"], t: number): Omit<Report, "id"> => ({
    type,
    workOrderId: w.id,
    numeroBon: w.numeroBon,
    bailleur: w.bailleur,
    residence: w.residence,
    adresse: { ...w.adresse },
    lieuType: w.lieuType,
    locataire: w.locataire ? { ...w.locataire } : null,
    gestionnaire: (w.contactSurPlace as ContactSurPlace | null | undefined) ?? null,
    objet: w.objet,
    dateIntervention: jourIso(t),
    constat: "",
    travauxRealises: "",
    lignes: [],
    tauxTVA: TVA_DEFAUT,
    totalHT: 0,
    totalTTC: 0,
    photoPaths: [],
    status: "brouillon",
    authorId: moi.uid,
    createdAt: t,
    updatedAt: t,
  });

  /** BPU du bailleur (le plus récent, vérifié d'abord) */
  async function bpuDe(bailleur: string): Promise<Bpu | null> {
    const b = normaliser(bailleur);
    if (!b) return null; // sinon « contient » serait vrai pour tous : BPU d'un autre bailleur
    const l = (await depot.bpus()).filter((x) => {
      const n = normaliser(x.bailleur);
      return !!n && (n.includes(b) || b.includes(n));
    });
    l.sort((x, y) => Number(!!x.aVerifier) - Number(!!y.aVerifier) || y.id.localeCompare(x.id));
    return l[0] ?? null;
  }

  async function lignesBpu(bailleur: string, demandees: { code: string; quantite: number }[]) {
    const bpu = await bpuDe(bailleur);
    if (!bpu) throw new Refus(`Pas de BPU pour ${bailleur || "ce bon (bailleur vide)"} dans l'appli : ajoute les lignes dans l'appli.`);
    const lignes: ReportLine[] = demandees.map((d) => {
      const l: BpuLine | undefined = bpu.lignes.find((x) => normaliser(x.code) === normaliser(d.code));
      if (!l) throw new Refus(`Code ${d.code} absent du ${bpu.nom}. Cherche le bon code avec chercher_codes_bpu.`);
      if (l.prixHT == null) throw new Refus(`Le code ${l.code} est une majoration en % : ajoute-le dans l'appli.`);
      if (!(d.quantite > 0)) throw new Refus(`Quantité invalide pour ${l.code}.`);
      return { code: l.code, designation: l.designation, quantite: d.quantite, unite: l.unite, prixUnitaireHT: l.prixHT };
    });
    return { bpu, lignes };
  }

  const lignesLisibles = (lignes: ReportLine[], taux: number) => {
    // Prix : bureau seul, comme dans l'appli
    if (!estEditeur(moi))
      return lignes.map((l) => `  - ${l.code ?? ""} ${l.designation} : ${l.quantite} ${l.unite ?? ""}`).join("\n");
    const t = totaux(lignes, taux);
    return [
      ...lignes.map((l) => `  - ${l.code ?? ""} ${l.designation} : ${l.quantite} ${l.unite ?? ""} × ${euros(l.prixUnitaireHT)} = ${euros(l.quantite * l.prixUnitaireHT)}`),
      `  Total HT ${euros(t.totalHT)} · TVA ${taux} % · TTC ${euros(t.totalTTC)}`,
    ].join("\n");
  };

  /** Postes d'un devis (titres, descriptions tapés dans l'appli) perdus quand on remplace les lignes */
  const postesPerdus = (r: Report | null) =>
    r?.postes?.length
      ? `\nAttention, les postes écrits dans l'appli seront effacés : ${r.postes.map((p) => [p.titre, p.description].filter(Boolean).join(" : ") || "(vide)").join(" ; ")}`
      : "";

  async function documentLisible(r: Report): Promise<string> {
    const devis = r.type === "devis";
    return [
      `${devis ? `Devis ${r.numeroDevis ?? "(sans n° pour l'instant)"}` : "Attestation"} (id ${r.id}) · bon ${r.numeroBon} · ${r.status}`,
      `  ${devis ? "Fait le" : "Intervention du"} ${r.dateIntervention}${r.intervenant ? ` par ${r.intervenant.nom}` : ""}`,
      `  Constat : ${r.constat || "(vide)"}`,
      `  Travaux ${devis ? "proposés" : "réalisés"} : ${r.travauxRealises || "(vide)"}`,
      r.defautsConstates ? `  Défauts déjà présents : ${r.defautsConstates}` : "",
      r.etatIntervention === "a_reprendre" ? `  À reprendre : ${r.resteAFaire ?? ""}` : "",
      `  Lignes :${r.lignes.length ? "\n" + lignesLisibles(r.lignes, r.tauxTVA) : " aucune"}`,
      `  Photos : ${(r.photos ?? []).length || r.photoPaths.length} ${devis ? "" : ` · Signé : ${r.signature ? "oui" : "non"}`}`,
    ]
      .filter(Boolean)
      .join("\n");
  }

  /** Conflits (même technicien, même heure) et absences pour un créneau */
  async function verifierCreneau(slot: { start: number; end: number }, uids: string[], sauf?: string) {
    const jour = jourIso(slot.start);
    // Motif (congés / maladie) : donnée de santé, dit seulement au bureau
    const absents = (await depot.absences(jour, jour, estEditeur(moi))).filter((a) => uids.includes(a.uid));
    if (absents.length) {
      const a = absents[0];
      const motif = a.motif ? `${a.motif === "maladie" ? "maladie" : "congés"} ` : "";
      throw new Refus(
        `${await noms(absents.map((x) => x.uid))} est absent ce jour-là (${motif}du ${a.du} au ${a.au}). Choisis un autre jour ou un autre technicien.`,
      );
    }
    const debut = debutJour(jour) as number;
    const plage = { debut, fin: debut + 86_400_000 + 3_600_000 };
    const [bons, evts] = await Promise.all([depot.bonsDansPlage(plage), depot.evenementsDansPlage(plage)]);
    const chevauche = (s: { start: number; end: number }) => s.start < slot.end && slot.start < s.end;
    const avertissements: string[] = [];
    for (const b of bons) {
      if (b.id === sauf || !b.rdv || !chevauche(b.rdv)) continue;
      const communs = b.assignedTo.filter((u) => uids.includes(u));
      if (communs.length) avertissements.push(`Attention : ${await noms(communs)} a déjà le bon ${b.numeroBon} de ${heure(b.rdv.start)} à ${heure(b.rdv.end)}.`);
    }
    for (const e of evts) {
      if (!chevauche(e.rdv)) continue;
      const communs = e.assignedTo.length ? e.assignedTo.filter((u) => uids.includes(u)) : uids;
      if (communs.length) avertissements.push(`Attention : ${await noms(communs)} a déjà « ${e.titre} » de ${heure(e.rdv.start)} à ${heure(e.rdv.end)}.`);
    }
    return avertissements;
  }

  function lireCreneau(date: string, h: string, minutes?: number) {
    const start = parisVersMs(date, h);
    if (start == null) throw new Refus(`Date ou heure invalide (« ${date} » « ${h} »). Format : 2026-12-16 et 10:00.`);
    const duree = minutes ?? DUREE_DEFAUT;
    if (!(duree >= 15 && duree <= 600)) throw new Refus("Durée entre 15 minutes et 10 heures.");
    if (start < maintenant() - 86_400_000) throw new Refus("Ce jour est déjà passé.");
    return { start, end: start + duree * 60_000 };
  }

  /** Signalements : le patron seul (comme l'écran « Signaler ou proposer » de l'appli). */
  function patronSeul() {
    if (moi.role !== "admin") throw new Refus("Les signalements (bugs, modifications) sont réservés au patron.");
  }

  const signalementLisible = (r: Signalement, detail = false) => {
    const c = r.contexte ?? {};
    const l = [
      `[${r.id}] ${r.type === "bug" ? "BUG" : "MODIFICATION"} · ${STATUTS_SIGNALEMENT[r.statut] ?? r.statut} · ${r.auteurNom || "?"} · ${jourLisible(r.createdAt)} ${heure(r.createdAt)}`,
      `  ${detail ? r.texte : r.texte.length > 300 ? `${r.texte.slice(0, 299)}…` : r.texte}`,
    ];
    if (detail) {
      l.push(`  Appareil : ${[c.appareil, c.plateforme, c.version && `version ${c.version}`].filter(Boolean).join(" · ") || "?"}`);
      l.push(`  Capture jointe : ${r.photo ? "oui (ci-dessous)" : "non"}`);
    }
    if (r.reponse) l.push(`  Réponse déjà donnée : ${r.reponse}`);
    return l.join("\n");
  };

  return {
    async qui_suis_je(): Promise<Resultat> {
      const u = (await users()).find((x) => x.uid === moi.uid);
      const t = maintenant();
      return {
        texte: [
          `Compte connecté : ${u?.displayName ?? "?"} (${u ? libelleRole(u) : moi.role}).`,
          `Nous sommes ${jourLisible(t)}, il est ${heure(t)} (heure de Nice).`,
          "Ce compte peut : voir l'agenda et les bons, programmer ou déplacer un rendez-vous, créer une urgence, rédiger un brouillon d'attestation ou de devis.",
          "Restent dans l'appli : signatures, validation et envoi au bailleur, ajout de photos, factures.",
        ].join("\n"),
      };
    },

    async techniciens(): Promise<Resultat> {
      const l = (await users()).filter((u) => u.active !== false);
      return {
        texte: l.map((u) => `- ${u.displayName} (${libelleRole(u)})`).join("\n") || "Aucun compte.",
      };
    },

    async agenda(a: { du: string; au?: string; technicien?: string }): Promise<Resultat> {
      const debut = debutJour(a.du);
      const finJour = a.au ?? a.du;
      const fin = debutJour(plusJours(finJour, 1));
      if (debut == null || fin == null || fin <= debut) throw new Refus("Dates invalides. Format : 2026-12-16.");
      if (fin - debut > 31 * 86_400_000) throw new Refus("31 jours au plus à la fois.");
      const filtre = a.technicien ? (await technicien(a.technicien)).uid : null;
      const [bons, evts, abs] = await Promise.all([
        depot.bonsDansPlage({ debut, fin }),
        depot.evenementsDansPlage({ debut, fin }),
        depot.absences(a.du, finJour),
      ]);
      const lignes: { t: number; s: string }[] = [];
      for (const b of bons) {
        if (!b.rdv || (filtre && !b.assignedTo.includes(filtre))) continue;
        lignes.push({
          t: b.rdv.start,
          s: `${jourLisible(b.rdv.start)} ${heure(b.rdv.start)}-${heure(b.rdv.end)} · bon ${b.numeroBon} · ${b.adresse.rue}, ${b.adresse.ville} · ${b.locataire?.nom ?? b.endroit ?? ""} · ${b.objet} · ${await noms(b.assignedTo)} · ${STATUTS[b.status]}`,
        });
      }
      for (const e of evts) {
        if (filtre && e.assignedTo.length && !e.assignedTo.includes(filtre)) continue;
        lignes.push({
          t: e.rdv.start,
          s: `${jourLisible(e.rdv.start)} ${heure(e.rdv.start)}-${heure(e.rdv.end)} · ${e.titre}${e.lieu ? ` · ${e.lieu}` : ""} · ${e.assignedTo.length ? await noms(e.assignedTo) : "tout le monde"}`,
        });
      }
      lignes.sort((x, y) => x.t - y.t);
      const absences = await Promise.all(
        abs.filter((x) => !filtre || x.uid === filtre).map(async (x) => `- ${await nomDe(x.uid)} absent du ${x.du} au ${x.au}`),
      );
      return {
        texte: [
          lignes.length ? lignes.map((l) => `- ${l.s}`).join("\n") : "Aucun rendez-vous sur cette période.",
          absences.length ? `Absences :\n${absences.join("\n")}` : "",
        ]
          .filter(Boolean)
          .join("\n\n"),
      };
    },

    async chercher_bons(a: { texte?: string; seulement_a_planifier?: boolean }): Promise<Resultat> {
      const mots = normaliser(a.texte ?? "").split(" ").filter(Boolean);
      const l = (await depot.bonsOuverts(400)).filter((w) => {
        if (a.seulement_a_planifier && w.status !== "a_planifier") return false;
        const tout = normaliser(
          [w.numeroBon, w.bailleur, w.residence, w.adresse.rue, w.adresse.ville, w.locataire?.nom, w.endroit, w.objet].join(" "),
        );
        return mots.every((m) => tout.includes(m));
      });
      if (!l.length) return { texte: "Aucun bon ouvert ne correspond." };
      const montres = l.slice(0, 15);
      const textes = await Promise.all(montres.map((w) => bonLisible(w)));
      return {
        texte: textes.join("\n\n") + (l.length > montres.length ? `\n\n… et ${l.length - montres.length} autres : précise la recherche.` : ""),
      };
    },

    async voir_bon(a: { numero_bon: string; bailleur?: string }): Promise<Resultat> {
      const w = await bonExige(a.numero_bon, a.bailleur);
      const docs = await depot.documentsDuBon(w.id);
      const textes = await Promise.all(docs.map(documentLisible));
      return {
        texte: [await bonLisible(w, true), docs.length ? `Documents :\n${textes.join("\n")}` : "Aucun document (attestation, devis) pour ce bon."].join("\n\n"),
      };
    },

    async chercher_codes_bpu(a: { bailleur: string; mots?: string }): Promise<Resultat> {
      const bpu = await bpuDe(a.bailleur);
      if (!bpu) throw new Refus(`Pas de BPU pour « ${a.bailleur} » dans l'appli.`);
      const mots = normaliser(a.mots ?? "").split(" ").filter(Boolean);
      const l = bpu.lignes.filter((x) => mots.every((m) => normaliser(`${x.code} ${x.designation} ${x.section ?? ""}`).includes(m)));
      const montres = l.slice(0, 40);
      return {
        texte: [
          `${bpu.nom}${bpu.aVerifier ? " (lu automatiquement : à vérifier)" : ""} :`,
          ...montres.map((x) => `- ${x.code} · ${x.designation} · ${x.unite}${estEditeur(moi) ? ` · ${x.prixHT == null ? `${x.pourcent ?? "?"} %` : euros(x.prixHT)}` : ""}`),
          l.length > montres.length ? `… ${l.length - montres.length} autres lignes : ajoute des mots.` : "",
          l.length ? "" : "Aucune ligne ne correspond.",
        ]
          .filter(Boolean)
          .join("\n"),
      };
    },

    async photos_du_bon(a: { numero_bon: string; bailleur?: string }): Promise<Resultat> {
      const w = await bonExige(a.numero_bon, a.bailleur);
      const docs = await depot.documentsDuBon(w.id);
      const quoi = { defaut: "défaut déjà présent", avant: "avant", apres: "après" } as const;
      // Seulement les photos rangées sous le document lui-même (reports/{id}/…)
      const liste = docs.flatMap((r) =>
        (r.photos?.length ? r.photos : (r.photoPaths ?? []).map((path) => ({ path, kind: undefined, legende: undefined })))
          .filter((p) => cheminDuDocument(p.path, r.id))
          .map((p) => ({
            path: p.path,
            legende: [p.kind ? quoi[p.kind] : "", p.legende ?? ""].filter(Boolean).join(" · ") || "photo",
          })),
      );
      if (!liste.length) return { texte: `Pas de photo sur le bon ${w.numeroBon}. Prends-les dans l'appli (attestation du bon), puis redemande.` };
      const images: Photo[] = [];
      for (const p of liste.slice(0, MAX_PHOTOS)) {
        const ph = await depot.photo(p.path).catch(() => null);
        if (ph) images.push({ legende: p.legende, ...ph });
      }
      return {
        texte:
          `${images.length} photo(s) du bon ${w.numeroBon} : ${images.map((i, n) => `${n + 1}. ${i.legende}`).join(" ; ")}` +
          (liste.length > MAX_PHOTOS ? ` (les ${MAX_PHOTOS} premières sur ${liste.length})` : ""),
        images,
      };
    },

    async programmer_rdv(a: {
      numero_bon: string;
      bailleur?: string;
      date: string;
      heure: string;
      duree_minutes?: number;
      techniciens?: string[];
      confirmer?: boolean;
      version?: number;
    }): Promise<Resultat> {
      const w = await bonExige(a.numero_bon, a.bailleur);
      peutPlanifier(w);
      const slot = lireCreneau(a.date, a.heure, a.duree_minutes);
      let uids = w.assignedTo;
      if (a.techniciens?.length) uids = (await Promise.all(a.techniciens.map(technicien))).map((u) => u.uid);
      if (!uids.length) {
        const u = (await users()).find((x) => x.uid === moi.uid);
        if (u && estTechnicien(u)) uids = [moi.uid];
        else throw new Refus("Avec quel technicien ? Donne son prénom.");
      }
      uids = [...new Set(uids)];
      const avert = await verifierCreneau(slot, uids, w.id);
      const avant = w.rdv ? `Ancien RDV : ${creneauLisible(w.rdv)} avec ${await noms(w.assignedTo)}.\n` : "";
      const resume = `${avant}${w.rdv ? "Nouveau" : "RDV"} : ${creneauLisible(slot)} avec ${await noms(uids)}.\nBon ${w.numeroBon} · ${w.adresse.rue}, ${w.adresse.ville} · ${w.locataire?.nom ?? w.endroit ?? ""} · ${w.objet}`;
      if (!a.confirmer) return { texte: [APERCU, resume, ...avert, ligneVersion(w)].join("\n") };
      await depot.majBon(
        w.id,
        { rdv: slot, assignedTo: uids, status: "planifie", updatedAt: maintenant(), updatedBy: moi.uid },
        verifierVersion(w, a.version),
      );
      return {
        texte: `C'est fait. ${resume}\nLe technicien reçoit la notification de l'appli comme d'habitude.${avert.length ? "\n" + avert.join("\n") : ""}`,
      };
    },

    async retirer_rdv(a: { numero_bon: string; bailleur?: string; confirmer?: boolean; version?: number }): Promise<Resultat> {
      const w = await bonExige(a.numero_bon, a.bailleur);
      peutPlanifier(w);
      if (!w.rdv) throw new Refus(`Le bon ${w.numeroBon} n'a pas de rendez-vous.`);
      const resume = `Retirer le RDV du ${creneauLisible(w.rdv)} (bon ${w.numeroBon}, ${w.adresse.rue}). Le bon repasse « à planifier ».`;
      if (!a.confirmer) return { texte: `${APERCU}\n${resume}\n${ligneVersion(w)}` };
      await depot.majBon(
        w.id,
        { rdv: null, assignedTo: [], status: "a_planifier", updatedAt: maintenant(), updatedBy: moi.uid },
        verifierVersion(w, a.version),
      );
      return { texte: `C'est fait. ${resume}` };
    },

    async creer_urgence(a: {
      bailleur: string;
      residence?: string;
      rue: string;
      code_postal?: string;
      ville: string;
      lieu: LieuType;
      locataire_nom?: string;
      locataire_telephone?: string;
      endroit?: string;
      objet: string;
      date?: string;
      heure?: string;
      duree_minutes?: number;
      techniciens?: string[];
      confirmer?: boolean;
    }): Promise<Resultat> {
      const t = maintenant();
      if (!a.ville.trim() || !a.rue.trim() || !a.objet.trim()) throw new Refus("Il faut l'adresse (rue, ville) et l'objet.");
      if (a.lieu === "logement_occupe" && !a.locataire_nom?.trim()) throw new Refus("Logement occupé : quel est le nom du locataire ?");
      // Mêmes limites que textesOk des règles : sinon le bon ne pourrait plus être modifié dans l'appli
      const limites: [string, string | undefined, number][] = [
        ["bailleur", a.bailleur, 200], ["résidence", a.residence, 200], ["rue", a.rue, 300],
        ["ville", a.ville, 200], ["endroit", a.endroit, 200], ["objet", a.objet, 5000],
      ];
      const long = limites.find(([, v, max]) => (v ?? "").trim().length > max);
      if (long) throw new Refus(`Texte trop long : ${long[0]} (${long[2]} caractères au plus).`);
      let rdv: { start: number; end: number } | null = null;
      let uids: string[] = [];
      let avert: string[] = [];
      if (a.date || a.heure) {
        if (!a.date || !a.heure) throw new Refus("Pour le RDV, il faut la date et l'heure.");
        rdv = lireCreneau(a.date, a.heure, a.duree_minutes);
        uids = a.techniciens?.length ? (await Promise.all(a.techniciens.map(technicien))).map((u) => u.uid) : [moi.uid];
        uids = [...new Set(uids)];
        avert = await verifierCreneau(rdv, uids);
      }
      const today = jourIso(t);
      const data: Omit<WorkOrder, "id"> = {
        numeroBon: numeroUrgence(t),
        urgence: true,
        bailleur: a.bailleur.trim(),
        residence: (a.residence ?? "").trim(),
        adresse: { rue: a.rue.trim(), codePostal: a.code_postal?.trim() || undefined, ville: a.ville.trim() },
        lieuType: a.lieu,
        locataire:
          a.lieu === "logement_occupe" && a.locataire_nom
            ? { nom: a.locataire_nom.trim(), ...(a.locataire_telephone ? { telephone: a.locataire_telephone.trim() } : {}) }
            : null,
        ...(a.lieu === "parties_communes" && a.endroit ? { endroit: a.endroit.trim() } : {}),
        objet: a.objet.trim(),
        dateEmission: today,
        delaiJours: 1,
        dateEcheance: plusJours(today, 1),
        status: rdv ? "planifie" : "a_planifier",
        assignedTo: uids,
        rdv,
        createdBy: moi.uid,
        createdAt: t,
        updatedAt: t,
        updatedBy: moi.uid,
      };
      const resume = [
        `Urgence (sans bon) · ${data.bailleur}${data.residence ? ` · ${data.residence}` : ""}`,
        `  ${data.adresse.rue}, ${data.adresse.codePostal ?? ""} ${data.adresse.ville} · ${LIEUX[data.lieuType]}${data.locataire ? ` · ${data.locataire.nom}` : ""}${data.endroit ? ` · ${data.endroit}` : ""}`,
        `  Objet : ${data.objet}`,
        `  RDV : ${rdv ? `${creneauLisible(rdv)} avec ${await noms(uids)}` : "à planifier"}`,
      ].join("\n");
      if (!a.confirmer) return { texte: [APERCU, resume, ...avert].join("\n") };
      await depot.creerBon(data);
      return {
        texte: `C'est fait. Urgence ${data.numeroBon} créée.\n${resume}\nQuand le vrai bon arrive, rattache-le à cette urgence dans l'appli.${avert.length ? "\n" + avert.join("\n") : ""}`,
      };
    },

    async rediger_attestation(a: {
      numero_bon: string;
      bailleur?: string;
      constat: string;
      travaux_realises: string;
      lignes: { code: string; quantite: number }[];
      date_intervention?: string;
      defauts_constates?: string;
      a_reprendre?: string;
      intervenant?: string;
      confirmer?: boolean;
      version?: number;
    }): Promise<Resultat> {
      const w = await bonExige(a.numero_bon, a.bailleur);
      const docs = (await depot.documentsDuBon(w.id)).filter((r) => r.type === "attestation");
      const existant = docs.find((r) => r.status === "brouillon") ?? null;
      if (!existant && docs.length)
        throw new Refus(`Le bon ${w.numeroBon} a déjà une attestation validée : modifie-la dans l'appli.`);
      if (existant) peutModifierDocument(existant);
      else peutCreerDocument(w);
      if (a.date_intervention && debutJour(a.date_intervention) == null) throw new Refus("Date d'intervention invalide (format 2026-12-16).");
      const { bpu, lignes } = await lignesBpu(w.bailleur, a.lignes);
      const taux = existant?.tauxTVA ?? TVA_DEFAUT;
      // Intervenant : celui donné, sinon soi-même si technicien, sinon le premier du RDV
      let intervenant = existant?.intervenant ?? null;
      if (a.intervenant) {
        const u = await technicien(a.intervenant);
        intervenant = { uid: u.uid, nom: u.displayName, image: null, signedAt: null };
      } else if (!intervenant) {
        const moiU = (await users()).find((x) => x.uid === moi.uid);
        const uid = moiU && estTechnicien(moiU) ? moi.uid : w.assignedTo[0];
        if (uid) intervenant = { uid, nom: await nomDe(uid), image: null, signedAt: null };
      }
      const dateIntervention = a.date_intervention ?? existant?.dateIntervention ?? (w.rdv ? jourIso(w.rdv.start) : jourIso(maintenant()));
      const t = maintenant();
      const champs: Partial<Report> = {
        dateIntervention,
        constat: a.constat.trim(),
        travauxRealises: a.travaux_realises.trim(),
        defautsConstates: a.defauts_constates?.trim() || undefined,
        etatIntervention: a.a_reprendre ? "a_reprendre" : "terminee",
        resteAFaire: a.a_reprendre?.trim() || undefined,
        lignes,
        bpuId: bpu.id,
        tauxTVA: taux,
        ...totaux(lignes, taux),
        intervenant,
        updatedAt: t,
        updatedBy: moi.uid,
      };
      const apercu = [
        `${existant ? "Compléter le brouillon d'attestation déjà ouvert (photos gardées)" : "Nouveau brouillon d'attestation"} · bon ${w.numeroBon} · ${w.adresse.rue}, ${w.adresse.ville}`,
        `  Intervention du ${dateIntervention}${intervenant ? ` par ${intervenant.nom}` : ""}`,
        `  Constat : ${champs.constat}`,
        `  Travaux réalisés : ${champs.travauxRealises}`,
        champs.defautsConstates ? `  Défauts déjà présents : ${champs.defautsConstates}` : "",
        champs.resteAFaire ? `  À reprendre : ${champs.resteAFaire}` : "",
        `  Lignes (${bpu.nom}) :\n${lignesLisibles(lignes, taux)}`,
      ]
        .filter(Boolean)
        .join("\n");
      if (!a.confirmer)
        return { texte: `${APERCU}\n${apercu}${existant ? `\n${ligneVersion(existant)}` : ""}` };
      if (existant) {
        await depot.majDocument(existant.id, champs, versionDocument(existant, a.version), !estEditeur(moi));
      } else {
        await depot.creerDocument({ ...documentDuBon(w, "attestation", t), ...champs });
      }
      return {
        texte: `C'est fait : brouillon enregistré.\n${apercu}\nÀ faire dans l'appli : ${existant ? "" : "ajouter les photos, "}relire, faire signer, valider puis envoyer.`,
      };
    },

    async modifier_attestation(a: {
      id: string;
      constat?: string;
      travaux_realises?: string;
      lignes?: { code: string; quantite: number }[];
      date_intervention?: string;
      defauts_constates?: string;
      a_reprendre?: string | null;
      confirmer?: boolean;
      version?: number;
    }): Promise<Resultat> {
      const r = await depot.document(a.id);
      if (!r || r.type !== "attestation") throw new Refus("Attestation introuvable (id). Regarde voir_bon pour avoir l'id.");
      peutModifierDocument(r);
      if (a.date_intervention && debutJour(a.date_intervention) == null) throw new Refus("Date d'intervention invalide (format 2026-12-16).");
      const patch: Partial<Report> = {};
      if (a.constat !== undefined) patch.constat = a.constat.trim();
      if (a.travaux_realises !== undefined) patch.travauxRealises = a.travaux_realises.trim();
      if (a.date_intervention) patch.dateIntervention = a.date_intervention;
      if (a.defauts_constates !== undefined) patch.defautsConstates = a.defauts_constates.trim();
      if (a.a_reprendre !== undefined) {
        patch.etatIntervention = a.a_reprendre ? "a_reprendre" : "terminee";
        patch.resteAFaire = a.a_reprendre ?? "";
      }
      if (a.lignes) {
        const { bpu, lignes } = await lignesBpu(r.bailleur, a.lignes);
        Object.assign(patch, { lignes, bpuId: bpu.id, ...totaux(lignes, r.tauxTVA) });
      }
      if (!Object.keys(patch).length) throw new Refus("Rien à changer : dis ce qu'il faut modifier.");
      const apres = { ...r, ...patch };
      const texte = await documentLisible(apres);
      if (!a.confirmer) return { texte: `${APERCU}\nAprès modification :\n${texte}\n${ligneVersion(r)}` };
      await depot.majDocument(
        r.id,
        { ...patch, updatedAt: maintenant(), updatedBy: moi.uid },
        versionDocument(r, a.version),
        !estEditeur(moi),
      );
      return { texte: `C'est fait.\n${texte}` };
    },

    async rediger_devis(a: {
      numero_bon: string;
      bailleur?: string;
      constat?: string;
      travaux_proposes: string;
      lignes: { code: string; quantite: number }[];
      nouveau?: boolean;
      confirmer?: boolean;
      version?: number;
    }): Promise<Resultat> {
      const w = await bonExige(a.numero_bon, a.bailleur);
      const docs = a.nouveau ? [] : (await depot.documentsDuBon(w.id)).filter((r) => r.type === "devis");
      const brouillons = docs.filter((r) => r.status === "brouillon");
      if (brouillons.length > 1)
        throw new Refus(
          `Le bon ${w.numeroBon} a plusieurs brouillons de devis : ${brouillons.map((r) => `${r.numeroDevis ?? "sans n°"} (id ${r.id})`).join(", ")}. Demande lequel, puis utilise modifier_devis.`,
        );
      const existant = brouillons[0] ?? null;
      if (!existant && docs.length)
        throw new Refus(
          `Le bon ${w.numeroBon} a déjà un devis validé : modifie-le dans l'appli, ou, si la personne veut un devis de plus, rappelle avec nouveau = true.`,
        );
      if (existant) peutModifierDocument(existant);
      else peutCreerDocument(w);
      const { bpu, lignes } = await lignesBpu(w.bailleur, a.lignes);
      const t = maintenant();
      const base = existant ?? documentDuBon(w, "devis", t);
      const champs: Partial<Report> = {
        constat: a.constat?.trim() || base.constat || w.objet,
        travauxRealises: a.travaux_proposes.trim(),
        lignes,
        // Lignes remplacées : les anciens postes seraient vides
        postes: [],
        bpuId: bpu.id,
        ...totaux(lignes, base.tauxTVA),
        updatedAt: t,
        updatedBy: moi.uid,
      };
      const apercu = [
        `${existant ? `Compléter le brouillon de devis ${existant.numeroDevis ?? ""} déjà ouvert (ses lignes sont remplacées, photos gardées)` : "Nouveau brouillon de devis"} · bon ${w.numeroBon} · ${w.adresse.rue}, ${w.adresse.ville}`,
        `  Constat : ${champs.constat}`,
        `  Travaux proposés : ${champs.travauxRealises}`,
        `  Lignes (${bpu.nom}) :\n${lignesLisibles(lignes, base.tauxTVA)}`,
      ].join("\n");
      if (!a.confirmer) return { texte: `${APERCU}\n${apercu}${postesPerdus(existant)}${existant ? `\n${ligneVersion(existant)}` : ""}` };
      let numero = existant?.numeroDevis;
      if (existant) {
        await depot.majDocument(existant.id, champs, versionDocument(existant, a.version), !estEditeur(moi));
      } else {
        const id = await depot.creerDocument({ ...documentDuBon(w, "devis", t), ...champs });
        numero = (await depot.document(id))?.numeroDevis;
      }
      return {
        texte: `C'est fait : brouillon de devis ${numero ?? "enregistré (n° donné à l'ouverture dans l'appli)"}.\n${apercu}\nÀ faire dans l'appli : relire, ajouter les photos, valider puis envoyer.`,
      };
    },

    async modifier_devis(a: {
      id: string;
      constat?: string;
      travaux_proposes?: string;
      lignes?: { code: string; quantite: number }[];
      confirmer?: boolean;
      version?: number;
    }): Promise<Resultat> {
      const r = await depot.document(a.id);
      if (!r || r.type !== "devis") throw new Refus("Devis introuvable (id). Regarde voir_bon pour avoir l'id.");
      peutModifierDocument(r);
      const patch: Partial<Report> = {};
      if (a.constat !== undefined) patch.constat = a.constat.trim();
      if (a.travaux_proposes !== undefined) patch.travauxRealises = a.travaux_proposes.trim();
      if (a.lignes) {
        const { bpu, lignes } = await lignesBpu(r.bailleur, a.lignes);
        Object.assign(patch, { lignes, postes: [], bpuId: bpu.id, ...totaux(lignes, r.tauxTVA) });
      }
      if (!Object.keys(patch).length) throw new Refus("Rien à changer : dis ce qu'il faut modifier.");
      const texte = await documentLisible({ ...r, ...patch });
      if (!a.confirmer) return { texte: `${APERCU}\nAprès modification :\n${texte}${a.lignes ? postesPerdus(r) : ""}\n${ligneVersion(r)}` };
      await depot.majDocument(
        r.id,
        { ...patch, updatedAt: maintenant(), updatedBy: moi.uid },
        versionDocument(r, a.version),
        !estEditeur(moi),
      );
      return { texte: `C'est fait.\n${texte}` };
    },

    async signalements(a: { tous?: boolean }): Promise<Resultat> {
      patronSeul();
      const l = (await depot.signalements(200)).filter(
        (r) => a.tous || r.statut === "nouveau" || r.statut === "vu",
      );
      return {
        texte: l.length
          ? `${l.length} signalement${l.length > 1 ? "s" : ""}${a.tous ? "" : " à regarder"} :\n${l.map((r) => signalementLisible(r)).join("\n")}`
          : a.tous
            ? "Aucun signalement."
            : "Aucun signalement à regarder.",
      };
    },

    async voir_signalement(a: { id: string }): Promise<Resultat> {
      patronSeul();
      const r = await depot.signalement(a.id);
      if (!r) throw new Refus(`Aucun signalement ${a.id}.`);
      // Capture rangée sous retours/{auteur}/… (comme le veulent firestore.rules et storage.rules)
      const p = cheminSous(r.photo, `retours/${r.auteurUid}/`) ? await depot.photo(r.photo) : null;
      return {
        texte: signalementLisible(r, true),
        images: p ? [{ legende: "Capture jointe", ...p }] : undefined,
      };
    },

    async traiter_signalement(a: {
      id: string;
      statut: "vu" | "fait" | "refuse";
      reponse?: string;
      confirmer?: boolean;
    }): Promise<Resultat> {
      patronSeul();
      const r = await depot.signalement(a.id);
      if (!r) throw new Refus(`Aucun signalement ${a.id}.`);
      if (!["vu", "fait", "refuse"].includes(a.statut)) throw new Refus("Statut : vu, fait ou refuse.");
      const reponse = a.reponse?.trim() ? a.reponse.trim() : undefined;
      if (reponse && reponse.length > 1000) throw new Refus("Réponse : 1 000 caractères au plus.");
      const resume = [
        `Signalement ${r.id} de ${r.auteurNom || "?"} : ${STATUTS_SIGNALEMENT[r.statut]} → ${STATUTS_SIGNALEMENT[a.statut]}`,
        reponse ? `Réponse lue par ${r.auteurNom || "la personne"} : ${reponse}` : "Sans réponse écrite.",
      ].join("\n");
      if (!a.confirmer) return { texte: `${APERCU}\n${resume}` };
      await depot.majSignalement(r.id, {
        statut: a.statut,
        ...(reponse !== undefined ? { reponse } : {}),
        traiteLe: maintenant(),
      });
      return { texte: `C'est fait.\n${resume}` };
    },
  };
}

const STATUTS_SIGNALEMENT: Record<Signalement["statut"], string> = {
  nouveau: "nouveau",
  vu: "lu",
  fait: "fait",
  refuse: "pas retenu",
};

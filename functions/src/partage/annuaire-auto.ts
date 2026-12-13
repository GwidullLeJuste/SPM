// Copie générée depuis app/src par functions/scripts/partage.js : ne pas modifier ici.
/**
 * Mise à jour continue de l'annuaire à partir des saisies (bon, rendez-vous, attestation, devis) :
 * - locataire : fiche créée s'il n'existe pas, sinon téléphone et n° de bon ajoutés ;
 * - parties communes / logement vide : n° de bon rangé dans la fiche de la résidence.
 * Fonctions pures : rien n'est écrit ici (voir annuaire-update.ts).
 */
import type {
  Contact,
  ContactDoc,
  ContactRef,
  Report,
  WorkOrder,
} from "./models";

import { contactSearchText, normalizeSearch } from "./annuaire";
import type { ContactPatch, NewContact } from "./annuaireSync";
import { formatAdresse } from "./format";
import { findResidence, nameKey, residenceKey } from "./gestionnaire";

/** Ce qu'une saisie apprend à l'annuaire (bon, ou attestation / devis rattachés). */
export type Source = Pick<
  WorkOrder,
  | "numeroBon"
  | "bailleur"
  | "residence"
  | "adresse"
  | "lieuType"
  | "locataire"
  | "objet"
> & {
  workOrderId?: string;
  sourceFilePath?: string;
  dateEmission?: string;
  urgence?: boolean;
};

export type Operation =
  | { create: NewContact }
  | { update: { id: string; patch: ContactPatch } };

const chiffres = (t: string | undefined) =>
  (t ?? "").replace(/\D/g, "").replace(/^33/, "0");

/** Fiche locataire correspondant à ce nom (même résidence ou même ville). */
export function findLocataire(
  src: Pick<Source, "locataire" | "residence" | "adresse">,
  contacts: Contact[],
): Contact | null {
  const nom = nameKey(src.locataire?.nom ?? "");
  if (nom.length < 3) return null;
  const res = residenceKey(src.residence);
  const ville = normalizeSearch(src.adresse?.ville);
  const tel = chiffres(src.locataire?.telephone);
  let best: { c: Contact; score: number } | null = null;
  for (const c of contacts) {
    if (c.cat !== "Locataires" || nameKey(c.nom) !== nom) continue;
    let score = 1;
    if (res && residenceKey(c.residence) === res) score += 2;
    if (ville && normalizeSearch(c.ville || c.adresse).includes(ville))
      score += 1;
    if (tel.length >= 9 && c.tels.some((t) => chiffres(t.numero) === tel))
      score += 3;
    // Homonyme ailleurs : seulement si rien ne contredit (pas d'autre résidence connue)
    if (score === 1 && res && c.residence && residenceKey(c.residence) !== res)
      continue;
    if (!best || score > best.score) best = { c, score };
  }
  return best?.c ?? null;
}

const refBon = (src: Source): { doc?: ContactDoc; bon?: ContactRef } => {
  const numero = src.numeroBon?.trim();
  if (!numero || src.urgence) return {};
  if (src.sourceFilePath) {
    return {
      doc: {
        type: "BT",
        numero,
        storagePath: src.sourceFilePath,
        ...(src.dateEmission ? { date: src.dateEmission } : {}),
        ...(src.objet ? { objet: src.objet } : {}),
        ...(src.workOrderId ? { workOrderId: src.workOrderId } : {}),
      },
    };
  }
  return {
    bon: { type: "BT", numero, ...(src.objet ? { objet: src.objet } : {}) },
  };
};

const memeNumero = (a: string, b: string) =>
  a.replace(/\D/g, "") !== "" && a.replace(/\D/g, "") === b.replace(/\D/g, "");

/** Ajoute le n° de bon (PDF ou simple référence) s'il n'est pas déjà dans la fiche. */
function avecBon(
  c: Pick<Contact, "docs" | "bons">,
  src: Source,
): Pick<ContactPatch, "docs" | "bons"> {
  const { doc, bon } = refBon(src);
  const numero = src.numeroBon?.trim() ?? "";
  const out: Pick<ContactPatch, "docs" | "bons"> = {};
  const dejaDoc = c.docs.some(
    (d) =>
      (src.workOrderId && d.workOrderId === src.workOrderId) ||
      memeNumero(d.numero, numero),
  );
  if (doc && !dejaDoc) {
    out.docs = [...c.docs, doc];
    // la référence sans PDF devient inutile
    if (c.bons?.some((b) => memeNumero(b.numero, numero)))
      out.bons = c.bons.filter((b) => !memeNumero(b.numero, numero));
  } else if (
    bon &&
    !dejaDoc &&
    !c.bons?.some((b) => memeNumero(b.numero, numero))
  ) {
    out.bons = [...(c.bons ?? []), bon];
  }
  return out;
}

const avecRecherche = (base: Contact, patch: ContactPatch): ContactPatch => ({
  ...patch,
  searchText: contactSearchText({ ...base, ...patch } as Contact),
});

/**
 * Opérations à faire dans l'annuaire pour cette saisie (vide si tout y est déjà).
 * `residenceId` : fiche résidence connue (ou tout juste créée).
 */
export function planAnnuaire(
  src: Source,
  contacts: Contact[],
  residenceId?: string,
): Operation[] {
  const ops: Operation[] = [];
  const residence = residenceId
    ? (contacts.find((c) => c.id === residenceId) ?? null)
    : findResidence(src, contacts);
  const nomLoc = src.locataire?.nom?.trim();

  if (nomLoc && src.lieuType !== "parties_communes") {
    const tel = src.locataire?.telephone?.trim();
    const fiche = findLocataire(src, contacts);
    if (!fiche) {
      const { doc, bon } = refBon(src);
      const nouveau: NewContact = {
        cat: "Locataires",
        nom: nomLoc,
        sub: [src.residence?.trim(), src.bailleur?.trim()]
          .filter(Boolean)
          .join(" · "),
        adresse: formatAdresse(src.adresse),
        ville: src.adresse?.ville ?? "",
        ...(src.bailleur ? { bailleur: src.bailleur } : {}),
        ...(src.residence?.trim() ? { residence: src.residence.trim() } : {}),
        ...(residence?.id ? { residenceContactId: residence.id } : {}),
        tels: tel ? [{ label: "Locataire", numero: tel }] : [],
        codes: [],
        docs: doc ? [doc] : [],
        ...(bon ? { bons: [bon] } : {}),
        searchText: "",
      };
      nouveau.searchText = contactSearchText(nouveau as Contact);
      ops.push({ create: nouveau });
    } else {
      const patch: ContactPatch = { ...avecBon(fiche, src) };
      if (
        tel &&
        chiffres(tel).length >= 9 &&
        !fiche.tels.some((t) => chiffres(t.numero) === chiffres(tel))
      ) {
        patch.tels = [...fiche.tels, { label: "Locataire", numero: tel }];
      }
      if (!fiche.adresse && src.adresse?.rue)
        patch.adresse = formatAdresse(src.adresse);
      if (!fiche.ville && src.adresse?.ville) patch.ville = src.adresse.ville;
      if (!fiche.residence && src.residence?.trim())
        patch.residence = src.residence.trim();
      if (!fiche.residenceContactId && residence?.id)
        patch.residenceContactId = residence.id;
      if (Object.keys(patch).length)
        ops.push({
          update: { id: fiche.id, patch: avecRecherche(fiche, patch) },
        });
    }
  } else if (residence) {
    // Parties communes, logement vide : le bon est rangé avec la résidence
    const patch = avecBon(residence, src);
    if (Object.keys(patch).length)
      ops.push({
        update: { id: residence.id, patch: avecRecherche(residence, patch) },
      });
  }
  return ops;
}

/**
 * Bons, attestations et devis d'une fiche (locataire ou résidence), calculés en direct :
 * même locataire (nom + résidence), même résidence, ou n° de bon rangé dans la fiche.
 */
export type DocFiche = Pick<
  Report,
  | "id"
  | "workOrderId"
  | "updatedAt"
  | "numeroBon"
  | "bailleur"
  | "residence"
  | "adresse"
  | "lieuType"
  | "locataire"
  | "objet"
>;

export function interventionsDeFiche<
  W extends WorkOrder,
  R extends DocFiche,
  C extends { workOrderId?: string | null; createdAt: number } = never,
>(
  fiche: Contact,
  bons: readonly W[],
  docs: readonly R[],
  commandes: readonly C[] = [],
): { bons: W[]; docs: R[]; commandes: C[] } {
  if (fiche.cat !== "Locataires" && fiche.cat !== "Résidences")
    return { bons: [], docs: [], commandes: [] };
  const numeros = [
    ...fiche.docs.map((d) => d.numero),
    ...(fiche.bons ?? []).map((b) => b.numero),
  ];
  const idsBons = new Set(fiche.docs.map((d) => d.workOrderId).filter(Boolean));
  // Résidence : seulement les parties communes (et logements vides), jamais ce qui concerne un locataire
  const garder = (s: Pick<Source, "locataire" | "lieuType">) =>
    fiche.cat === "Locataires" ||
    (!s.locataire?.nom?.trim() && s.lieuType !== "logement_occupe");
  const concerne = (
    s: Pick<
      Source,
      "numeroBon" | "locataire" | "residence" | "adresse" | "bailleur"
    >,
  ) =>
    (s.numeroBon && numeros.some((n) => memeNumero(n, s.numeroBon))) ||
    (fiche.cat === "Locataires"
      ? !!s.locataire?.nom && findLocataire(s, [fiche]) !== null
      : findResidence(s, [fiche]) !== null);
  const lesBons = bons
    .filter((w) => (idsBons.has(w.id) || concerne(w)) && garder(w))
    .sort((a, b) => b.createdAt - a.createdAt);
  const ids = new Set(lesBons.map((w) => w.id));
  const lesDocs = docs
    .filter(
      (r) =>
        ((r.workOrderId && ids.has(r.workOrderId)) || concerne(r)) && garder(r),
    )
    .sort((a, b) => b.updatedAt - a.updatedAt);
  // Matériel commandé pour l'un de ces bons
  const lesCommandes = commandes
    .filter((c) => !!c.workOrderId && ids.has(c.workOrderId))
    .sort((a, b) => b.createdAt - a.createdAt);
  return { bons: lesBons, docs: lesDocs, commandes: lesCommandes };
}

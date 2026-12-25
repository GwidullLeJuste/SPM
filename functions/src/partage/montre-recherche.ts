// Copie générée depuis app/src par functions/scripts/partage.js : ne pas modifier ici.
/**
 * Recherche de l'Apple Watch (option « Apple Watch ») : n'importe quel bon, n'importe quelle fiche de
 * l'annuaire. Lecture seule ; mêmes données que l'appli, où toute l'équipe voit les bons et l'annuaire.
 */
import type { Contact, WorkOrder } from "./models";

import { accesDuBon } from "./acces";
import { filterContacts, sortContacts } from "./annuaire";
import { bonRef } from "./bonLabels";
import { filtrerBons } from "./bons-recherche";
import { formatPhoneFr, statusLabel, telLink } from "./format";
import { peutCommencer, peutTerminer, type RdvMontre } from "./montre";
import { adresseBon, quiBon, telBon } from "./widgets";

/** Un bon trouvé : une fiche de la tournée, avec son statut écrit ; `heure` vide = pas de rendez-vous */
export type BonMontre = RdvMontre & { etat: string };

export type ContactMontre = {
  id: string;
  nom: string;
  cat: string;
  sub: string;
  adresse: string;
  mail: string;
  /** `tel` : chiffres et « + » seulement */
  tels: { label: string; numero: string; tel: string }[];
  codes: { label: string; code: string }[];
  note: string;
};

const MAX = 12;

/** Mots cherchés, sans la ponctuation ajoutée par la dictée ; null si c'est trop court ou mal formé */
export function lireRecherche(brut: unknown): string | null {
  const q = (brut as { q?: unknown } | null)?.q;
  if (typeof q !== "string" || q.length > 100) return null;
  const mots = q.replace(/[.,;:!?«»"]+/g, " ").replace(/\s+/g, " ").trim();
  return mots.length >= 2 ? mots : null;
}

/** Les bons les plus récents d'abord */
export function trouverBons(bons: readonly WorkOrder[], q: string) {
  const l = filtrerBons([...bons], q).sort(
    (a, b) => (b.createdAt ?? 0) - (a.createdAt ?? 0),
  );
  return { bons: l.slice(0, MAX), plus: l.length > MAX };
}

/** Les documents BPU ne sont pas des contacts */
export function trouverContacts(contacts: readonly Contact[], q: string) {
  const l = sortContacts(
    filterContacts(
      contacts.filter((c) => c.cat !== "BPU"),
      { q },
    ),
  );
  return { contacts: l.slice(0, MAX).map(contactMontre), plus: l.length > MAX };
}

function contactMontre(c: Contact): ContactMontre {
  return {
    id: c.id,
    nom: c.nom,
    cat: String(c.cat ?? ""),
    sub: c.sub ?? "",
    adresse: c.adresse?.trim() || c.ville?.trim() || "",
    mail: String(c.mail ?? ""),
    tels: (c.tels ?? [])
      .map((t) => ({
        label: t.label ?? "",
        numero: formatPhoneFr(t.numero) || t.numero,
        tel: telLink(t.numero).slice("tel:".length),
      }))
      .filter((t) => t.tel),
    codes: (c.codes ?? []).map((k) => ({
      label: k.label || "Code",
      code: k.code,
    })),
    note: String(c.noteAcces ?? "").trim(),
  };
}

export function bonMontre(
  w: WorkOrder,
  e: {
    uid: string;
    contacts: readonly Contact[];
    nomDe: (uid: string) => string;
    now: number;
  },
): BonMontre {
  const acces = accesDuBon(w, [...e.contacts]);
  return {
    bonId: w.id,
    debut: w.rdv?.start ?? e.now,
    fin: w.rdv?.end ?? e.now,
    heure: w.rdv ? "00:00" : "",
    titre: bonRef(w),
    lieu: [w.residence, w.adresse?.ville].filter((x) => x?.trim()).join(" · "),
    qui: quiBon(w),
    objet: w.objet?.trim() ?? "",
    adresse: adresseBon(w),
    techs: (w.assignedTo ?? []).map(e.nomDe).filter(Boolean).join(", "),
    materiel: "",
    ton: "",
    statut: w.status === "en_cours" ? "en_cours" : "a_faire",
    telephone: telBon(w),
    codes: acces.codes.map((k) => ({ label: k.label, code: k.code })),
    notes: acces.notes,
    peutCommencer: peutCommencer(w, e.uid),
    peutTerminer: peutTerminer(w, e.uid),
    etat: statusLabel(w.status),
  };
}

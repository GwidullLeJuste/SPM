/**
 * Ce que la télé du bureau affiche (fonctions pures, testées). La télé se voit de tous :
 * ni nom de locataire, ni adresse, ni téléphone, ni code d'accès, ni objet (texte libre
 * qui peut les contenir), ni prix, ni titre des événements.
 */
import { createHash } from "node:crypto";

import type { Evenement, WorkOrder } from "../partage/models";

export type RdvTv = { heure: string; fin: string; titre: string; detail: string; urgent: boolean; etat: string };
export type ColonneTv = { nom: string; rdvs: RdvTv[] };

const ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

/** Code montré par la télé (16 lettres) : déduit de sa clé secrète, qu'il ne permet pas de retrouver */
export function codeDe(cle: string): string {
  const h = createHash("sha256").update(cle).digest();
  return Array.from(h.subarray(0, 16), (o) => ALPHABET[o % ALPHABET.length]).join("");
}

const format = new Intl.DateTimeFormat("fr-FR", { timeZone: "Europe/Paris", hour: "2-digit", minute: "2-digit" });

/** Civilité, mot de voie, « chez » ou chiffre : le texte peut être un nom ou une adresse */
const PRIVE = /\d|(^|[^\p{L}])(m|mr|mme|mlle|monsieur|madame|chez|rue|avenue|av|boulevard|bd|chemin|impasse|all[ée]e|route|place)([^\p{L}]|$)/iu;

/** Résidence ou bailleur (texte libre) : affiché seulement s'il ne ressemble à rien de privé */
function sansPrive(texte: string | undefined, locataire = ""): string {
  const t = (texte ?? "").trim();
  const bas = t.toLowerCase();
  const nomme = locataire.toLowerCase().split(/[^\p{L}]+/u).some((mot) => mot.length > 2 && bas.includes(mot));
  return PRIVE.test(t) || nomme ? "" : t;
}

export function planningTv(
  bons: readonly WorkOrder[],
  evenements: readonly Evenement[],
  noms: ReadonlyMap<string, string>,
): ColonneTv[] {
  const lignes: { qui: string[]; debut: number; rdv: RdvTv }[] = [];
  const ajouter = (qui: string[], slot: { start: number; end: number }, titre: string, detail: string, urgent: boolean, etat: string) =>
    lignes.push({
      qui,
      debut: slot.start,
      rdv: { heure: format.format(slot.start), fin: format.format(slot.end), titre, detail, urgent, etat },
    });
  for (const w of bons) {
    if (!w.rdv || w.status === "annule") continue;
    const etat = w.status === "en_cours" ? "En cours" : ["a_planifier", "planifie"].includes(w.status) ? "" : "Fait";
    const residence = sansPrive(w.residence, w.locataire?.nom);
    const titre = [residence, w.adresse?.ville].filter(Boolean).join(" · ") || "Intervention";
    ajouter(w.assignedTo ?? [], w.rdv, titre, sansPrive(w.bailleur, w.locataire?.nom), w.urgence === true, etat);
  }
  for (const e of evenements) {
    // Un retour SAV porte sur un ancien bon : sans cela il n'apparaîtrait pas
    if (!e.rdv || (e.workOrderId && !e.sav)) continue;
    ajouter(e.assignedTo ?? [], e.rdv, e.sav ? "Retour SAV" : "Autre rendez-vous", "", false, "");
  }
  const colonnes = new Map<string, ColonneTv>();
  for (const l of lignes.sort((a, b) => a.debut - b.debut)) {
    for (const uid of l.qui.length ? l.qui : [""]) {
      const c = colonnes.get(uid) ?? { nom: uid ? (noms.get(uid)?.split(/\s+/)[0] ?? "?") : "Non attribué", rdvs: [] };
      c.rdvs.push(l.rdv);
      colonnes.set(uid, c);
    }
  }
  return [...colonnes.values()].sort((a, b) => a.nom.localeCompare(b.nom, "fr"));
}

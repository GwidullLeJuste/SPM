/**
 * Contenu des notifications (fonctions pures, testées). Les notifications passent par
 * Apple / Google : on n'y met ni nom ni téléphone de locataire, seulement la résidence,
 * la ville, l'objet et l'heure.
 */
import type { CalendarSlot, Expense, WorkOrder } from '../shared/models';

export type Notif = { uids: string[]; titre: string; corps: string; url: string };

type Bon = Pick<WorkOrder, 'residence' | 'adresse' | 'objet' | 'rdv' | 'assignedTo' | 'updatedBy' | 'status'>;
type Facture = Pick<Expense, 'authorId' | 'authorName' | 'fournisseur' | 'montantTTC' | 'date' | 'status' | 'paymentMethod'>;

const TZ = 'Europe/Paris';

/** « lun. 14 déc. à 10:00 » (heure de Paris) */
export function quandFr(ms: number): string {
  const j = new Intl.DateTimeFormat('fr-FR', { timeZone: TZ, weekday: 'short', day: 'numeric', month: 'short' }).format(ms);
  return `${j} à ${heureFr(ms)}`;
}

export function heureFr(ms: number): string {
  return new Intl.DateTimeFormat('fr-FR', { timeZone: TZ, hour: '2-digit', minute: '2-digit' }).format(ms);
}

export function euros(v: number): string {
  return `${(Math.round((v ?? 0) * 100) / 100).toFixed(2).replace('.', ',')} €`;
}

function ou(b: Bon): string {
  return [b.residence?.trim(), b.adresse?.ville?.trim()].filter(Boolean).join(', ') || 'Bon de travaux';
}

function objet(b: Bon): string {
  const o = b.objet?.trim() ?? '';
  return o.length > 80 ? `${o.slice(0, 79)}…` : o;
}

const memeCreneau = (a: CalendarSlot | null | undefined, b: CalendarSlot | null | undefined) =>
  !!a && !!b && a.start === b.start && a.end === b.end;

/** Nouveau rendez-vous, rendez-vous déplacé ou retiré, pour les techniciens concernés. */
export function notifsBon(id: string, avant: Bon | null, apres: Bon | null, now: number): Notif[] {
  const url = `/bon/${id}`;
  const acteur = apres?.updatedBy;
  const sauf = (uids: string[]) => uids.filter((u) => u && u !== acteur);
  const avantUids = avant?.rdv ? avant.assignedTo ?? [] : [];
  const apresUids = apres?.rdv && apres.status !== 'annule' ? apres.assignedTo ?? [] : [];
  const out: Notif[] = [];

  if (apres?.rdv && apres.rdv.end > now && apres.status !== 'annule') {
    const nouveaux = sauf(apresUids.filter((u) => !avantUids.includes(u)));
    if (nouveaux.length) {
      out.push({ uids: nouveaux, titre: 'Nouveau rendez-vous', corps: [`${quandFr(apres.rdv.start)} · ${ou(apres)}`, objet(apres)].filter(Boolean).join('\n'), url });
    }
    const restes = sauf(apresUids.filter((u) => avantUids.includes(u)));
    if (restes.length && avant?.rdv && !memeCreneau(avant.rdv, apres.rdv)) {
      out.push({
        uids: restes,
        titre: 'Rendez-vous déplacé',
        corps: `${ou(apres)} : ${quandFr(apres.rdv.start)} (au lieu de ${quandFr(avant.rdv.start)})`,
        url,
      });
    }
  }
  if (avant?.rdv && avant.rdv.end > now && apres) {
    const retires = sauf(avantUids.filter((u) => !apresUids.includes(u)));
    if (retires.length) {
      out.push({ uids: retires, titre: 'Rendez-vous retiré', corps: `${ou(avant)} : ${quandFr(avant.rdv.start)} n'est plus à votre planning`, url });
    }
  }
  return out;
}

/** Nouvelle facture (pour le bureau) ; facture remboursée ou refusée (pour son auteur). */
export function notifsFacture(id: string, avant: Facture | null, apres: Facture | null, bureau: string[]): Notif[] {
  if (!apres) return [];
  const url = `/facture/${id}`;
  const quoi = `${apres.fournisseur?.trim() || 'Facture'} · ${euros(apres.montantTTC)}`;
  if (!avant) {
    const uids = bureau.filter((u) => u !== apres.authorId);
    return uids.length ? [{ uids, titre: 'Nouvelle facture à traiter', corps: `${apres.authorName?.trim() || 'Technicien'} · ${quoi}`, url }] : [];
  }
  if (avant.status !== apres.status && apres.status === 'rembourse') {
    return [{ uids: [apres.authorId], titre: 'Facture remboursée', corps: `${quoi} : vous avez été remboursé.`, url }];
  }
  if (avant.status !== apres.status && apres.status === 'refuse') {
    return [{ uids: [apres.authorId], titre: 'Facture refusée', corps: `${quoi} : voyez le bureau.`, url }];
  }
  return [];
}

/** Commande de matériel (champs utiles aux notifications) */
export type CommandeNotif = {
  materiel: string;
  quantite: number;
  urgent?: boolean;
  details?: Record<string, string>;
  demandePar: string;
};

/** Nouvelle demande de matériel d'un technicien : pour le bureau (sauf le demandeur). */
export function notifsCommande(
  id: string,
  avant: CommandeNotif | null,
  apres: CommandeNotif | null,
  bureau: string[],
  nomDemandeur: string,
): Notif[] {
  if (avant || !apres) return [];
  const uids = bureau.filter((u) => u && u !== apres.demandePar);
  if (!uids.length) return [];
  const q = apres.quantite && apres.quantite !== 1 ? `${apres.quantite} × ` : '';
  const l = apres.details?.largeur?.trim();
  const h = apres.details?.hauteur?.trim();
  const dims = l && h ? ` (L ${l} × H ${h} mm)` : '';
  const quoi = `${q}${apres.materiel?.trim() || 'Matériel'}${dims}`;
  return [
    {
      uids,
      titre: apres.urgent ? 'Matériel à commander · urgent' : 'Matériel à commander',
      corps: `${nomDemandeur.trim() || 'Un technicien'} : ${quoi.length > 120 ? `${quoi.slice(0, 119)}…` : quoi}`,
      url: `/commandes?id=${encodeURIComponent(id)}`,
    },
  ];
}

/** Rappel du soir : « il vous reste… » ; null s'il ne reste rien. */
export function texteRappel(r: { attestations: number; devis: number; sansAttestation: number }): string | null {
  const pl = (n: number, s: string, p: string) => `${n} ${n > 1 ? p : s}`;
  const parts: string[] = [];
  if (r.sansAttestation) parts.push(`${pl(r.sansAttestation, "intervention d'aujourd'hui", "interventions d'aujourd'hui")} sans attestation`);
  if (r.attestations) parts.push(`${pl(r.attestations, 'attestation', 'attestations')} à finir`);
  if (r.devis) parts.push(`${pl(r.devis, 'devis', 'devis')} à finir`);
  if (!parts.length) return null;
  const liste = parts.length > 1 ? `${parts.slice(0, -1).join(', ')} et ${parts[parts.length - 1]}` : parts[0];
  return `Il vous reste ${liste}.`;
}

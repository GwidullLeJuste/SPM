/**
 * Annuaire tenu à jour en continu : tant que l'app est ouverte (patron, secrétaires),
 * chaque bon et chaque attestation / devis, saisis ici ou par un collègue, est reporté
 * dans l'annuaire (résidence, fiche du locataire, téléphone, n° de bon).
 * Une saisie n'est traitée qu'une fois par version ; les écritures se font une à une.
 */
import { useEffect, useRef, useState } from "react";

import {
  useAllWorkOrders,
  useContacts,
  useReports,
} from "@/hooks/use-collection";
import { planAnnuaire, type Source } from "@/lib/annuaire-auto";
import { majAnnuaire } from "@/lib/annuaire-update";
import { annuairePlan } from "@/lib/annuaireSync";
import type { Report, WorkOrder } from "@/types/models";

const depuisBon = (w: WorkOrder): Source => ({
  ...w,
  workOrderId: w.id,
  sourceFilePath: w.sourceFilePath,
  dateEmission: w.dateEmission,
});
const depuisDoc = (r: Report): Source => ({
  numeroBon: r.numeroBon,
  bailleur: r.bailleur,
  residence: r.residence,
  adresse: r.adresse,
  lieuType: r.lieuType,
  locataire: r.locataire,
  objet: r.objet,
  workOrderId: r.workOrderId ?? undefined,
});

export function useAnnuaireAuto(enabled: boolean): void {
  const { data: bons } = useAllWorkOrders(enabled);
  const { data: docs } = useReports();
  const { data: contacts } = useContacts();
  const vus = useRef(new Set<string>());
  const enCours = useRef(false);
  const [tour, setTour] = useState(0);

  useEffect(() => {
    if (!enabled || !bons || !contacts || enCours.current) return;
    const aFaire: { cle: string; src: Source }[] = [];
    for (const w of bons)
      aFaire.push({ cle: `w:${w.id}:${w.updatedAt}`, src: depuisBon(w) });
    for (const r of docs ?? [])
      aFaire.push({ cle: `r:${r.id}:${r.updatedAt}`, src: depuisDoc(r) });
    const suivant = aFaire.find(({ cle, src }) => {
      if (vus.current.has(cle)) return false;
      const utile =
        planAnnuaire(src, contacts).length > 0 ||
        !!annuairePlan(src, contacts).create;
      if (!utile) vus.current.add(cle);
      return utile;
    });
    if (!suivant) return;
    vus.current.add(suivant.cle);
    enCours.current = true;
    // Une écriture à la fois : la liste des fiches se met à jour avant la suivante
    void majAnnuaire(suivant.src, contacts).finally(() => {
      enCours.current = false;
      setTour((t) => t + 1);
    });
  }, [enabled, bons, docs, contacts, tour]);
}

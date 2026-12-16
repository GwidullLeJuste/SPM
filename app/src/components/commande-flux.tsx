/**
 * Fiche de commande : utilisée depuis l'écran Commandes, l'Accueil, un bon ou un document.
 * « Prête chez le fournisseur » ouvre l'agenda sur « Ajouter un événement », avec
 * « Récupérer du matériel chez un fournisseur » pré-rempli pour cette commande.
 */
import { router } from "expo-router";
import { useMemo, useState } from "react";

import {
  CommandeSheet,
  type ContexteCommande,
} from "@/components/commande-sheet";
import { useAuth } from "@/hooks/use-auth";
import {
  useContacts,
  useEvenementsForRange,
  useUsers,
  useWorkOrdersForRange,
} from "@/hooks/use-collection";
import { lienBon, lienEvenement, trierLiens } from "@/lib/commandes";
import type { Commande } from "@/types/models";

type Props = {
  visible: boolean;
  onClose: () => void;
  commande: Commande | null;
  contexte?: ContexteCommande;
};

export function CommandeFlux({ visible, onClose, commande, contexte }: Props) {
  const { user, role } = useAuth();
  const editeur = role === "admin" || role === "secretaire";
  const { data: users } = useUsers();
  const { data: contacts } = useContacts();
  // Rendez-vous proposés : 30 jours avant, 60 jours après (arrondis à l'heure
  // pour garder un abonnement stable).
  const [fenetre] = useState(() => {
    const h = Math.floor(Date.now() / 3_600_000) * 3_600_000;
    return { debut: h - 30 * 86_400_000, fin: h + 60 * 86_400_000, now: h };
  });
  const filtre = editeur ? null : (user?.uid ?? null);
  const { data: bons } = useWorkOrdersForRange(
    fenetre.debut,
    fenetre.fin,
    filtre,
  );
  // Seulement les interventions : les bons, et les retours chez le client (SAV) sur un bon.
  // Pas les réunions ni les retraits de commande. Pour un technicien : ses rendez-vous
  // (ceux « pour toute l'équipe » n'ont personne d'assigné).
  const { data: evts } = useEvenementsForRange(fenetre.debut, fenetre.fin);
  const rdvs = useMemo(
    () =>
      trierLiens(
        [
          ...(bons ?? []).map(lienBon),
          ...(evts ?? [])
            .filter(
              (e) =>
                !e.commandeId &&
                (e.sav || !!e.workOrderId) &&
                (!filtre ||
                  e.assignedTo.length === 0 ||
                  e.assignedTo.includes(filtre)),
            )
            .map(lienEvenement),
        ],
        fenetre.now,
      ),
    [bons, evts, filtre, fenetre.now],
  );

  const fournisseurs = useMemo(
    () =>
      (contacts ?? [])
        .filter((c) => c.cat === "Fournisseurs")
        .sort((a, b) => a.nom.localeCompare(b.nom)),
    [contacts],
  );
  const equipe = useMemo(
    () =>
      (users ?? [])
        .filter((u) => u.active)
        .sort((a, b) => a.displayName.localeCompare(b.displayName)),
    [users],
  );
  const planifierRecuperation = (c: Commande) => {
    onClose();
    router.navigate({ pathname: "/calendrier", params: { recuperer: c.id } });
  };

  if (!user) return null;

  return (
    <>
      <CommandeSheet
        visible={visible}
        onClose={onClose}
        commande={commande}
        contexte={contexte}
        rdvs={rdvs}
        editeur={editeur}
        uid={user.uid}
        fournisseurs={fournisseurs}
        users={equipe}
        onPlanifier={editeur ? planifierRecuperation : undefined}
      />
    </>
  );
}

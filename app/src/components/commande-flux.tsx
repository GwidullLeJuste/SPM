/**
 * Fiche de commande + événement « récupérer la commande » (choix de la personne, date,
 * heure) : utilisé depuis l'écran Commandes, l'Accueil, un bon ou un document.
 */
import { useMemo, useState } from "react";

import {
  CommandeSheet,
  type ContexteCommande,
} from "@/components/commande-sheet";
import { EvenementSheet } from "@/components/evenement-sheet";
import { useAuth } from "@/hooks/use-auth";
import { useContacts, useUsers } from "@/hooks/use-collection";
import { evenementRecuperation } from "@/lib/commandes";
import { toIsoDate } from "@/lib/dates";
import { showToast } from "@/lib/toast";
import { updateCommande } from "@/services/commandes";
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
  const [aPlanifier, setAPlanifier] = useState<Commande | null>(null);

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
  const nomsDe = (uids: string[]) =>
    uids
      .map((id) => equipe.find((u) => u.uid === id)?.displayName ?? "")
      .filter(Boolean)
      .join(", ");

  if (!user) return null;
  const pre = aPlanifier ? evenementRecuperation(aPlanifier) : null;

  return (
    <>
      <CommandeSheet
        visible={visible && !aPlanifier}
        onClose={onClose}
        commande={commande}
        contexte={contexte}
        editeur={editeur}
        uid={user.uid}
        fournisseurs={fournisseurs}
        users={equipe}
        onPlanifier={editeur ? setAPlanifier : undefined}
      />
      <EvenementSheet
        visible={aPlanifier !== null}
        onClose={() => {
          setAPlanifier(null);
          onClose();
        }}
        evenement={null}
        day={toIsoDate(Date.now() + 86_400_000)}
        time="08:00"
        ouvriers={equipe}
        defaultAssigned={aPlanifier?.demandePar ? [aPlanifier.demandePar] : []}
        canEdit
        namesOf={nomsDe}
        preRempli={
          pre && aPlanifier ? { ...pre, commandeId: aPlanifier.id } : undefined
        }
        onSaved={(_ms, info) => {
          const c = aPlanifier;
          if (!c || !info) return;
          updateCommande(c.id, {
            evenementId: info.id,
            recuperateur: info.assignedTo[0] ?? null,
          }).catch(() =>
            showToast("La commande n'a pas pu être reliée à l'événement."),
          );
        }}
      />
    </>
  );
}

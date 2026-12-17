/**
 * Commandes de matériel : patron et secrétaires voient tout (à commander, commandées,
 * à récupérer, récupérées) et préparent le mail au fournisseur ; un technicien voit ses
 * demandes et celles qu'il doit aller chercher.
 */
import { useCallback, useMemo, useState } from "react";
import { StyleSheet, Text, View } from "react-native";

import { AvatarTech } from "@/components/avatar-tech";
import { AvecBailleur } from "@/components/bulle-bailleur";
import { bonRef } from "@/lib/bonLabels";
import { CommandeFlux } from "@/components/commande-flux";
import { preparerMail } from "@/components/commande-sheet";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { Icons } from "@/components/ui/icon";
import { ListGroup, ListRow } from "@/components/ui/list-row";
import { SearchField } from "@/components/ui/search-field";
import { Select } from "@/components/ui/select";
import { Spacing, Type } from "@/constants/theme";
import { useAuth } from "@/hooks/use-auth";
import {
  useAllWorkOrders,
  useCommandes,
  useContacts,
  useReports,
  useUsers,
} from "@/hooks/use-collection";
import { useDesign } from "@/hooks/use-design";
import {
  bonsAvecAttestation,
  commandePosee,
  dansFiltre,
  detailsCommande,
  FILTRES_COMMANDE,
  LIBELLE_FILTRE,
  type FiltreCommande,
  ouEstMateriel,
  phraseOu,
  referenceBon,
  parFournisseur,
  trierCommandes,
} from "@/lib/commandes";
import { normalizeSearch } from "@/lib/annuaire";
import { formatDateShortFr } from "@/lib/format";
import type { Commande } from "@/types/models";

/** Liste des commandes (écran Commandes, et onglet Commandes de Docs) */
export function CommandesContenu({
  idParam,
  etape,
}: {
  idParam?: string;
  etape?: FiltreCommande;
}) {
  const { colors } = useDesign();
  const { user, role } = useAuth();
  const editeur = role === "admin" || role === "secretaire";
  const { data } = useCommandes(user?.uid, editeur);
  const { data: users } = useUsers();
  const { data: contacts } = useContacts();
  const { data: attestations } = useReports({ type: "attestation" });
  const { data: bons } = useAllWorkOrders();
  /** Bon de la commande (directement, ou par l'attestation) : n° et bailleur bien visibles */
  const bonDe = useMemo(() => {
    const parId = new Map((bons ?? []).map((w) => [w.id, w]));
    const parDoc = new Map(
      (attestations ?? []).map((r) => [r.id, r.workOrderId]),
    );
    return (c: Commande) =>
      parId.get(
        c.workOrderId ?? (c.reportId ? (parDoc.get(c.reportId) ?? "") : ""),
      );
  }, [bons, attestations]);
  const attestees = useMemo(
    () => bonsAvecAttestation(attestations ?? []),
    [attestations],
  );
  const [filtre, setFiltre] = useState<FiltreCommande>(
    etape && FILTRES_COMMANDE.includes(etape) ? etape : "a_commander",
  );
  const [ouverte, setOuverte] = useState<Commande | "nouvelle" | null>(null);
  const [q, setQ] = useState("");

  const toutes = useMemo(() => trierCommandes(data ?? []), [data]);
  const parUid = useMemo(
    () => new Map((users ?? []).map((u) => [u.uid, u])),
    [users],
  );
  const nomDe = useCallback(
    (id?: string | null) => (id ? parUid.get(id)?.displayName : "") ?? "",
    [parUid],
  );
  // Recherche : matériel, détails, réf., fournisseur, bon, notes, personnes
  const mots = useMemo(
    () => normalizeSearch(q).split(/\s+/).filter(Boolean),
    [q],
  );
  const trouvees = useMemo(
    () =>
      mots.length
        ? toutes.filter((c) => {
            const t = normalizeSearch(
              c.materiel,
              detailsCommande(c),
              c.dimensions,
              c.reference,
              c.fournisseur?.nom,
              c.pour,
              c.notes,
              nomDe(c.demandePar),
              nomDe(c.recuperateur),
              nomDe(c.recupereePar),
            );
            return mots.every((w) => t.includes(w));
          })
        : toutes,
    [mots, toutes, nomDe],
  );
  const compte = (f: FiltreCommande) =>
    trouvees.filter((c) => dansFiltre(c, f, attestees)).length;
  const liste = useMemo(
    () => trouvees.filter((c) => dansFiltre(c, filtre, attestees)),
    [trouvees, filtre, attestees],
  );
  /** Mails par fournisseur : toute l'étape, quelle que soit la recherche */
  const listeEtape = useMemo(
    () => toutes.filter((c) => dansFiltre(c, filtre, attestees)),
    [toutes, filtre, attestees],
  );
  const fournisseurs = useMemo(
    () => (contacts ?? []).filter((c) => c.cat === "Fournisseurs"),
    [contacts],
  );
  const equipe = useMemo(() => {
    const m = new Map((users ?? []).map((u) => [u.uid, u]));
    if (user && !m.has(user.uid)) m.set(user.uid, user);
    return m;
  }, [users, user]);
  // Ouverture directe (notification, Accueil) : une fois par commande demandée,
  // dès qu'elle est chargée (réglé pendant le rendu, comme le conseille React)
  const [ouverteDirect, setOuverteDirect] = useState<string | null>(null);
  if (idParam && idParam !== ouverteDirect) {
    const c = toutes.find((x) => x.id === idParam);
    if (c) {
      setOuverteDirect(idParam);
      setFiltre(commandePosee(c, attestees) ? "posee" : c.statut);
      setOuverte(c);
    }
  }

  const groupes =
    editeur && filtre === "a_commander" ? parFournisseur(listeEtape) : [];

  return (
    <>
      <Button
        title="Commander du matériel"
        icon={Icons.add}
        fullWidth
        onPress={() => setOuverte("nouvelle")}
        testID="nouvelle-commande"
      />
      <SearchField
        value={q}
        onChangeText={setQ}
        placeholder="Matériel, fournisseur, bon, personne…"
        onClear={() => setQ("")}
      />
      <Select
        label="Afficher"
        value={filtre}
        options={FILTRES_COMMANDE.map((st) => ({
          value: st,
          label:
            st === "posee"
              ? LIBELLE_FILTRE[st]
              : `${LIBELLE_FILTRE[st]} (${compte(st)})`,
        }))}
        onChange={setFiltre}
        testID="filtre-commandes"
      />

      {groupes.some(
        (g) => g.commandes.length > 1 && g.nom !== "Fournisseur à choisir",
      ) ? (
        <Card style={styles.carte}>
          <Text style={[styles.titre, { color: colors.text }]}>
            Un mail par fournisseur
          </Text>
          {groupes
            .filter(
              (g) =>
                g.commandes.length > 1 && g.nom !== "Fournisseur à choisir",
            )
            .map((g) => (
              <Button
                key={g.nom}
                title={`${g.nom} : ${g.commandes.length} articles`}
                icon={Icons.mail}
                variant="secondary"
                size="medium"
                fullWidth
                onPress={() =>
                  void preparerMail(
                    g.commandes,
                    fournisseurs,
                    user ? nomDe(user.uid) : undefined,
                  )
                }
                testID={`mail-groupe-${g.nom}`}
              />
            ))}
        </Card>
      ) : null}

      {liste.length ? (
        <ListGroup>
          {liste.map((c) => {
            const wo = bonDe(c);
            const ref =
              c.reference?.trim() ||
              c.planning?.reference?.trim() ||
              (wo ? referenceBon(wo) : "");
            const urgent = c.urgent && c.statut !== "recuperee";
            return (
              <ListRow
                key={c.id}
                // Référence (locataire, résidence) en gras et en couleur, en premier
                // (précédée de « Urgent » en rouge, sans prendre de place à part)
                surtitre={
                  ref || urgent ? (
                    <>
                      {urgent ? (
                        <Text style={{ color: colors.danger }}>
                          {ref ? "Urgent · " : "Urgent"}
                        </Text>
                      ) : null}
                      {ref}
                    </>
                  ) : undefined
                }
                title={`${c.quantite !== 1 ? `${c.quantite} × ` : ""}${c.materiel}`}
                subtitle={[
                  detailsCommande(c),
                  c.dispo === "bureau" || c.dispo === "personne"
                    ? "En stock"
                    : c.fournisseur?.nom
                      ? `${c.dispo === "fournisseur" ? "Disponible chez" : "Fournisseur :"} ${c.fournisseur.nom}`
                      : "Fournisseur à choisir",
                  c.statut === "recuperee" && c.recupereePar
                    ? `${c.livree ? "Reçue par" : "Récupérée par"} ${nomDe(c.recupereePar)}`
                    : "",
                  c.statut === "recuperee" && ouEstMateriel(c, nomDe)
                    ? phraseOu(ouEstMateriel(c, nomDe))
                    : "",
                  [
                    wo ? `${wo.urgence ? "" : "Bon "}${bonRef(wo)}` : c.pour,
                    nomDe(c.demandePar) || "—",
                    formatDateShortFr(c.createdAt),
                  ]
                    .filter(Boolean)
                    .join(" · "),
                  c.recuperateur
                    ? `Récupération : ${nomDe(c.recuperateur)}`
                    : "",
                ]
                  .filter(Boolean)
                  .join("\n")}
                subtitleLines={6}
                subtitleSmall
                // Pastille aux couleurs de la personne qui a demandé la commande
                // et, dessous, le logo du bailleur du bon
                left={
                  <AvecBailleur
                    left={
                      <AvatarTech
                        assignedTo={c.demandePar ? [c.demandePar] : []}
                        users={equipe}
                        prefixe="Demandé par"
                        testID={`demandeur-${c.id}`}
                      />
                    }
                    bailleur={wo?.bailleur}
                    testID={`commande-bailleur-${c.id}`}
                  />
                }
                chevron
                onPress={() => setOuverte(c)}
                testID={`commande-${c.id}`}
              />
            );
          })}
        </ListGroup>
      ) : (
        <View style={styles.vide}>
          <EmptyState
            title={`Aucune commande « ${LIBELLE_FILTRE[filtre].toLowerCase()} »`}
            message={
              mots.length
                ? "Aucun résultat pour cette recherche."
                : editeur
                  ? "Les demandes des techniciens arrivent ici."
                  : "Vos demandes de matériel s'affichent ici."
            }
          />
        </View>
      )}

      <CommandeFlux
        visible={ouverte !== null}
        onClose={() => setOuverte(null)}
        commande={
          ouverte === "nouvelle"
            ? null
            : (toutes.find((x) => x.id === ouverte?.id) ?? ouverte)
        }
      />
    </>
  );
}

const styles = StyleSheet.create({
  carte: { gap: Spacing.two },
  titre: { fontSize: Type.body, fontWeight: "700" },
  vide: { paddingTop: Spacing.five },
});

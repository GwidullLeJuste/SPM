/**
 * Commandes de matériel : patron et secrétaires voient tout (à commander, commandées,
 * à récupérer, récupérées) et préparent le mail au fournisseur ; un technicien voit ses
 * demandes et celles qu'il doit aller chercher.
 */
import { useLocalSearchParams } from "expo-router";
import { useEffect, useMemo, useState } from "react";
import { StyleSheet, Text, View } from "react-native";

import { CommandeFlux } from "@/components/commande-flux";
import { preparerMail } from "@/components/commande-sheet";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { Icons } from "@/components/ui/icon";
import { ListGroup, ListRow } from "@/components/ui/list-row";
import { Screen } from "@/components/ui/screen";
import { Chip } from "@/components/ui/chip";
import { Spacing, Type } from "@/constants/theme";
import { useAuth } from "@/hooks/use-auth";
import { useCommandes, useContacts, useUsers } from "@/hooks/use-collection";
import { useDesign } from "@/hooks/use-design";
import {
  compterCommandes,
  detailsCommande,
  LIBELLE_STATUT,
  parFournisseur,
  trierCommandes,
} from "@/lib/commandes";
import { formatDateShortFr } from "@/lib/format";
import type { Commande, CommandeStatut } from "@/types/models";

export default function CommandesScreen() {
  const { colors } = useDesign();
  const { user, role } = useAuth();
  const editeur = role === "admin" || role === "secretaire";
  const { id: idParam, etape } = useLocalSearchParams<{
    id?: string;
    etape?: CommandeStatut;
  }>();
  const { data } = useCommandes(user?.uid, editeur);
  const { data: users } = useUsers();
  const { data: contacts } = useContacts();
  const [filtre, setFiltre] = useState<CommandeStatut>(
    etape &&
      ["a_commander", "commandee", "a_recuperer", "recuperee"].includes(etape)
      ? etape
      : "a_commander",
  );
  const [ouverte, setOuverte] = useState<Commande | "nouvelle" | null>(null);

  const toutes = useMemo(() => trierCommandes(data ?? []), [data]);
  const n = compterCommandes(toutes);
  const liste = toutes.filter((c) => c.statut === filtre);
  const fournisseurs = useMemo(
    () => (contacts ?? []).filter((c) => c.cat === "Fournisseurs"),
    [contacts],
  );
  const nomDe = (id?: string | null) =>
    (users ?? []).find((u) => u.uid === id)?.displayName ?? "";

  // Ouverture directe (notification, Accueil)
  useEffect(() => {
    if (!idParam) return;
    const c = toutes.find((x) => x.id === idParam);
    if (c) {
      setFiltre(c.statut);
      setOuverte(c);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [idParam, toutes.length]);

  const groupes =
    editeur && filtre === "a_commander" ? parFournisseur(liste) : [];

  return (
    <Screen testID="ecran-commandes">
      <Button
        title="Commander du matériel"
        icon={Icons.add}
        fullWidth
        onPress={() => setOuverte("nouvelle")}
        testID="nouvelle-commande"
      />
      <View
        style={styles.filtres}
        accessibilityRole="tablist"
        testID="filtre-commandes"
      >
        {(
          ["a_commander", "commandee", "a_recuperer", "recuperee"] as const
        ).map((st) => (
          <Chip
            key={st}
            label={LIBELLE_STATUT[st]}
            count={st === "recuperee" ? undefined : n[st]}
            selected={filtre === st}
            onPress={() => setFiltre(st)}
            testID={`filtre-${st}`}
          />
        ))}
      </View>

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
          {liste.map((c) => (
            <ListRow
              key={c.id}
              title={`${c.quantite !== 1 ? `${c.quantite} × ` : ""}${c.materiel}`}
              subtitle={[
                detailsCommande(c),
                c.fournisseur?.nom
                  ? `Fournisseur : ${c.fournisseur.nom}`
                  : "Fournisseur à choisir",
                c.pour,
                `${nomDe(c.demandePar) || "—"} · ${formatDateShortFr(c.createdAt)}`,
                c.recuperateur ? `Récupération : ${nomDe(c.recuperateur)}` : "",
              ]
                .filter(Boolean)
                .join("\n")}
              subtitleLines={5}
              icon={
                c.urgent && c.statut === "a_commander"
                  ? Icons.urgent
                  : Icons.documents
              }
              iconTone={
                c.urgent && c.statut === "a_commander" ? "danger" : "primary"
              }
              right={
                c.urgent && c.statut !== "recuperee" ? (
                  <Badge label="Urgent" tone="danger" />
                ) : undefined
              }
              chevron
              onPress={() => setOuverte(c)}
              testID={`commande-${c.id}`}
            />
          ))}
        </ListGroup>
      ) : (
        <View style={styles.vide}>
          <EmptyState
            title={`Aucune commande « ${LIBELLE_STATUT[filtre].toLowerCase()} »`}
            message={
              editeur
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
    </Screen>
  );
}

const styles = StyleSheet.create({
  carte: { gap: Spacing.two },
  titre: { fontSize: Type.body, fontWeight: "700" },
  filtres: { flexDirection: "row", flexWrap: "wrap", gap: Spacing.two },
  vide: { paddingTop: Spacing.five },
});

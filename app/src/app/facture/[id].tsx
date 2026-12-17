/**
 * Une facture : document scanné, montants, qui a payé.
 * Patron et secrétaires : valider, refuser, marquer remboursée (avance d'un ouvrier).
 * L'ouvrier modifie la sienne tant qu'elle est « à traiter ».
 */
import { Stack, router, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Platform,
  StyleSheet,
  Text,
  View,
} from "react-native";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { Icons } from "@/components/ui/icon";
import { ListGroup, ListRow } from "@/components/ui/list-row";
import { Screen } from "@/components/ui/screen";
import { SegmentedControl } from "@/components/ui/segmented-control";
import { Select } from "@/components/ui/select";
import { TextField } from "@/components/ui/text-field";
import { Spacing, Type } from "@/constants/theme";
import { useAuth } from "@/hooks/use-auth";
import { useExpense } from "@/hooks/use-collection";
import { useDesign } from "@/hooks/use-design";
import { todayIso } from "@/lib/dates";
import {
  CATEGORIE_LABELS,
  estBonLivraison,
  montantDu,
  natureFacture,
  parseMontant,
  statutFacture,
} from "@/lib/factures";
import { formatDateFr, formatEuro } from "@/lib/format";
import { openStoredFile } from "@/lib/open-file";
import { isEditorRole } from "@/lib/permissions";
import { showToast } from "@/lib/toast";
import { deleteExpense, updateExpense } from "@/services/expenses";
import type { Expense, ExpenseCategory, PaymentMethod } from "@/types/models";

function confirmer(titre: string, message: string, ok: () => void) {
  if (Platform.OS === "web") {
    if (window.confirm(`${titre}\n\n${message}`)) ok();
    return;
  }
  Alert.alert(titre, message, [
    { text: "Annuler", style: "cancel" },
    { text: "Confirmer", style: "destructive", onPress: ok },
  ]);
}

export default function FactureScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { data: e, loading } = useExpense(id);
  if (!e) {
    return (
      <Screen>
        <Stack.Screen options={{ title: "Facture" }} />
        {loading ? (
          <ActivityIndicator />
        ) : (
          <EmptyState
            icon={Icons.documents}
            title="Facture introuvable"
            message="Elle a peut-être été supprimée."
          />
        )}
      </Screen>
    );
  }
  return <Detail key={e.id} e={e} />;
}

function Detail({ e }: { e: Expense }) {
  const { colors } = useDesign();
  const { user, role } = useAuth();
  const gestion = isEditorRole(role);
  const auteur = user?.uid === e.authorId;
  const editable = gestion || (auteur && e.status === "a_traiter");
  const [edit, setEdit] = useState(false);
  const [f, setF] = useState({
    fournisseur: e.fournisseur,
    categorie: e.categorie,
    ttc: String(e.montantTTC).replace(".", ","),
    paiement: e.paymentMethod,
    du: String(e.montantDu ?? e.montantTTC).replace(".", ","),
    notes: e.notes ?? "",
  });
  const [busy, setBusy] = useState(false);
  const du = montantDu(e);
  // Bon de livraison : pas de montant, ni de paiement, ni de remboursement
  const bl = estBonLivraison(e);
  const nom = natureFacture(e);

  const run = async (fn: () => Promise<void>, ok: string) => {
    setBusy(true);
    try {
      await fn();
      showToast(ok);
    } catch {
      showToast("La modification n'a pas pu être enregistrée.");
    } finally {
      setBusy(false);
    }
  };

  const enregistrer = () => {
    const ttc = parseMontant(f.ttc);
    if ((ttc == null && !bl) || !f.fournisseur.trim()) return;
    run(
      async () => {
        await updateExpense(
          e.id,
          bl
            ? { fournisseur: f.fournisseur.trim(), notes: f.notes.trim() }
            : {
                fournisseur: f.fournisseur.trim(),
                categorie: f.categorie,
                montantTTC: ttc ?? 0,
                paymentMethod: f.paiement,
                ...(f.paiement === "avance_ouvrier"
                  ? { montantDu: parseMontant(f.du) ?? ttc ?? 0 }
                  : {}),
                notes: f.notes.trim(),
              },
        );
        setEdit(false);
      },
      bl ? "Bon de livraison modifié" : "Facture modifiée",
    );
  };

  return (
    <Screen keyboardAvoiding testID="facture">
      <Stack.Screen options={{ title: nom }} />
      <Card>
        <View style={styles.head}>
          <Text style={[styles.h1, { color: colors.text }]}>
            {e.fournisseur}
          </Text>
          <Badge
            label={statutFacture(e)}
            tone={
              du
                ? "warning"
                : e.status === "rembourse" || e.status === "valide"
                  ? "success"
                  : e.status === "refuse"
                    ? "danger"
                    : "warning"
            }
          />
        </View>
        <Text style={[styles.meta, { color: colors.textSecondary }]}>
          {bl ? "Bon de livraison" : CATEGORIE_LABELS[e.categorie]} ·{" "}
          {formatDateFr(e.date)} · {e.authorName}
        </Text>
        {bl ? null : (
          <>
            <Text
              style={[styles.montant, { color: colors.text }]}
              testID="facture-montant"
            >
              {formatEuro(e.montantTTC)} TTC
            </Text>
            <Text style={[styles.meta, { color: colors.textSecondary }]}>
              {e.paymentMethod === "avance_ouvrier"
                ? e.status === "rembourse"
                  ? `Payé de sa poche · remboursé le ${formatDateFr(e.rembourseLe ?? "")}`
                  : `Payé de sa poche · à rembourser : ${formatEuro(du)}`
                : "Payé par l'entreprise"}
            </Text>
          </>
        )}
        {e.notes ? (
          <Text style={[styles.meta, { color: colors.text }]}>{e.notes}</Text>
        ) : null}
      </Card>

      {e.photoPaths.length ? (
        <ListGroup>
          {e.photoPaths.map((p, i) => (
            <ListRow
              key={p}
              icon={p.endsWith(".pdf") ? Icons.pdf : Icons.image}
              title={
                e.photoPaths.length > 1
                  ? `Document ${i + 1}`
                  : bl
                    ? "Voir le bon de livraison"
                    : "Voir la facture"
              }
              chevron
              separator={i < e.photoPaths.length - 1}
              onPress={() =>
                openStoredFile(p).catch(() =>
                  showToast("Le document n'a pas pu s'ouvrir."),
                )
              }
              testID="voir-facture"
            />
          ))}
        </ListGroup>
      ) : null}

      {gestion && e.status !== "rembourse" && e.status !== "refuse" ? (
        <Card>
          {e.paymentMethod === "avance_ouvrier" && !bl ? (
            <Button
              title={`Marquer remboursé (${formatEuro(du)} à ${e.authorName})`}
              icon={Icons.check}
              loading={busy}
              onPress={() =>
                run(
                  () =>
                    updateExpense(e.id, {
                      status: "rembourse",
                      rembourseLe: todayIso(),
                      rembourseParId: user?.uid,
                    }),
                  "Remboursement enregistré",
                )
              }
              testID="marquer-rembourse"
            />
          ) : e.status === "a_traiter" ? (
            <Button
              title="Valider"
              icon={Icons.check}
              loading={busy}
              onPress={() =>
                run(
                  () => updateExpense(e.id, { status: "valide" }),
                  bl ? "Bon de livraison validé" : "Facture validée",
                )
              }
            />
          ) : null}
          <Button
            title="Refuser"
            variant="ghost"
            onPress={() =>
              run(
                () => updateExpense(e.id, { status: "refuse" }),
                bl ? "Bon de livraison refusé" : "Facture refusée",
              )
            }
          />
        </Card>
      ) : null}

      {editable && !edit ? (
        <Button
          title="Modifier"
          icon={Icons.documents}
          variant="secondary"
          onPress={() => setEdit(true)}
          testID="modifier-facture"
        />
      ) : null}
      {edit ? (
        <Card>
          {bl ? null : (
            <Select
              label="Type"
              value={f.categorie}
              options={(Object.keys(CATEGORIE_LABELS) as ExpenseCategory[]).map(
                (k) => ({ value: k, label: CATEGORIE_LABELS[k] }),
              )}
              onChange={(v) => setF({ ...f, categorie: v })}
            />
          )}
          <TextField
            label="Fournisseur"
            value={f.fournisseur}
            onChangeText={(t) => setF({ ...f, fournisseur: t })}
          />
          {bl ? null : (
            <>
              <TextField
                label="Montant TTC (€)"
                value={f.ttc}
                keyboardType="decimal-pad"
                onChangeText={(t) => setF({ ...f, ttc: t })}
              />
              <SegmentedControl
                options={[
                  { value: "carte_societe", label: "L'entreprise" },
                  { value: "avance_ouvrier", label: "De sa poche" },
                ]}
                value={f.paiement}
                onChange={(v: PaymentMethod) => setF({ ...f, paiement: v })}
              />
              {f.paiement === "avance_ouvrier" ? (
                <TextField
                  label="Montant dû (€)"
                  value={f.du}
                  keyboardType="decimal-pad"
                  onChangeText={(t) => setF({ ...f, du: t })}
                />
              ) : null}
            </>
          )}
          <TextField
            label="Note"
            value={f.notes}
            multiline
            onChangeText={(t) => setF({ ...f, notes: t })}
          />
          <View style={styles.row}>
            <Button
              title="Annuler"
              variant="secondary"
              onPress={() => setEdit(false)}
              style={styles.flex}
            />
            <Button
              title="Enregistrer"
              icon={Icons.check}
              loading={busy}
              onPress={enregistrer}
              style={styles.flex}
            />
          </View>
        </Card>
      ) : null}
      {(gestion || (auteur && e.status === "a_traiter")) && !edit ? (
        <Button
          title={bl ? "Supprimer le bon de livraison" : "Supprimer la facture"}
          variant="ghost"
          onPress={() =>
            confirmer(
              bl ? "Supprimer le bon de livraison" : "Supprimer la facture",
              bl
                ? "Il sera retiré de la base."
                : "Elle sera retirée de la base.",
              () =>
                deleteExpense(e.id).then(
                  () => router.back(),
                  () =>
                    showToast(
                      bl
                        ? "Le bon de livraison n'a pas pu être supprimé."
                        : "La facture n'a pas pu être supprimée.",
                    ),
                ),
            )
          }
        />
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  row: { flexDirection: "row", gap: Spacing.two },
  head: { flexDirection: "row", alignItems: "center", gap: Spacing.two },
  h1: { flex: 1, fontSize: Type.section, fontWeight: "700" },
  meta: { fontSize: Type.small },
  montant: { fontSize: Type.header, fontWeight: "800", marginTop: Spacing.one },
});

export { ErreurEcran as ErrorBoundary } from "@/components/erreur-ecran";

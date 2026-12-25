/**
 * Régularisation d'un bon (patron / secrétaires) : on joint le bon renvoyé par le bailleur,
 * puis les lignes de l'attestation liée passent aux nouveaux codes BPU.
 * L'attestation d'avant est gardée dans son historique des versions.
 */
import * as DocumentPicker from "expo-document-picker";
import { router } from "expo-router";
import { useMemo, useState } from "react";
import { StyleSheet, Text, View } from "react-native";

import { Button } from "@/components/ui/button";
import { Icons } from "@/components/ui/icon";
import { Sheet } from "@/components/ui/sheet";
import { TextField } from "@/components/ui/text-field";
import { Spacing, Type } from "@/constants/theme";
import { useAuth } from "@/hooks/use-auth";
import { useBpus } from "@/hooks/use-collection";
import { useDesign } from "@/hooks/use-design";
import { useQuandChange } from "@/hooks/use-quand-change";
import { bpuPourBon } from "@/lib/bpu";
import {
  ligneBpu,
  lignesChangees,
  lignesRegularisees,
  lireQuantiteSaisie,
  saisieDe,
  type SaisieLigne,
} from "@/lib/regularisation";
import { ancienneAGarder, devientAuteur } from "@/lib/historique-attestation";
import { showToast } from "@/lib/toast";
import { addReportVersion, updateReport } from "@/services/reports";
import {
  envoyerFichierPlusTard,
  guessContentType,
  safeFileName,
} from "@/services/uploads";
import { updateWorkOrder } from "@/services/workOrders";
import type { Report, WorkOrder } from "@/types/models";

type Fichier = { uri: string; name: string; mimeType: string };

/**
 * Bon régularisé déjà choisi ailleurs (saisie d'un bon dont le n° existe déjà) :
 * gardé ici le temps d'ouvrir le bon d'origine, puis repris par la fiche.
 */
let enAttente: { woId: string; fichier: Fichier } | null = null;
export function deposerBonRenvoye(woId: string, fichier: Fichier | null) {
  enAttente = fichier ? { woId, fichier } : null;
}
function reprendreBonRenvoye(woId: string): Fichier | null {
  if (enAttente?.woId !== woId) return null;
  const f = enAttente.fichier;
  enAttente = null;
  return f;
}

const euros = (n: number) =>
  n.toLocaleString("fr-FR", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });

export function RegularisationBon({
  visible,
  onClose,
  wo,
  attestations,
}: {
  visible: boolean;
  onClose: () => void;
  wo: WorkOrder;
  /** Attestations liées au bon */
  attestations: Report[];
}) {
  const { colors } = useDesign();
  const { user } = useAuth();
  const { data: bpus } = useBpus();
  const [fichier, setFichier] = useState<Fichier | null>(null);
  const [saisies, setSaisies] = useState<Record<string, SaisieLigne[]>>({});
  const [busy, setBusy] = useState(false);

  // À chaque ouverture : les lignes des attestations, sans fichier choisi
  useQuandChange(visible, () => {
    if (!visible) return;
    setFichier(reprendreBonRenvoye(wo.id));
    setSaisies(
      Object.fromEntries(
        attestations.map((r) => [r.id, (r.lignes ?? []).map(saisieDe)]),
      ),
    );
  });

  const bpuDe = useMemo(
    () => (r: Report) =>
      (r.bpuId && (bpus ?? []).find((b) => b.id === r.bpuId)) ||
      bpuPourBon(r.bailleur, null, bpus ?? []),
    [bpus],
  );

  const choisirFichier = async () => {
    const r = await DocumentPicker.getDocumentAsync({
      type: ["application/pdf", "image/*"],
      copyToCacheDirectory: true,
    });
    if (r.canceled || !r.assets?.[0]) return;
    const a = r.assets[0];
    setFichier({
      uri: a.uri,
      name: a.name,
      mimeType: a.mimeType ?? guessContentType(a.name),
    });
  };

  const changer = (rid: string, i: number, patch: Partial<SaisieLigne>) =>
    setSaisies((s) => ({
      ...s,
      [rid]: (s[rid] ?? []).map((x, j) => (j === i ? { ...x, ...patch } : x)),
    }));

  const quantiteKo = attestations.some((r) =>
    (saisies[r.id] ?? []).some((x) => lireQuantiteSaisie(x.quantite) === null),
  );

  const enregistrer = async () => {
    if (!user) return;
    if (quantiteKo) {
      showToast("Une quantité n'est pas lisible.");
      return;
    }
    setBusy(true);
    try {
      let fichierPath: string | null = null;
      if (fichier) {
        const nom = safeFileName(
          `regularisation-${new Date().toISOString().slice(0, 10)}-${fichier.name}`,
        );
        // Sans réseau (sous-sol) : gardé sur le téléphone, envoyé au retour du réseau
        fichierPath = await envoyerFichierPlusTard(
          fichier.uri,
          `sources/${wo.id}/${nom}`,
          fichier.mimeType,
        );
      }
      const modifies: string[] = [];
      for (const r of attestations) {
        const avant = r.lignes ?? [];
        const apres = lignesRegularisees(avant, saisies[r.id] ?? [], bpuDe(r));
        if (!lignesChangees(avant, apres)) continue;
        if (ancienneAGarder(r, user.uid))
          await addReportVersion(r, "avant_modification", {
            uid: user.uid,
            nom: user.displayName,
          });
        // Vérifié au serveur : des lignes changées ailleurs entre-temps ne sont pas écrasées,
        // et les totaux sont recalculés avec le taux enregistré (jamais un taux par défaut)
        await updateReport(
          r.id,
          { lignes: apres, ...devientAuteur(r, user.uid) },
          {
            garde: { lignes: avant },
            by: { uid: user.uid, nom: user.displayName },
          },
        );
        modifies.push(r.id);
      }
      await updateWorkOrder(wo.id, {
        // Déjà facturé ou payé : la suite reste ; sinon le bon est terminé
        ...(wo.status === "facture" || wo.status === "paye"
          ? {}
          : { status: "termine" as const }),
        regularisation: {
          recuLe: Date.now(),
          par: user.uid,
          parNom: user.displayName,
          fichierPath,
          documents: modifies,
        },
      });
      showToast(
        modifies.length
          ? "Bon régularisé : l'attestation a les nouveaux codes"
          : "Bon régularisé",
      );
      onClose();
    } catch (e) {
      showToast(
        e instanceof Error
          ? e.message
          : "La régularisation n'a pas pu être enregistrée.",
      );
    } finally {
      setBusy(false);
    }
  };

  return (
    <Sheet
      visible={visible}
      onClose={onClose}
      title="Bon régularisé reçu"
      plein
    >
      <View style={styles.wrap} testID="regularisation-bon">
        <Text style={[styles.aide, { color: colors.textSecondary }]}>
          Joignez le bon renvoyé par le bailleur, puis mettez les codes BPU de
          l&apos;attestation à jour. L&apos;attestation d&apos;avant reste dans
          son historique.
        </Text>

        <Text style={[styles.titre, { color: colors.text }]}>Bon renvoyé</Text>
        <Button
          title={
            fichier ? fichier.name : "Joindre le bon renvoyé (PDF ou photo)"
          }
          icon={Icons.documents}
          variant="secondary"
          onPress={() => void choisirFichier()}
          fullWidth
          testID="joindre-bon-renvoye"
        />

        {attestations.length ? (
          attestations.map((r) => {
            const bpu = bpuDe(r);
            const apres = lignesRegularisees(
              r.lignes ?? [],
              saisies[r.id] ?? [],
              bpu,
            );
            const total = apres.reduce(
              (s, l) => s + l.quantite * l.prixUnitaireHT,
              0,
            );
            return (
              <View key={r.id} style={styles.doc} testID={`regul-${r.id}`}>
                <Text style={[styles.titre, { color: colors.text }]}>
                  Attestation du{" "}
                  {new Date(r.dateIntervention).toLocaleDateString("fr-FR")}
                </Text>
                {(r.lignes ?? []).map((l, i) => {
                  const s = saisies[r.id]?.[i] ?? saisieDe(l);
                  const nouveau = apres[i];
                  const change =
                    s.code.trim().toUpperCase() !==
                    (l.code ?? "").toUpperCase();
                  const connu = change ? ligneBpu(bpu, s.code) : null;
                  return (
                    <View
                      key={i}
                      style={[
                        styles.ligne,
                        { borderTopColor: colors.separator },
                      ]}
                    >
                      <Text
                        style={[styles.designation, { color: colors.text }]}
                      >
                        {nouveau.designation}
                      </Text>
                      <View style={styles.champs}>
                        <TextField
                          label="Code BPU"
                          value={s.code}
                          autoCapitalize="characters"
                          onChangeText={(t) => changer(r.id, i, { code: t })}
                          containerStyle={styles.code}
                          hint={
                            change
                              ? connu
                                ? `Avant : ${l.code ?? "sans code"}`
                                : "Code absent du BPU : prix inchangé"
                              : undefined
                          }
                          testID={`regul-code-${i}`}
                        />
                        <TextField
                          label="Quantité"
                          value={s.quantite}
                          keyboardType="decimal-pad"
                          onChangeText={(t) =>
                            changer(r.id, i, { quantite: t })
                          }
                          containerStyle={styles.quantite}
                          error={
                            lireQuantiteSaisie(s.quantite) === null
                              ? "Illisible"
                              : null
                          }
                        />
                      </View>
                      <Text
                        style={[styles.aide, { color: colors.textSecondary }]}
                      >
                        {euros(nouveau.prixUnitaireHT)} € HT l&apos;unité
                      </Text>
                    </View>
                  );
                })}
                <Text style={[styles.total, { color: colors.text }]}>
                  Total HT : {euros(total)} €
                </Text>
                <Button
                  title="Ouvrir l'attestation (ajouter ou retirer une ligne)"
                  variant="ghost"
                  onPress={() => {
                    onClose();
                    router.push(`/document/${r.id}`);
                  }}
                />
              </View>
            );
          })
        ) : (
          <Text style={[styles.aide, { color: colors.textSecondary }]}>
            Aucune attestation n&apos;est liée à ce bon : seul le bon renvoyé
            sera enregistré.
          </Text>
        )}

        <Button
          title="Enregistrer la régularisation"
          icon={Icons.check}
          loading={busy}
          disabled={quantiteKo}
          onPress={() => void enregistrer()}
          fullWidth
          testID="enregistrer-regularisation"
        />
      </View>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: Spacing.three },
  aide: { fontSize: Type.small, lineHeight: 20 },
  titre: { fontSize: Type.body, fontWeight: "700" },
  doc: { gap: Spacing.two },
  ligne: {
    gap: Spacing.one,
    paddingTop: Spacing.two,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  designation: { fontSize: Type.body, fontWeight: "600" },
  champs: { flexDirection: "row", gap: Spacing.two },
  code: { flex: 2 },
  quantite: { flex: 1 },
  total: { fontSize: Type.body, fontWeight: "700", textAlign: "right" },
});

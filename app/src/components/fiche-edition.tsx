/**
 * Modification d'une fiche de l'annuaire : nom, précisions, adresse, téléphones, e-mail,
 * codes d'accès. Patron et secrétaires : toutes les fiches ; technicien : les fiches
 * locataires et celles qu'il a créées (règles Firestore).
 */
import { useEffect, useState } from "react";
import { ScrollView, StyleSheet, Text, View } from "react-native";

import { Button } from "@/components/ui/button";
import { IconButton } from "@/components/ui/icon-button";
import { Icons } from "@/components/ui/icon";
import { Select } from "@/components/ui/select";
import { Sheet } from "@/components/ui/sheet";
import { TextField } from "@/components/ui/text-field";
import { Spacing, Type } from "@/constants/theme";
import { useAuth } from "@/hooks/use-auth";
import { useDesign } from "@/hooks/use-design";
import { MODELES_COMMANDE } from "@/lib/commande-modeles";
import { contactSearchText, villeOf } from "@/lib/annuaire";
import { showToast } from "@/lib/toast";
import { planPropagation } from "@/lib/propagation-locataire";
import { updateContact } from "@/services/contacts";
import { updateReport } from "@/services/reports";
import { updateWorkOrder } from "@/services/workOrders";
import type {
  AccessCode,
  Contact,
  ContactPhone,
  Report,
  WorkOrder,
} from "@/types/models";

type Props = {
  visible: boolean;
  onClose: () => void;
  fiche: Contact | null;
  /** Bons et documents, pour reporter les nouvelles infos du locataire */
  bons?: readonly WorkOrder[];
  docs?: readonly Report[];
};

export function FicheEdition({
  visible,
  onClose,
  fiche,
  bons = [],
  docs = [],
}: Props) {
  const { colors } = useDesign();
  const [nom, setNom] = useState("");
  const [sub, setSub] = useState("");
  const [adresse, setAdresse] = useState("");
  const [residence, setResidence] = useState("");
  const [mail, setMail] = useState("");
  const [tels, setTels] = useState<ContactPhone[]>([]);
  const [codes, setCodes] = useState<AccessCode[]>([]);
  const [noteAcces, setNoteAcces] = useState("");
  const [batiment, setBatiment] = useState("");
  const [logement, setLogement] = useState("");
  /** Fournisseur : par défaut / conseillé pour chaque type de matériel */
  const [pourCommandes, setPourCommandes] = useState<
    Record<string, "defaut" | "propose">
  >({});
  const { role } = useAuth();
  const editeur = role === "admin" || role === "secretaire";
  const [saving, setSaving] = useState(false);
  const [essai, setEssai] = useState(false);

  useEffect(() => {
    if (!visible || !fiche) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- la fiche reste montée : elle est remise à zéro à chaque ouverture
    setEssai(false);
    setNom(fiche.nom);
    setSub(fiche.sub);
    setAdresse(fiche.adresse);
    setResidence(fiche.residence ?? "");
    setMail(fiche.mail ?? "");
    setTels(
      fiche.tels.length
        ? fiche.tels
        : [
            {
              label: fiche.cat === "Locataires" ? "Locataire" : "Appeler",
              numero: "",
            },
          ],
    );
    setCodes(fiche.codes);
    setNoteAcces(fiche.noteAcces ?? "");
    setBatiment(fiche.batiment ?? "");
    setLogement(fiche.logement ?? "");
    setPourCommandes(fiche.commande ?? {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible, fiche?.id]);

  if (!fiche) return null;
  const locataire = fiche.cat === "Locataires";

  const enregistrer = async () => {
    setEssai(true);
    if (!nom.trim()) return;
    setSaving(true);
    try {
      const propres = tels
        .map((t) => ({
          label: t.label.trim() || "Appeler",
          numero: t.numero.trim(),
        }))
        .filter((t) => t.numero);
      const lesCodes = codes
        .map((k) => ({ label: k.label.trim() || "Code", code: k.code.trim() }))
        .filter((k) => k.code);
      const patch = {
        nom: nom.trim(),
        sub: sub.trim(),
        adresse: adresse.trim(),
        ville: villeOf(adresse.trim()) || fiche.ville,
        ...(locataire
          ? {
              residence: residence.trim() || undefined,
              batiment: batiment.trim(),
              logement: logement.trim(),
            }
          : {}),
        mail: mail.trim() || undefined,
        tels: propres,
        codes: lesCodes,
        noteAcces: noteAcces.trim(),
        ...(fiche.cat === "Fournisseurs" && editeur
          ? { commande: pourCommandes }
          : {}),
      };
      await updateContact(fiche.id, {
        ...patch,
        searchText: contactSearchText({ ...fiche, ...patch }),
      });
      // Reporte le nom et le téléphone sur les bons, le planning et les documents pas encore envoyés
      const plan = planPropagation(fiche, { ...fiche, ...patch }, bons, docs);
      const res = await Promise.allSettled([
        ...plan.bons.map((b) =>
          updateWorkOrder(b.id, { locataire: b.locataire }),
        ),
        ...plan.docs.map((d) => updateReport(d.id, { locataire: d.locataire })),
      ]);
      const ok = (from: number, n: number) =>
        res.slice(from, from + n).filter((r) => r.status === "fulfilled")
          .length;
      const nb = ok(0, plan.bons.length);
      const nd = ok(plan.bons.length, plan.docs.length);
      const echecs = res.length - nb - nd;
      const parts = [
        nb ? `${nb} bon${nb > 1 ? "s" : ""}` : "",
        nd ? `${nd} document${nd > 1 ? "s" : ""}` : "",
      ].filter(Boolean);
      showToast(
        `Fiche enregistrée${parts.length ? ` · ${parts.join(" et ")} mis à jour` : ""}${echecs ? ` · ${echecs} non modifiable${echecs > 1 ? "s" : ""}` : ""}`,
      );
      onClose();
    } catch {
      showToast("La fiche n'a pas pu être enregistrée.");
    } finally {
      setSaving(false);
    }
  };

  const setTel = (i: number, p: Partial<ContactPhone>) =>
    setTels((l) => l.map((t, j) => (j === i ? { ...t, ...p } : t)));
  const setCode = (i: number, p: Partial<AccessCode>) =>
    setCodes((l) => l.map((k, j) => (j === i ? { ...k, ...p } : k)));

  return (
    <Sheet visible={visible} onClose={onClose} title="Modifier la fiche">
      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.body}
        testID="fiche-edition"
      >
        <TextField
          label="Nom"
          value={nom}
          onChangeText={setNom}
          required
          error={essai && !nom.trim() ? "Le nom est obligatoire." : null}
          testID="fiche-nom"
        />
        <TextField
          label={
            locataire ? "Précisions (bât., étage, logement…)" : "Précisions"
          }
          value={sub}
          onChangeText={setSub}
          testID="fiche-sub"
        />
        {locataire ? (
          <TextField
            label="Résidence"
            value={residence}
            onChangeText={setResidence}
            testID="fiche-residence"
          />
        ) : null}
        {locataire ? (
          <>
            <TextField
              label="Bâtiment / Escalier / Étage"
              value={batiment}
              onChangeText={setBatiment}
              placeholder="Bâtiment B / Escalier 2 / 3e étage"
              hint="Repris sur les devis."
              testID="fiche-batiment"
            />
            <TextField
              label="Logement"
              value={logement}
              onChangeText={setLogement}
              placeholder="Appartement n° 34, Type 3"
              testID="fiche-logement"
            />
          </>
        ) : null}
        <TextField
          label="Adresse"
          value={adresse}
          onChangeText={setAdresse}
          placeholder="N°, rue, code postal, ville"
          testID="fiche-adresse"
        />

        <Text style={[styles.titre, { color: colors.text }]}>Téléphones</Text>
        {tels.map((t, i) => (
          <View key={i} style={styles.ligne}>
            <TextField
              label="Libellé"
              value={t.label}
              onChangeText={(v) => setTel(i, { label: v })}
              containerStyle={styles.libelle}
            />
            <TextField
              label="Numéro"
              value={t.numero}
              onChangeText={(v) => setTel(i, { numero: v })}
              keyboardType="phone-pad"
              containerStyle={styles.flex}
              testID={`fiche-tel-${i}`}
            />
            <IconButton
              icon={Icons.close}
              variant="plain"
              accessibilityLabel="Retirer ce numéro"
              onPress={() => setTels((l) => l.filter((_, j) => j !== i))}
            />
          </View>
        ))}
        <Button
          title="Ajouter un numéro"
          icon={Icons.add}
          variant="ghost"
          onPress={() =>
            setTels((l) => [
              ...l,
              { label: locataire ? "Locataire" : "Appeler", numero: "" },
            ])
          }
          testID="fiche-ajouter-tel"
        />

        <TextField
          label="E-mail"
          value={mail}
          onChangeText={setMail}
          keyboardType="email-address"
          autoCapitalize="none"
          testID="fiche-mail"
        />

        <Text style={[styles.titre, { color: colors.text }]}>
          Codes d&apos;accès
        </Text>
        {codes.map((k, i) => (
          <View key={i} style={styles.ligne}>
            <TextField
              label="Accès"
              value={k.label}
              onChangeText={(v) => setCode(i, { label: v })}
              containerStyle={styles.flex}
            />
            <TextField
              label="Code"
              value={k.code}
              onChangeText={(v) => setCode(i, { code: v })}
              containerStyle={styles.libelle}
            />
            <IconButton
              icon={Icons.close}
              variant="plain"
              accessibilityLabel="Retirer ce code"
              onPress={() => setCodes((l) => l.filter((_, j) => j !== i))}
            />
          </View>
        ))}
        <Button
          title="Ajouter un code"
          icon={Icons.add}
          variant="ghost"
          onPress={() => setCodes((l) => [...l, { label: "", code: "" }])}
        />
        <TextField
          label="Note d'accès (affichée sur les rendez-vous)"
          value={noteAcces}
          onChangeText={setNoteAcces}
          placeholder="Clé chez le gardien, interphone 12…"
          multiline
          testID="fiche-note-acces"
        />

        {fiche.cat === "Fournisseurs" && editeur ? (
          <>
            <Text style={[styles.titre, { color: colors.text }]}>
              Commandes de matériel
            </Text>
            <Text style={{ color: colors.textSecondary, fontSize: Type.small }}>
              « Par défaut » : pré-choisi dans la demande. « Conseillé » : en
              tête de la liste des fournisseurs.
            </Text>
            {MODELES_COMMANDE.filter((x) => x.id !== "autre").map((x) => (
              <Select
                key={x.id}
                label={x.titre}
                value={pourCommandes[x.id] ?? "non"}
                options={[
                  { value: "non", label: "Non" },
                  { value: "defaut", label: "Par défaut" },
                  { value: "propose", label: "Conseillé" },
                ]}
                onChange={(v) =>
                  setPourCommandes((p) => {
                    const n = { ...p };
                    if (v === "non") delete n[x.id];
                    else n[x.id] = v;
                    return n;
                  })
                }
                testID={`fiche-commande-${x.id}`}
              />
            ))}
          </>
        ) : null}

        <Button
          title="Enregistrer"
          icon={Icons.check}
          fullWidth
          loading={saving}
          onPress={enregistrer}
          testID="fiche-enregistrer"
        />
      </ScrollView>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  scroll: { maxHeight: 620 },
  body: { gap: Spacing.three, paddingBottom: Spacing.three },
  titre: { fontSize: Type.body, fontWeight: "700" },
  ligne: { flexDirection: "row", alignItems: "flex-end", gap: Spacing.two },
  libelle: { width: 120 },
  flex: { flex: 1 },
});

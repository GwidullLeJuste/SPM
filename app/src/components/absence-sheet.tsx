/**
 * Congés ou maladie : la personne choisit le motif, la période et qui la remplace.
 * À l'enregistrement, ses rendez-vous de la période passent au remplaçant ; on ne peut
 * plus lui en donner pendant ce temps (voir AssigneePicker).
 */
import * as DocumentPicker from "expo-document-picker";
import { useMemo, useState } from "react";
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
import { Icon, Icons } from "@/components/ui/icon";
import { IconButton } from "@/components/ui/icon-button";
import { SegmentedControl } from "@/components/ui/segmented-control";
import { Select } from "@/components/ui/select";
import { Sheet } from "@/components/ui/sheet";
import { TextField } from "@/components/ui/text-field";
import { Radius, Spacing, Type } from "@/constants/theme";
import { useDesign } from "@/hooks/use-design";
import {
  chevauchement,
  joursAbsence,
  libelleAbsence,
  periodeAbsence,
} from "@/lib/absences";
import { parseDateFr } from "@/lib/calendar";
import { formatDateLongFr, formatDateShortFr } from "@/lib/format";
import { openStoredFile } from "@/lib/open-file";
import { scanFacture } from "@/lib/scan-facture";
import { showToast } from "@/lib/toast";
import {
  createAbsence,
  deleteAbsence,
  newAbsenceId,
  transfererRendezVous,
  updateAbsence,
  uploadJustificatif,
} from "@/services/absences";
import type {
  Absence,
  AbsenceJustificatif,
  AbsenceMotif,
  AppUser,
} from "@/types/models";

const PERSONNE = "__personne__";

type Props = {
  visible: boolean;
  onClose: () => void;
  /** Absence à modifier ; null = nouvelle */
  absence: Absence | null;
  /** Nouvelle : premier jour proposé (yyyy-mm-dd) */
  day: string;
  /** Moi */
  moi: AppUser | null;
  /** Patron / secrétaire : déclare l'absence de n'importe qui */
  editeur: boolean;
  /** Toute l'équipe de terrain (absents et remplaçants possibles) */
  equipe: AppUser[];
  /** Absences connues (chevauchements, remplaçant lui-même absent) */
  absences: Absence[];
  namesOf: (uids: string[]) => string;
  onSaved?: (du: string) => void;
};

export function AbsenceSheet({
  visible,
  onClose,
  absence,
  day,
  moi,
  editeur,
  equipe,
  absences,
  namesOf,
  onSaved,
}: Props) {
  const { colors } = useDesign();
  const [motif, setMotif] = useState<AbsenceMotif>("conges");
  const [qui, setQui] = useState("");
  const [du, setDu] = useState("");
  const [au, setAu] = useState("");
  const [remplacant, setRemplacant] = useState(PERSONNE);
  const [notes, setNotes] = useState("");
  const [essai, setEssai] = useState(false);
  const [saving, setSaving] = useState(false);
  /** Maladie : arrêt de travail joint (scan PDF ou photo) */
  const [justif, setJustif] = useState<AbsenceJustificatif | null>(null);
  const [envoi, setEnvoi] = useState(false);
  /** Identifiant de l'absence, réservé pour y ranger l'arrêt avant l'enregistrement */
  const [absId, setAbsId] = useState("");

  // Remis à zéro à chaque ouverture (et quand l'absence affichée change)
  const cle = visible ? (absence?.id ?? "nouvelle") : null;
  const [cleVue, setCleVue] = useState<string | null>(null);
  if (cle !== cleVue) {
    setCleVue(cle);
    if (cle) {
      setEssai(false);
      setMotif(absence?.motif ?? "conges");
      setQui(absence?.uid ?? moi?.uid ?? "");
      setDu(formatDateShortFr(absence?.du ?? day));
      setAu(formatDateShortFr(absence?.au ?? day));
      setRemplacant(absence?.remplacant ?? PERSONNE);
      setNotes(absence?.notes ?? "");
      setJustif(absence?.justificatif ?? null);
      setAbsId(absence?.id ?? newAbsenceId());
    }
  }

  const canEdit = !absence || editeur || absence.uid === moi?.uid;
  const duIso = parseDateFr(du);
  const auIso = parseDateFr(au);
  const ordreOk = !!duIso && !!auIso && duIso <= auIso;
  const periode = ordreOk ? { du: duIso!, au: auIso! } : null;
  const doublon =
    periode && qui
      ? chevauchement(absences, { uid: qui, ...periode }, absence?.id)
      : null;

  const personnes = useMemo(() => {
    const l = [...equipe];
    if (moi && !l.some((u) => u.uid === moi.uid)) l.push(moi);
    return l.sort((a, b) => a.displayName.localeCompare(b.displayName));
  }, [equipe, moi]);

  /** Remplaçants : les autres, sauf ceux eux-mêmes absents sur la période */
  const remplacants = personnes.filter(
    (u) =>
      u.uid !== qui &&
      (!periode || !chevauchement(absences, { uid: u.uid, ...periode })),
  );
  /** Remplaçant choisi, s'il est encore possible (autre personne, pas absente) */
  const remplacantOk =
    remplacant !== PERSONNE && remplacants.some((u) => u.uid === remplacant)
      ? remplacant
      : PERSONNE;

  /** L'arrêt est rangé dans le dossier de la personne : changer de personne le retire */
  const justifOk =
    motif === "maladie" && justif?.path.startsWith(`absences/${qui}/`)
      ? justif
      : null;

  const joindre = async (f: { uri: string; nom: string; mimeType: string }) => {
    if (!qui) {
      showToast("Choisissez d'abord la personne absente.");
      return;
    }
    setEnvoi(true);
    try {
      const j = await uploadJustificatif(qui, absId, f);
      setJustif(j);
      if (absence) await updateAbsence(absence.id, { justificatif: j });
      showToast("Arrêt de travail joint");
    } catch (e) {
      showToast(
        e instanceof Error ? e.message : "L'arrêt n'a pas pu être envoyé.",
      );
    } finally {
      setEnvoi(false);
    }
  };
  const scanner = async () => {
    try {
      const r = await scanFacture(null, "arret-maladie");
      if (r) await joindre({ uri: r.uri, nom: r.name, mimeType: r.mimeType });
    } catch {
      showToast("Le scanner n'a pas pu s'ouvrir.");
    }
  };
  const choisirFichier = async () => {
    const r = await DocumentPicker.getDocumentAsync({
      type: ["application/pdf", "image/*"],
      copyToCacheDirectory: true,
    });
    const a = r.canceled ? null : r.assets?.[0];
    if (!a) return;
    await joindre({
      uri: a.uri,
      nom: a.name,
      mimeType:
        a.mimeType ??
        (a.name.toLowerCase().endsWith(".pdf") ? "application/pdf" : "image/jpeg"),
    });
  };
  const retirerJustif = () => {
    setJustif(null);
    if (absence)
      updateAbsence(absence.id, { justificatif: null }).catch(() =>
        showToast("L'arrêt n'a pas pu être retiré."),
      );
  };
  const voirJustif = (j: AbsenceJustificatif) =>
    openStoredFile(j.path).catch(() =>
      showToast("Le fichier n'a pas pu être ouvert."),
    );

  /** Bloc « Arrêt de travail » : scanner, choisir un fichier, voir, retirer */
  const blocArret = (
    <View style={styles.arret} testID="absence-arret">
      <View style={styles.arretTete}>
        <Icon name={Icons.maladie} size={18} color={colors.text} />
        <Text style={[styles.arretTitre, { color: colors.text }]}>
          Arrêt de travail
        </Text>
      </View>
      {envoi ? (
        <View style={styles.arretLigne}>
          <ActivityIndicator color={colors.primary} />
          <Text style={[styles.info, { color: colors.textSecondary }]}>
            Envoi de l’arrêt…
          </Text>
        </View>
      ) : justifOk ? (
        <View
          style={[
            styles.arretFichier,
            { backgroundColor: colors.success + "1A", borderColor: colors.success + "66" },
          ]}
        >
          <Icon
            name={justifOk.mimeType.includes("pdf") ? Icons.pdf : Icons.image}
            size={22}
            color={colors.success}
          />
          <View style={styles.flex}>
            <Text
              style={[styles.arretNom, { color: colors.text }]}
              numberOfLines={1}
            >
              {justifOk.nom}
            </Text>
            <Text style={[styles.aide, { color: colors.textSecondary }]}>
              Joint le {formatDateShortFr(justifOk.ajouteLe)}
            </Text>
          </View>
          <IconButton
            icon={Icons.eye}
            accessibilityLabel="Voir l'arrêt de travail"
            onPress={() => voirJustif(justifOk)}
            variant="plain"
            testID="absence-arret-voir"
          />
          <IconButton
            icon={Icons.close}
            accessibilityLabel="Retirer l'arrêt de travail"
            onPress={retirerJustif}
            variant="plain"
            testID="absence-arret-retirer"
          />
        </View>
      ) : (
        <>
          <Text style={[styles.aide, { color: colors.textSecondary }]}>
            Scannez l’arrêt ou joignez le PDF / la photo. Seuls vous et le
            bureau pouvez le voir.
          </Text>
          <View style={styles.arretLigne}>
            <Button
              title="Scanner l'arrêt"
              icon={Icons.camera}
              variant="secondary"
              size="medium"
              onPress={scanner}
              style={styles.flex}
              testID="absence-arret-scanner"
            />
            <Button
              title="Fichier"
              icon={Icons.attach}
              variant="secondary"
              size="medium"
              onPress={choisirFichier}
              style={styles.flex}
              testID="absence-arret-fichier"
            />
          </View>
        </>
      )}
    </View>
  );

  const enregistrer = async () => {
    setEssai(true);
    if (!qui || !periode || doublon) return;
    // L'arrêt est rangé dans le dossier de la personne : on ne le déplace pas d'une
    // personne à l'autre (donnée de santé). Il faut d'abord le retirer.
    if (absence?.justificatif && qui !== absence.uid) {
      showToast(
        `Un arrêt de travail est joint pour ${namesOf([absence.uid])} : remettez cette personne, retirez l'arrêt, puis changez de personne.`,
      );
      return;
    }
    setSaving(true);
    try {
      const data = {
        uid: qui,
        motif,
        du: periode.du,
        au: periode.au,
        remplacant: remplacantOk === PERSONNE ? null : remplacantOk,
        notes: notes.trim() || undefined,
        justificatif: justifOk ?? (absence?.justificatif ? null : undefined),
      };
      if (absence) await updateAbsence(absence.id, data);
      else await createAbsence(data, absId);
      let transfert = "";
      try {
        const { bons, evenements } = await transfererRendezVous(data);
        const n = bons + evenements;
        if (n)
          transfert = ` · ${n} rendez-vous ${
            data.remplacant
              ? `passé${n > 1 ? "s" : ""} à ${namesOf([data.remplacant])}`
              : `non assigné${n > 1 ? "s" : ""}`
          }`;
      } catch {
        transfert = " · les rendez-vous n'ont pas pu être réassignés";
      }
      showToast(
        `${motif === "maladie" ? `Arrêt maladie ${absence ? "modifié" : "enregistré"}` : `Congés ${absence ? "modifiés" : "enregistrés"}`}${transfert}`,
      );
      onSaved?.(periode.du);
      onClose();
    } catch (e) {
      showToast(
        e instanceof Error ? e.message : "L'absence n'a pas pu être enregistrée.",
      );
    } finally {
      setSaving(false);
    }
  };

  const supprimer = () => {
    if (!absence) return;
    const go = () =>
      deleteAbsence(absence.id)
        .then(() => {
          showToast("Absence supprimée");
          onClose();
        })
        .catch(() => showToast("L'absence n'a pas pu être supprimée."));
    const texte = `${libelleAbsence(absence)} de ${namesOf([absence.uid])} ${periodeAbsence(absence)}. Les rendez-vous déjà passés au remplaçant lui restent.`;
    if (Platform.OS === "web") {
      if (window.confirm(`Supprimer l'absence ?\n${texte}`)) go();
    } else {
      Alert.alert("Supprimer l’absence", texte, [
        { text: "Annuler", style: "cancel" },
        { text: "Supprimer", style: "destructive", onPress: go },
      ]);
    }
  };

  const titre = absence
    ? canEdit
      ? "Modifier l'absence"
      : `${libelleAbsence(absence)} · ${namesOf([absence.uid])}`
    : "Congés ou maladie";

  return (
    <Sheet visible={visible} onClose={onClose} title={titre}>
      <View style={styles.body} testID="absence-sheet">
        {absence && !canEdit ? (
          <>
            <Badge
              label={`${periodeAbsence(absence)} · ${joursAbsence(absence)} j`}
              tone="warning"
            />
            <Text style={[styles.info, { color: colors.text }]}>
              {absence.remplacant
                ? `Remplacé par : ${namesOf([absence.remplacant])}`
                : "Pas de remplaçant : ses rendez-vous sont non assignés."}
            </Text>
            {absence.notes ? (
              <Text style={[styles.info, { color: colors.textSecondary }]}>
                {absence.notes}
              </Text>
            ) : null}
          </>
        ) : (
          <>
            {absence ? (
              <Text style={[styles.info, { color: colors.textSecondary }]}>
                Changez les dates pour raccourcir ou prolonger l’absence : les
                rendez-vous des nouveaux jours passent aussi au remplaçant.
              </Text>
            ) : null}
            <SegmentedControl
              options={[
                { value: "conges", label: "Congés", icon: Icons.conges },
                { value: "maladie", label: "Maladie", icon: Icons.maladie },
              ]}
              value={motif}
              onChange={setMotif}
              accessibilityLabel="Motif"
              testID="absence-motif"
            />
            {editeur ? (
              <Select
                label="Personne absente"
                value={qui}
                options={personnes.map((u) => ({
                  value: u.uid,
                  label: u.displayName,
                  color: u.color,
                }))}
                onChange={setQui}
                required
                error={essai && !qui ? "Choisissez la personne." : null}
                testID="absence-qui"
              />
            ) : (
              <Text style={[styles.info, { color: colors.textSecondary }]}>
                Pour : {namesOf([qui]) || "moi"}
              </Text>
            )}
            <TextField
              label="Du"
              value={du}
              onChangeText={setDu}
              placeholder="jj/mm/aaaa"
              keyboardType="numbers-and-punctuation"
              required
              error={
                (essai || du) && !duIso ? "Date invalide (jj/mm/aaaa)" : null
              }
              hint={duIso ? formatDateLongFr(duIso) : undefined}
              testID="absence-du"
            />
            <TextField
              label="Au (inclus)"
              value={au}
              onChangeText={setAu}
              placeholder="jj/mm/aaaa"
              keyboardType="numbers-and-punctuation"
              required
              error={
                (essai || au) && !auIso
                  ? "Date invalide (jj/mm/aaaa)"
                  : duIso && auIso && auIso < duIso
                    ? "La fin est avant le début."
                    : doublon
                      ? `Déjà absent ${periodeAbsence(doublon)} (${libelleAbsence(doublon).toLowerCase()}).`
                      : null
              }
              hint={
                periode
                  ? `${formatDateLongFr(periode.au)} · ${joursAbsence(periode)} jour${joursAbsence(periode) > 1 ? "s" : ""}`
                  : undefined
              }
              testID="absence-au"
            />
            {motif === "maladie" ? blocArret : null}
            <Select
              label="Remplacé par"
              value={remplacantOk}
              options={[
                { value: PERSONNE, label: "Personne (non assignés)" },
                ...remplacants.map((u) => ({
                  value: u.uid,
                  label: u.displayName,
                  color: u.color,
                })),
              ]}
              onChange={setRemplacant}
              hint={
                remplacantOk === PERSONNE
                  ? "Ses rendez-vous de la période deviennent non assignés."
                  : `Ses rendez-vous de la période passent à ${namesOf([remplacantOk])}.`
              }
              testID="absence-remplacant"
            />
            <Text style={[styles.aide, { color: colors.textSecondary }]}>
              Pendant l’absence, on ne peut plus lui assigner de rendez-vous.
            </Text>
            <TextField
              label="Notes (facultatif)"
              value={notes}
              onChangeText={setNotes}
              multiline
              testID="absence-notes"
            />
            <Button
              title={absence ? "Enregistrer" : "Ajouter l'absence"}
              icon={Icons.check}
              fullWidth
              loading={saving}
              onPress={enregistrer}
              testID="absence-enregistrer"
            />
            {absence ? (
              <Button
                title="Supprimer l'absence"
                icon={Icons.close}
                variant="danger"
                fullWidth
                onPress={supprimer}
                testID="absence-supprimer"
              />
            ) : null}
          </>
        )}
      </View>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  body: { gap: Spacing.three, paddingBottom: Spacing.three },
  info: { fontSize: Type.body, lineHeight: 24 },
  aide: { fontSize: Type.small },
  flex: { flex: 1, minWidth: 0 },
  arret: { gap: Spacing.two },
  arretTete: { flexDirection: "row", alignItems: "center", gap: Spacing.two },
  arretTitre: { fontSize: Type.body, fontWeight: "700" },
  arretLigne: { flexDirection: "row", alignItems: "center", gap: Spacing.two },
  arretFichier: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.two,
    paddingVertical: Spacing.two,
    paddingLeft: Spacing.three,
    borderWidth: 1,
    borderRadius: Radius.medium,
  },
  arretNom: { fontSize: Type.body, fontWeight: "600" },
});

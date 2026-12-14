/**
 * Congés ou maladie : la personne choisit le motif, la période et qui la remplace.
 * À l'enregistrement, ses rendez-vous de la période passent au remplaçant ; on ne peut
 * plus lui en donner pendant ce temps (voir AssigneePicker).
 */
import { useMemo, useState } from "react";
import { Alert, Platform, StyleSheet, Text, View } from "react-native";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Icons } from "@/components/ui/icon";
import { SegmentedControl } from "@/components/ui/segmented-control";
import { Select } from "@/components/ui/select";
import { Sheet } from "@/components/ui/sheet";
import { TextField } from "@/components/ui/text-field";
import { Spacing, Type } from "@/constants/theme";
import { useDesign } from "@/hooks/use-design";
import {
  chevauchement,
  joursAbsence,
  MOTIF_LABELS,
  periodeAbsence,
} from "@/lib/absences";
import { parseDateFr } from "@/lib/calendar";
import { formatDateLongFr, formatDateShortFr } from "@/lib/format";
import { showToast } from "@/lib/toast";
import {
  createAbsence,
  deleteAbsence,
  transfererRendezVous,
  updateAbsence,
} from "@/services/absences";
import type { Absence, AbsenceMotif, AppUser } from "@/types/models";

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

  const enregistrer = async () => {
    setEssai(true);
    if (!qui || !periode || doublon) return;
    setSaving(true);
    try {
      const data = {
        uid: qui,
        motif,
        du: periode.du,
        au: periode.au,
        remplacant: remplacantOk === PERSONNE ? null : remplacantOk,
        notes: notes.trim() || undefined,
      };
      if (absence) await updateAbsence(absence.id, data);
      else await createAbsence(data);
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
    const texte = `${MOTIF_LABELS[absence.motif]} de ${namesOf([absence.uid])} ${periodeAbsence(absence)}. Les rendez-vous déjà passés au remplaçant lui restent.`;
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
      : `${MOTIF_LABELS[absence.motif]} · ${namesOf([absence.uid])}`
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
                      ? `Déjà absent ${periodeAbsence(doublon)} (${MOTIF_LABELS[doublon.motif].toLowerCase()}).`
                      : null
              }
              hint={
                periode
                  ? `${formatDateLongFr(periode.au)} · ${joursAbsence(periode)} jour${joursAbsence(periode) > 1 ? "s" : ""}`
                  : undefined
              }
              testID="absence-au"
            />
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
});

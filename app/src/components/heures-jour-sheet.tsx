/**
 * Fiche d'un jour d'heures : travaillé (arrivée, pauses, départ) ou absent (congés, maladie).
 * « Pas de pause » : une seule plage, de l'arrivée au départ.
 */
import { useMemo, useState } from "react";
import { StyleSheet, Switch, Text, View } from "react-native";

import { Button } from "@/components/ui/button";
import { Icons } from "@/components/ui/icon";
import { SegmentedControl } from "@/components/ui/segmented-control";
import { Select, type SelectOption } from "@/components/ui/select";
import { Sheet } from "@/components/ui/sheet";
import { ChiffresAlignes, Spacing, Type } from "@/constants/theme";
import { useDesign } from "@/hooks/use-design";
import {
  dureeJour,
  enHeure,
  erreurPlages,
  journeeNormale,
  NOMS_JOURS,
  jourSemaine,
  texteDuree,
} from "@/lib/heures";
import type { AbsenceMotif, JourHeures, PlageHoraire } from "@/types/models";

type Mode = "travail" | AbsenceMotif;
type Pause = { debut: string; fin: string };

/** Heures au quart d'heure, de 5:00 à 23:45 */
const HEURES: SelectOption<string>[] = Array.from({ length: 76 }, (_, i) => {
  const h = enHeure(300 + i * 15);
  return { value: h, label: h.replace(/^0/, "") };
});

function options(actuelle: string): SelectOption<string>[] {
  return HEURES.some((o) => o.value === actuelle) || !actuelle
    ? HEURES
    : [...HEURES, { value: actuelle, label: actuelle }].sort((a, b) =>
        a.value.localeCompare(b.value),
      );
}

function versEtat(plages: PlageHoraire[]) {
  return {
    arrivee: plages[0]?.debut ?? "",
    depart: plages[plages.length - 1]?.fin ?? "",
    pauses: plages
      .slice(0, -1)
      .map((p, i) => ({ debut: p.fin, fin: plages[i + 1].debut })),
  };
}

function versPlages(
  arrivee: string,
  depart: string,
  pauses: Pause[],
  sansPause: boolean,
): PlageHoraire[] {
  if (sansPause || !pauses.length) return [{ debut: arrivee, fin: depart }];
  const res: PlageHoraire[] = [];
  let debut = arrivee;
  for (const p of pauses) {
    res.push({ debut, fin: p.debut });
    debut = p.fin;
  }
  res.push({ debut, fin: depart });
  return res;
}

export function HeuresJourSheet(props: {
  /** Jour ouvert (yyyy-mm-dd), null = fermé */
  iso: string | null;
  jour: JourHeures | null;
  /** Congés repris du planning des absences, si rien n'est noté */
  absenceAuto: AbsenceMotif | null;
  onClose: () => void;
  /** null = effacer ce qui est noté ce jour-là */
  onSave: (jour: JourHeures | null) => Promise<void>;
}) {
  const { iso } = props;
  const titre = iso
    ? `${NOMS_JOURS[jourSemaine(iso) - 1]} ${iso.slice(8, 10)}/${iso.slice(5, 7)}`
    : "";
  return (
    <Sheet visible={!!iso} onClose={props.onClose} title={titre}>
      {iso ? <Contenu key={iso} {...props} iso={iso} /> : null}
    </Sheet>
  );
}

function Contenu({
  iso,
  jour,
  absenceAuto,
  onClose,
  onSave,
}: {
  iso: string;
  jour: JourHeures | null;
  absenceAuto: AbsenceMotif | null;
  onClose: () => void;
  onSave: (jour: JourHeures | null) => Promise<void>;
}) {
  const { colors } = useDesign();
  const depart0 = useState(() => {
    const p = jour?.plages.length ? jour.plages : journeeNormale(iso);
    return versEtat(p.length ? p : [{ debut: "08:00", fin: "12:00" }]);
  })[0];
  const [mode, setMode] = useState<Mode>(
    () => jour?.absence ?? (!jour ? absenceAuto : null) ?? "travail",
  );
  const [arrivee, setArrivee] = useState(depart0.arrivee);
  const [depart, setDepart] = useState(depart0.depart);
  const [pauses, setPauses] = useState<Pause[]>(depart0.pauses);
  const [sansPause, setSansPause] = useState(!depart0.pauses.length);
  const [busy, setBusy] = useState(false);
  const [erreurEnvoi, setErreurEnvoi] = useState<string | null>(null);

  const remplir = (plages: PlageHoraire[]) => {
    const e = versEtat(plages);
    setArrivee(e.arrivee);
    setDepart(e.depart);
    setPauses(e.pauses);
    setSansPause(plages.length === 1);
  };

  const plages = useMemo(
    () => versPlages(arrivee, depart, pauses, sansPause),
    [arrivee, depart, pauses, sansPause],
  );
  const erreur = mode === "travail" ? erreurPlages(plages) : null;
  const minutes = mode === "travail" && !erreur ? dureeJour({ plages }) : 0;
  const normal = dureeJour({ plages: journeeNormale(iso) });
  const ecart = minutes - normal;

  const enregistrer = async (j: JourHeures | null) => {
    setBusy(true);
    setErreurEnvoi(null);
    try {
      await onSave(j);
      onClose();
    } catch (e) {
      setErreurEnvoi(
        e instanceof Error ? e.message : "Enregistrement impossible.",
      );
    } finally {
      setBusy(false);
    }
  };

  const sec = { color: colors.textSecondary };

  return (
    <View style={styles.pile} testID="heures-jour">
      <SegmentedControl
        options={[
          { value: "travail", label: "Travaillé" },
          { value: "conges", label: "Congés" },
          { value: "maladie", label: "Maladie" },
        ]}
        value={mode}
        onChange={setMode}
        accessibilityLabel="Ce jour-là"
      />

      {mode === "travail" ? (
        <>
          <View style={styles.ligneSwitch}>
            <View style={styles.flex}>
              <Text style={[styles.label, { color: colors.text }]}>
                Pas de pause
              </Text>
              <Text style={[styles.aide, sec]}>
                De l&apos;arrivée au départ sans s&apos;arrêter
              </Text>
            </View>
            <Switch
              value={sansPause}
              onValueChange={(v) => {
                setSansPause(v);
                if (!v && !pauses.length)
                  setPauses([{ debut: "12:00", fin: "13:00" }]);
              }}
              accessibilityLabel="Pas de pause"
              testID="sans-pause"
            />
          </View>

          <Select
            label="Arrivée"
            value={arrivee || null}
            options={options(arrivee)}
            onChange={setArrivee}
            testID="heure-arrivee"
          />

          {!sansPause
            ? pauses.map((p, i) => (
                <View key={i} style={styles.pause}>
                  <View style={styles.rangee}>
                    <Select
                      label={
                        pauses.length > 1
                          ? `Pause ${i + 1} : début`
                          : "Pause : début"
                      }
                      value={p.debut}
                      options={options(p.debut)}
                      onChange={(v) =>
                        setPauses((ps) =>
                          ps.map((x, k) => (k === i ? { ...x, debut: v } : x)),
                        )
                      }
                      style={styles.flex}
                    />
                    <Select
                      label="fin"
                      value={p.fin}
                      options={options(p.fin)}
                      onChange={(v) =>
                        setPauses((ps) =>
                          ps.map((x, k) => (k === i ? { ...x, fin: v } : x)),
                        )
                      }
                      style={styles.flex}
                    />
                  </View>
                  <Button
                    title="Enlever cette pause"
                    variant="ghost"
                    size="medium"
                    onPress={() => {
                      const reste = pauses.filter((_, k) => k !== i);
                      setPauses(reste);
                      if (!reste.length) setSansPause(true);
                    }}
                  />
                </View>
              ))
            : null}

          {!sansPause && pauses.length < 2 ? (
            <Button
              title="Ajouter une pause"
              icon={Icons.add}
              variant="secondary"
              size="medium"
              onPress={() => {
                const der = pauses[pauses.length - 1];
                setPauses([
                  ...pauses,
                  der
                    ? { debut: "16:00", fin: "16:15" }
                    : { debut: "12:00", fin: "13:00" },
                ]);
              }}
              testID="ajouter-pause"
            />
          ) : null}

          <Select
            label="Départ"
            value={depart || null}
            options={options(depart)}
            onChange={setDepart}
            testID="heure-depart"
          />

          <View style={styles.total}>
            {erreur ? (
              <Text style={[styles.label, { color: colors.danger }]}>
                {erreur}
              </Text>
            ) : (
              <>
                <Text
                  style={[
                    styles.duree,
                    ChiffresAlignes,
                    { color: colors.text },
                  ]}
                >
                  {texteDuree(minutes)}
                </Text>
                {normal && ecart ? (
                  <Text
                    style={[
                      styles.aide,
                      {
                        color:
                          ecart > 0 ? colors.warning : colors.textSecondary,
                      },
                    ]}
                  >
                    {ecart > 0
                      ? `${texteDuree(ecart)} de plus qu'un jour normal`
                      : `${texteDuree(-ecart)} de moins qu'un jour normal`}
                  </Text>
                ) : (
                  <Text style={[styles.aide, sec]}>
                    {normal ? "Journée normale" : "Jour de repos d'habitude"}
                  </Text>
                )}
              </>
            )}
          </View>

          {journeeNormale(iso).length ? (
            <Button
              title="Remettre l'horaire normal"
              variant="ghost"
              size="medium"
              onPress={() => remplir(journeeNormale(iso))}
            />
          ) : null}
        </>
      ) : (
        <Text style={[styles.aide, sec]}>
          {mode === "conges"
            ? "Journée de congés : aucune heure comptée."
            : "Arrêt maladie : aucune heure comptée."}
        </Text>
      )}

      {erreurEnvoi ? (
        <Text style={[styles.label, { color: colors.danger }]}>
          {erreurEnvoi}
        </Text>
      ) : null}

      <Button
        title="Enregistrer"
        size="xl"
        fullWidth
        loading={busy}
        disabled={!!erreur}
        onPress={() =>
          void enregistrer(
            mode === "travail" ? { plages } : { plages: [], absence: mode },
          )
        }
        testID="enregistrer-jour"
      />
      {jour ? (
        <Button
          title="Effacer ce jour"
          variant="ghost"
          onPress={() => void enregistrer(null)}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  pile: { gap: Spacing.three },
  flex: { flex: 1 },
  rangee: { flexDirection: "row", gap: Spacing.two },
  pause: { gap: Spacing.one },
  ligneSwitch: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.three,
  },
  label: { fontSize: Type.body, fontWeight: "600" },
  aide: { fontSize: Type.small },
  total: {
    alignItems: "center",
    gap: Spacing.one,
    paddingVertical: Spacing.two,
  },
  duree: { fontSize: Type.title, fontWeight: "800" },
});

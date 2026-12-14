/**
 * Accueil du technicien, « Ma journée » : la date, un résumé, puis ses interventions du jour
 * en frise (heures à gauche, rail, faites en grisé avec un point vert). Celle à faire
 * maintenant est la carte pleine couleur (`CarteMaintenant`). Journée vide : la première
 * intervention du prochain jour qui en a une.
 */
import AsyncStorage from "@react-native-async-storage/async-storage";
import { router } from "expo-router";
import { useCallback, useEffect, useMemo, useState } from "react";
import { StyleSheet, Text, View } from "react-native";

import { CarteMaintenant } from "@/components/ma-journee-carte";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Icon, Icons } from "@/components/ui/icon";
import { Spacing, Type } from "@/constants/theme";
import { useDesign } from "@/hooks/use-design";
import { objetCourt, quiOuOu } from "@/lib/bonLabels";
import { formatDateLongFr, formatTime } from "@/lib/format";
import { jourParle } from "@/lib/message-locataire";
import {
  etatDuBon,
  interventionCourante,
  interventionsDuJour,
  premiereDuProchainJour,
  resumeJournee,
} from "@/lib/statut-intervention";
import type { Contact, Report, WorkOrder } from "@/types/models";

type Props = {
  uid: string;
  /** Tous les bons (faits compris) : la frise montre aussi ce qui est déjà fait */
  bons: readonly WorkOrder[];
  reports: readonly Report[];
  contacts: readonly Contact[];
  now: number;
};

const CLE_DEBUTS = "spm-debuts-intervention";

/** Heures de début notées sur l'appareil en appuyant sur « Je commence » */
function useDebuts() {
  const [debuts, setDebuts] = useState<Record<string, number>>({});
  useEffect(() => {
    AsyncStorage.getItem(CLE_DEBUTS)
      .then((v) => {
        if (v) setDebuts(JSON.parse(v) as Record<string, number>);
      })
      .catch(() => undefined);
  }, []);
  const noter = useCallback((id: string, heure: number) => {
    setDebuts((d) => {
      // On ne garde que la dernière semaine
      const limite = heure - 7 * 24 * 3600_000;
      const n = Object.fromEntries(
        Object.entries({ ...d, [id]: heure }).filter(([, h]) => h > limite),
      );
      AsyncStorage.setItem(CLE_DEBUTS, JSON.stringify(n)).catch(
        () => undefined,
      );
      return n;
    });
  }, []);
  return { debuts, noter };
}

function majuscule(s: string): string {
  return s ? s[0].toUpperCase() + s.slice(1) : s;
}

/** « 12/12 » quand l'heure n'est pas celle d'aujourd'hui (en cours oubliée, rdv de la veille) */
function autreJour(ms: number, now: number): string | null {
  const a = new Date(ms);
  const b = new Date(now);
  if (a.toDateString() === b.toDateString()) return null;
  const n = (x: number) => String(x).padStart(2, "0");
  return `${n(a.getDate())}/${n(a.getMonth() + 1)}`;
}

const openBon = (id: string) =>
  router.push({ pathname: "/bon/[id]", params: { id } });

export function MaJournee({ uid, bons, reports, contacts, now }: Props) {
  const { colors } = useDesign();
  const { debuts, noter } = useDebuts();
  /** Bons pour lesquels « J'y vais » a été touché (gardé tant que l'écran est monté) */
  const [partis, setPartis] = useState<Readonly<Record<string, true>>>({});
  const duJour = useMemo(
    () => interventionsDuJour(bons, uid, now),
    [bons, uid, now],
  );
  const courante = interventionCourante(duJour);
  const demain = useMemo(
    () => (duJour.length ? null : premiereDuProchainJour(bons, uid, now)),
    [duJour.length, bons, uid, now],
  );

  return (
    <View style={styles.page} testID="ma-journee">
      <View style={styles.tete}>
        <Text style={[styles.date, { color: colors.textSecondary }]}>
          {majuscule(formatDateLongFr(now).replace(/ \d{4}$/, ""))}
        </Text>
        <Text
          style={[styles.titre, { color: colors.text }]}
          accessibilityRole="header"
        >
          Ma journée
        </Text>
        <Text
          style={[styles.resume, { color: colors.text }]}
          testID="ma-journee-resume"
        >
          {resumeJournee(duJour)}
        </Text>
      </View>

      {duJour.length ? (
        <View style={styles.frise}>
          {duJour.map((wo, i) => {
            const etat = etatDuBon(wo);
            const estCourante = wo.id === courante?.id;
            const fait = etat === "fait";
            // Une autre intervention restée en cours (la courante est celle du dessus)
            const autreEnCours = !estCourante && etat === "en_cours";
            const debut = wo.rdv ? formatTime(wo.rdv.start) : "";
            // Rendez-vous d'un autre jour : la date, puis l'heure de début
            const jour = wo.rdv ? autreJour(wo.rdv.start, now) : null;
            return (
              <View key={wo.id} style={styles.ligne}>
                <View style={styles.heures}>
                  <Text
                    style={[
                      styles.heure,
                      { color: fait ? colors.textSecondary : colors.text },
                    ]}
                  >
                    {jour ?? debut}
                  </Text>
                  {wo.rdv ? (
                    <Text style={[styles.fin, { color: colors.textSecondary }]}>
                      {jour ? debut : formatTime(wo.rdv.end)}
                    </Text>
                  ) : null}
                </View>
                <View style={styles.rail}>
                  {duJour.length > 1 ? (
                    <View
                      style={[
                        styles.trait,
                        { backgroundColor: colors.separator },
                        i === 0 && styles.traitPremier,
                        i === duJour.length - 1 && styles.traitDernier,
                      ]}
                    />
                  ) : null}
                  <View
                    style={[
                      styles.point,
                      fait
                        ? { backgroundColor: colors.success }
                        : estCourante
                          ? {
                              backgroundColor: colors.primary,
                              borderColor: colors.primarySoft,
                              borderWidth: 4,
                              width: 22,
                              height: 22,
                              borderRadius: 11,
                            }
                          : autreEnCours
                            ? {
                                backgroundColor: colors.warning,
                                borderColor: colors.warningSoft,
                                borderWidth: 3,
                              }
                            : {
                                backgroundColor: colors.background,
                                borderColor: colors.textSecondary,
                                borderWidth: 2,
                              },
                    ]}
                  />
                </View>
                <View style={styles.contenu}>
                  {estCourante ? (
                    <CarteMaintenant
                      wo={wo}
                      uid={uid}
                      reports={reports}
                      contacts={contacts}
                      now={now}
                      parti={!!partis[wo.id]}
                      onParti={() =>
                        setPartis((p) => ({ ...p, [wo.id]: true }))
                      }
                      debuts={debuts}
                      onCommence={(h) => noter(wo.id, h)}
                    />
                  ) : (
                    <Card
                      onPress={() => openBon(wo.id)}
                      accessibilityLabel={`${jour ? `Le ${jour}, ` : ""}${debut ? `${debut}, ` : ""}${quiOuOu(wo)}${fait ? ", faite" : autreEnCours ? ", en cours" : ""}. Ouvrir le bon`}
                      style={[styles.carte, fait && styles.faite]}
                      testID={`journee-${wo.id}`}
                    >
                      <Text
                        style={[styles.qui, { color: colors.text }]}
                        numberOfLines={1}
                      >
                        {quiOuOu(wo)}
                      </Text>
                      <Text
                        style={[styles.ou, { color: colors.textSecondary }]}
                        numberOfLines={1}
                      >
                        {[wo.residence, wo.adresse?.ville]
                          .filter(Boolean)
                          .join(", ")}
                      </Text>
                      <Text
                        style={[styles.objet, { color: colors.text }]}
                        numberOfLines={2}
                      >
                        {[
                          objetCourt(wo.objet, 60),
                          fait ? "fait" : etat === "en_cours" ? "en cours" : "",
                        ]
                          .filter(Boolean)
                          .join(" · ")}
                      </Text>
                    </Card>
                  )}
                </View>
              </View>
            );
          })}
        </View>
      ) : (
        <Card style={styles.vide} testID="ma-journee-vide">
          <View
            style={[styles.videIcone, { backgroundColor: colors.successSoft }]}
          >
            <Icon name={Icons.success} size={30} color={colors.success} />
          </View>
          <Text style={[styles.videTitre, { color: colors.text }]}>
            Rien de prévu aujourd&apos;hui
          </Text>
          {demain?.rdv ? (
            <>
              <Text style={[styles.videTexte, { color: colors.textSecondary }]}>
                Prochaine intervention {jourParle(demain.rdv.start, now)} à{" "}
                {formatTime(demain.rdv.start)} : {quiOuOu(demain)}
                {demain.residence ? `, ${demain.residence}` : ""}.
              </Text>
              <Button
                title="Voir le bon"
                variant="secondary"
                onPress={() => openBon(demain.id)}
                fullWidth
                testID="ma-journee-prochaine"
              />
            </>
          ) : (
            <Text style={[styles.videTexte, { color: colors.textSecondary }]}>
              Aucune intervention prévue pour l&apos;instant.
            </Text>
          )}
        </Card>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  page: { gap: Spacing.four },
  tete: { gap: 2, marginTop: Spacing.two },
  date: { fontSize: Type.body, fontWeight: "600" },
  titre: { fontSize: Type.largeTitle, fontWeight: "800", letterSpacing: -0.3 },
  resume: { fontSize: Type.body, marginTop: Spacing.one },
  frise: {},
  ligne: { flexDirection: "row", alignItems: "stretch" },
  heures: {
    width: 54,
    alignItems: "flex-end",
    paddingTop: Spacing.three,
  },
  heure: {
    fontSize: Type.body,
    fontWeight: "800",
    fontVariant: ["tabular-nums"],
  },
  fin: {
    fontSize: Type.small,
    fontWeight: "600",
    fontVariant: ["tabular-nums"],
  },
  rail: { width: 22, alignItems: "center" },
  trait: { position: "absolute", top: 0, bottom: 0, width: 2 },
  traitPremier: { top: Spacing.three + 10 },
  traitDernier: { bottom: undefined, height: Spacing.three + 10 },
  point: {
    marginTop: Spacing.three + 3,
    width: 16,
    height: 16,
    borderRadius: 8,
  },
  contenu: { flex: 1, paddingBottom: Spacing.three },
  carte: { gap: 2 },
  faite: { opacity: 0.55 },
  qui: { fontSize: Type.bodyLarge, fontWeight: "700" },
  ou: { fontSize: Type.small },
  objet: { fontSize: Type.body },
  vide: {
    alignItems: "center",
    gap: Spacing.two,
    paddingVertical: Spacing.four,
  },
  videIcone: {
    width: 56,
    height: 56,
    borderRadius: 28,
    alignItems: "center",
    justifyContent: "center",
  },
  videTitre: { fontSize: Type.section, fontWeight: "700" },
  videTexte: { fontSize: Type.body, textAlign: "center", lineHeight: 24 },
});

/**
 * Heures des salariés (patron et secrétaires) : le mois de chaque technicien, les semaines
 * signées à valider, et l'export du décompte (Excel du comptable ou PDF), un fichier par
 * salarié. Le fichier Excel est aussi refait par le serveur et rangé dans Firebase.
 */
import { Image } from "expo-image";
import { useMemo, useState } from "react";
import { Alert, Platform, StyleSheet, Text, View } from "react-native";

import { AvatarTech } from "@/components/avatar-tech";
import { JoursSemaine, ResumeSemaine } from "@/components/heures-semaine";
import { Badge, type BadgeTone } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { IconButton } from "@/components/ui/icon-button";
import { Icons } from "@/components/ui/icon";
import { ListGroup, ListRow } from "@/components/ui/list-row";
import { LoadingView } from "@/components/ui/loading-view";
import { Sheet } from "@/components/ui/sheet";
import { ChiffresAlignes, Spacing, Type } from "@/constants/theme";
import {
  useAbsences,
  useSemainesHeures,
  useUsers,
} from "@/hooks/use-collection";
import { useDesign, useTexteSurFond } from "@/hooks/use-design";
import { exporterExcelHeures, exporterPdfHeures } from "@/lib/export-heures";
import {
  aujourdhuiIso,
  debutExercice,
  decalerMois,
  joursAffiches,
  lundiDe,
  moisDe,
  noteSesHeures,
  resumeMois,
  semainesDuMois,
  texteDuree,
  titreMois,
  titreSemaine,
} from "@/lib/heures";
import type { DonneesDecompte } from "@/lib/heures-excel";
import { getEntreprise } from "@/services/entreprise";
import { changerStatutSemaine, getSemaines } from "@/services/heures";
import type { Absence, AppUser, SemaineHeures } from "@/types/models";

function dire(titre: string, message: string) {
  if (Platform.OS === "web") window.alert(`${titre}\n\n${message}`);
  else Alert.alert(titre, message);
}

const STATUTS: Record<
  SemaineHeures["statut"] | "vide",
  { label: string; tone: BadgeTone }
> = {
  vide: { label: "Rien noté", tone: "neutral" },
  brouillon: { label: "À signer", tone: "warning" },
  signee: { label: "Signée", tone: "primary" },
  validee: { label: "Validée", tone: "success" },
};

/** Données du décompte d'un salarié pour l'exercice (octobre → septembre) du mois */
async function donnees(
  u: AppUser,
  annee: number,
  mois: number,
  absences: Absence[],
): Promise<DonneesDecompte> {
  const debut = debutExercice(annee, mois);
  const [semaines, entreprise] = await Promise.all([
    getSemaines(u.uid, lundiDe(`${debut}-10-01`), `${debut + 1}-09-30`),
    getEntreprise(),
  ]);
  return {
    uid: u.uid,
    nom: u.displayName,
    etablissement: entreprise.nom,
    semaines,
    absences: absences.filter((a) => a.uid === u.uid),
  };
}

export function HeuresBureau() {
  const { colors } = useDesign();
  const texteFond = useTexteSurFond();
  const [{ annee, mois }, setMois] = useState(() => moisDe(aujourdhuiIso()));
  const lundis = useMemo(() => semainesDuMois(annee, mois), [annee, mois]);
  const debutSaison = lundiDe(`${debutExercice(annee, mois)}-10-01`);
  const { data: users } = useUsers();
  const { data: semaines, loading } = useSemainesHeures(
    null,
    lundis[0],
    lundis[lundis.length - 1],
  );
  const { data: absences } = useAbsences(debutSaison);
  const [ouvert, setOuvert] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  const techniciens = useMemo(
    () =>
      (users ?? [])
        .filter((u) => noteSesHeures(u) && u.active !== false)
        .sort((a, b) => a.displayName.localeCompare(b.displayName, "fr")),
    [users],
  );
  const parUid = useMemo(
    () => new Map((users ?? []).map((u) => [u.uid, u])),
    [users],
  );
  const resumes = useMemo(
    () =>
      new Map(
        techniciens.map((u) => [
          u.uid,
          resumeMois(
            annee,
            mois,
            (semaines ?? []).filter((s) => s.uid === u.uid),
            u.uid,
            absences ?? [],
          ),
        ]),
      ),
    [techniciens, semaines, absences, annee, mois],
  );
  const aValider = (semaines ?? []).filter((s) => s.statut === "signee");

  const faire = async (cle: string, f: () => Promise<void>) => {
    setBusy(cle);
    try {
      await f();
    } catch (e) {
      dire("Action impossible", e instanceof Error ? e.message : "Réessaie.");
    } finally {
      setBusy(null);
    }
  };

  const exporter = (u: AppUser, quoi: "excel" | "pdf") =>
    faire(`${quoi}-${u.uid}`, async () => {
      const d = await donnees(u, annee, mois, absences ?? []);
      if (quoi === "excel") await exporterExcelHeures(d, annee, mois);
      else await exporterPdfHeures(d, annee, mois);
    });

  const tech = ouvert ? parUid.get(ouvert) : undefined;
  const sec = { color: colors.textSecondary };

  return (
    <>
      <View style={styles.nav}>
        <IconButton
          icon={Icons.chevronLeft}
          accessibilityLabel="Mois d'avant"
          onPress={() => setMois(decalerMois(annee, mois, -1))}
        />
        <Text
          style={[styles.navTitre, { color: colors.text }]}
          accessibilityRole="header"
        >
          {titreMois(annee, mois)}
        </Text>
        <IconButton
          icon={Icons.chevronRight}
          accessibilityLabel="Mois d'après"
          onPress={() => setMois(decalerMois(annee, mois, 1))}
        />
      </View>
      <Text style={[styles.aide, texteFond]}>
        Les semaines à cheval sur deux mois comptent en entier.
      </Text>

      {loading && !semaines ? <LoadingView forme="roue" /> : null}

      {techniciens.length ? (
        <ListGroup>
          {techniciens.map((u) => {
            const r = resumes.get(u.uid);
            const statuts = r?.semaines.map((s) => s.statut) ?? [];
            const global: SemaineHeures["statut"] | "vide" = statuts.every(
              (s) => s === "validee",
            )
              ? "validee"
              : statuts.every((s) => s === "validee" || s === "signee")
                ? "signee"
                : statuts.some((s) => s !== "vide")
                  ? "brouillon"
                  : "vide";
            const signees = statuts.filter(
              (s) => s === "signee" || s === "validee",
            ).length;
            return (
              <ListRow
                key={u.uid}
                testID={`heures-${u.uid}`}
                title={u.displayName}
                subtitle={`${texteDuree(r?.minutes ?? 0)} · ${signees}/${statuts.length} signées${r?.auDela ? `\n+${texteDuree(r.auDela)} au-delà de 39 h` : ""}`}
                subtitleLines={3}
                subtitleSmall
                left={<AvatarTech assignedTo={[u.uid]} users={parUid} />}
                right={
                  <Badge
                    label={STATUTS[global].label}
                    tone={STATUTS[global].tone}
                  />
                }
                onPress={() => setOuvert(u.uid)}
              />
            );
          })}
        </ListGroup>
      ) : (
        <Text style={[styles.aide, sec]}>Aucun technicien.</Text>
      )}

      {aValider.length ? (
        <Button
          title={`Valider les semaines signées (${aValider.length})`}
          icon={Icons.check}
          size="xl"
          fullWidth
          loading={busy === "valider-tout"}
          onPress={() =>
            void faire("valider-tout", async () => {
              for (const s of aValider)
                await changerStatutSemaine(s.id, "validee");
            })
          }
          testID="valider-tout"
        />
      ) : null}

      <Text style={[styles.aide, texteFond]}>
        Le fichier Excel de chaque technicien (modèle du comptable,
        d&apos;octobre à septembre) est mis à jour tout seul dans la base à
        chaque changement, et sauvegardé avec les autres fichiers. Les
        techniciens ne voient que leurs heures.
      </Text>

      <Sheet
        visible={!!tech}
        onClose={() => setOuvert(null)}
        title={tech?.displayName}
        plein
      >
        {tech ? (
          <DetailTechnicien
            tech={tech}
            annee={annee}
            mois={mois}
            lundis={lundis}
            semaines={(semaines ?? []).filter((s) => s.uid === tech.uid)}
            absences={absences ?? []}
            busy={busy}
            onExporter={(q) => void exporter(tech, q)}
            onStatut={(id, st) =>
              void faire(`statut-${id}`, () => changerStatutSemaine(id, st))
            }
          />
        ) : null}
      </Sheet>
    </>
  );
}

function DetailTechnicien({
  tech,
  annee,
  mois,
  lundis,
  semaines,
  absences,
  busy,
  onExporter,
  onStatut,
}: {
  tech: AppUser;
  annee: number;
  mois: number;
  lundis: string[];
  semaines: SemaineHeures[];
  absences: Absence[];
  busy: string | null;
  onExporter: (quoi: "excel" | "pdf") => void;
  onStatut: (id: string, statut: "validee" | "brouillon") => void;
}) {
  const { colors } = useDesign();
  const [lundi, setLundi] = useState<string | null>(null);
  const r = resumeMois(annee, mois, semaines, tech.uid, absences);
  const sec = { color: colors.textSecondary };
  const debut = debutExercice(annee, mois);

  if (lundi) {
    const s = semaines.find((x) => x.lundi === lundi) ?? null;
    const jours = joursAffiches(s, lundi, tech.uid, absences);
    return (
      <View style={styles.pile}>
        <Button
          title="Retour au mois"
          icon={Icons.back}
          variant="ghost"
          onPress={() => setLundi(null)}
        />
        <Text style={[styles.navTitre, { color: colors.text }]}>
          Semaine du {titreSemaine(lundi)}
        </Text>
        <ResumeSemaine jours={jours} />
        <JoursSemaine jours={jours} aujourdhui={aujourdhuiIso()} />
        {s?.signature ? (
          <Card>
            <Text style={[styles.aide, sec]}>
              Signée le {new Date(s.signeLe ?? 0).toLocaleDateString("fr-FR")}
            </Text>
            <Image
              source={{ uri: s.signature }}
              style={styles.signature}
              contentFit="contain"
              accessibilityLabel={`Signature de ${tech.displayName}`}
            />
          </Card>
        ) : null}
        {s?.statut === "signee" ? (
          <Button
            title="Valider la semaine"
            icon={Icons.check}
            size="xl"
            fullWidth
            loading={busy === `statut-${s.id}`}
            onPress={() => onStatut(s.id, "validee")}
          />
        ) : null}
        {s && s.statut !== "brouillon" ? (
          <Button
            title="Rouvrir pour correction"
            variant="secondary"
            fullWidth
            loading={busy === `statut-${s.id}`}
            onPress={() => onStatut(s.id, "brouillon")}
          />
        ) : null}
      </View>
    );
  }

  return (
    <View style={styles.pile}>
      <Card>
        <View style={styles.resume}>
          <View style={styles.flex}>
            <Text
              style={[styles.gros, ChiffresAlignes, { color: colors.text }]}
            >
              {texteDuree(r.minutes)}
            </Text>
            <Text style={[styles.aide, sec]}>{titreMois(annee, mois)}</Text>
          </View>
          <View style={styles.flex}>
            <Text
              style={[
                styles.gros,
                ChiffresAlignes,
                { color: r.auDela ? colors.warning : colors.text },
              ]}
            >
              {texteDuree(r.auDela)}
            </Text>
            <Text style={[styles.aide, sec]}>Au-delà de 39 h</Text>
          </View>
        </View>
      </Card>

      <ListGroup>
        {r.semaines.map((s, i) => (
          <ListRow
            key={s.lundi}
            title={titreSemaine(s.lundi)}
            subtitle={`${texteDuree(s.minutes)}${s.auDela ? ` · +${texteDuree(s.auDela)}` : ""}`}
            subtitleSmall
            right={
              <Badge
                label={STATUTS[s.statut].label}
                tone={STATUTS[s.statut].tone}
              />
            }
            onPress={() => setLundi(lundis[i])}
            testID={`semaine-${s.lundi}`}
          />
        ))}
      </ListGroup>

      <Button
        title={`Excel ${debut}-${debut + 1}`}
        icon={Icons.documents}
        size="xl"
        fullWidth
        loading={busy === `excel-${tech.uid}`}
        onPress={() => onExporter("excel")}
        testID="export-excel"
      />
      <Button
        title={`PDF de ${titreMois(annee, mois).toLowerCase()}`}
        icon={Icons.pdf}
        variant="secondary"
        fullWidth
        loading={busy === `pdf-${tech.uid}`}
        onPress={() => onExporter("pdf")}
        testID="export-pdf"
      />
      <Text style={[styles.aide, sec]}>
        L&apos;Excel reprend le modèle du comptable, un onglet par mois
        d&apos;octobre {debut} à septembre {debut + 1}.
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  pile: { gap: Spacing.three },
  flex: { flex: 1 },
  nav: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: Spacing.two,
  },
  navTitre: {
    flex: 1,
    textAlign: "center",
    fontSize: Type.bodyLarge,
    fontWeight: "700",
  },
  aide: { fontSize: Type.small },
  resume: { flexDirection: "row", gap: Spacing.three },
  gros: { fontSize: Type.title, fontWeight: "800" },
  signature: { height: 80, width: "100%" },
});

/**
 * Heures de travail.
 * - Technicien : « Mes heures », semaine par semaine ; il note ses jours et signe la semaine.
 *   Il ne voit que ses heures.
 * - Patron et secrétaires : « Heures des salariés », le mois de chacun, validation, et
 *   export Excel (modèle du comptable rempli) ou PDF, un fichier par salarié.
 * Le patron ne remplit pas d'heures.
 */
import { Stack } from "expo-router";
import { useMemo, useState } from "react";
import { Alert, Platform, StyleSheet, Text, View } from "react-native";
import { Image } from "expo-image";

import { HeuresBureau } from "@/components/heures-bureau";
import { HeuresJourSheet } from "@/components/heures-jour-sheet";
import {
  JoursSemaine,
  NavSemaine,
  ResumeSemaine,
} from "@/components/heures-semaine";
import { SignatureField } from "@/components/signature-field";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Icons } from "@/components/ui/icon";
import { LoadingView } from "@/components/ui/loading-view";
import { Screen } from "@/components/ui/screen";
import { SegmentedControl } from "@/components/ui/segmented-control";
import { Spacing, Type } from "@/constants/theme";
import { useAuth } from "@/hooks/use-auth";
import { useAbsences, useSemainesHeures } from "@/hooks/use-collection";
import { useDesign } from "@/hooks/use-design";
import {
  absenceDuJour,
  ajouterJours,
  aRemplir,
  aujourdhuiIso,
  joursAffiches,
  joursComplets,
  journeeNormale,
  lundiDe,
  noteSesHeures,
  signable,
} from "@/lib/heures";
import { montrerCoche } from "@/lib/coche";
import { enregistrerSemaine, signerSemaine } from "@/services/heures";
import type { JourHeures } from "@/types/models";

function dire(titre: string, message: string) {
  if (Platform.OS === "web") window.alert(`${titre}\n\n${message}`);
  else Alert.alert(titre, message);
}

function MesHeures({ uid, nom }: { uid: string; nom: string }) {
  const { colors } = useDesign();
  const [aujourdhui] = useState(() => aujourdhuiIso());
  const [lundi, setLundi] = useState(() => lundiDe(aujourdhui));
  const { data: semaines, loading } = useSemainesHeures(uid, lundi, lundi);
  const { data: absences } = useAbsences(lundi);
  const semaine = semaines?.[0] ?? null;
  const jours = useMemo(
    () => joursAffiches(semaine, lundi, uid, absences ?? []),
    [semaine, lundi, uid, absences],
  );
  const [ouvert, setOuvert] = useState<string | null>(null);
  const [signature, setSignature] = useState<string | null>(null);
  const [busy, setBusy] = useState<"jour" | "vides" | "signer" | null>(null);

  const modifiable = !semaine || semaine.statut === "brouillon";
  const dansLaSemaine =
    aujourdhui >= lundi && aujourdhui <= ajouterJours(lundi, 6);
  const duJour = jours.find((j) => j.iso === aujourdhui);
  const vides = aRemplir(jours);

  const ecrire = async (maj: Record<string, JourHeures | null>) => {
    const j: Record<string, JourHeures> = { ...(semaine?.jours ?? {}) };
    for (const [iso, v] of Object.entries(maj)) {
      if (v) j[iso] = v;
      else delete j[iso];
    }
    await enregistrerSemaine(lundi, j, semaine);
  };

  const action = async (quoi: "jour" | "vides", f: () => Promise<void>) => {
    setBusy(quoi);
    try {
      await f();
    } catch (e) {
      dire(
        "Heures non enregistrées",
        e instanceof Error ? e.message : "Réessaie.",
      );
    } finally {
      setBusy(null);
    }
  };

  const signer = async () => {
    if (!signature) return;
    setBusy("signer");
    try {
      await signerSemaine(lundi, joursComplets(jours), signature, semaine);
      setSignature(null);
      montrerCoche("Semaine signée");
    } catch (e) {
      dire("Semaine non signée", e instanceof Error ? e.message : "Réessaie.");
    } finally {
      setBusy(null);
    }
  };

  if (loading && !semaines) return <LoadingView />;

  const sec = { color: colors.textSecondary };
  return (
    <>
      <ResumeSemaine jours={jours} />
      <NavSemaine
        lundi={lundi}
        onDecaler={(n) => {
          setLundi((l) => ajouterJours(l, 7 * n));
          setSignature(null);
        }}
      />
      <JoursSemaine
        jours={jours}
        aujourdhui={aujourdhui}
        onJour={modifiable ? setOuvert : undefined}
      />

      {modifiable && dansLaSemaine && duJour ? (
        <View style={styles.pile}>
          {duJour.etat === "a_remplir" ? (
            <Button
              title="Aujourd'hui : journée normale"
              icon={Icons.check}
              size="xl"
              fullWidth
              loading={busy === "jour"}
              onPress={() =>
                void action("jour", () =>
                  ecrire({
                    [aujourdhui]: { plages: journeeNormale(aujourdhui) },
                  }),
                )
              }
              testID="journee-normale"
            />
          ) : null}
          <Button
            title="Changer les heures d'aujourd'hui"
            variant="secondary"
            fullWidth
            onPress={() => setOuvert(aujourdhui)}
            testID="changer-aujourdhui"
          />
        </View>
      ) : null}

      {modifiable ? (
        <Card>
          <View style={styles.pile}>
            <Text
              style={[styles.titre, { color: colors.text }]}
              accessibilityRole="header"
            >
              Signer la semaine
            </Text>
            {!signable(lundi, aujourdhui) ? (
              <Text style={[styles.texte, sec]}>
                Tu pourras signer à partir du vendredi, une fois la semaine
                remplie.
              </Text>
            ) : vides.length ? (
              <>
                <Text style={[styles.texte, { color: colors.text }]}>
                  {vides.length > 1
                    ? `Encore ${vides.length} jours à remplir avant de signer.`
                    : "Encore 1 jour à remplir avant de signer."}
                </Text>
                <Button
                  title="Remplir les jours vides avec l'horaire normal"
                  variant="secondary"
                  fullWidth
                  loading={busy === "vides"}
                  onPress={() =>
                    void action("vides", () =>
                      ecrire(
                        Object.fromEntries(
                          vides.map((iso) => [
                            iso,
                            { plages: journeeNormale(iso) },
                          ]),
                        ),
                      ),
                    )
                  }
                  testID="remplir-vides"
                />
              </>
            ) : (
              <>
                <Text style={[styles.texte, sec]}>
                  Vérifie tes heures, puis signe : la semaine part au bureau et
                  ne bouge plus.
                </Text>
                <SignatureField
                  title="Ma signature"
                  who={nom}
                  image={signature}
                  onChange={setSignature}
                  memoriserPour={uid}
                  testID="signature-semaine"
                />
                <Button
                  title="Signer et envoyer la semaine"
                  icon={Icons.envoye}
                  size="xl"
                  fullWidth
                  disabled={!signature}
                  loading={busy === "signer"}
                  onPress={() => void signer()}
                  testID="signer-semaine"
                />
              </>
            )}
          </View>
        </Card>
      ) : semaine ? (
        <Card accent="success">
          <View style={styles.pile}>
            <Text style={[styles.titre, { color: colors.success }]}>
              {semaine.statut === "validee"
                ? "Semaine signée et validée par le bureau"
                : "Semaine signée, envoyée au bureau"}
            </Text>
            {semaine.signeLe ? (
              <Text style={[styles.texte, sec]}>
                Signée le{" "}
                {new Date(semaine.signeLe).toLocaleDateString("fr-FR", {
                  weekday: "long",
                  day: "numeric",
                  month: "long",
                })}
              </Text>
            ) : null}
            {semaine.signature ? (
              <Image
                source={{ uri: semaine.signature }}
                style={styles.signature}
                contentFit="contain"
                accessibilityLabel="Ta signature"
              />
            ) : null}
            <Text style={[styles.texte, sec]}>
              Une erreur ? Demande au bureau de rouvrir la semaine.
            </Text>
          </View>
        </Card>
      ) : null}

      <HeuresJourSheet
        iso={ouvert}
        jour={ouvert ? (semaine?.jours[ouvert] ?? null) : null}
        absenceAuto={ouvert ? absenceDuJour(absences ?? [], uid, ouvert) : null}
        onClose={() => setOuvert(null)}
        onSave={(j) => (ouvert ? ecrire({ [ouvert]: j }) : Promise.resolve())}
      />
    </>
  );
}

export default function HeuresScreen() {
  const { user } = useAuth();
  const { colors } = useDesign();
  const bureau = user?.role === "admin" || user?.role === "secretaire";
  const moi = noteSesHeures(user);
  // Patron qui travaille sur le terrain : ses heures, et celles de l'équipe
  const [vue, setVue] = useState<"moi" | "equipe">(moi ? "moi" : "equipe");
  return (
    <Screen testID="ecran-heures">
      <Stack.Screen
        options={{
          title:
            moi && !bureau
              ? "Mes heures"
              : moi
                ? "Heures"
                : "Heures des salariés",
        }}
      />
      {moi && bureau ? (
        <SegmentedControl
          options={[
            { value: "moi", label: "Mes heures" },
            { value: "equipe", label: "Salariés" },
          ]}
          value={vue}
          onChange={setVue}
          accessibilityLabel="Heures à afficher"
          testID="vue-heures"
        />
      ) : null}
      {user && moi && (vue === "moi" || !bureau) ? (
        <MesHeures uid={user.uid} nom={user.displayName} />
      ) : user && bureau ? (
        <HeuresBureau />
      ) : (
        <Card accent="danger">
          <Text style={{ color: colors.text, fontSize: Type.body }}>
            Cet écran est réservé aux techniciens, au patron et aux secrétaires.
          </Text>
        </Card>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  pile: { gap: Spacing.three },
  titre: { fontSize: Type.section, fontWeight: "700" },
  texte: { fontSize: Type.body },
  signature: { height: 80, width: "100%" },
});

export { ErreurEcran as ErrorBoundary } from "@/components/erreur-ecran";

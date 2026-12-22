/**
 * Paramètres de l'entreprise (patron seul) : coordonnées imprimées sur les devis, attestations et bons,
 * RIB des devis, cachet des attestations.
 * Sécurité : écran réservé au patron (et le serveur refuse tout autre compte) ; RIB masqué ;
 * changer le RIB ou le cachet demande de retaper son mot de passe ; chaque changement est noté au journal.
 */
import * as ImagePicker from "expo-image-picker";
import { Image } from "expo-image";
import { Stack, router } from "expo-router";
import { useEffect, useState } from "react";
import { ActivityIndicator, StyleSheet, Text } from "react-native";

import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Screen } from "@/components/ui/screen";
import { SectionTitle } from "@/components/ui/section-title";
import { Sheet } from "@/components/ui/sheet";
import { TextField } from "@/components/ui/text-field";
import { Icons } from "@/components/ui/icon";
import { NumerotationDevis } from "@/components/numerotation-devis";
import { ENTREPRISE_DEFAUT, type Entreprise } from "@/constants/entreprise";
import { Radius, Spacing, Type } from "@/constants/theme";
import { useAuth } from "@/hooks/use-auth";
import { useDesign, useTexteSurFond } from "@/hooks/use-design";
import {
  CHAMPS_ENTREPRISE,
  CHAMPS_SENSIBLES,
  champsModifies,
  erreursEntreprise,
  masquerRib,
  type JournalParametres,
} from "@/lib/parametres";
import { showToast } from "@/lib/toast";
import { authErrorMessage, confirmerMotDePasse } from "@/services/auth";
import {
  CACHET_MAX_OCTETS,
  getCachetUrl,
  remplacerCachet,
} from "@/services/cachet";
import {
  getEntreprise,
  getJournalParametres,
  noterJournal,
  saveEntreprise,
} from "@/services/entreprise";

/** Champs du formulaire, dans l'ordre (le RIB est traité à part, masqué). */
const ORDRE: (keyof Entreprise)[] = [
  "sigle",
  "nom",
  "adresse",
  "ville",
  "telIntervention",
  "telFacturation",
  "email",
  "mentions",
];

type Confirmation =
  | { pour: "enregistrer" }
  | { pour: "cachet"; uri: string; type: "image/jpeg" | "image/png" };

export default function ParametresScreen() {
  const { user, role } = useAuth();
  const { colors } = useDesign();
  const texteFond = useTexteSurFond();
  const patron = role === "admin";
  const [avant, setAvant] = useState<Entreprise | null>(null);
  const [f, setF] = useState<Entreprise>(ENTREPRISE_DEFAUT);
  const [ribVisible, setRibVisible] = useState(false);
  const [cachet, setCachet] = useState<string | null>(null);
  const [journal, setJournal] = useState<JournalParametres[]>([]);
  const [busy, setBusy] = useState(false);
  const [confirm, setConfirm] = useState<Confirmation | null>(null);
  const [mdp, setMdp] = useState("");
  const [mdpErreur, setMdpErreur] = useState<string | null>(null);

  const lire = () =>
    Promise.all([
      getEntreprise(),
      getCachetUrl(),
      getJournalParametres().catch(() => []),
    ]);
  const montrer = ([e, c, j]: Awaited<ReturnType<typeof lire>>) => {
    setAvant(e);
    setF(e);
    setCachet(c);
    setJournal(j);
  };
  const recharger = async () => montrer(await lire());

  useEffect(() => {
    if (!patron) return;
    let actif = true;
    void lire().then((r) => {
      if (actif) montrer(r);
    });
    return () => {
      actif = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [patron]);

  if (!patron) {
    return (
      <Screen>
        <Stack.Screen options={{ title: "Paramètres" }} />
        <Card accent="danger">
          <Text style={{ color: colors.text, fontSize: Type.body }}>
            Cet écran est réservé au patron.
          </Text>
        </Card>
        <Button
          title="Retour"
          variant="secondary"
          onPress={() => router.back()}
        />
      </Screen>
    );
  }
  if (!avant)
    return (
      <ActivityIndicator
        style={{ marginTop: Spacing.six }}
        color={colors.primary}
      />
    );

  const erreurs = erreursEntreprise(f);
  const modifs = champsModifies(avant, f);
  const sensible = modifs.some((k) => CHAMPS_SENSIBLES.includes(k));
  const par = { uid: user?.uid ?? "", nom: user?.displayName ?? "" };

  const enregistrer = async () => {
    setBusy(true);
    try {
      const champs = await saveEntreprise(avant, f, par);
      showToast(
        champs.length ? "Paramètres enregistrés" : "Rien à enregistrer",
      );
      setRibVisible(false);
      await recharger();
    } catch {
      showToast(
        "L'enregistrement a été refusé. Réessayez après avoir confirmé votre mot de passe.",
      );
    } finally {
      setBusy(false);
    }
  };

  const choisirCachet = async () => {
    const r = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ["images"],
      quality: 0.9,
    });
    const a = r.canceled ? null : r.assets?.[0];
    if (!a) return;
    const type =
      a.mimeType === "image/png"
        ? "image/png"
        : a.mimeType === "image/jpeg"
          ? "image/jpeg"
          : null;
    if (!type) return showToast("Le cachet doit être une image JPEG ou PNG.");
    if (a.fileSize && a.fileSize > CACHET_MAX_OCTETS)
      return showToast("Image trop lourde : 2 Mo au plus.");
    setConfirm({ pour: "cachet", uri: a.uri, type });
  };

  const valider = async () => {
    if (!confirm) return;
    setMdpErreur(null);
    setBusy(true);
    try {
      await confirmerMotDePasse(mdp);
    } catch (e) {
      setMdpErreur(authErrorMessage(e));
      setBusy(false);
      return;
    }
    const c = confirm;
    setConfirm(null);
    setMdp("");
    if (c.pour === "enregistrer") {
      await enregistrer();
      return;
    }
    try {
      await remplacerCachet(c.uri, c.type);
      await noterJournal(par, ["cachet"]);
      showToast("Cachet remplacé");
      await recharger();
    } catch {
      showToast(
        "Le cachet n'a pas pu être enregistré (image JPEG ou PNG de 2 Mo au plus).",
      );
    } finally {
      setBusy(false);
    }
  };

  return (
    <Screen keyboardAvoiding testID="parametres">
      <Stack.Screen options={{ title: "Paramètres de l'entreprise" }} />
      <Text style={[styles.intro, texteFond]}>
        Ces informations sont imprimées sur les devis, attestations et bons.
        Vous seul pouvez les modifier ; chaque changement est noté au journal.
      </Text>

      <Card style={styles.carte}>
        <SectionTitle title="Coordonnées" />
        {ORDRE.map((k) => (
          <TextField
            key={k}
            label={CHAMPS_ENTREPRISE[k].label}
            value={f[k] ?? ""}
            onChangeText={(v) => setF((x) => ({ ...x, [k]: v }))}
            error={erreurs[k]}
            maxLength={CHAMPS_ENTREPRISE[k].max}
            multiline={k === "mentions" || k === "adresse"}
            keyboardType={
              k === "email"
                ? "email-address"
                : k.startsWith("tel")
                  ? "phone-pad"
                  : "default"
            }
            autoCapitalize={k === "email" ? "none" : "sentences"}
            testID={`param-${k}`}
          />
        ))}
      </Card>

      <Card style={styles.carte}>
        <SectionTitle title="Coordonnées bancaires (devis)" />
        {ribVisible ? (
          <TextField
            label={CHAMPS_ENTREPRISE.rib.label}
            value={f.rib ?? ""}
            onChangeText={(v) => setF((x) => ({ ...x, rib: v }))}
            error={erreurs.rib}
            hint="Banque, IBAN et BIC. L'IBAN est vérifié avant l'enregistrement."
            maxLength={CHAMPS_ENTREPRISE.rib.max}
            multiline
            autoCapitalize="characters"
            testID="param-rib"
          />
        ) : (
          <Text
            style={[styles.rib, { color: colors.text }]}
            testID="rib-masque"
          >
            {masquerRib(f.rib) || "Aucun RIB enregistré"}
          </Text>
        )}
        <Button
          title={ribVisible ? "Masquer" : "Afficher et modifier le RIB"}
          icon={Icons.lock}
          variant="secondary"
          onPress={() => setRibVisible((v) => !v)}
          testID="afficher-rib"
        />
        {sensible ? (
          <Text style={[styles.alerte, { color: colors.warning }]}>
            Le RIB a changé : votre mot de passe vous sera demandé pour
            enregistrer.
          </Text>
        ) : null}
      </Card>

      <Button
        title={
          modifs.length
            ? `Enregistrer (${modifs.length} changement${modifs.length > 1 ? "s" : ""})`
            : "Enregistrer"
        }
        icon={Icons.check}
        fullWidth
        loading={busy}
        disabled={!modifs.length || Object.keys(erreurs).length > 0 || busy}
        onPress={() =>
          sensible ? setConfirm({ pour: "enregistrer" }) : enregistrer()
        }
        testID="enregistrer-parametres"
      />

      <NumerotationDevis
        par={par}
        onJournal={() =>
          void getJournalParametres()
            .then(setJournal)
            .catch(() => undefined)
        }
      />

      <Card style={styles.carte}>
        <SectionTitle title="Cachet (attestations)" />
        {cachet ? (
          <Image
            source={{ uri: cachet }}
            style={styles.cachet}
            contentFit="contain"
            accessibilityLabel="Cachet actuel"
          />
        ) : (
          <Text style={{ color: colors.textSecondary }}>
            Aucun cachet déposé.
          </Text>
        )}
        <Button
          title="Remplacer le cachet"
          icon={Icons.image}
          variant="secondary"
          onPress={choisirCachet}
          testID="remplacer-cachet"
        />
        <Text style={[styles.petit, { color: colors.textSecondary }]}>
          Image JPEG ou PNG, 2 Mo au plus. Votre mot de passe vous sera demandé.
        </Text>
      </Card>

      <Card style={styles.carte}>
        <SectionTitle title="Journal des changements" />
        {journal.length ? (
          journal.map((j) => (
            <Text key={j.id} style={[styles.petit, { color: colors.text }]}>
              {new Date(j.le).toLocaleString("fr-FR", {
                dateStyle: "short",
                timeStyle: "short",
              })}{" "}
              · {j.parNom} ·{" "}
              {j.champs
                .map((c) =>
                  c === "cachet"
                    ? "cachet"
                    : c === "numeroDevis"
                      ? "prochain n° de devis"
                      : (CHAMPS_ENTREPRISE[c as keyof Entreprise]?.label ?? c),
                )
                .join(", ")}
            </Text>
          ))
        ) : (
          <Text style={{ color: colors.textSecondary }}>
            Aucun changement pour l&apos;instant.
          </Text>
        )}
      </Card>

      <Sheet
        visible={confirm !== null}
        onClose={() =>
          busy ? undefined : (setConfirm(null), setMdp(""), setMdpErreur(null))
        }
        title="Confirmez votre identité"
      >
        <Text style={[styles.intro, { color: colors.text }]}>
          {confirm?.pour === "cachet"
            ? "Pour remplacer le cachet, retapez votre mot de passe."
            : "Pour changer le RIB, retapez votre mot de passe."}
        </Text>
        <TextField
          label="Mot de passe"
          value={mdp}
          onChangeText={setMdp}
          secureTextEntry
          secureToggle
          autoCapitalize="none"
          autoComplete="current-password"
          error={mdpErreur}
          onSubmitEditing={valider}
          testID="confirmer-mdp"
        />
        <Button
          title="Confirmer"
          icon={Icons.check}
          fullWidth
          loading={busy}
          onPress={valider}
          testID="valider-mdp"
        />
      </Sheet>
    </Screen>
  );
}

const styles = StyleSheet.create({
  intro: { fontSize: Type.body, lineHeight: 22 },
  carte: { gap: Spacing.three },
  rib: {
    fontSize: Type.body,
    fontWeight: "700",
    letterSpacing: 1,
    fontVariant: ["tabular-nums"],
  },
  alerte: { fontSize: Type.small, fontWeight: "600" },
  petit: { fontSize: Type.small, lineHeight: 20 },
  cachet: { width: "100%", height: 140, borderRadius: Radius.medium },
});

export { ErreurEcran as ErrorBoundary } from "@/components/erreur-ecran";

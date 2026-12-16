/**
 * Signaler un bug ou proposer une modification (ouvert depuis les Paramètres).
 * Toute l'équipe envoie et suit ses propres signalements ; le patron les voit tous,
 * répond et les classe (fait, pas retenu). Le téléphone, le système et la version de
 * l'appli sont joints tout seuls. Voir services/retours.ts.
 */
import * as ImagePicker from "expo-image-picker";
import { Image } from "expo-image";
import { Stack } from "expo-router";
import { useEffect, useMemo, useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";

import { Badge, type BadgeTone } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Icon, Icons } from "@/components/ui/icon";
import { Screen } from "@/components/ui/screen";
import { SectionTitle } from "@/components/ui/section-title";
import { SegmentedControl } from "@/components/ui/segmented-control";
import { Sheet } from "@/components/ui/sheet";
import { TextField } from "@/components/ui/text-field";
import { Radius, Spacing, Type } from "@/constants/theme";
import { useAuth } from "@/hooks/use-auth";
import { useDesign } from "@/hooks/use-design";
import { contexteAppareil } from "@/lib/contexte-appareil";
import { reduirePhoto } from "@/lib/reduire-photo";
import {
  erreurTexteRetour,
  RETOUR_REPONSE_MAX,
  RETOUR_TEXTE_MAX,
  retourOuvert,
  STATUTS_RETOUR,
  texteContexte,
  trierRetours,
  TYPES_RETOUR,
} from "@/lib/retours";
import { showToast } from "@/lib/toast";
import {
  effacerRetour,
  envoyerRetour,
  subscribeRetours,
  traiterRetour,
} from "@/services/retours";
import { getDownloadUrl } from "@/services/uploads";
import type { Retour, StatutRetour, TypeRetour } from "@/types/models";

const TONS: Record<StatutRetour, BadgeTone> = {
  nouveau: "primary",
  vu: "warning",
  fait: "success",
  refuse: "neutral",
};

const quand = (ms: number) =>
  new Date(ms).toLocaleString("fr-FR", {
    dateStyle: "short",
    timeStyle: "short",
  });

function Photo({ path, grande }: { path: string; grande?: boolean }) {
  const { colors } = useDesign();
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    let actif = true;
    getDownloadUrl(path)
      .then((u) => actif && setUrl(u))
      .catch(() => undefined);
    return () => {
      actif = false;
    };
  }, [path]);
  return (
    <Image
      source={url ? { uri: url } : undefined}
      style={[
        grande ? styles.photoGrande : styles.vignette,
        { backgroundColor: colors.backgroundSelected },
      ]}
      contentFit={grande ? "contain" : "cover"}
      accessibilityLabel="Capture jointe"
    />
  );
}

function LigneRetour({
  r,
  patron,
  onPress,
}: {
  r: Retour;
  patron: boolean;
  onPress?: () => void;
}) {
  const { colors } = useDesign();
  return (
    <Card
      onPress={onPress}
      accessibilityLabel={`${TYPES_RETOUR[r.type].label}, ${STATUTS_RETOUR[r.statut]}`}
      style={styles.ligne}
      testID={`retour-${r.id}`}
    >
      <View style={styles.ligneHaut}>
        <Icon
          name={r.type === "bug" ? Icons.bug : Icons.idee}
          size={18}
          color={colors.textSecondary}
        />
        <Text
          style={[styles.meta, styles.flex, { color: colors.textSecondary }]}
        >
          {patron ? `${r.auteurNom || "?"} · ` : ""}
          {quand(r.createdAt)}
        </Text>
        <Badge label={STATUTS_RETOUR[r.statut]} tone={TONS[r.statut]} />
      </View>
      <Text
        style={[styles.texte, { color: colors.text }]}
        numberOfLines={patron ? 4 : undefined}
      >
        {r.texte}
      </Text>
      {r.photo ? <Photo path={r.photo} /> : null}
      {r.reponse ? (
        <View
          style={[
            styles.reponse,
            { backgroundColor: colors.backgroundSelected },
          ]}
        >
          <Text style={[styles.meta, { color: colors.textSecondary }]}>
            Réponse du patron
          </Text>
          <Text style={[styles.texte, { color: colors.text }]}>
            {r.reponse}
          </Text>
        </View>
      ) : null}
    </Card>
  );
}

export default function RetoursScreen() {
  const { user, role } = useAuth();
  const { colors } = useDesign();
  const patron = role === "admin";

  const [type, setType] = useState<TypeRetour>("bug");
  const [texte, setTexte] = useState("");
  const [photo, setPhoto] = useState<{ uri: string; mimeType: string } | null>(
    null,
  );
  const [essai, setEssai] = useState(false);
  const [envoi, setEnvoi] = useState(false);
  const [formOuvert, setFormOuvert] = useState(false);

  const [liste, setListe] = useState<Retour[]>([]);
  const [filtre, setFiltre] = useState<"ouverts" | "traites">("ouverts");
  const [ouvert, setOuvert] = useState<Retour | null>(null);
  const [reponse, setReponse] = useState("");

  const uid = user?.uid ?? null;
  useEffect(() => {
    if (!uid) return;
    return subscribeRetours(patron ? null : uid, setListe, () =>
      showToast("Les signalements n'ont pas pu être chargés."),
    );
  }, [uid, patron]);

  const affiches = useMemo(() => {
    const l = trierRetours(liste);
    if (!patron) return l;
    return l.filter((r) =>
      filtre === "ouverts" ? retourOuvert(r) : !retourOuvert(r),
    );
  }, [liste, patron, filtre]);
  const aTraiter = liste.filter(retourOuvert).length;

  const erreur = essai ? erreurTexteRetour(texte) : null;

  const choisirPhoto = async () => {
    const r = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ["images"],
      quality: 0.9,
    });
    const a = r.canceled ? null : r.assets?.[0];
    if (!a) return;
    setPhoto(
      await reduirePhoto({
        uri: a.uri,
        mimeType: a.mimeType ?? "image/jpeg",
        width: a.width,
        height: a.height,
      }),
    );
  };

  const envoyer = async () => {
    setEssai(true);
    if (erreurTexteRetour(texte)) return;
    setEnvoi(true);
    try {
      await envoyerRetour({
        type,
        texte,
        auteurNom: user?.displayName ?? "",
        contexte: contexteAppareil(),
        photo,
      });
      setTexte("");
      setPhoto(null);
      setEssai(false);
      setFormOuvert(false);
      showToast("Merci ! Votre message est envoyé au patron.");
    } catch {
      showToast("L'envoi a échoué. Réessayez dans un moment.");
    } finally {
      setEnvoi(false);
    }
  };

  const ouvrir = (r: Retour) => {
    setOuvert(r);
    setReponse(r.reponse ?? "");
    if (r.statut === "nouveau")
      void traiterRetour(r.id, "vu").catch(() => undefined);
  };

  const classer = async (statut: StatutRetour) => {
    if (!ouvert) return;
    try {
      await traiterRetour(ouvert.id, statut, reponse);
      showToast(
        statut === "fait"
          ? "Marqué fait"
          : statut === "refuse"
            ? "Marqué pas retenu"
            : "Réponse enregistrée",
      );
      setOuvert(null);
    } catch {
      showToast("L'enregistrement a été refusé.");
    }
  };

  const effacer = async () => {
    if (!ouvert) return;
    try {
      await effacerRetour(ouvert.id);
      setOuvert(null);
    } catch {
      showToast("Le signalement n'a pas pu être effacé.");
    }
  };

  const formulaire = (
    <>
      <Text style={[styles.meta, { color: colors.textSecondary }]}>
        {TYPES_RETOUR[type].aide}
      </Text>
      <TextField
        label={type === "bug" ? "Que s'est-il passé ?" : "Votre idée"}
        placeholder={TYPES_RETOUR[type].placeholder}
        value={texte}
        onChangeText={setTexte}
        multiline
        maxLength={RETOUR_TEXTE_MAX}
        error={erreur}
        testID="texte-retour"
      />
      {photo ? (
        <View style={styles.photoChoisie}>
          <Image
            source={{ uri: photo.uri }}
            style={styles.vignette}
            contentFit="cover"
            accessibilityLabel="Capture choisie"
          />
          <Button
            title="Retirer"
            icon={Icons.close}
            variant="ghost"
            onPress={() => setPhoto(null)}
          />
        </View>
      ) : (
        <Button
          title="Joindre une capture"
          icon={Icons.image}
          variant="secondary"
          onPress={choisirPhoto}
          testID="photo-retour"
        />
      )}
      <Button
        title="Envoyer"
        icon={Icons.envoye}
        fullWidth
        loading={envoi}
        disabled={envoi}
        onPress={envoyer}
        testID="envoyer-retour"
      />
      <Text style={[styles.petit, { color: colors.textSecondary }]}>
        Le modèle du téléphone et la version de l&apos;appli sont joints
        automatiquement. Seul le patron lit les messages.
      </Text>
    </>
  );

  const variante =
    typeof localStorage !== "undefined" &&
    localStorage.getItem("variante") === "B"
      ? "B"
      : "A";

  return (
    <Screen keyboardAvoiding testID="retours">
      <Stack.Screen options={{ title: "Signaler ou proposer" }} />

      {variante === "A" ? (
        <Card style={styles.carte}>
          <SectionTitle title="Nouveau message" />
          <SegmentedControl
            options={[
              { value: "bug", label: "Bug", icon: Icons.bug },
              {
                value: "modification",
                label: "Modification",
                icon: Icons.idee,
              },
            ]}
            value={type}
            onChange={setType}
            accessibilityLabel="Type de message"
            testID="type-retour"
          />
          {formulaire}
        </Card>
      ) : (
        <View style={styles.tuiles}>
          {(["bug", "modification"] as const).map((t) => (
            <Card
              key={t}
              onPress={() => {
                setType(t);
                setFormOuvert(true);
              }}
              accessibilityLabel={TYPES_RETOUR[t].label}
              style={styles.tuile}
              testID={`tuile-${t}`}
            >
              <Icon
                name={t === "bug" ? Icons.bug : Icons.idee}
                size={28}
                color={colors.primary}
              />
              <Text style={[styles.tuileTitre, { color: colors.text }]}>
                {t === "bug" ? "Signaler un bug" : "Proposer une modification"}
              </Text>
              <Text style={[styles.meta, { color: colors.textSecondary }]}>
                {TYPES_RETOUR[t].aide}
              </Text>
            </Card>
          ))}
        </View>
      )}
      <Sheet
        visible={variante === "B" && formOuvert}
        onClose={() => setFormOuvert(false)}
        title={type === "bug" ? "Signaler un bug" : "Proposer une modification"}
      >
        <View style={styles.carte}>{formulaire}</View>
      </Sheet>

      <SectionTitle
        title={patron ? "Messages reçus" : "Mes messages"}
        count={patron && aTraiter ? aTraiter : undefined}
        tone="primary"
      />
      {patron ? (
        <SegmentedControl
          options={[
            { value: "ouverts", label: "À regarder" },
            { value: "traites", label: "Traités" },
          ]}
          value={filtre}
          onChange={setFiltre}
          accessibilityLabel="Filtre"
          testID="filtre-retours"
        />
      ) : null}
      {affiches.length ? (
        affiches.map((r) => (
          <LigneRetour
            key={r.id}
            r={r}
            patron={patron}
            onPress={patron ? () => ouvrir(r) : undefined}
          />
        ))
      ) : (
        <Text style={[styles.meta, { color: colors.textSecondary }]}>
          {patron
            ? filtre === "ouverts"
              ? "Rien à regarder pour l'instant."
              : "Aucun message traité."
            : "Vous n'avez encore rien envoyé."}
        </Text>
      )}

      <Sheet
        visible={ouvert !== null}
        onClose={() => setOuvert(null)}
        title={ouvert ? TYPES_RETOUR[ouvert.type].label : ""}
      >
        {ouvert ? (
          <View style={styles.carte}>
            <Text style={[styles.meta, { color: colors.textSecondary }]}>
              {ouvert.auteurNom || "?"} · {quand(ouvert.createdAt)}
            </Text>
            <Text style={[styles.texte, { color: colors.text }]} selectable>
              {ouvert.texte}
            </Text>
            {ouvert.photo ? (
              <Pressable accessibilityRole="image">
                <Photo path={ouvert.photo} grande />
              </Pressable>
            ) : null}
            <Text
              style={[styles.petit, { color: colors.textSecondary }]}
              selectable
            >
              {texteContexte(ouvert.contexte)}
            </Text>
            <TextField
              label="Réponse (lue par la personne)"
              value={reponse}
              onChangeText={setReponse}
              multiline
              maxLength={RETOUR_REPONSE_MAX}
              testID="reponse-retour"
            />
            <View style={styles.boutons}>
              <Button
                title="Fait"
                icon={Icons.check}
                onPress={() => classer("fait")}
                testID="retour-fait"
              />
              <Button
                title="Pas retenu"
                icon={Icons.refuse}
                variant="secondary"
                onPress={() => classer("refuse")}
              />
              {retourOuvert(ouvert) ? null : (
                <Button
                  title="Rouvrir"
                  icon={Icons.retour}
                  variant="secondary"
                  onPress={() => classer("vu")}
                />
              )}
            </View>
            {reponse.trim() !== (ouvert.reponse ?? "") &&
            retourOuvert(ouvert) ? (
              <Button
                title="Enregistrer la réponse"
                variant="ghost"
                onPress={() => classer("vu")}
              />
            ) : null}
            <Button
              title="Effacer ce message"
              icon={Icons.supprimer}
              variant="danger"
              onPress={effacer}
            />
          </View>
        ) : null}
      </Sheet>
    </Screen>
  );
}

const styles = StyleSheet.create({
  carte: { gap: Spacing.three },
  ligne: { gap: Spacing.two },
  ligneHaut: { flexDirection: "row", alignItems: "center", gap: Spacing.two },
  flex: { flex: 1 },
  meta: { fontSize: Type.small },
  petit: { fontSize: Type.small, lineHeight: 20 },
  texte: { fontSize: Type.body, lineHeight: 22 },
  vignette: { width: 96, height: 96, borderRadius: Radius.medium },
  photoGrande: { width: "100%", height: 320, borderRadius: Radius.medium },
  photoChoisie: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.three,
  },
  reponse: { borderRadius: Radius.medium, padding: Spacing.three, gap: 2 },
  tuiles: { flexDirection: "row", gap: Spacing.three },
  tuile: { flex: 1, gap: Spacing.two },
  tuileTitre: { fontSize: Type.body, fontWeight: "700" },
  boutons: { flexDirection: "row", flexWrap: "wrap", gap: Spacing.two },
});

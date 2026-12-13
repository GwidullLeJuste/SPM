/**
 * Signature : aperçu de la signature, et « Faire signer » qui ouvre une page
 * plein écran pour signer confortablement avec le doigt.
 * Avec `avis` (locataire) : la page plein écran demande d'abord la note et l'avis,
 * puis, une fois validés, la signature.
 */
import { Image } from "expo-image";
import { useState } from "react";
import { Modal, ScrollView, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { Etoiles } from "@/components/etoiles";
import { SignaturePad } from "@/components/signature-pad";
import { Button } from "@/components/ui/button";
import { TextField } from "@/components/ui/text-field";
import { Icons } from "@/components/ui/icon";
import { Radius, Spacing, Type } from "@/constants/theme";
import { useDesign } from "@/hooks/use-design";

export function SignatureField({
  title,
  who,
  image,
  onChange,
  readOnly,
  avis,
  testID,
}: {
  /** Note (0 à 5) et avis du locataire, demandés en plein écran avant de signer */
  avis?: {
    note: number;
    texte: string;
    onChange: (note: number, texte: string) => void;
  };
  title: string;
  /** Nom affiché en haut de la page de signature */
  who: string;
  image: string | null | undefined;
  onChange: (image: string | null) => void;
  readOnly?: boolean;
  testID?: string;
}) {
  const { colors } = useDesign();
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState<string | null>(null);
  const [padHeight, setPadHeight] = useState(0);
  const [etape, setEtape] = useState<"avis" | "signer">("signer");
  const [note, setNote] = useState(0);
  const [texte, setTexte] = useState("");

  return (
    <View style={styles.wrap}>
      {image ? (
        <View
          style={[styles.preview, { borderColor: colors.separator }]}
          testID={testID ? `${testID}-image` : undefined}
        >
          <Image
            source={{ uri: image }}
            style={StyleSheet.absoluteFill}
            contentFit="contain"
          />
        </View>
      ) : (
        <Text style={[styles.none, { color: colors.textSecondary }]}>
          Pas encore signé.
        </Text>
      )}
      {readOnly ? null : (
        <Button
          title={image ? "Refaire la signature" : "Faire signer"}
          icon={Icons.documents}
          variant={image ? "secondary" : "primary"}
          onPress={() => {
            setDraft(null);
            setPadHeight(0);
            if (avis) {
              setNote(avis.note);
              setTexte(avis.texte);
              setEtape("avis");
            } else setEtape("signer");
            setOpen(true);
          }}
          testID={testID}
        />
      )}
      <Modal
        visible={open}
        animationType="slide"
        presentationStyle="fullScreen"
        onRequestClose={() => setOpen(false)}
      >
        <SafeAreaView
          style={[styles.page, { backgroundColor: colors.background }]}
          testID={testID ? `${testID}-page` : undefined}
        >
          <Text
            style={[styles.title, { color: colors.text }]}
            accessibilityRole="header"
          >
            {title}
          </Text>
          {who ? (
            <Text style={[styles.who, { color: colors.textSecondary }]}>
              {who}
            </Text>
          ) : null}
          {etape === "avis" ? (
            <>
              <ScrollView
                style={styles.padArea}
                contentContainerStyle={styles.avis}
                keyboardShouldPersistTaps="handled"
                testID={testID ? `${testID}-avis` : undefined}
              >
                <Text style={[styles.avisTitre, { color: colors.text }]}>
                  Votre note sur l&apos;intervention
                </Text>
                <Etoiles note={note} onChange={setNote} testID="avis-note" />
                <TextField
                  label="Votre avis (facultatif)"
                  placeholder="Ce que vous pensez de l'intervention…"
                  value={texte}
                  multiline
                  maxLength={500}
                  onChangeText={setTexte}
                  testID="avis-texte"
                />
                <Text style={[styles.who, { color: colors.textSecondary }]}>
                  Note et avis facultatifs, repris sur l&apos;attestation.
                </Text>
              </ScrollView>
              <View style={styles.actions}>
                <Button
                  title="Annuler"
                  variant="secondary"
                  onPress={() => setOpen(false)}
                  style={styles.flex}
                />
                <Button
                  title="Valider, puis signer"
                  icon={Icons.check}
                  onPress={() => {
                    avis?.onChange(note, texte);
                    setEtape("signer");
                  }}
                  style={styles.flex}
                  testID={testID ? `${testID}-avis-valider` : undefined}
                />
              </View>
            </>
          ) : (
            <>
              <View
                style={styles.padArea}
                onLayout={(e) =>
                  setPadHeight(Math.max(160, e.nativeEvent.layout.height - 60))
                }
              >
                {padHeight ? (
                  <SignaturePad
                    key={String(open)}
                    height={padHeight}
                    onChange={setDraft}
                    testID={testID ? `${testID}-pad` : undefined}
                  />
                ) : null}
              </View>
              <View style={styles.actions}>
                <Button
                  title="Annuler"
                  variant="secondary"
                  onPress={() => setOpen(false)}
                  style={styles.flex}
                />
                <Button
                  title="Valider la signature"
                  icon={Icons.check}
                  disabled={!draft}
                  onPress={() => {
                    onChange(draft);
                    setOpen(false);
                  }}
                  style={styles.flex}
                  testID={testID ? `${testID}-valider` : undefined}
                />
              </View>
            </>
          )}
        </SafeAreaView>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: Spacing.two },
  preview: {
    height: 110,
    borderWidth: 1,
    borderRadius: Radius.medium,
    backgroundColor: "#fff",
    overflow: "hidden",
  },
  none: { fontSize: Type.body },
  page: { flex: 1, padding: Spacing.three, gap: Spacing.two },
  title: {
    fontSize: Type.header,
    fontWeight: "700",
    textAlign: "center",
    marginTop: Spacing.two,
  },
  who: { fontSize: Type.body, textAlign: "center" },
  padArea: { flex: 1 },
  avis: { gap: Spacing.three, paddingTop: Spacing.three },
  avisTitre: {
    fontSize: Type.section,
    fontWeight: "700",
    textAlign: "center",
  },
  actions: {
    flexDirection: "row",
    gap: Spacing.two,
    paddingBottom: Spacing.two,
  },
  flex: { flex: 1 },
});

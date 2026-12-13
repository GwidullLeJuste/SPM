/**
 * Signature : aperçu de la signature, et « Faire signer » qui ouvre une page
 * plein écran pour signer confortablement avec le doigt.
 */
import { Image } from "expo-image";
import { useState } from "react";
import { Modal, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { SignaturePad } from "@/components/signature-pad";
import { Button } from "@/components/ui/button";
import { Icons } from "@/components/ui/icon";
import { Radius, Spacing, Type } from "@/constants/theme";
import { useDesign } from "@/hooks/use-design";

export function SignatureField({
  title,
  who,
  image,
  onChange,
  readOnly,
  testID,
}: {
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
  actions: {
    flexDirection: "row",
    gap: Spacing.two,
    paddingBottom: Spacing.two,
  },
  flex: { flex: 1 },
});

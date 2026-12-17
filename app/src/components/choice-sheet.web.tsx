/**
 * Web : liste de choix (lib/choices) affichée au-dessus de tout, y compris des fiches
 * déjà ouvertes (conteneur ajouté en dernier dans la page).
 */
import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { Pressable, StyleSheet, Text, View } from "react-native";

import { Button } from "@/components/ui/button";
import { ListGroup, ListRow } from "@/components/ui/list-row";
import { Spacing, Type } from "@/constants/theme";
import { useDesign } from "@/hooks/use-design";
import { type ChoiceRequest, closeChoice, onChoice } from "@/lib/choices";

export function ChoiceHost() {
  const { colors } = useDesign();
  const [req, setReq] = useState<ChoiceRequest | null>(null);
  const [layer, setLayer] = useState<HTMLElement | null>(null);
  useEffect(() => onChoice(setReq), []);
  useEffect(() => {
    if (!req) return;
    const el = document.createElement("div");
    Object.assign(el.style, {
      position: "fixed",
      inset: "0",
      zIndex: "2147483000",
      display: "flex",
    });
    document.body.appendChild(el);
    // eslint-disable-next-line react-hooks/set-state-in-effect -- calque créé dans la page web à l'ouverture (système extérieur à React)
    setLayer(el);
    // Échap ferme seulement ce choix, pas la fiche ouverte en dessous
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      e.stopImmediatePropagation();
      e.preventDefault();
      closeChoice();
    };
    window.addEventListener("keyup", onKey, true);
    return () => {
      window.removeEventListener("keyup", onKey, true);
      el.remove();
      setLayer(null);
    };
  }, [req]);
  if (!req || !layer) return null;

  return createPortal(
    <View style={styles.backdrop} testID="choix">
      <Pressable
        style={StyleSheet.absoluteFill}
        onPress={closeChoice}
        accessibilityLabel="Fermer"
      />
      <View style={[styles.card, { backgroundColor: colors.background }]}>
        <Text style={[styles.title, { color: colors.text }]}>{req.title}</Text>
        {req.message ? (
          <Text
            style={[styles.message, { color: colors.textSecondary }]}
            selectable
          >
            {req.message}
          </Text>
        ) : null}
        <ListGroup>
          {req.choices.map((c, i) => (
            <ListRow
              key={c.label}
              icon={c.icon}
              title={c.label}
              chevron
              separator={i < req.choices.length - 1}
              onPress={() => {
                closeChoice();
                c.run();
              }}
              testID={c.testID}
            />
          ))}
        </ListGroup>
        <Button
          title="Annuler"
          variant="ghost"
          fullWidth
          onPress={closeChoice}
        />
      </View>
    </View>,
    layer,
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    justifyContent: "flex-end",
    alignItems: "center",
    backgroundColor: "rgba(0,0,0,0.35)",
    padding: Spacing.three,
  },
  card: {
    width: "100%",
    maxWidth: 440,
    padding: Spacing.three,
    gap: Spacing.two,
    borderRadius: 24,
    boxShadow: "0 8px 32px rgba(0,0,0,0.25)",
  },
  title: { fontSize: Type.section, fontWeight: "700" },
  message: { fontSize: Type.body },
});

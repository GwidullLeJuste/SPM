import { Children, isValidElement, useState, type ReactNode } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";

import { Appear } from "@/components/ui/appear";
import { Badge, type BadgeTone } from "@/components/ui/badge";
import { ChevronAnime } from "@/components/ui/chevron-anime";
import { useSurface } from "@/components/ui/glass-surface";
import { Icons } from "@/components/ui/icon";
import { ListGroup } from "@/components/ui/list-row";
import { MinTouchSize, Spacing, Type } from "@/constants/theme";
import { useDesign } from "@/hooks/use-design";

type Props = {
  title: string;
  count?: number;
  tone?: BadgeTone;
  /** Ligne courte affichée sous le titre quand la section est repliée */
  resume?: string;
  /** Ouverte au départ (repliée par défaut) */
  initialOpen?: boolean;
  children: ReactNode;
  testID?: string;
};

/** Section repliée par défaut : un titre avec son nombre ; on touche pour afficher le contenu. */
export function SectionRepliable({
  title,
  count,
  tone = "neutral",
  resume,
  initialOpen = false,
  children,
  testID,
}: Props) {
  const [open, setOpen] = useState(initialOpen);
  const { colors } = useDesign();
  // Même surface que les cartes : pleine, ou en verre avec l'effet verre
  const surface = useSurface({ variant: "card" });
  return (
    <View style={styles.wrap}>
      <Pressable
        onPress={() => setOpen((v) => !v)}
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        accessibilityLabel={`${title}${count !== undefined ? `, ${count}` : ""}, ${open ? "replier" : "afficher"}`}
        style={({ pressed }) => [
          styles.head,
          surface.style,
          pressed && { opacity: 0.7 },
        ]}
        testID={testID}
      >
        {surface.layers}
        <View style={styles.flex}>
          <View style={styles.row}>
            <Text
              style={[
                styles.title,
                {
                  color:
                    tone === "danger" && count ? colors.danger : colors.text,
                },
              ]}
              accessibilityRole="header"
            >
              {title}
            </Text>
            {count !== undefined ? (
              <Badge label={String(count)} tone={count ? tone : "neutral"} />
            ) : null}
          </View>
          {!open && resume ? (
            <Text
              style={[styles.resume, { color: colors.textSecondary }]}
              numberOfLines={1}
            >
              {resume}
            </Text>
          ) : null}
        </View>
        <ChevronAnime
          name={Icons.chevronDown}
          open={open}
          angle={180}
          size={22}
          color={colors.textSecondary}
        />
      </Pressable>
      {open ? (
        <View style={styles.body}>
          {/* Les blocs arrivent en cascade à l'ouverture (un ListGroup anime déjà ses lignes) */}
          {Children.toArray(children).map((enfant, i) =>
            isValidElement(enfant) && enfant.type === ListGroup ? (
              enfant
            ) : (
              <Appear
                key={
                  isValidElement(enfant) && enfant.key != null ? enfant.key : i
                }
                index={i}
              >
                {enfant}
              </Appear>
            ),
          )}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: Spacing.two },
  flex: { flex: 1 },
  head: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.two,
    minHeight: MinTouchSize + 8,
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.two,
  },
  row: { flexDirection: "row", alignItems: "center", gap: Spacing.two },
  title: { fontSize: Type.body, fontWeight: "700", flexShrink: 1 },
  resume: { fontSize: Type.caption, marginTop: 2 },
  body: { gap: Spacing.two },
});

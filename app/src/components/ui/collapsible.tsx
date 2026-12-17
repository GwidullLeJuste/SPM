import { PropsWithChildren, useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { Appear } from "@/components/ui/appear";
import { GlassSurface } from "@/components/ui/glass-surface";
import { ChevronAnime } from "@/components/ui/chevron-anime";
import { Icons } from "@/components/ui/icon";
import { MinTouchSize, Spacing, Type } from "@/constants/theme";
import { useDesign } from "@/hooks/use-design";

/** Bloc repliable : titre pressable + contenu dans une surface. */
export function Collapsible({
  children,
  title,
}: PropsWithChildren & { title: string }) {
  const [isOpen, setIsOpen] = useState(false);
  const { colors } = useDesign();

  return (
    <View>
      <Pressable
        style={({ pressed }) => [
          styles.heading,
          pressed && styles.pressedHeading,
        ]}
        onPress={() => setIsOpen((value) => !value)}
        accessibilityRole="button"
        accessibilityState={{ expanded: isOpen }}
      >
        <View style={[styles.button, { backgroundColor: colors.primarySoft }]}>
          <ChevronAnime
            name={Icons.chevronRight}
            open={isOpen}
            angle={90}
            size={14}
            color={colors.primary}
          />
        </View>
        <Text style={[styles.title, { color: colors.text }]}>{title}</Text>
      </Pressable>
      {isOpen && (
        <Appear>
          <GlassSurface style={styles.content}>{children}</GlassSurface>
        </Appear>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  heading: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.two,
    minHeight: MinTouchSize,
  },
  pressedHeading: {
    opacity: 0.7,
  },
  title: { fontSize: Type.body, fontWeight: "600", flex: 1 },
  button: {
    width: 28,
    height: 28,
    borderRadius: 14,
    justifyContent: "center",
    alignItems: "center",
  },
  content: {
    marginTop: Spacing.two,
    padding: Spacing.three,
    gap: Spacing.two,
  },
});

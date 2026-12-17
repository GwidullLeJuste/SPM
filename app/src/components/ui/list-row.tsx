import { Children, isValidElement, type ReactNode } from "react";
import {
  StyleSheet,
  Text,
  View,
  type StyleProp,
  type TextStyle,
  type ViewStyle,
} from "react-native";

import { Appear } from "@/components/ui/appear";
import type { BadgeTone } from "@/components/ui/badge";
import { GlassSurface } from "@/components/ui/glass-surface";
import { Icon, Icons, type IconName } from "@/components/ui/icon";
import { PressableScale } from "@/components/ui/pressable-scale";
import { MinTouchSize, Spacing, teinteDouce, Type } from "@/constants/theme";
import { useDesign } from "@/hooks/use-design";

export type ListRowProps = {
  title: string;
  /**
   * Ligne en gras et en couleur au-dessus du titre, montrée en entier (référence d'une
   * commande…) ; peut commencer par un mot d'une autre couleur (« Urgent · »)
   */
  surtitre?: ReactNode;
  /** Ligne lisible (couleur du texte) entre le titre et le sous-titre gris (objet d'un devis…) */
  detail?: string;
  subtitle?: string;
  /** Lignes maximum du sous-titre (2 par défaut) */
  subtitleLines?: number;
  /** Style du sous-titre (ex. plus grand) */
  subtitleStyle?: StyleProp<TextStyle>;
  /**
   * Sous-titre en petit (15) : pour une simple métadonnée (date, numéro, nombre).
   * Par défaut le sous-titre est lisible (17), car il porte souvent une info utile (adresse).
   */
  subtitleSmall?: boolean;
  /** Icône au trait dans une pastille ronde à gauche */
  icon?: IconName;
  /** Couleur de la pastille d'icône (défaut primary) */
  iconTone?: Exclude<BadgeTone, "neutral">;
  /** Élément libre à gauche (remplace `icon`, ex. avatar) */
  left?: ReactNode;
  /** Accessoire à droite (badge, texte, interrupteur…) */
  right?: ReactNode;
  /**
   * L'accessoire à droite contient des boutons (PDF…) : il est posé à côté du bouton de la
   * ligne et non dedans (un bouton dans un bouton ne répond pas bien sur iPhone).
   */
  actionsADroite?: boolean;
  /** Chevron à droite (défaut : true si `onPress`) */
  chevron?: boolean;
  onPress?: () => void;
  /** Appui long (ex. copier le numéro ou l'adresse mail) */
  onLongPress?: () => void;
  /** Titre en rouge (ex. « Se déconnecter ») */
  destructive?: boolean;
  /** Trait fin sous la ligne (utile dans une FlatList ; <ListGroup> les ajoute tout seul) */
  separator?: boolean;
  accessibilityLabel?: string;
  accessibilityHint?: string;
  style?: StyleProp<ViewStyle>;
  testID?: string;
};

/** Icône de ligne : petit carré coloré sur iOS (comme Réglages), rond teinté ailleurs. */
export function IconeRonde({
  icon,
  tone = "primary",
}: {
  icon: IconName;
  tone?: Exclude<BadgeTone, "neutral">;
}) {
  const { colors, isIos, isGlass, scheme } = useDesign();
  const soft = {
    primary: colors.primarySoft,
    danger: colors.dangerSoft,
    success: colors.successSoft,
    warning: colors.warningSoft,
  }[tone];
  const strong = colors[tone];
  if (isIos)
    // (style verre : teinte douce, pictogramme de la couleur)
    return (
      <View
        style={[
          styles.iconWrapIos,
          isGlass ? teinteDouce(strong, scheme) : { backgroundColor: strong },
        ]}
      >
        <Icon name={icon} size={18} color={isGlass ? strong : "#FFFFFF"} />
      </View>
    );
  return (
    <View style={[styles.iconWrap, { backgroundColor: soft }]}>
      <Icon name={icon} size={20} color={strong} />
    </View>
  );
}

/** Ligne de liste : titre, sous-titre, icône, accessoire à droite. Hauteur ≥ 56 px. */
export function ListRow({
  title,
  surtitre,
  detail,
  subtitle,
  subtitleLines = 2,
  subtitleStyle,
  subtitleSmall = false,
  icon,
  iconTone = "primary",
  left,
  right,
  actionsADroite = false,
  chevron,
  onPress,
  onLongPress,
  destructive = false,
  separator = false,
  accessibilityLabel,
  accessibilityHint,
  style,
  testID,
}: ListRowProps) {
  const { colors, isIos, isGlass } = useDesign();
  const showChevron = chevron ?? Boolean(onPress);
  const hasLeft = Boolean(left || icon);

  const separe = actionsADroite && Boolean(right) && Boolean(onPress);
  const body = (
    <>
      {left ?? (icon ? <IconeRonde icon={icon} tone={iconTone} /> : null)}
      <View style={styles.texts}>
        {surtitre ? (
          <Text style={[styles.surtitre, { color: colors.primary }]}>
            {surtitre}
          </Text>
        ) : null}
        <Text
          style={[
            styles.title,
            { color: destructive ? colors.danger : colors.text },
          ]}
          numberOfLines={2}
        >
          {title}
        </Text>
        {detail ? (
          <Text
            style={[styles.detail, { color: colors.text }]}
            numberOfLines={2}
          >
            {detail}
          </Text>
        ) : null}
        {subtitle ? (
          <Text
            style={[
              styles.subtitle,
              subtitleSmall && styles.subtitleSmall,
              { color: colors.textSecondary },
              subtitleStyle,
            ]}
            numberOfLines={subtitleLines}
          >
            {subtitle}
          </Text>
        ) : null}
      </View>
      {separe ? null : right}
      {showChevron ? (
        <Icon
          name={Icons.chevronRight}
          size={16}
          color={isIos ? colors.border : colors.textSecondary}
        />
      ) : null}
      {separator && !separe ? (
        <View
          style={[
            styles.separator,
            {
              left: hasLeft
                ? Spacing.three + 36 + Spacing.three
                : Spacing.three,
              backgroundColor: colors.separator,
            },
          ]}
        />
      ) : null}
    </>
  );

  if (!onPress) {
    return (
      <View
        testID={testID}
        style={[styles.row, style]}
        accessible={Boolean(accessibilityLabel)}
        accessibilityLabel={accessibilityLabel}
      >
        {body}
      </View>
    );
  }
  const bouton = (
    <PressableScale
      testID={testID}
      onPress={onPress}
      onLongPress={onLongPress}
      delayLongPress={450}
      pressedScale={0.985}
      accessibilityRole="button"
      accessibilityLabel={
        accessibilityLabel ?? (subtitle ? `${title}, ${subtitle}` : title)
      }
      accessibilityHint={accessibilityHint}
      style={({ pressed, hovered }) => [
        styles.row,
        (pressed || hovered) && {
          backgroundColor: isGlass
            ? colors.glassStrong
            : colors.backgroundSelected,
        },
        style,
        separe && styles.sansDroite,
      ]}
    >
      {body}
    </PressableScale>
  );
  if (!separe) return bouton;
  return (
    <View style={styles.ligneActions}>
      {bouton}
      <View style={styles.actions}>{right}</View>
      {separator ? (
        <View
          style={[
            styles.separator,
            {
              left: hasLeft
                ? Spacing.three + 36 + Spacing.three
                : Spacing.three,
              backgroundColor: colors.separator,
            },
          ]}
        />
      ) : null}
    </View>
  );
}

/** Trait de séparation entre deux lignes (ItemSeparatorComponent d'une FlatList). */
export function ListSeparator({ inset = Spacing.three }: { inset?: number }) {
  const { colors } = useDesign();
  return (
    <View
      style={{
        height: StyleSheet.hairlineWidth,
        marginLeft: inset,
        backgroundColor: colors.separator,
      }}
    />
  );
}

export type ListGroupProps = {
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
};

/**
 * Groupe de <ListRow> dans une surface (verre / carte), avec séparateurs automatiques.
 * Les lignes arrivent en cascade (fondu + léger glissement) quand elles apparaissent.
 */
export function ListGroup({ children, style }: ListGroupProps) {
  const items = Children.toArray(children).filter(isValidElement);
  return (
    <GlassSurface style={[styles.group, style]}>
      {items.map((child, i) => (
        <Appear key={child.key ?? i} index={i}>
          {/* Pas de double trait si la ligne précédente dessine déjà le sien (`separator`) */}
          {i > 0 &&
          !(items[i - 1].props as { separator?: boolean }).separator ? (
            <ListSeparator inset={Spacing.three} />
          ) : null}
          {child}
        </Appear>
      ))}
    </GlassSurface>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.three,
    minHeight: MinTouchSize + 4,
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.two + 2,
  },
  iconWrap: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: "center",
    justifyContent: "center",
  },
  iconWrapIos: {
    width: 30,
    height: 30,
    borderRadius: 7,
    alignItems: "center",
    justifyContent: "center",
  },
  texts: { flex: 1, gap: 2 },
  title: { fontSize: Type.body, fontWeight: "600" },
  surtitre: { fontSize: Type.body, fontWeight: "800" },
  detail: { fontSize: Type.body, lineHeight: 22 },
  subtitle: { fontSize: Type.body, lineHeight: 22 },
  subtitleSmall: { fontSize: Type.small, lineHeight: 20 },
  separator: {
    position: "absolute",
    right: 0,
    bottom: 0,
    height: StyleSheet.hairlineWidth,
  },
  group: { overflow: "hidden" },
  ligneActions: { flexDirection: "row", alignItems: "center" },
  sansDroite: { flex: 1, paddingRight: 4 },
  actions: { paddingRight: 10 },
});

/**
 * Haut de l'onglet « Documents » : 5 tuiles (icône, nom, ce qui attend) pour choisir
 * Attestations, Devis, Factures, Commandes ou Annuaire (les bons ont leur propre onglet).
 * 3 par ligne sur téléphone, toutes sur une ligne sur grand écran.
 */
import { StyleSheet, Text, View } from "react-native";

import { useSurface } from "@/components/ui/glass-surface";
import { Icon, Icons, type IconName } from "@/components/ui/icon";
import { PressableScale } from "@/components/ui/pressable-scale";
import { MinTouchSize, Radius, Spacing, Type } from "@/constants/theme";
import { useAuth } from "@/hooks/use-auth";
import {
  useCommandes,
  useContacts,
  useExpenses,
  useReports,
} from "@/hooks/use-collection";
import { useDesign } from "@/hooks/use-design";
import { useIsDesktop } from "@/hooks/use-layout-format";
import { aRecupererEncore, attestationsFaites } from "@/lib/commandes";
import { montantDu } from "@/lib/factures";
import { canSeePrices, isEditorRole } from "@/lib/permissions";

export type ChoixClasseur =
  | "attestation"
  | "devis"
  | "bt"
  | "facture"
  | "commande"
  | "annuaire";

const CHOIX: readonly {
  value: ChoixClasseur;
  label: string;
  icon: IconName;
}[] = [
  { value: "attestation", label: "Attestations", icon: Icons.attestation },
  { value: "devis", label: "Devis", icon: Icons.devis },
  { value: "facture", label: "Factures", icon: Icons.facture },
  { value: "commande", label: "Commandes", icon: Icons.commander },
  { value: "annuaire", label: "Annuaire", icon: Icons.directory },
];

export function ChoixClasseurGrille({
  value,
  onChange,
}: {
  value: ChoixClasseur;
  onChange: (v: ChoixClasseur) => void;
}) {
  const desktop = useIsDesktop();
  const attente = useAttente();
  const parLigne = desktop ? CHOIX.length : 3;
  const lignes: (typeof CHOIX)[number][][] = [];
  for (let i = 0; i < CHOIX.length; i += parLigne)
    lignes.push(CHOIX.slice(i, i + parLigne));
  return (
    <View
      style={styles.grille}
      accessibilityRole="radiogroup"
      accessibilityLabel="Rubrique des documents"
      testID="choix-classeur"
    >
      {lignes.map((ligne) => (
        <View key={ligne[0].value} style={styles.ligne}>
          {ligne.map((c) => (
            <Bouton
              key={c.value}
              label={c.label}
              detail={attente[c.value]}
              icon={c.icon}
              selected={c.value === value}
              onPress={() => onChange(c.value)}
            />
          ))}
          {Array.from({ length: parLigne - ligne.length }, (_, i) => (
            <View key={i} style={styles.vide} />
          ))}
        </View>
      ))}
    </View>
  );
}

/** Ce qui attend dans chaque rubrique (rien à faire : pas de ligne) */
function useAttente(): Partial<Record<ChoixClasseur, string>> {
  const { user, role } = useAuth();
  const bureau = isEditorRole(role);
  const { data: attestations } = useReports({ type: "attestation" });
  const { data: devis } = useReports({ type: "devis" });
  const { data: factures } = useExpenses(bureau ? null : user?.uid, !!user);
  const { data: commandes } = useCommandes(user?.uid, bureau);
  const { data: contacts } = useContacts();

  const dire = (n: number, suite: string) => (n ? `${n} ${suite}` : undefined);
  const faites = attestationsFaites(attestations ?? []);
  // Comme l'annuaire : les fiches BPU sont cachées à qui ne voit pas les prix
  const contactsN =
    contacts?.filter((c) => canSeePrices(role) || c.cat !== "BPU").length ?? 0;
  return {
    attestation: dire(
      (attestations ?? []).filter((r) => r.status === "brouillon").length,
      "à finir",
    ),
    devis: dire(
      (devis ?? []).filter(
        (r) => r.status === (bureau ? "finalise" : "brouillon"),
      ).length,
      bureau ? "à envoyer" : "à finir",
    ),
    facture: dire(
      (factures ?? []).filter((e) => montantDu(e)).length,
      "à rembourser",
    ),
    commande: dire(
      (commandes ?? []).filter((c) => aRecupererEncore(c, faites)).length,
      "à récupérer",
    ),
    annuaire: dire(contactsN, contactsN > 1 ? "contacts" : "contact"),
  };
}

function Bouton({
  label,
  detail,
  icon,
  selected,
  onPress,
}: {
  label: string;
  detail?: string;
  icon: IconName;
  selected: boolean;
  onPress: () => void;
}) {
  const { colors } = useDesign();
  const surface = useSurface({ variant: "card", radius: Radius.cardIos });
  const fg = selected ? colors.onPrimary : colors.text;
  return (
    <PressableScale
      onPress={onPress}
      accessibilityRole="radio"
      accessibilityLabel={detail ? `${label}, ${detail}` : label}
      accessibilityState={{ selected, checked: selected }}
      style={[
        styles.bouton,
        surface.style,
        selected && { backgroundColor: colors.primary },
      ]}
    >
      {selected ? null : surface.layers}
      <Icon name={icon} size={24} color={fg} />
      <Text
        numberOfLines={1}
        adjustsFontSizeToFit
        minimumFontScale={0.8}
        style={[styles.label, { color: fg }]}
      >
        {label}
      </Text>
      <Text
        numberOfLines={2}
        style={[
          styles.detail,
          { color: selected ? colors.onPrimary : colors.textSecondary },
        ]}
      >
        {detail ?? " "}
      </Text>
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  grille: { gap: Spacing.two, alignSelf: "stretch" },
  ligne: { flexDirection: "row", gap: Spacing.two },
  // Cases vides de la dernière ligne : les tuiles gardent la même largeur
  vide: { flex: 1 },
  bouton: {
    flex: 1,
    minHeight: MinTouchSize + 56,
    justifyContent: "flex-end",
    gap: Spacing.one,
    paddingHorizontal: Spacing.two,
    paddingVertical: Spacing.two + 4,
    overflow: "hidden",
  },
  label: { fontSize: Type.small, fontWeight: "700" },
  detail: { fontSize: Type.caption, lineHeight: 17 },
});

/**
 * Même champ modifié ici et sur un autre appareil en même temps : on montre les deux
 * versions et la personne choisit. L'autre version reste dans l'historique du document.
 */
import { StyleSheet, Text, View } from "react-native";

import { Button } from "@/components/ui/button";
import { Sheet } from "@/components/ui/sheet";
import { Radius, Spacing, Type } from "@/constants/theme";
import { useDesign } from "@/hooks/use-design";
import { libelles } from "@/lib/conflits";

export type Conflit<T> = {
  /** Nom de la personne qui a modifié ailleurs (null : inconnue) */
  qui: string | null;
  champs: (keyof T & string)[];
  /** Fiche telle qu'elle était ici */
  ici: T;
  /** Fiche telle qu'elle est sur le serveur */
  serveur: T;
};

function apercu(v: unknown): string {
  if (typeof v === "string") return v.trim() || "(vide)";
  if (typeof v === "number") return String(v);
  if (Array.isArray(v)) return `${v.length} élément${v.length > 1 ? "s" : ""}`;
  if (v == null) return "(vide)";
  return "modifiée";
}

export function ConflitSheet<T extends Record<string, unknown>>({
  conflit,
  onGarderMienne,
  onPrendreSienne,
}: {
  conflit: Conflit<T> | null;
  onGarderMienne: () => void;
  onPrendreSienne: () => void;
}) {
  const { colors } = useDesign();
  const qui = conflit?.qui ?? "Quelqu'un";
  return (
    <Sheet
      visible={!!conflit}
      onClose={onGarderMienne}
      title="Modifié en même temps"
    >
      {conflit ? (
        <View style={{ gap: Spacing.three }}>
          <Text style={[styles.intro, { color: colors.text }]}>
            {qui} a changé {libelles(conflit.champs)} pendant que tu modifiais.
            Quelle version garder ?
          </Text>
          {conflit.champs.map((k) => (
            <View key={k} style={{ gap: Spacing.two }}>
              <Text style={[styles.champ, { color: colors.textSecondary }]}>
                {libelles([k]).toUpperCase()}
              </Text>
              <View
                style={[
                  styles.bloc,
                  { borderColor: colors.border, backgroundColor: colors.card },
                ]}
              >
                <Text style={[styles.qui, { color: colors.textSecondary }]}>
                  Version de {qui}
                </Text>
                <Text style={[styles.valeur, { color: colors.text }]}>
                  {apercu(conflit.serveur[k])}
                </Text>
              </View>
              <View
                style={[
                  styles.bloc,
                  {
                    borderColor: colors.primary,
                    backgroundColor: colors.card,
                  },
                ]}
              >
                <Text style={[styles.qui, { color: colors.primary }]}>
                  Ta version
                </Text>
                <Text style={[styles.valeur, { color: colors.text }]}>
                  {apercu(conflit.ici[k])}
                </Text>
              </View>
            </View>
          ))}
          <Text style={[styles.note, { color: colors.textSecondary }]}>
            L&apos;autre version reste dans l&apos;historique du document.
          </Text>
          <Button title="Garder ma version" onPress={onGarderMienne} />
          <Button
            title={`Prendre celle de ${qui}`}
            variant="secondary"
            onPress={onPrendreSienne}
          />
        </View>
      ) : null}
    </Sheet>
  );
}

const styles = StyleSheet.create({
  intro: { fontSize: Type.body, lineHeight: 24 },
  champ: { fontSize: Type.caption, fontWeight: "600", letterSpacing: 0.5 },
  bloc: {
    borderWidth: 1.5,
    borderRadius: Radius.medium,
    padding: Spacing.three,
    gap: Spacing.one,
  },
  qui: { fontSize: Type.small, fontWeight: "600" },
  valeur: { fontSize: Type.body, lineHeight: 24 },
  note: { fontSize: Type.small },
});

/**
 * Modification refusée par le serveur (droits) : le texte reste gardé sur le téléphone,
 * la personne peut le relire, le recopier, renvoyer ou effacer.
 */
export function RefusSheet({
  textes,
  onRenvoyer,
  onEffacer,
  onFermer,
}: {
  /** Champs texte de la modification refusée (libellé du champ → texte) */
  textes: [string, string][] | null;
  onRenvoyer: () => void;
  onEffacer: () => void;
  onFermer: () => void;
}) {
  const { colors } = useDesign();
  return (
    <Sheet visible={!!textes} onClose={onFermer} title="Pas enregistré">
      {textes ? (
        <View style={{ gap: Spacing.three }}>
          <Text style={[styles.intro, { color: colors.text }]}>
            Le serveur a refusé une modification de ce document (droits). Rien
            n&apos;est perdu : la voici, gardée sur ce téléphone.
          </Text>
          {textes.map(([k, v]) => (
            <View
              key={k}
              style={[
                styles.bloc,
                { borderColor: colors.border, backgroundColor: colors.card },
              ]}
            >
              <Text style={[styles.qui, { color: colors.textSecondary }]}>
                {libelles([k])}
              </Text>
              <Text selectable style={[styles.valeur, { color: colors.text }]}>
                {v}
              </Text>
            </View>
          ))}
          <Button title="Réessayer l'envoi" onPress={onRenvoyer} />
          <Button title="Effacer" variant="secondary" onPress={onEffacer} />
        </View>
      ) : null}
    </Sheet>
  );
}

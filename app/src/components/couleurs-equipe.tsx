/** Patron : choix de la couleur de chaque technicien (pastilles des bons, agenda, fiche du bon). */
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Spacing, Type } from '@/constants/theme';
import { useUsers } from '@/hooks/use-collection';
import { useDesign } from '@/hooks/use-design';
import { PALETTE_TECH } from '@/lib/technicien';
import { showToast } from '@/lib/toast';
import { updateUser } from '@/services/users';

export function CouleursEquipe() {
  const { colors } = useDesign();
  const { data } = useUsers(true);
  const [local, setLocal] = useState<Record<string, string>>({});
  const equipe = (data ?? []).filter((u) => u.active && u.role !== 'secretaire');
  if (!equipe.length) return null;

  const choisir = async (uid: string, nom: string, color: string) => {
    setLocal((l) => ({ ...l, [uid]: color }));
    try {
      await updateUser({ uid, color });
    } catch {
      setLocal((l) => {
        const { [uid]: _, ...rest } = l;
        return rest;
      });
      showToast(`La couleur de ${nom} n'a pas pu être enregistrée.`);
    }
  };

  return (
    <View style={styles.group} testID="couleurs-equipe">
      <Text style={[styles.label, { color: colors.text }]}>Couleur des techniciens</Text>
      <Text style={[styles.meta, { color: colors.textSecondary }]}>
        Elle colore les bons assignés : pastille dans les listes, liseré de la fiche, rendez-vous de l&apos;agenda.
      </Text>
      {equipe.map((u) => {
        const actuelle = (local[u.uid] ?? u.color ?? '').toUpperCase();
        return (
          <View key={u.uid} style={styles.ligne}>
            <Text style={[styles.nom, { color: colors.text }]} numberOfLines={1}>
              {u.displayName}
            </Text>
            <View style={styles.palette} accessibilityRole="radiogroup" accessibilityLabel={`Couleur de ${u.displayName}`}>
              {PALETTE_TECH.map((c) => {
                const actif = actuelle === c.toUpperCase();
                return (
                  <Pressable
                    key={c}
                    testID={`couleur-${u.uid}-${c.slice(1)}`}
                    accessibilityRole="radio"
                    accessibilityState={{ checked: actif }}
                    accessibilityLabel={c}
                    hitSlop={4}
                    onPress={() => choisir(u.uid, u.displayName, c)}
                    style={[styles.pastille, { backgroundColor: c, borderColor: actif ? colors.text : 'transparent' }]}
                  />
                );
              })}
            </View>
          </View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  group: { gap: Spacing.two },
  label: { fontSize: Type.body, fontWeight: '600' },
  meta: { fontSize: Type.small, lineHeight: 20 },
  ligne: { gap: Spacing.one },
  nom: { fontSize: Type.body, fontWeight: '600' },
  palette: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.two },
  pastille: { width: 30, height: 30, borderRadius: 15, borderWidth: 3 },
});

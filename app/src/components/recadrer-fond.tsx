/** Paramètres → « Recadrer ma photo » : un cadrage pour l'écran debout, un pour l'écran couché. */
import { Image } from "expo-image";
import { useState } from "react";
import { StyleSheet, Text, useWindowDimensions, View } from "react-native";
import {
  GestureDetector,
  GestureHandlerRootView,
  usePanGesture,
  usePinchGesture,
  useSimultaneousGestures,
} from "react-native-gesture-handler";

import { Button } from "@/components/ui/button";
import { SegmentedControl } from "@/components/ui/segmented-control";
import { Sheet } from "@/components/ui/sheet";
import { Radius, Spacing, Type } from "@/constants/theme";
import { useAppStyle } from "@/hooks/use-app-style";
import { useDesign } from "@/hooks/use-design";
import {
  AUTO,
  deplacer,
  orientationDe,
  placer,
  zoomer,
  type Cadre,
  type Orientation,
  type Taille,
} from "@/lib/cadrage-fond";
import { cadrageDe, nomPhoto } from "@/lib/reglages-affichage";
import { showToast } from "@/lib/toast";

export function RecadrerFond({
  photo,
  onClose,
}: {
  photo: string;
  onClose: () => void;
}) {
  const { colors } = useDesign();
  const { cadrage, flouPhoto, changer } = useAppStyle();
  const garde = cadrageDe(cadrage, photo);
  const fenetre = useWindowDimensions();
  const tenu = orientationDe({
    largeur: fenetre.width,
    hauteur: fenetre.height,
  });
  const [sens, setSens] = useState<Orientation>(tenu);
  // L'appareil vient de tourner : montrer le cadrage de ce sens
  const [avant, setAvant] = useState(tenu);
  if (avant !== tenu) {
    setAvant(tenu);
    setSens(tenu);
  }
  const [taille, setTaille] = useState<Taille | null>(garde);
  const [cadres, setCadres] = useState({
    portrait: garde?.portrait ?? null,
    paysage: garde?.paysage ?? null,
  });

  // Aperçu à la forme exacte de l'écran
  const court = Math.min(fenetre.width, fenetre.height);
  const long = Math.max(fenetre.width, fenetre.height);
  const [l, h] = sens === "portrait" ? [court, long] : [long, court];
  const echelle = Math.min(
    (Math.min(fenetre.width, 560) - 2 * Spacing.four) / l,
    (fenetre.height * 0.42) / h,
  );
  const ecran = { largeur: l * echelle, hauteur: h * echelle };

  const modifier = (suite: (t: Taille, c: Cadre) => Cadre) => {
    if (taille)
      setCadres((c) => ({ ...c, [sens]: suite(taille, c[sens] ?? AUTO) }));
  };
  const glisser = (dx: number, dy: number) =>
    modifier((t, c) => deplacer(t, ecran, c, dx, dy));
  const agrandir = (fois: number) =>
    modifier((t, c) => zoomer(t, ecran, c, c.zoom * fois));

  const doigt = usePanGesture({
    runOnJS: true,
    minDistance: 2,
    onUpdate: (e) => glisser(e.changeX, e.changeY),
  });
  const pince = usePinchGesture({
    runOnJS: true,
    onUpdate: (e) => agrandir(e.scaleChange),
  });
  const gestes = useSimultaneousGestures(doigt, pince);

  const pas = ecran.largeur / 12;
  const boutons: [string, string, () => void][] = [
    ["Gauche", "Déplacer à gauche", () => glisser(-pas, 0)],
    ["Droite", "Déplacer à droite", () => glisser(pas, 0)],
    ["Haut", "Déplacer en haut", () => glisser(0, -pas)],
    ["Bas", "Déplacer en bas", () => glisser(0, pas)],
    ["Réduire", "Réduire la photo", () => agrandir(1 / 1.2)],
    ["Agrandir", "Agrandir la photo", () => agrandir(1.2)],
  ];

  return (
    <Sheet
      visible
      onClose={onClose}
      title="Recadrer ma photo"
      fixe={
        // Hors du défilement : le doigt déplace la photo, pas la page.
        // Android : une fenêtre (Modal) a besoin de sa propre racine pour les gestes.
        <GestureHandlerRootView style={styles.zone}>
          <GestureDetector gesture={gestes}>
            <View
              accessible
              accessibilityRole="image"
              accessibilityLabel="Aperçu du fond d'écran"
              testID="recadrer-zone"
              style={[
                styles.apercu,
                {
                  width: ecran.largeur,
                  height: ecran.hauteur,
                  borderColor: colors.border,
                },
              ]}
            >
              <Image
                source={{ uri: photo }}
                style={
                  taille
                    ? [
                        styles.photo,
                        placer(taille, ecran, cadres[sens] ?? AUTO),
                      ]
                    : StyleSheet.absoluteFill
                }
                contentFit="cover"
                blurRadius={flouPhoto ? 30 * echelle : 0}
                cachePolicy="memory"
                onLoad={(e) =>
                  setTaille(
                    (t) =>
                      t ?? {
                        largeur: e.source.width,
                        hauteur: e.source.height,
                      },
                  )
                }
                onError={() => {
                  showToast("La photo n'a pas pu être ouverte.");
                  onClose();
                }}
              />
            </View>
          </GestureDetector>
        </GestureHandlerRootView>
      }
    >
      <SegmentedControl
        accessibilityLabel="Sens de l'écran"
        options={[
          { value: "portrait", label: "Écran debout" },
          { value: "paysage", label: "Écran couché" },
        ]}
        value={sens}
        onChange={setSens}
      />
      <Text style={[styles.aide, { color: colors.textSecondary }]}>
        Un doigt pour déplacer, deux pour agrandir.
      </Text>
      <View style={styles.boutons}>
        {boutons.map(([titre, nom, action]) => (
          <View key={titre} style={styles.bouton}>
            <Button
              title={titre}
              accessibilityHint={nom}
              variant="secondary"
              onPress={action}
              fullWidth
            />
          </View>
        ))}
      </View>
      <Button
        title="Cadrage automatique"
        variant="secondary"
        onPress={() => setCadres((c) => ({ ...c, [sens]: null }))}
        fullWidth
      />
      <Button
        title="Enregistrer"
        disabled={!taille}
        onPress={() => {
          if (taille)
            changer({
              cadrage: {
                photo: nomPhoto(photo),
                largeur: taille.largeur,
                hauteur: taille.hauteur,
                ...cadres,
              },
            });
          onClose();
        }}
        fullWidth
        testID="recadrer-enregistrer"
      />
    </Sheet>
  );
}

const styles = StyleSheet.create({
  // La racine des gestes prend tout l'écran par défaut : ici, juste la hauteur de l'aperçu
  zone: {
    flexGrow: 0,
    flexShrink: 0,
    flexBasis: "auto",
    alignItems: "center",
    paddingVertical: Spacing.two,
  },
  apercu: {
    borderRadius: Radius.medium,
    borderWidth: 1,
    overflow: "hidden",
  },
  photo: { position: "absolute" },
  aide: { fontSize: Type.small, textAlign: "center" },
  boutons: { flexDirection: "row", flexWrap: "wrap", gap: Spacing.two },
  bouton: { flexGrow: 1, flexBasis: "30%" },
});

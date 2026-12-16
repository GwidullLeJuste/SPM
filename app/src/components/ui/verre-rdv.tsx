/**
 * Bulle d'agenda en verre (réglage « verre ») : verre teinté de la couleur du rendez-vous,
 * flou de ce qui est derrière, liseré de lumière et reflet, comme le reste de l'appli.
 *
 * Flou : web (backdrop-filter) et iOS (BlurView) tant que la journée n'est pas trop
 * chargée ; au-delà, et toujours sur Android, verre teinté sans flou (plus fluide).
 */
import { BlurView } from "expo-blur";
import type { ReactNode } from "react";
import { Platform, StyleSheet, View, type ViewStyle } from "react-native";

import { avecAlpha } from "@/constants/theme";
import { texteSur } from "@/lib/technicien";

/** Au-delà de ce nombre de bulles affichées, pas de flou (repli pour la fluidité) */
export const MAX_BULLES_FLOUES = Platform.OS === "web" ? 40 : 12;

type Couleurs = {
  background: string;
  glassHi: string;
  glassVeil: string;
  glassSheen: string;
};

export type VerreRdv = {
  style: ViewStyle;
  calques: ReactNode;
  /** Couleur du texte, choisie sur la teinte réellement vue (verre sur le fond) */
  texte: string;
  /** Couleur de fond « vue » (pour les icônes posées sur une pastille de la couleur du texte) */
  vu: string;
  /** Couleur de la moitié en biais, en verre elle aussi */
  moitie: (couleur: string) => string;
};

function rgb(hex: string): [number, number, number] | null {
  const m = /^#([0-9a-f]{6})$/i.exec(hex);
  if (!m) return null;
  const n = parseInt(m[1], 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

/** Couleur vue : la teinte à `a` d'opacité posée sur le fond */
function melange(couleur: string, fond: string, a: number): string {
  const c = rgb(couleur);
  const f = rgb(fond);
  if (!c || !f) return couleur;
  const v = c.map((x, i) => Math.round(x * a + f[i] * (1 - a)));
  return `#${v.map((x) => x.toString(16).padStart(2, "0")).join("")}`;
}

export function verreRdv(
  couleur: string,
  {
    scheme,
    colors,
    flou,
  }: { scheme: "light" | "dark"; colors: Couleurs; flou: boolean },
): VerreRdv {
  // Teinte forte : la couleur (technicien, état) reste reconnaissable d'un coup d'œil
  const a = scheme === "dark" ? 0.78 : 0.82;
  const vu = melange(couleur, colors.background, a);
  const web = Platform.OS === "web";
  const ios = Platform.OS === "ios";
  return {
    vu,
    texte: texteSur(vu),
    moitie: (c) => avecAlpha(c, a),
    style: {
      backgroundColor: flou && ios ? "transparent" : avecAlpha(couleur, a),
      borderWidth: 1,
      borderColor: avecAlpha(couleur, scheme === "dark" ? 0.9 : 0.75),
      // Liseré de lumière en haut, voile en bas, ombre douce
      boxShadow: `inset 0px 1px 0px ${colors.glassHi}, inset 0px -1px 0px ${colors.glassVeil}, 0px 4px 14px ${avecAlpha(couleur, 0.28)}`,
      ...(flou && web
        ? ({
            backdropFilter: "blur(14px) saturate(180%)",
            WebkitBackdropFilter: "blur(14px) saturate(180%)",
          } as ViewStyle)
        : null),
    },
    calques: (
      <>
        {flou && ios ? (
          <>
            <BlurView
              style={StyleSheet.absoluteFill}
              intensity={40}
              tint={
                scheme === "dark"
                  ? "systemUltraThinMaterialDark"
                  : "systemUltraThinMaterialLight"
              }
            />
            <View
              style={[
                StyleSheet.absoluteFill,
                { backgroundColor: avecAlpha(couleur, a) },
              ]}
            />
          </>
        ) : null}
        {/* Reflet : lumière en haut à gauche qui s'efface */}
        <View
          pointerEvents="none"
          style={[
            StyleSheet.absoluteFill,
            {
              backgroundImage: `linear-gradient(155deg, ${colors.glassSheen} 0%, transparent 45%)`,
            },
          ]}
        />
      </>
    ),
  };
}

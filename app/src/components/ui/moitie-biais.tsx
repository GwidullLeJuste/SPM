/**
 * Moitié d'un bloc coupé en biais (du coin haut-droit au coin bas-gauche), peinte d'une
 * autre couleur : bulle d'agenda moitié technicien, moitié état (attestation ou devis fait).
 */
import { StyleSheet } from "react-native";
import Svg, { Polygon } from "react-native-svg";

export function MoitieBiais({ couleur }: { couleur: string }) {
  return (
    <Svg
      style={StyleSheet.absoluteFill}
      width="100%"
      height="100%"
      viewBox="0 0 100 100"
      preserveAspectRatio="none"
      pointerEvents="none"
    >
      <Polygon points="100,0 100,100 0,100" fill={couleur} />
    </Svg>
  );
}

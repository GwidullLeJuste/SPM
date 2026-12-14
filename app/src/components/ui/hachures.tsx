/**
 * Hachures diagonales posées par-dessus un fond de couleur (bulle d'agenda « faite ») :
 * la couleur du technicien reste visible, les rayures disent que c'est fait.
 */
import { useId } from "react";
import { StyleSheet } from "react-native";
import Svg, { Defs, Line, Pattern, Rect } from "react-native-svg";

export function Hachures({
  couleur,
  opacite = 0.32,
  pas = 10,
}: {
  /** Couleur des rayures (en général celle du texte posé sur le fond) */
  couleur: string;
  opacite?: number;
  /** Écart entre deux rayures, en px */
  pas?: number;
}) {
  const id = `hachures-${useId().replace(/[^a-zA-Z0-9_-]/g, "")}`;
  return (
    <Svg style={StyleSheet.absoluteFill} pointerEvents="none">
      <Defs>
        <Pattern
          id={id}
          patternUnits="userSpaceOnUse"
          width={pas}
          height={pas}
          patternTransform="rotate(45)"
        >
          <Line
            x1={0}
            y1={0}
            x2={0}
            y2={pas}
            stroke={couleur}
            strokeOpacity={opacite}
            strokeWidth={pas / 2.5}
          />
        </Pattern>
      </Defs>
      <Rect x={0} y={0} width="100%" height="100%" fill={`url(#${id})`} />
    </Svg>
  );
}

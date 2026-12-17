/**
 * Pavé de signature au doigt (ou à la souris) : tracé en SVG, rendu en image SVG (data URI).
 * Pendant la signature, `onDrawing(true)` permet de bloquer le défilement de la page.
 */
import { useEffect, useMemo, useRef, useState } from "react";
import { PanResponder, Platform, StyleSheet, Text, View } from "react-native";
import Svg, { Path } from "react-native-svg";

import { Button } from "@/components/ui/button";
import { Icons } from "@/components/ui/icon";
import { Radius, Spacing, Type } from "@/constants/theme";
import { useDesign } from "@/hooks/use-design";
import { type Stroke, signatureSvg, strokePath } from "@/lib/attestation";

const HEIGHT = 190;

export function SignaturePad({
  onChange,
  onDrawing,
  testID,
  height = HEIGHT,
}: {
  /** Hauteur de la zone de signature (plein écran : toute la hauteur disponible) */
  height?: number;
  /** Image SVG (data URI) de la signature, ou null si effacée */
  onChange: (image: string | null) => void;
  onDrawing?: (drawing: boolean) => void;
  testID?: string;
}) {
  const { colors } = useDesign();
  const [strokes, setStrokes] = useState<Stroke[]>([]);
  const width = useRef(320);
  const heightRef = useRef(height);
  useEffect(() => {
    heightRef.current = height;
  }, [height]);
  const offset = useRef({ x: 0, y: 0 });
  const current = useRef<Stroke>([]);
  const strokesRef = useRef<Stroke[]>([]);

  const responder = useMemo(
    () =>
      // Les refs ne sont lues que dans les gestionnaires du geste (jamais pendant le rendu) :
      // faux positif de la règle, qui ne sait pas que PanResponder.create ne les appelle pas.
      // eslint-disable-next-line react-hooks/refs
      PanResponder.create({
        onStartShouldSetPanResponder: () => true,
        onMoveShouldSetPanResponder: () => true,
        onPanResponderTerminationRequest: () => false,
        onPanResponderGrant: (e) => {
          const { locationX, locationY, pageX, pageY } = e.nativeEvent;
          offset.current = { x: pageX - locationX, y: pageY - locationY };
          current.current = [{ x: locationX, y: locationY }];
          setStrokes([...strokesRef.current, current.current]);
          onDrawing?.(true);
        },
        onPanResponderMove: (e) => {
          const { pageX, pageY } = e.nativeEvent;
          const x = Math.max(
            0,
            Math.min(width.current, pageX - offset.current.x),
          );
          const y = Math.max(
            0,
            Math.min(heightRef.current, pageY - offset.current.y),
          );
          current.current = [...current.current, { x, y }];
          setStrokes([...strokesRef.current, current.current]);
        },
        onPanResponderRelease: () => {
          strokesRef.current = [...strokesRef.current, current.current];
          current.current = [];
          setStrokes(strokesRef.current);
          onChange(
            signatureSvg(strokesRef.current, width.current, heightRef.current),
          );
          onDrawing?.(false);
        },
        onPanResponderTerminate: () => {
          strokesRef.current = [...strokesRef.current, current.current];
          current.current = [];
          onDrawing?.(false);
        },
      }),
    [onChange, onDrawing],
  );

  const clear = () => {
    strokesRef.current = [];
    setStrokes([]);
    onChange(null);
  };

  return (
    <View style={styles.wrap}>
      <View
        testID={testID}
        onLayout={(e) => {
          width.current = e.nativeEvent.layout.width;
        }}
        style={[
          styles.pad,
          { height, borderColor: colors.separator, backgroundColor: "#ffffff" },
          Platform.OS === "web" &&
            ({ touchAction: "none", cursor: "crosshair" } as object),
        ]}
        {...responder.panHandlers}
      >
        <Svg width="100%" height={height} pointerEvents="none">
          {strokes.map((s, i) => (
            <Path
              key={i}
              d={strokePath(s)}
              stroke="#111827"
              strokeWidth={2.5}
              fill="none"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          ))}
        </Svg>
        {strokes.length === 0 ? (
          <Text
            pointerEvents="none"
            style={[
              styles.placeholder,
              { top: height / 2 - 30 },
              { color: "#9ca3af" },
            ]}
          >
            Signez ici avec le doigt
          </Text>
        ) : null}
        <View
          pointerEvents="none"
          style={[styles.line, { backgroundColor: "#d1d5db" }]}
        />
      </View>
      <Button
        title="Effacer la signature"
        icon={Icons.close}
        variant="ghost"
        size="medium"
        onPress={clear}
        disabled={!strokes.length}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: Spacing.one },
  pad: { borderWidth: 1.5, borderRadius: Radius.medium, overflow: "hidden" },
  placeholder: {
    position: "absolute",
    alignSelf: "center",
    fontSize: Type.body,
  },
  line: { position: "absolute", left: 24, right: 24, bottom: 40, height: 1 },
});

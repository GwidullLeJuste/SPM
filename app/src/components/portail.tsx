import type { ReactNode } from "react";
import { Platform, StyleSheet, View } from "react-native";
import { FullWindowOverlay } from "react-native-screens";

/**
 * Téléphone : iPhone, contenu posé au-dessus de tout, fenêtres ouvertes comprises
 * (FullWindowOverlay) ; Android, sur place. Le web a sa version (portail.web.tsx).
 */
export function Portail({
  children,
}: {
  children: ReactNode;
  layer: HTMLElement | null;
}) {
  if (Platform.OS === "ios")
    return (
      <FullWindowOverlay>
        <View style={StyleSheet.absoluteFill} pointerEvents="box-none">
          {children}
        </View>
      </FullWindowOverlay>
    );
  return <>{children}</>;
}

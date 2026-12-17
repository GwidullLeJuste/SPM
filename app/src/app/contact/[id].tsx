// PLACEHOLDER — à implémenter (voir docs/PLAN.md)
import { Text, View } from "react-native";

export default function Screen() {
  return (
    <View style={{ flex: 1, alignItems: "center", justifyContent: "center" }}>
      <Text>contact/[id]</Text>
    </View>
  );
}

export { ErreurEcran as ErrorBoundary } from "@/components/erreur-ecran";

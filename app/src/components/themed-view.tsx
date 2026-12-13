import { View, type ViewProps } from "react-native";

import { ThemeColor } from "@/constants/theme";
import { useColorScheme } from "@/hooks/use-color-scheme";
import { useTheme } from "@/hooks/use-theme";

export type ThemedViewProps = ViewProps & {
  lightColor?: string;
  darkColor?: string;
  type?: ThemeColor;
};

/** Vue colorée par un jeton du thème (lightColor / darkColor : surcharge ponctuelle). */
export function ThemedView({
  style,
  lightColor,
  darkColor,
  type,
  ...otherProps
}: ThemedViewProps) {
  const theme = useTheme();
  const scheme = useColorScheme() === "dark" ? "dark" : "light";
  const override = scheme === "dark" ? darkColor : lightColor;

  return (
    <View
      style={[
        { backgroundColor: override ?? theme[type ?? "background"] },
        style,
      ]}
      {...otherProps}
    />
  );
}

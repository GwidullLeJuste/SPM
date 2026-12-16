/**
 * Bas de liste, quand on cherche : chercher aussi dans les archives (bons et documents
 * de plus d'un an, pas chargés en direct pour garder l'appli rapide), par n° de bon ou
 * nom du locataire seulement.
 */
import { ActivityIndicator, Text } from "react-native";

import { Button } from "@/components/ui/button";
import { Icons } from "@/components/ui/icon";
import { useDesign } from "@/hooks/use-design";
import type { Archives } from "@/hooks/use-archives";
import { trouveDansArchives } from "@/lib/archives";

type Trouvable = {
  numeroBon?: string | null;
  locataire?: { nom?: string | null } | null;
};

export function BoutonArchives({
  q,
  archives,
  testID,
}: {
  /** Recherche tapée : n° de bon ou nom du locataire */
  q: string;
  archives: Archives<Trouvable>;
  testID?: string;
}) {
  const { colors } = useDesign();
  if (archives.loading)
    return <ActivityIndicator color={colors.primary} testID={testID} />;
  if (archives.data) {
    const n = archives.data.filter((x) => trouveDansArchives(x, q)).length;
    return (
      <Text
        style={{ color: colors.textSecondary, fontSize: 13 }}
        testID={testID}
      >
        {n
          ? `Archives : ${n} de plus d'un an (n° de bon ou locataire).`
          : "Rien de plus ancien dans les archives (n° de bon ou locataire)."}
      </Text>
    );
  }
  return (
    <>
      {archives.error ? (
        <Text style={{ color: colors.danger, fontSize: 13 }}>
          {archives.error}
        </Text>
      ) : null}
      <Button
        title="Chercher dans les archives (n° de bon, locataire)"
        icon={Icons.search}
        variant="secondary"
        onPress={archives.chercher}
        testID={testID}
      />
    </>
  );
}

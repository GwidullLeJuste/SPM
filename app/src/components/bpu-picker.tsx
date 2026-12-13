/**
 * Choix des pièces remplacées / prestations dans le BPU du bailleur :
 * recherche par code ou par mots, une ligne ajoutée à chaque toucher (codes BPU repris).
 */
import { useMemo, useState } from "react";
import { StyleSheet, Text, View } from "react-native";

import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/select";
import { Icons } from "@/components/ui/icon";
import { ListGroup, ListRow } from "@/components/ui/list-row";
import { SearchField } from "@/components/ui/search-field";
import { Sheet } from "@/components/ui/sheet";
import { TextField } from "@/components/ui/text-field";
import { Spacing, Type } from "@/constants/theme";
import { useDesign } from "@/hooks/use-design";
import { lineFromBpu, searchBpu } from "@/lib/bpu";
import { formatEuro } from "@/lib/format";
import type { Bpu, ReportLine } from "@/types/models";

export function BpuPicker({
  visible,
  onClose,
  bpus,
  bpuId,
  onChangeBpu,
  onPick,
  voitPrix = true,
}: {
  visible: boolean;
  onClose: () => void;
  /** BPU du bailleur (le premier est celui choisi par défaut) */
  bpus: Bpu[];
  bpuId: string | null;
  onChangeBpu: (id: string) => void;
  onPick: (line: ReportLine) => void;
  /** Faux pour les techniciens : pas de prix dans la liste */
  voitPrix?: boolean;
}) {
  const { colors } = useDesign();
  const [q, setQ] = useState("");
  const [libre, setLibre] = useState(false);
  const [code, setCode] = useState("");
  const [designation, setDesignation] = useState("");
  const [added, setAdded] = useState<string | null>(null);
  const bpu = bpus.find((b) => b.id === bpuId) ?? bpus[0] ?? null;
  const results = useMemo(
    () => (bpu ? searchBpu(bpu.lignes, q, 80) : []),
    [bpu, q],
  );

  const pick = (line: ReportLine) => {
    onPick(line);
    setAdded(line.code ? `${line.code} ajouté` : "Ligne ajoutée");
    setTimeout(() => setAdded(null), 1500);
  };

  return (
    <Sheet
      visible={visible}
      onClose={onClose}
      title="Pièces et prestations"
      plein
    >
      <View style={styles.body} testID="bpu-picker">
        {bpus.length > 1 ? (
          <Select
            label="BPU"
            value={bpu?.id ?? null}
            options={bpus.map((b) => ({ value: b.id, label: b.nom }))}
            onChange={(v) => onChangeBpu(v)}
            testID="choix-bpu"
          />
        ) : null}
        {bpu ? (
          <Text style={[styles.info, { color: colors.textSecondary }]}>
            {bpu.nom} · {bpu.lignes.length} lignes
            {bpu.aVerifier
              ? " · lu automatiquement, vérifiez les désignations"
              : ""}
          </Text>
        ) : (
          <Text style={[styles.info, { color: colors.textSecondary }]}>
            Pas de BPU pour ce bailleur : saisissez la ligne à la main.
          </Text>
        )}
        {bpu ? (
          <SearchField
            value={q}
            onChangeText={setQ}
            placeholder="Code ou pièce (ex. treuil, ME2-7)"
            onClear={() => setQ("")}
          />
        ) : null}
        {added ? (
          <Text style={[styles.added, { color: colors.success }]}>{added}</Text>
        ) : null}
        {bpu ? (
          <ListGroup>
            {results.length ? (
              results.map((l, i) => (
                <ListRow
                  key={`${l.code}-${i}`}
                  title={[l.code, l.designation].filter(Boolean).join(" · ")}
                  subtitle={[
                    l.section,
                    l.unite,
                    !voitPrix
                      ? ""
                      : l.prixHT != null
                        ? `${formatEuro(l.prixHT)} HT`
                        : l.pourcent != null
                          ? `${l.pourcent} %`
                          : "",
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                  icon={Icons.add}
                  separator={i < results.length - 1}
                  onPress={() => pick(lineFromBpu(l))}
                  testID={`bpu-${l.code || i}`}
                />
              ))
            ) : (
              <ListRow
                title="Aucune ligne trouvée"
                subtitle="Essayez un autre mot, ou saisissez la ligne à la main."
                separator={false}
              />
            )}
          </ListGroup>
        ) : null}
        {libre || !bpu ? (
          <View style={styles.libre}>
            <TextField
              label="Code (facultatif)"
              value={code}
              onChangeText={setCode}
              autoCapitalize="characters"
            />
            <TextField
              label="Désignation"
              value={designation}
              onChangeText={setDesignation}
              placeholder="Ex. : remplacement du treuil"
            />
            <Button
              title="Ajouter la ligne"
              icon={Icons.add}
              disabled={!designation.trim()}
              onPress={() => {
                pick({
                  code: code.trim() || undefined,
                  designation: designation.trim(),
                  quantite: 1,
                  prixUnitaireHT: 0,
                });
                setCode("");
                setDesignation("");
              }}
            />
          </View>
        ) : (
          <Button
            title="Saisir une ligne à la main"
            variant="ghost"
            onPress={() => setLibre(true)}
          />
        )}
        <Button title="Terminé" icon={Icons.check} onPress={onClose} />
      </View>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  body: { gap: Spacing.two },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: Spacing.two },
  info: { fontSize: Type.small },
  added: { fontSize: Type.body, fontWeight: "700" },
  libre: { gap: Spacing.two },
});

/**
 * Aperçu d'une attestation (web) : la page telle qu'elle sera imprimée,
 * avec « Imprimer / PDF » (la boîte d'impression du navigateur propose « Enregistrer en PDF »).
 */
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { StyleSheet, Text, View } from "react-native";

import { Button } from "@/components/ui/button";
import { BoutonRetour } from "@/components/ui/app-header";
import { Icons } from "@/components/ui/icon";
import { Spacing, Type } from "@/constants/theme";
import { nouveauCalque, useCalque } from "@/hooks/use-calque";
import { useDesign } from "@/hooks/use-design";
import { A4_PX } from "@/lib/pdf-page";
import { type PrintDoc, onShowPrint } from "@/lib/print-preview";

export function PrintPreviewHost() {
  const { colors } = useDesign();
  const [ouvert, setOuvert] = useState<{
    doc: PrintDoc;
    layer: HTMLElement;
  } | null>(null);
  const doc = ouvert?.doc ?? null;
  const layer = ouvert?.layer ?? null;
  const fermer = () => setOuvert(null);
  const [blocked, setBlocked] = useState(false);
  const frame = useRef<HTMLIFrameElement | null>(null);
  const zone = useRef<HTMLDivElement | null>(null);
  const [hauteur, setHauteur] = useState(1200);
  const [largeur, setLargeur] = useState(A4_PX);
  // Sur petit écran, la feuille A4 est réduite pour tenir en largeur (l'impression n'est pas touchée)
  const echelle = Math.min(1, largeur / A4_PX);
  useCalque(layer);
  useEffect(() => {
    const el = zone.current;
    if (!el) return;
    const maj = () => setLargeur(el.clientWidth || window.innerWidth);
    maj();
    window.addEventListener("resize", maj);
    return () => window.removeEventListener("resize", maj);
  }, [layer]);
  useEffect(
    () =>
      onShowPrint((d) => {
        setOuvert(d ? { doc: d, layer: nouveauCalque() } : null);
        if (d) setBlocked(false);
      }),
    [],
  );
  useEffect(() => {
    if (!doc) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      e.stopImmediatePropagation();
      setOuvert(null);
    };
    window.addEventListener("keyup", onKey, true);
    return () => window.removeEventListener("keyup", onKey, true);
  }, [doc]);

  const print = () => {
    const w = frame.current?.contentWindow;
    if (!w || !doc) return;
    // Le nom proposé pour le PDF reprend le titre de la page
    const before = document.title;
    document.title = doc.title;
    try {
      w.focus();
      w.print();
    } catch {
      setBlocked(true);
    } finally {
      setTimeout(() => (document.title = before), 1000);
    }
  };

  if (!doc || !layer) return null;
  return createPortal(
    <View
      style={[styles.root, { backgroundColor: colors.background }]}
      testID="apercu-pdf"
    >
      <View style={[styles.head, { borderBottomColor: colors.separator }]}>
        <BoutonRetour onPress={fermer} />
        <Text
          style={[styles.title, { color: colors.text }]}
          numberOfLines={1}
          accessibilityRole="header"
        >
          {doc.title}
        </Text>
        <Button
          title="Imprimer / PDF"
          icon={Icons.pdf}
          size="medium"
          onPress={print}
          testID="imprimer-pdf"
        />
      </View>
      {blocked ? (
        <Text style={[styles.note, { color: colors.danger }]}>
          L&apos;impression est bloquée ici : ouvrez l&apos;application dans le
          navigateur pour enregistrer le PDF.
        </Text>
      ) : null}
      {/* iPhone (Safari) : un cadre s'agrandit toujours à la taille de son contenu et ne
          défile pas. La feuille garde donc sa vraie taille (A4), est réduite pour tenir en
          largeur, et c'est le conteneur autour qui défile. */}
      <div
        ref={zone}
        style={{
          flex: 1,
          overflow: "auto",
          WebkitOverflowScrolling: "touch",
          background: "#d1d5db",
        }}
      >
        <div
          style={{
            width: A4_PX * echelle,
            height: hauteur * echelle,
            overflow: "hidden",
            margin: "0 auto",
          }}
        >
          <iframe
            ref={frame}
            title={doc.title}
            srcDoc={doc.html}
            // Aucun script dans l'aperçu ; « modals » pour l'impression
            sandbox="allow-same-origin allow-modals"
            scrolling="no"
            onLoad={() => {
              const d = frame.current?.contentDocument;
              if (!d) return;
              const st = d.createElement("style");
              st.textContent =
                "html { -webkit-text-size-adjust: 100% !important; text-size-adjust: 100% !important; overflow: hidden; }";
              d.head.appendChild(st);
              const mesure = () =>
                setHauteur(
                  Math.max(
                    d.documentElement.scrollHeight,
                    d.body?.scrollHeight ?? 0,
                    600,
                  ),
                );
              mesure();
              // Les images (photos, cachet) peuvent arriver après : on remesure
              setTimeout(mesure, 400);
              setTimeout(mesure, 1500);
            }}
            style={{
              border: 0,
              display: "block",
              width: A4_PX,
              height: hauteur,
              background: "#d1d5db",
              transform: `scale(${echelle})`,
              transformOrigin: "0 0",
            }}
          />
        </div>
      </div>
    </View>,
    layer,
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, width: "100%" },
  head: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.two,
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.two,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  title: { flex: 1, fontSize: Type.body, fontWeight: "700" },
  note: { fontSize: Type.small, padding: Spacing.two, textAlign: "center" },
});

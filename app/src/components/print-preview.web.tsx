/**
 * Aperçu d'une attestation (web) : la page telle qu'elle sera imprimée,
 * avec « Imprimer / PDF » (la boîte d'impression du navigateur propose « Enregistrer en PDF »).
 */
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { StyleSheet, Text, View } from "react-native";

import { Button } from "@/components/ui/button";
import { IconButton } from "@/components/ui/icon-button";
import { Icons } from "@/components/ui/icon";
import { Spacing, Type } from "@/constants/theme";
import { useDesign } from "@/hooks/use-design";
import { A4_PX } from "@/lib/pdf-page";
import { type PrintDoc, onShowPrint } from "@/lib/print-preview";

export function PrintPreviewHost() {
  const { colors } = useDesign();
  const [doc, setDoc] = useState<PrintDoc | null>(null);
  const [layer, setLayer] = useState<HTMLElement | null>(null);
  const [blocked, setBlocked] = useState(false);
  const frame = useRef<HTMLIFrameElement | null>(null);
  useEffect(() => onShowPrint(setDoc), []);
  useEffect(() => {
    if (!doc) return;
    setBlocked(false);
    const el = document.createElement("div");
    Object.assign(el.style, {
      position: "fixed",
      inset: "0",
      zIndex: "2147483000",
      display: "flex",
    });
    document.body.appendChild(el);
    setLayer(el);
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      e.stopImmediatePropagation();
      setDoc(null);
    };
    window.addEventListener("keyup", onKey, true);
    return () => {
      window.removeEventListener("keyup", onKey, true);
      el.remove();
      setLayer(null);
    };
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
        <IconButton
          icon={Icons.close}
          accessibilityLabel="Fermer l'aperçu"
          onPress={() => setDoc(null)}
        />
      </View>
      {blocked ? (
        <Text style={[styles.note, { color: colors.danger }]}>
          L&apos;impression est bloquée ici : ouvrez l&apos;application dans le
          navigateur pour enregistrer le PDF.
        </Text>
      ) : null}
      <iframe
        ref={frame}
        title={doc.title}
        srcDoc={doc.html}
        // Sur petit écran, la feuille A4 est réduite pour tenir en largeur (l'impression n'est pas touchée)
        onLoad={() => {
          const f = frame.current;
          const d = f?.contentDocument;
          if (!f || !d) return;
          const scale = Math.min(1, f.clientWidth / A4_PX);
          (
            d.documentElement.style as CSSStyleDeclaration & { zoom: string }
          ).zoom = scale < 1 ? String(scale) : "";
          const st = d.createElement("style");
          st.textContent =
            "html { -webkit-text-size-adjust: 100% !important; text-size-adjust: 100% !important; } @media print { html { zoom: 1 !important; } }";
          d.head.appendChild(st);
        }}
        style={{ flex: 1, border: 0, width: "100%", background: "#d1d5db" }}
      />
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

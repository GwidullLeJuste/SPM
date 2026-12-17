/**
 * Visionneuse intégrée (web) : PDF affiché page par page avec PDF.js, images telles quelles.
 * Montée une fois à la racine ; s'ouvre avec showFile() (lib/file-viewer).
 */
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import {
  ActivityIndicator,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";

import { Icons } from "@/components/ui/icon";
import { IconButton } from "@/components/ui/icon-button";
import { Spacing, Type } from "@/constants/theme";
import { useDesign } from "@/hooks/use-design";
import { loadPdfJs } from "@/lib/bonReader/read.web";
import { onShowFile, type ViewedFile } from "@/lib/file-viewer";

const MAX_PAGES = 30;

async function isPdfBlob(blob: Blob): Promise<boolean> {
  if (blob.type.includes("pdf")) return true;
  const head = new Uint8Array(await blob.slice(0, 5).arrayBuffer());
  return String.fromCharCode(...head) === "%PDF-";
}

export function FileViewerHost() {
  const { colors } = useDesign();
  const [file, setFile] = useState<ViewedFile | null>(null);
  const [state, setState] = useState<"loading" | "ready" | "error">("loading");
  const [pages, setPages] = useState(0);
  const body = useRef<HTMLElement | null>(null);

  // Conteneur ajouté en dernier dans la page à chaque ouverture : la visionneuse passe
  // au-dessus des feuilles déjà ouvertes (fiche d'un rendez-vous…).
  const [layer, setLayer] = useState<HTMLElement | null>(null);
  useEffect(() => onShowFile(setFile), []);
  useEffect(() => {
    if (!file) return;
    const el = document.createElement("div");
    Object.assign(el.style, {
      position: "fixed",
      inset: "0",
      zIndex: "2147483000",
      display: "flex",
    });
    document.body.appendChild(el);
    // eslint-disable-next-line react-hooks/set-state-in-effect -- calque créé dans la page web à l'ouverture (système extérieur à React)
    setLayer(el);
    // Échap (relâchée) ferme seulement la visionneuse, pas la fiche ouverte en dessous
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      e.stopImmediatePropagation();
      setFile(null);
    };
    window.addEventListener("keyup", onKey, true);
    return () => {
      window.removeEventListener("keyup", onKey, true);
      el.remove();
      setLayer(null);
    };
  }, [file]);

  useEffect(() => {
    if (!file || !layer) return;
    const host = body.current;
    if (!host) return;
    let cancelled = false;
    host.replaceChildren();
    setState("loading");
    setPages(0);
    (async () => {
      const blob = await (await fetch(file.url)).blob();
      if (cancelled) return;
      const width = Math.max(280, host.clientWidth - 2 * 12);
      if (await isPdfBlob(blob)) {
        const pdfjs = await loadPdfJs();
        const pdf = await pdfjs.getDocument({ data: await blob.arrayBuffer() })
          .promise;
        const n = Math.min(pdf.numPages, MAX_PAGES);
        setPages(pdf.numPages);
        for (let i = 1; i <= n && !cancelled; i++) {
          const page = await pdf.getPage(i);
          const vp1 = page.getViewport({ scale: 1 });
          const ratio = Math.min(3, window.devicePixelRatio || 1);
          const viewport = page.getViewport({
            scale: (width / vp1.width) * ratio,
          });
          const canvas = document.createElement("canvas");
          canvas.width = Math.round(viewport.width);
          canvas.height = Math.round(viewport.height);
          Object.assign(canvas.style, {
            width: `${width}px`,
            height: "auto",
            display: "block",
            margin: "0 auto 12px",
            background: "#fff",
            boxShadow: "0 1px 4px rgba(0,0,0,.25)",
          });
          canvas.setAttribute("aria-label", `Page ${i}`);
          const ctx = canvas.getContext("2d");
          if (!ctx) throw new Error("canvas");
          await page.render({ canvasContext: ctx, viewport, canvas }).promise;
          if (cancelled) return;
          host.appendChild(canvas);
          if (i === 1) setState("ready");
        }
      } else {
        const img = document.createElement("img");
        img.src = URL.createObjectURL(blob);
        img.alt = file.name;
        Object.assign(img.style, {
          maxWidth: "100%",
          display: "block",
          margin: "0 auto",
          background: "#fff",
        });
        await new Promise((ok, ko) => {
          img.onload = ok;
          img.onerror = ko;
        });
        if (cancelled) return;
        host.appendChild(img);
      }
      if (!cancelled) setState("ready");
    })().catch(() => !cancelled && setState("error"));
    return () => {
      cancelled = true;
    };
  }, [file, layer]);

  if (!file || !layer) return null;
  return createPortal(
    <View
      style={[styles.root, { backgroundColor: colors.background }]}
      testID="file-viewer"
    >
      <View style={[styles.head, { borderBottomColor: colors.separator }]}>
        <Text
          style={[styles.title, { color: colors.text }]}
          numberOfLines={1}
          accessibilityRole="header"
        >
          {file?.name ?? ""}
        </Text>
        {pages > MAX_PAGES ? (
          <Text style={[styles.note, { color: colors.textSecondary }]}>
            {MAX_PAGES} premières pages sur {pages}
          </Text>
        ) : null}
        <IconButton
          icon={Icons.close}
          accessibilityLabel="Fermer le document"
          onPress={() => setFile(null)}
        />
      </View>
      <ScrollView contentContainerStyle={styles.scroll}>
        {state === "loading" ? (
          <ActivityIndicator color={colors.primary} style={styles.center} />
        ) : null}
        {state === "error" ? (
          <Text style={[styles.center, styles.note, { color: colors.danger }]}>
            Le document n&apos;a pas pu être affiché.
          </Text>
        ) : null}
        <View ref={body as never} style={styles.pages} />
      </ScrollView>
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
  note: { fontSize: Type.small },
  scroll: { padding: Spacing.three, flexGrow: 1 },
  pages: { width: "100%", maxWidth: 900, alignSelf: "center" },
  center: { marginTop: Spacing.five, alignSelf: "center" },
});

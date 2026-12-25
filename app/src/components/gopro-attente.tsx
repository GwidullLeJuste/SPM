/**
 * Photos prises depuis la montre : le document les attend, l'iPhone les copie de la GoPro.
 * Marche aussi sur un document validé : la place de chaque photo est déjà réservée, et le
 * serveur refait le PDF à leur arrivée. Ludwig seul (lib/gopro).
 */
import { useEffect, useState } from "react";

import { GoproSheet } from "@/components/gopro-sheet";
import { Button } from "@/components/ui/button";
import { Icons } from "@/components/ui/icon";
import { gopro } from "@/gopro";
import { useAuth } from "@/hooks/use-auth";
import { goproPermise, photosACopier } from "@/lib/gopro";
import { supprimerFichier } from "@/lib/hors-ligne/stockage";
import { reduirePhoto } from "@/lib/reduire-photo";
import { showToast } from "@/lib/toast";
import { fichierEnAttente } from "@/services/file-envoi";
import { envoyerFichierPlusTard, getDownloadUrl } from "@/services/uploads";
import type { ReportPhoto } from "@/types/models";

/**
 * Fichiers arrivés au serveur, en attente d'envoi sur ce téléphone (déjà copiés de la GoPro),
 * ou dont on ne sait rien (pas de réseau)
 */
async function photosArrivees(chemins: string[]): Promise<ReadonlySet<string>> {
  const l = await Promise.all(
    chemins.map((path) =>
      fichierEnAttente(path)
        ? Promise.resolve(path)
        : getDownloadUrl(path).then(
            () => path,
            (e: { code?: string }) =>
              e?.code === "storage/object-not-found" ? null : path,
          ),
    ),
  );
  return new Set(l.filter((p) => p !== null));
}

/** Avant l'envoi au bailleur, pour toute l'équipe : photos du document encore sur la GoPro */
export async function photosSurLaGopro(photos: ReportPhoto[]): Promise<number> {
  const reservees = photos.filter((p) => p.gopro);
  const la = await photosArrivees(reservees.map((p) => p.path));
  return photosACopier(reservees, la).length;
}

export function GoproAttente({ photos }: { photos: ReportPhoto[] }) {
  const { user } = useAuth();
  const permise = goproPermise(user) && gopro.disponible();
  const reservees = permise ? photos.filter((p) => p.gopro) : [];
  const cle = reservees.map((p) => p.path).join("|");
  /** null = pas encore vérifié */
  const [presents, setPresents] = useState<ReadonlySet<string> | null>(null);
  const [ouverte, setOuverte] = useState(false);

  useEffect(() => {
    let actif = true;
    const chemins = cle ? cle.split("|") : [];
    void photosArrivees(chemins).then((l) => {
      if (actif) setPresents(l);
    });
    return () => {
      actif = false;
    };
  }, [cle]);

  const attendues = presents ? photosACopier(reservees, presents) : [];
  if (!attendues.length) return null;
  const n = attendues.length;
  return (
    <>
      <Button
        title={`Copier ${n} photo${n > 1 ? "s" : ""} de la GoPro`}
        accessibilityHint="Photos prises depuis la montre pour ce document"
        icon={Icons.gopro}
        onPress={() => setOuverte(true)}
        fullWidth
        testID="gopro-attente"
      />
      {ouverte ? (
        <GoproSheet
          attendues={attendues}
          onClose={() => setOuverte(false)}
          onPhotos={async (copiees) => {
            for (const c of copiees) {
              const a = attendues.find((x) => x.chemin === c.chemin);
              try {
                if (!a) continue;
                const p = await reduirePhoto({ ...c, mimeType: "image/jpeg" });
                await envoyerFichierPlusTard(p.uri, a.path, "image/jpeg");
                setPresents((s) => new Set([...(s ?? []), a.path]));
              } catch {
                showToast("Une photo n'a pas pu être ajoutée.");
              } finally {
                supprimerFichier(c.uri);
              }
            }
          }}
        />
      ) : null}
    </>
  );
}

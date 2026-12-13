/**
 * MODE DÉMO — remplace services/bpu.ts.
 * Si la démo est servie avec bpu/bpu.json (BPU réels, jamais dans le dépôt), c'est lui qui est utilisé ;
 * sinon de petits BPU inventés.
 */
import type { Unsubscribe } from "firebase/firestore";

import type { Bpu } from "@/types/models";

import type { ErrorCallback } from "./workOrders";

export const BPU = "bpu";

const base = () => (globalThis as { __B?: string }).__B ?? "/";

const L = (
  code: string,
  designation: string,
  unite: string,
  prixHT: number,
  section?: string,
) => ({ code, designation, unite, prixHT, section });

/** BPU inventés (codes et prix d'exemple) */
export const DEMO_BPUS: Bpu[] = [
  {
    id: "erilia-2027",
    bailleur: "Erilia",
    nom: "Nouveau BPU Erilia (exemple)",
    lignes: [
      L("SE1-4", "Déplacement sur site", "FOR", 40),
      L(
        "ME2-7",
        "Révision, mise en jeu et ajustement d'un volet de tout type",
        "FOR",
        100,
      ),
      L("ME5-10", "Fourniture et pose d'un treuil de volet roulant", "U", 120),
      L(
        "ME5-11",
        "Fourniture et pose d'une manivelle de volet roulant",
        "U",
        45,
      ),
      L("ME5-20", "Fourniture et pose d'une sangle de volet roulant", "U", 50),
      L(
        "ME5-30",
        "Fourniture et pose d'un tablier de volet roulant PVC",
        "M2",
        150,
      ),
      L("SE2-8", "Fourniture et pose d'une crémone", "U", 90),
      L(
        "SE3-25",
        "Fourniture et pose d'une serrure de sûreté 1 point",
        "U",
        230,
      ),
      L("ME3-1", "Fourniture et pose d'un ferme-porte", "U", 180),
    ],
  },
  {
    id: "erilia-ancien",
    bailleur: "Erilia",
    nom: "Ancien BPU Erilia (exemple)",
    lignes: [
      L("SE1-4", "Déplacement sur site", "FOR", 35),
      L("ME2-7", "Révision d'un volet", "FOR", 88),
      L("ME5-10", "Fourniture et pose d'un treuil", "U", 105),
    ],
  },
  {
    id: "batigere",
    bailleur: "Batigère",
    nom: "BPU Batigère (exemple)",
    lignes: [
      L("UI0001", "Ajustage d'une porte intérieure", "U", 110),
      L("UI0002", "Remplacement serrure encastrée", "U", 75),
    ],
  },
];

let realPromise: Promise<Bpu[] | null> | null = null;
function loadReal(): Promise<Bpu[] | null> {
  realPromise ??= fetch(`${base()}bpu/bpu.json`)
    .then((r) =>
      r.ok && /json/.test(r.headers.get("content-type") ?? "json")
        ? r.json()
        : null,
    )
    .then((data: Bpu[] | null) =>
      Array.isArray(data) && data.length ? data : null,
    )
    .catch(() => null);
  return realPromise;
}

export function subscribeBpus(
  cb: (bpus: Bpu[]) => void,
  _onError?: ErrorCallback,
): Unsubscribe {
  let active = true;
  loadReal().then((real) => active && cb(real ?? DEMO_BPUS));
  return () => {
    active = false;
  };
}

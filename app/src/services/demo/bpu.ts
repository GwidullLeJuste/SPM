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
      L(
        "ME2-6",
        "Révision, mise en jeu et ajustement d'un ouvrant de tout type",
        "FOR",
        85,
      ),
      L(
        "ME5-11",
        "Fourniture et pose d'un treuil (ou enrouleur à sangle) de volet roulant manuel",
        "FOR",
        115,
      ),
      L(
        "ME5-12",
        "Fourniture et pose d'une manivelle de volet roulant",
        "FOR",
        75,
      ),
      L(
        "ME5-71",
        "Fourniture et pose d'une lame de jalousie en PVC toute dimension",
        "FOR",
        90,
      ),
      L(
        "ME5-21",
        "Remplacement d'un tablier volet roulant pour fenêtre",
        "FOR",
        550,
      ),
      L(
        "SE3-16",
        "Fourniture et pose de crémone de tout type et pour toute menuiserie",
        "FOR",
        110,
      ),
      L(
        "SE3-25",
        "Fourniture et pose d'une serrure de sûreté 1 point A2P une étoile",
        "U",
        230,
      ),
      L("SE2-7", "Fixation de quincaillerie de tout type", "FOR", 60),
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

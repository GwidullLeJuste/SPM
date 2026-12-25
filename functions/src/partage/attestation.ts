// Copie générée depuis app/src par functions/scripts/partage.js : ne pas modifier ici.
/**
 * Attestation d'intervention liée à un bon / un rendez-vous du planning :
 * qui peut signer, coordonnées pré-remplies, ce qui manque avant validation,
 * interventions proposées, et signature dessinée → image SVG.
 */
import type {
  PhotoKind,
  Report,
  ReportPhoto,
  ReportSignature,
  Signataire,
  WorkOrder,
} from "./models";

export const PHOTO_KINDS: { kind: PhotoKind; title: string; hint: string }[] = [
  {
    kind: "defaut",
    title: "Défauts constatés au préalable",
    hint: "Ce qui était déjà abîmé avant l'intervention (ex. rideau déjà cassé).",
  },
  {
    kind: "avant",
    title: "Photos avant l'intervention",
    hint: "Le problème tel que vous le trouvez.",
  },
  {
    kind: "apres",
    title: "Photos après l'intervention",
    hint: "Le travail terminé.",
  },
];

export const SIGNATAIRE_LABELS: Record<Signataire, string> = {
  locataire: "Le locataire",
  gestionnaire: "Le gestionnaire",
  autre: "Une autre personne",
};

type ForSign = Pick<Report, "locataire" | "gestionnaire">;

/** Signataires proposés : locataire et gestionnaire s'ils sont connus, et toujours « une autre personne ». */
export function signataireOptions(r: ForSign): Signataire[] {
  return [
    ...(r.locataire?.nom?.trim() ? (["locataire"] as const) : []),
    ...(r.gestionnaire?.nom?.trim() ? (["gestionnaire"] as const) : []),
    "autre",
  ];
}

/** Choix par défaut : le locataire s'il y en a un, sinon le gestionnaire. */
export function defaultSignataire(r: ForSign): Signataire {
  return signataireOptions(r)[0];
}

type SignataireFields = Pick<
  ReportSignature,
  "nom" | "qualite" | "telephone" | "mail"
>;

/** Coordonnées reprises du bon (locataire) ou de l'annuaire (gestionnaire) ; vides pour une autre personne. */
export function signatairePrefill(
  kind: Signataire,
  r: ForSign,
): SignataireFields {
  if (kind === "locataire" && r.locataire) {
    return {
      nom: r.locataire.nom,
      qualite: "Locataire",
      telephone: r.locataire.telephone ?? "",
      mail: "",
    };
  }
  if (kind === "gestionnaire" && r.gestionnaire) {
    return {
      nom: r.gestionnaire.nom,
      qualite: r.gestionnaire.role,
      telephone: r.gestionnaire.telephone ?? "",
      mail: r.gestionnaire.mail ?? "",
    };
  }
  return { nom: "", qualite: "", telephone: "", mail: "" };
}

/** Ce qu'il manque pour valider l'attestation (vide = prête). */
export function attestationManques(
  r: Pick<
    Report,
    "constat" | "travauxRealises" | "signature" | "dateIntervention"
  > &
    Partial<Pick<Report, "photos">> &
    Partial<Pick<Report, "etatIntervention" | "resteAFaire">>,
): string[] {
  const manques: string[] = [];
  if (!r.dateIntervention) manques.push("la date d'intervention");
  if (r.etatIntervention === "a_reprendre" && !r.resteAFaire?.trim())
    manques.push("ce qui reste à faire");
  if (!r.constat?.trim()) manques.push("le constat");
  if (!r.travauxRealises?.trim()) manques.push("le compte-rendu");
  // Choix de Ludwig (25/12) : jamais validée sans photo
  if (!r.photos?.length) manques.push("au moins une photo");
  if (!r.signature?.image) manques.push("la signature");
  else if (!r.signature.nom?.trim()) manques.push("le nom du signataire");
  return manques;
}

/** Tous les chemins de photos (champ photoPaths, utilisé pour le Drive). */
export function photoPathsOf(photos: ReportPhoto[]): string[] {
  return photos.map((p) => p.path);
}

/**
 * Interventions proposées pour une attestation : rendez-vous du jour d'abord,
 * puis les précédents (du plus récent), puis ceux à venir. Bons annulés exclus.
 */
export function planningCandidates(
  wos: WorkOrder[],
  now: number = Date.now(),
): WorkOrder[] {
  const d = new Date(now);
  const dayStart = new Date(
    d.getFullYear(),
    d.getMonth(),
    d.getDate(),
  ).getTime();
  const dayEnd = dayStart + 86_400_000;
  const rank = (wo: WorkOrder) => {
    const t = wo.rdv!.start;
    return t >= dayStart && t < dayEnd ? 0 : t < dayStart ? 1 : 2;
  };
  return wos
    .filter((wo) => wo.rdv && wo.status !== "annule")
    .sort((a, b) => {
      const ra = rank(a);
      const rb = rank(b);
      if (ra !== rb) return ra - rb;
      return ra === 1
        ? b.rdv!.start - a.rdv!.start
        : a.rdv!.start - b.rdv!.start;
    });
}

// ---------- Signature ----------
export type Point = { x: number; y: number };
export type Stroke = Point[];

const r1 = (n: number) => Math.round(n * 10) / 10;

/** Tracé SVG d'un trait (un point seul devient un petit trait visible). */
export function strokePath(stroke: Stroke): string {
  if (!stroke.length) return "";
  const [first, ...rest] = stroke;
  if (!rest.length) return `M${r1(first.x)} ${r1(first.y)}l0.1 0`;
  return (
    `M${r1(first.x)} ${r1(first.y)}` +
    rest.map((p) => `L${r1(p.x)} ${r1(p.y)}`).join("")
  );
}

/** Signature → image SVG (data URI), encre foncée sur fond transparent. */
export function signatureSvg(
  strokes: Stroke[],
  width: number,
  height: number,
): string {
  const d = strokes.map(strokePath).filter(Boolean).join("");
  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" width="${Math.round(width)}" height="${Math.round(height)}" viewBox="0 0 ${Math.round(width)} ${Math.round(height)}">` +
    `<path d="${d}" fill="none" stroke="#111827" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

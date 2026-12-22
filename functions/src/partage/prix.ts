// Copie générée depuis app/src par functions/scripts/partage.js : ne pas modifier ici.
/**
 * Prix cachés aux techniciens, jusque dans la base : `reports` et `bpu` (lus par toute l'équipe)
 * ne contiennent aucun prix. Ils sont dans `reportsPrix/{id}` et `bpuPrix/{id}`, lus par le bureau
 * seul ({ prix: { clé de la ligne : prix HT } }). Les totaux sont recalculés à la lecture.
 */
import { computeTotals } from "./format";

export type Prix = Record<string, number>;
type Donnees = Record<string, unknown>;
type Ligne = {
  code?: string;
  designation?: string;
  quantite?: number;
  prixUnitaireHT?: number;
};

const lignesDe = (d: Donnees): Ligne[] | null =>
  Array.isArray(d.lignes)
    ? d.lignes.map((l) => (l && typeof l === "object" ? (l as Ligne) : {}))
    : null;

/** Clé d'une ligne : code (sinon désignation), sans caractère que la base refuse */
const cle = (l: Ligne) =>
  String(l.code || l.designation || "")
    .replace(/[^\x20-\x7eÀ-ÿ]/g, "")
    .slice(0, 200);

/**
 * Clés des lignes, dans l'ordre ; « #1 », « #2 »… quand le même code revient.
 * shortcut: deux lignes du même code à des prix différents, dont une retirée par un technicien,
 * échangent leur prix ; donner un id aux lignes si le cas arrive.
 */
export function clesPrix(lignes: readonly Ligne[]): string[] {
  const vus = new Map<string, number>();
  return lignes.map((l) => {
    const c = cle(l);
    const n = vus.get(c) ?? 0;
    vus.set(c, n + 1);
    return `${c}#${n}`;
  });
}

/** Document sans aucun prix (ce qui part dans la base lue par tous) */
export function sansPrix<T extends object>(d: T): T {
  const { totalHT: _h, totalTTC: _t, ...reste } = d as Donnees;
  void _h;
  void _t;
  const lignes = lignesDe(reste);
  if (lignes)
    reste.lignes = lignes.map(({ prixUnitaireHT: _p, ...l }) => {
      void _p;
      return l;
    });
  return reste as T;
}

/** Document avec ses prix et ses totaux ; `tarif` (BPU) sert aux lignes qui n'ont pas encore de prix */
export function avecPrix<T extends object>(
  d: T,
  prix: Prix | null | undefined,
  tarif?: Prix | null,
): T {
  const lignes = lignesDe(d as Donnees);
  if (!lignes) return d;
  const cles = clesPrix(lignes);
  const completes = lignes.map((l, i) => ({
    ...l,
    quantite: Number(l.quantite) || 0,
    prixUnitaireHT:
      Number(prix?.[cles[i]] ?? tarif?.[`${cle(l)}#0`] ?? 0) || 0,
  }));
  const { totalHT, totalTTC } = computeTotals(
    completes,
    Number((d as Donnees).tauxTVA) || 0,
  );
  return { ...d, lignes: completes, totalHT, totalTTC };
}

/**
 * Prix des lignes écrites par le bureau. Une ligne déjà au serveur dont le prix n'est pas encore
 * posé (ajoutée par un technicien à l'instant) s'affiche à 0 : ce 0 n'est pas enregistré.
 */
export function prixDesLignes(
  lignes: readonly Ligne[],
  avant?: { lignes: unknown; prix: Prix | null | undefined },
): Prix {
  const sansPrixAuServeur = new Set(
    clesPrix(lignesDe({ lignes: avant?.lignes }) ?? []).filter(
      (c) => avant?.prix?.[c] === undefined,
    ),
  );
  const cles = clesPrix(lignes);
  const out: Prix = {};
  lignes.forEach((l, i) => {
    const p = Number(l.prixUnitaireHT) || 0;
    if (p || !sansPrixAuServeur.has(cles[i])) out[cles[i]] = p;
  });
  return out;
}

/** Prix à ajouter (BPU) aux lignes qui n'en ont pas ; null s'il n'y a rien à ajouter */
export function prixManquants(
  d: object,
  prix: Prix | null | undefined,
  tarif: Prix | null | undefined,
): Prix | null {
  const lignes = lignesDe(d as Donnees) ?? [];
  const out: Prix = {};
  clesPrix(lignes).forEach((c, i) => {
    const p = tarif?.[`${cle(lignes[i])}#0`];
    if (prix?.[c] === undefined && typeof p === "number") out[c] = p;
  });
  return Object.keys(out).length ? out : null;
}

type LigneBpu = {
  code?: string;
  designation?: string;
  prixHT?: number | null;
  pourcent?: number;
};

/** BPU séparé : lignes sans prix ni majoration, et prix à part (majoration en % : clé « %… ») */
export function separerBpu<T extends { lignes?: LigneBpu[] }>(
  bpu: T,
): { bpu: T; prix: Prix } {
  const lignes = Array.isArray(bpu.lignes) ? bpu.lignes : [];
  const cles = clesPrix(lignes);
  const prix: Prix = {};
  lignes.forEach((l, i) => {
    if (typeof l.prixHT === "number") prix[cles[i]] = l.prixHT;
    if (typeof l.pourcent === "number") prix[`%${cles[i]}`] = l.pourcent;
  });
  return {
    bpu: {
      ...bpu,
      lignes: lignes.map(({ prixHT: _p, pourcent: _m, ...l }) => {
        void _p;
        void _m;
        return l;
      }),
    },
    prix,
  };
}

/** BPU avec ses prix (null : ligne en pourcentage, ou prix caché) */
export function bpuAvecPrix<T extends { lignes?: LigneBpu[] }>(
  bpu: T,
  prix: Prix | null | undefined,
): T {
  const lignes = Array.isArray(bpu.lignes) ? bpu.lignes : [];
  const cles = clesPrix(lignes);
  return {
    ...bpu,
    lignes: lignes.map((l, i) => {
      const pourcent = prix?.[`%${cles[i]}`];
      return {
        ...l,
        prixHT: prix?.[cles[i]] ?? null,
        ...(pourcent === undefined ? {} : { pourcent }),
      };
    }),
  };
}

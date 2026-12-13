/**
 * Matériel à commander, lu dans une attestation « il reste à faire » ou un devis accepté :
 * lignes de prix, postes, travaux proposés, ce qui reste à faire et mesures relevées.
 * Ce ne sont que des propositions : on les vérifie et on les confirme d'un appui.
 */
import { normalizeSearch } from "@/lib/annuaire";
import { modeleParId } from "@/lib/commande-modeles";
import { devisAccepte } from "@/lib/suite-devis";
import type { Commande, Mesure, Report } from "@/types/models";

export type MaterielPropose = {
  /** Unique dans la liste (le modèle, ou « autre: » + le matériel) */
  cle: string;
  modele: string;
  /** Nom du matériel pour « Autre matériel » */
  materiel?: string;
  titre: string;
  quantite: number;
  details: Record<string, string>;
  /** Phrase du document d'où vient la proposition */
  source: string;
};

type Regle = { modele: string; mots: RegExp; mesure?: RegExp };

/** Du plus précis au plus général : un même passage ne donne qu'un matériel */
const REGLES: Regle[] = [
  {
    modele: "moteur-vr",
    mots: /\bmoteur|\bmotorisation/,
    mesure: /volet|vr\b/,
  },
  { modele: "axe-vr", mots: /\baxe\b/, mesure: /volet|vr\b/ },
  { modele: "tablier-vr", mots: /\btablier/, mesure: /volet|tablier|vr\b/ },
  {
    modele: "porte-garage",
    mots: /porte (de )?garage|basculante/,
    mesure: /garage|porte/,
  },
  { modele: "vitrage", mots: /\bvitrage|\bvitre\b|\bvitres\b/, mesure: /vitr/ },
  {
    modele: "fenetre",
    mots: /\bfenetre|\bcoulissant|\bchassis/,
    mesure: /fenetre|coulissant|chassis/,
  },
  { modele: "cylindre", mots: /\bcylindre|\bbarillet|\bverrou\b/ },
  { modele: "serrure", mots: /\bserrure/ },
];

/** Un passage qui parle de fournir ou remplacer quelque chose (pas d'un simple réglage) */
const FOURNITURE =
  /remplac|fourni|fourniture|\bpose\b|changement|changer|\bneuf|\bneuve|commande|a commander/;

const nombreMm = (v?: string): string | undefined => {
  const t = (v ?? "").replace(/\s/g, "").replace(",", ".");
  const m = t.match(/^(\d+(?:\.\d+)?)(mm|cm|m)?$/i);
  if (!m) return undefined;
  const n = Number(m[1]);
  const unite = m[2]?.toLowerCase() ?? (n < 10 ? "m" : "mm");
  const mm = Math.round(unite === "m" ? n * 1000 : unite === "cm" ? n * 10 : n);
  return mm >= 50 && mm <= 9000 ? String(mm) : undefined;
};

function mesurePour(r: Regle, mesures: Mesure[]): Mesure | undefined {
  const avecDims = mesures.filter(
    (m) => nombreMm(m.largeur) && nombreMm(m.hauteur),
  );
  if (!avecDims.length || !r.mesure) return undefined;
  return (
    avecDims.find((m) => r.mesure!.test(normalizeSearch(m.element, m.note))) ??
    (avecDims.length === 1 ? avecDims[0] : undefined)
  );
}

/** Détails lus dans le texte (couleur, matière, lame, radio…) */
function detailsDuTexte(modele: string, t: string): Record<string, string> {
  const d: Record<string, string> = {};
  if (modele === "tablier-vr") {
    const coul = t.match(/\b(blanc|beige|gris|marron|noir)/);
    if (coul) d.coloris = coul[1][0].toUpperCase() + coul[1].slice(1);
    if (/\bpvc\b/.test(t)) d.materiau = "PVC";
    else if (/\balu/.test(t)) d.materiau = "Alu";
    if (/grosse lame|lame de 55|lame 55/.test(t)) d.lame = "Grosse lame";
    else if (/petite lame|lame de 40|lame 40/.test(t)) d.lame = "Petite lame";
  }
  if (modele === "moteur-vr") {
    if (/\bradio|\brts\b|\bio\b|telecommande/.test(t)) d.commande = "Radio";
    else if (/filaire|\binter(rupteur)?\b/.test(t)) d.commande = "Filaire";
  }
  if (modele === "axe-vr") {
    if (/motoris|moteur/.test(t)) d.manoeuvre = "Motorisé";
    else if (/sangle|manivelle|manuel/.test(t)) d.manoeuvre = "Manuel";
  }
  if (modele === "cylindre") {
    if (/\bverrou\b/.test(t)) d.type = "Verrou";
    else d.type = "Cylindre";
  }
  return d;
}

type Passage = { texte: string; quantite: number };

function passages(r: Report): Passage[] {
  const lignes = (r.lignes ?? []).map((l) => ({
    texte: [l.code, l.designation].filter(Boolean).join(" "),
    quantite: l.quantite > 0 && l.quantite <= 50 ? Math.round(l.quantite) : 1,
  }));
  const phrases = (s?: string | null) =>
    (s ?? "")
      .split(/[\n.;]+/)
      .map((t) => t.trim())
      .filter(Boolean)
      .map((texte) => ({ texte, quantite: 1 }));
  if (r.type === "devis")
    return [
      ...lignes,
      ...(r.postes ?? []).flatMap((p) =>
        phrases(`${p.titre}. ${p.description}`),
      ),
      ...phrases(r.travauxRealises),
    ];
  // Attestation : seulement ce qui reste à faire
  return phrases(r.resteAFaire);
}

/** Le document demande-t-il du matériel en ce moment ? */
export function documentACommander(
  r: Pick<Report, "type" | "etatIntervention" | "accepteLe" | "suiteDevis">,
): boolean {
  return r.type === "devis"
    ? devisAccepte(r)
    : r.etatIntervention === "a_reprendre";
}

export function materielDuDocument(r: Report): MaterielPropose[] {
  const vus = new Map<string, MaterielPropose>();
  for (const p of passages(r)) {
    const t = normalizeSearch(p.texte);
    // Une ligne de prix est déjà une fourniture ; une phrase doit dire qu'on remplace ou fournit
    const ligne = (r.lignes ?? []).find(
      (l) =>
        normalizeSearch([l.code, l.designation].filter(Boolean).join(" ")) ===
        t,
    );
    if (!ligne && !FOURNITURE.test(t)) continue;
    const regle = REGLES.find((x) => x.mots.test(t));
    if (!regle) {
      // Ligne de fourniture sans modèle (ferme-porte, poignée…) : « Autre matériel »
      const nom =
        ligne && FOURNITURE.test(t) ? nomFourniture(ligne.designation) : "";
      if (nom && !vus.has(`autre:${nom}`))
        vus.set(`autre:${nom}`, {
          cle: `autre:${nom}`,
          modele: "autre",
          materiel: nom,
          titre: nom,
          quantite: p.quantite,
          details: {},
          source: p.texte.length > 140 ? `${p.texte.slice(0, 139)}…` : p.texte,
        });
      continue;
    }
    if (vus.has(regle.modele)) continue;
    const m = modeleParId(regle.modele);
    if (!m) continue;
    const mes = mesurePour(regle, r.mesures ?? []);
    vus.set(regle.modele, {
      cle: regle.modele,
      modele: regle.modele,
      titre: m.titre,
      quantite: p.quantite,
      details: {
        ...detailsDuTexte(regle.modele, t),
        ...(mes && m.champs.some((c) => c.cle === "largeur")
          ? { largeur: nombreMm(mes.largeur)!, hauteur: nombreMm(mes.hauteur)! }
          : {}),
      },
      source: p.texte.length > 140 ? `${p.texte.slice(0, 139)}…` : p.texte,
    });
  }
  return [...vus.values()];
}

/** « Fourniture et pose ferme-porte force 4 » → « Ferme-porte force 4 » */
function nomFourniture(designation: string | null | undefined): string {
  const n = (designation ?? "")
    .replace(
      /^\s*(fourniture|fourni|pose|remplacement|changement)(\s+(et|\+)\s+(pose|fourniture))?\s*(d['’]une?|des?|du|de la|d['’])?\s*/i,
      "",
    )
    .trim();
  return n ? n.charAt(0).toUpperCase() + n.slice(1) : "";
}

/** Proposition déjà demandée pour ce document (même matériel) */
export function dejaCommande(
  p: Pick<MaterielPropose, "modele" | "materiel">,
  reportId: string,
  commandes: readonly Pick<Commande, "reportId" | "modele" | "materiel">[],
): boolean {
  return commandes.some(
    (c) =>
      c.reportId === reportId &&
      c.modele === p.modele &&
      (p.modele !== "autre" ||
        normalizeSearch(c.materiel) === normalizeSearch(p.materiel ?? "")),
  );
}

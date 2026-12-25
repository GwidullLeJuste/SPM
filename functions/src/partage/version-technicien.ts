// Copie générée depuis app/src par functions/scripts/partage.js : ne pas modifier ici.
/**
 * Attestation vue par le technicien qui l'a validée : une fois validée, il la revoit telle
 * qu'il l'a faite. Les modifications faites ensuite par une autre personne (secrétaire,
 * patron, régularisation…) ne lui sont pas montrées ; elles restent visibles pour le
 * bureau, dans le document et son historique (choix de Ludwig 17/12).
 */
import { egal } from "./conflits";
import type { Report, ReportVersion } from "./models";

/** Champs de suivi (pas le contenu de l'attestation) : ils ne comptent pas comme une modification. */
const CHAMPS_SUIVI = new Set<string>([
  "id",
  "status",
  "envoyeLe",
  "valideLe",
  "aRenvoyer",
  "revision",
  "contenuPar",
  "versionValidee",
  "createdAt",
  "updatedAt",
  "updatedBy",
  "pdfPath",
  "driveFileId",
  "driveFileUrl",
  "drivePdfMd5",
  "photosArriveesLe",
  "suiteDevis",
  "suiteDevisLe",
]);

/** Le contenu de l'attestation a-t-il changé entre ces deux états ? */
export function contenuChange(
  avant: Partial<Report>,
  apres: Partial<Report>,
): boolean {
  const a = avant as Record<string, unknown>;
  const b = apres as Record<string, unknown>;
  const cles = new Set([...Object.keys(a), ...Object.keys(b)]);
  for (const k of cles) {
    if (CHAMPS_SUIVI.has(k)) continue;
    if (!egal(a[k], b[k])) return true;
  }
  return false;
}

/**
 * Version à montrer au technicien à la place du document, ou null pour montrer le document.
 * `mesValidations` : ses versions « validation » (les plus récentes d'abord).
 * Seulement pour une attestation dont le contenu a été changé par quelqu'un d'autre depuis sa
 * dernière validation ; le statut d'envoi reste celui du document.
 */
export function versionDuTechnicien(
  report: Report,
  uid: string | null | undefined,
  mesValidations: readonly ReportVersion[] | null | undefined,
): Report | null {
  if (!uid || report.type !== "attestation") return null;
  const v = [...(mesValidations ?? [])].sort(
    (x, y) => y.savedAt - x.savedAt,
  )[0];
  if (!v) return null;
  // Il l'a rouverte lui-même et la reprend : il voit le document
  if (report.status === "brouillon" && report.updatedBy === uid) return null;
  // Dernière modification faite par lui (sa montre, une revalidation) : le document est le sien
  if (report.contenuPar === uid) return null;
  if (!contenuChange(v.data, report)) return null;
  const envoye = report.status === "envoye";
  return {
    ...v.data,
    id: report.id,
    // Rouverte par le bureau : il la voit toujours validée, comme il l'a laissée
    status: envoye ? "envoye" : "finalise",
    envoyeLe: envoye ? (report.envoyeLe ?? null) : null,
    aRenvoyer: null,
  } as Report;
}

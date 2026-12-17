/**
 * « Ma journée » du patron : il part aussi sur les chantiers, il a donc la vue du technicien
 * (ses interventions du jour, ses attestations et devis à finir) en plus de son « Suivi ».
 * Onglet masqué pour les autres rôles (le technicien a déjà « Ma journée » en premier onglet).
 */
import { AccueilAdmin } from "./index";

export default function MaJourneeScreen() {
  return <AccueilAdmin vue="journee" />;
}

export { ErreurEcran as ErrorBoundary } from "@/components/erreur-ecran";

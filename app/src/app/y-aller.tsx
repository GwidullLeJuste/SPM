/**
 * « Y aller » depuis un widget (iPhone, CarPlay) : un widget ne peut ouvrir que l'appli ;
 * elle revient à l'accueil et propose aussitôt l'appli GPS (Plans, Google Maps, Waze).
 */
import { router, useLocalSearchParams } from "expo-router";
import { useEffect } from "react";

import { LoadingView } from "@/components/ui/loading-view";
import { openItinerary } from "@/lib/contact-actions";

export default function YAller() {
  const { adresse } = useLocalSearchParams<{ adresse?: string }>();
  useEffect(() => {
    router.replace("/");
    const a = (adresse ?? "").slice(0, 300);
    if (a.trim()) setTimeout(() => void openItinerary(a), 400);
  }, [adresse]);
  return <LoadingView message="Itinéraire…" forme="roue" />;
}

export { ErreurEcran as ErrorBoundary } from "@/components/erreur-ecran";

/**
 * Tient les widgets du téléphone à jour (iPhone, Android, CarPlay, Android Auto), et
 * l'intervention en cours (Live Activity iPhone, notification fixe Android) : à chaque
 * changement des bons, de l'agenda, des commandes ou des documents, et quand l'appli revient
 * au premier plan. Rien sur le web.
 */
import { useEffect, useMemo, useState } from "react";
import { AppState } from "react-native";

import { useAuth } from "@/hooks/use-auth";
import { useDebutsIntervention } from "@/hooks/use-debuts-intervention";
import {
  useAllWorkOrders,
  useCommandes,
  useEvenementsForRange,
  useOpenWorkOrders,
  useReports,
  useUsers,
  useWorkOrdersForRange,
} from "@/hooks/use-collection";
import { donneesWidgets, telephonesVoiture } from "@/lib/widgets";
import { envoyerTelephonesVoiture } from "@/voiture";
import { mettreAJourWidgets, WIDGETS_DISPONIBLES } from "@/widgets";

export function WidgetsSync() {
  return WIDGETS_DISPONIBLES ? <Sync /> : null;
}

function debutDuJour(t: number): number {
  const d = new Date(t);
  d.setHours(0, 0, 0, 0);
  return d.getTime();
}

function Sync() {
  const { user, role } = useAuth();
  const uid = user?.uid ?? "";
  const editeur = role === "admin" || role === "secretaire";
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 15 * 60_000);
    const s = AppState.addEventListener("change", (etat) => {
      if (etat === "active") setNow(Date.now());
    });
    return () => {
      clearInterval(t);
      s.remove();
    };
  }, []);
  // Fenêtre du jour à J+8 : ne change qu'une fois par jour (pas de réabonnement)
  const debut = debutDuJour(now);
  const fin = debut + 8 * 86_400_000;
  const { data: bons } = useWorkOrdersForRange(
    debut,
    fin,
    editeur ? null : uid || null,
  );
  const { data: evenements } = useEvenementsForRange(debut, fin);
  const { data: commandes } = useCommandes(uid || null, editeur);
  const { data: reports } = useReports();
  const { data: ouverts } = useOpenWorkOrders();
  const { data: tousBons } = useAllWorkOrders(!editeur && !!uid);
  const { data: users } = useUsers();
  const { debuts } = useDebutsIntervention();

  const noms = useMemo(
    () => new Map((users ?? []).map((u) => [u.uid, u.displayName])),
    [users],
  );

  useEffect(() => {
    if (!uid || !role || !bons) return;
    const t = setTimeout(() => {
      try {
        const d = donneesWidgets({
          uid,
          role,
          prenom: (user?.displayName ?? "").trim().split(/\s+/)[0] ?? "",
          bons: bons ?? [],
          evenements: evenements ?? [],
          commandes: commandes ?? [],
          reports: reports ?? [],
          ouverts: ouverts ?? [],
          tousBons: tousBons ?? [],
          nomDe: (u) => (u ? (noms.get(u) ?? "").split(/\s+/)[0] : ""),
          now: Date.now(),
          debuts,
        });
        mettreAJourWidgets(d);
        envoyerTelephonesVoiture(telephonesVoiture(bons ?? [], d.rdvs));
      } catch {
        // Un widget qui ne se met pas à jour ne doit jamais gêner l'appli
      }
    }, 1000);
    return () => clearTimeout(t);
  }, [
    uid,
    role,
    user,
    bons,
    evenements,
    commandes,
    reports,
    ouverts,
    tousBons,
    noms,
    now,
    debuts,
  ]);

  return null;
}

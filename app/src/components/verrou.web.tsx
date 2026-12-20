import type { ComponentType } from "react";

/** Ordinateur : pas de verrou (rien n'est gardé sur l'appareil). */
export function Verrou() {
  return null;
}

export function CouvercleVerrou() {
  return null;
}

export function useVerrouille(): boolean {
  return false;
}

export function avecVerrou<P extends object>(Ecran: ComponentType<P>) {
  return Ecran;
}

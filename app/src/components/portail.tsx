import type { ReactNode } from "react";

/** Téléphone : le contenu reste sur place (voir portail.web.tsx). */
export function Portail({
  children,
}: {
  children: ReactNode;
  layer: HTMLElement | null;
}) {
  return <>{children}</>;
}

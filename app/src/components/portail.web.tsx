import type { ReactNode } from "react";
import { createPortal } from "react-dom";

/** Web : contenu placé dans un calque au-dessus de tout (fiches ouvertes comprises). */
export function Portail({
  children,
  layer,
}: {
  children: ReactNode;
  layer: HTMLElement | null;
}) {
  return layer ? createPortal(children, layer) : <>{children}</>;
}

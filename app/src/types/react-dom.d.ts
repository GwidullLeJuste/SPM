// Seule fonction de react-dom utilisée (visionneuse web) ; évite d'ajouter @types/react-dom.
declare module "react-dom" {
  import type { ReactNode, ReactPortal } from "react";
  export function createPortal(
    children: ReactNode,
    container: Element | DocumentFragment,
  ): ReactPortal;
}

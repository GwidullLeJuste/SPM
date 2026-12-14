/**
 * Écran « Ajuster le cadrage » du scanner web : la photo en plein écran, la feuille
 * détectée entourée, 4 poignées à glisser sur les coins, puis « Valider ».
 * DOM simple (hors React) : s'ouvre au-dessus de tout et se referme seul.
 */
import { Colors } from "@/constants/theme";

import type { Quad } from "./redresser";

const BLEU = Colors.light.primary;

/** Résout avec les coins choisis (pixels de l'image), ou null si « Reprendre ». */
export function ajusterCadrage(
  image: HTMLCanvasElement,
  depart: Quad,
): Promise<Quad | null> {
  return new Promise((ok) => {
    const coins = depart.map((p) => ({ ...p })) as Quad;
    const racine = document.createElement("div");
    racine.setAttribute("data-testid", "cadrage");
    Object.assign(racine.style, {
      position: "fixed",
      inset: "0",
      zIndex: "2147483600",
      background: "#000",
      display: "flex",
      flexDirection: "column",
      fontFamily:
        "-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif",
      touchAction: "none",
      userSelect: "none",
    });

    const titre = document.createElement("div");
    titre.textContent = "Ajustez les coins sur la feuille";
    Object.assign(titre.style, {
      color: "#fff",
      fontSize: "17px",
      fontWeight: "600",
      textAlign: "center",
      padding: "calc(env(safe-area-inset-top) + 14px) 16px 10px",
    });

    const zone = document.createElement("div");
    Object.assign(zone.style, { position: "relative", flex: "1" });

    const vue = document.createElement("canvas");
    Object.assign(vue.style, { position: "absolute" });
    const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    Object.assign(svg.style, {
      position: "absolute",
      inset: "0",
      width: "100%",
      height: "100%",
      pointerEvents: "none",
    });
    const voile = document.createElementNS(svg.namespaceURI, "path");
    voile.setAttribute("fill", "rgba(0,0,0,.45)");
    voile.setAttribute("fill-rule", "evenodd");
    const contour = document.createElementNS(svg.namespaceURI, "polygon");
    contour.setAttribute("fill", "rgba(31,58,147,.12)");
    contour.setAttribute("stroke", BLEU);
    contour.setAttribute("stroke-width", "3");
    contour.setAttribute("stroke-linejoin", "round");
    svg.append(voile, contour);

    const poignees = coins.map((_, i) => {
      const d = document.createElement("div");
      d.setAttribute("data-testid", `coin-${i}`);
      d.setAttribute("aria-label", `Coin ${i + 1}`);
      Object.assign(d.style, {
        position: "absolute",
        width: "44px",
        height: "44px",
        margin: "-22px 0 0 -22px",
        borderRadius: "22px",
        background: "rgba(255,255,255,.25)",
        border: `3px solid ${BLEU}`,
        boxSizing: "border-box",
        boxShadow: "0 0 0 2px #fff",
        touchAction: "none",
        cursor: "grab",
      });
      return d;
    });
    zone.append(vue, svg, ...poignees);

    const barre = document.createElement("div");
    Object.assign(barre.style, {
      display: "flex",
      gap: "12px",
      padding: "12px 16px calc(env(safe-area-inset-bottom) + 16px)",
    });
    const bouton = (texte: string, principal: boolean, id: string) => {
      const b = document.createElement("button");
      b.type = "button";
      b.textContent = texte;
      b.setAttribute("data-testid", id);
      Object.assign(b.style, {
        flex: "1",
        height: "50px",
        borderRadius: "25px",
        border: "none",
        fontSize: "17px",
        fontWeight: "600",
        background: principal ? BLEU : "rgba(255,255,255,.16)",
        color: "#fff",
        cursor: "pointer",
      });
      return b;
    };
    const reprendre = bouton("Reprendre", false, "cadrage-reprendre");
    const valider = bouton("Valider", true, "cadrage-valider");
    barre.append(reprendre, valider);
    racine.append(titre, zone, barre);
    document.body.appendChild(racine);

    // Photo ajustée à la zone (marge pour attraper les poignées au bord)
    let echelle = 1;
    let ox = 0;
    let oy = 0;
    const dessiner = () => {
      const r = zone.getBoundingClientRect();
      const marge = 24;
      echelle = Math.min(
        (r.width - 2 * marge) / image.width,
        (r.height - 2 * marge) / image.height,
      );
      const w = image.width * echelle;
      const h = image.height * echelle;
      ox = (r.width - w) / 2;
      oy = (r.height - h) / 2;
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      vue.width = Math.round(w * dpr);
      vue.height = Math.round(h * dpr);
      Object.assign(vue.style, {
        left: `${ox}px`,
        top: `${oy}px`,
        width: `${w}px`,
        height: `${h}px`,
      });
      vue.getContext("2d")?.drawImage(image, 0, 0, vue.width, vue.height);
      majCadre();
    };
    const ecran = (i: number) => ({
      x: ox + coins[i].x * echelle,
      y: oy + coins[i].y * echelle,
    });
    const majCadre = () => {
      const pts = coins.map((_, i) => ecran(i));
      contour.setAttribute("points", pts.map((p) => `${p.x},${p.y}`).join(" "));
      const r = zone.getBoundingClientRect();
      voile.setAttribute(
        "d",
        `M0 0H${r.width}V${r.height}H0Z M${pts.map((p) => `${p.x} ${p.y}`).join(" L")}Z`,
      );
      pts.forEach((p, i) => {
        poignees[i].style.left = `${p.x}px`;
        poignees[i].style.top = `${p.y}px`;
      });
    };

    poignees.forEach((d, i) => {
      d.addEventListener("pointerdown", (e) => {
        e.preventDefault();
        d.setPointerCapture(e.pointerId);
        d.style.cursor = "grabbing";
        const bouger = (m: PointerEvent) => {
          const r = zone.getBoundingClientRect();
          coins[i] = {
            x: Math.min(
              image.width,
              Math.max(0, (m.clientX - r.left - ox) / echelle),
            ),
            y: Math.min(
              image.height,
              Math.max(0, (m.clientY - r.top - oy) / echelle),
            ),
          };
          majCadre();
        };
        const lacher = () => {
          d.style.cursor = "grab";
          d.removeEventListener("pointermove", bouger);
          d.removeEventListener("pointerup", lacher);
          d.removeEventListener("pointercancel", lacher);
        };
        d.addEventListener("pointermove", bouger);
        d.addEventListener("pointerup", lacher);
        d.addEventListener("pointercancel", lacher);
      });
    });

    const fin = (q: Quad | null) => {
      window.removeEventListener("resize", dessiner);
      vue.width = 0;
      vue.height = 0;
      racine.remove();
      ok(q);
    };
    reprendre.addEventListener("click", () => fin(null));
    valider.addEventListener("click", () => fin(coins));
    window.addEventListener("resize", dessiner);
    requestAnimationFrame(dessiner);
  });
}

/**
 * Web tactile (iPhone, iPad, et la démo dans l'appli Claude) : chaque toucher doit
 * déclencher le bouton touché.
 *
 * react-native-web ne déclenche un bouton (Pressable) qu'au « click » que le navigateur
 * envoie après le toucher. Safari sur iPhone ne l'envoie pas toujours : doigt qui
 * bouge d'un ou deux pixels, appui un peu long, début de sélection de texte, page
 * affichée dans un cadre dont l'appli hôte récupère le geste… Le toucher est alors
 * perdu, et beaucoup d'éléments semblent « ne pas répondre ».
 *
 * Ici : un toucher court et immobile qui n'a reçu aucun click au bout de 250 ms en
 * reçoit un (une seule fois : le click tardif du navigateur est alors ignoré).
 * Plus quelques règles CSS : pas de rebond ni de défilement de la page entière,
 * pas de sélection de texte ni de loupe sur les boutons.
 */

const SEUIL_DEPLACEMENT = 10; // px
const DUREE_MAX = 700; // ms : au-delà, c'est un appui long
const ATTENTE_CLICK = 250; // ms
const IGNORER_CLICK_TARDIF = 800; // ms

const CSS = `
html, body {
  overscroll-behavior: none;
  -webkit-text-size-adjust: 100%;
}
body {
  position: fixed;
  inset: 0;
  -webkit-tap-highlight-color: transparent;
  touch-action: manipulation;
}
[role="button"], [role="tab"], [role="link"], [role="switch"],
[role="checkbox"], [role="radio"], [role="menuitem"], button, a {
  -webkit-user-select: none;
  user-select: none;
  -webkit-touch-callout: none;
  touch-action: manipulation;
}
`;

function champDeSaisie(el: Element | null): boolean {
  if (!el) return false;
  const tag = el.tagName;
  if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return true;
  return (el as HTMLElement).isContentEditable === true;
}

let installe = false;

export function installerToucherWeb(): void {
  if (installe || typeof document === "undefined") return;
  installe = true;

  const style = document.createElement("style");
  style.id = "toucher-web";
  style.textContent = CSS;
  document.head.appendChild(style);

  let depart: {
    x: number;
    y: number;
    t: number;
    cible: Element;
    bouge: boolean;
  } | null = null;
  let attente: ReturnType<typeof setTimeout> | null = null;
  let clickRecu = false;
  let ignorerJusqua = 0;

  document.addEventListener(
    "touchstart",
    (e) => {
      if (e.touches.length !== 1) {
        depart = null;
        return;
      }
      const t = e.touches[0];
      depart = {
        x: t.clientX,
        y: t.clientY,
        t: Date.now(),
        cible: e.target as Element,
        bouge: false,
      };
    },
    { capture: true, passive: true },
  );

  document.addEventListener(
    "touchmove",
    (e) => {
      if (!depart) return;
      const t = e.touches[0];
      if (
        t &&
        Math.hypot(t.clientX - depart.x, t.clientY - depart.y) >
          SEUIL_DEPLACEMENT
      )
        depart.bouge = true;
    },
    { capture: true, passive: true },
  );

  document.addEventListener(
    "touchend",
    (e) => {
      const d = depart;
      depart = null;
      if (!d || d.bouge || e.touches.length > 0) return;
      if (Date.now() - d.t > DUREE_MAX) return;
      const t = e.changedTouches[0];
      if (
        t &&
        Math.hypot(t.clientX - d.x, t.clientY - d.y) > SEUIL_DEPLACEMENT
      )
        return;
      // Les champs gardent le comportement du navigateur (clavier, curseur)
      if (champDeSaisie(d.cible)) return;
      if (!d.cible.isConnected) return;
      clickRecu = false;
      if (attente) clearTimeout(attente);
      const cible = d.cible as HTMLElement;
      attente = setTimeout(() => {
        attente = null;
        if (clickRecu || !cible.isConnected) return;
        ignorerJusqua = Date.now() + IGNORER_CLICK_TARDIF;
        cible.dispatchEvent(
          new MouseEvent("click", {
            bubbles: true,
            cancelable: true,
            view: window,
            clientX: t?.clientX ?? d.x,
            clientY: t?.clientY ?? d.y,
          }),
        );
      }, ATTENTE_CLICK);
    },
    { capture: true, passive: true },
  );

  // Le click du navigateur est arrivé : rien à faire. S'il arrive après le nôtre : ignoré.
  document.addEventListener(
    "click",
    (e) => {
      if (!e.isTrusted) return;
      if (Date.now() < ignorerJusqua) {
        ignorerJusqua = 0;
        e.stopPropagation();
        e.preventDefault();
        return;
      }
      clickRecu = true;
    },
    { capture: true },
  );
}

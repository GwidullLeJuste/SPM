/**
 * Page « Connecter Claude (ou ChatGPT) à SPM Bons » : ouverte par l'assistant, la personne y tape
 * son e-mail et son mot de passe SPM. Aucun script, aucune ressource externe.
 * Variante A (sobre) ou B (avec la liste de ce que l'assistant pourra faire).
 */
const esc = (s: string) =>
  s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c] as string);

export type Variante = "A" | "B";

export function pageConnexion(o: {
  champs: Record<string, string>;
  email?: string;
  erreur?: string;
  variante?: Variante;
  assistant: "Claude" | "ChatGPT";
}): string {
  const ia = o.assistant;
  const caches = Object.entries(o.champs)
    .map(([k, v]) => `<input type="hidden" name="${esc(k)}" value="${esc(v)}">`)
    .join("");
  const liste =
    o.variante === "B"
      ? `<ul class="liste">
  <li><span>✓</span>Voir l'agenda et les bons</li>
  <li><span>✓</span>Programmer ou déplacer un rendez-vous</li>
  <li><span>✓</span>Créer une urgence</li>
  <li><span>✓</span>Rédiger un brouillon d'attestation ou de devis</li>
  <li class="non"><span>✕</span>Signer, valider ou envoyer au bailleur</li>
</ul>`
      : "";
  return `<!DOCTYPE html>
<html lang="fr"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex">
<title>Connecter ${ia} à SPM Bons</title>
<style>
:root{color-scheme:light dark;--fond:#F4F6FB;--carte:#fff;--texte:#111827;--doux:#5B6475;--bleu:#1F3A93;--bleu2:#172C70;--bord:#D7DCE7;--rouge:#B42318;--rougef:#FEF3F2;--surbleu:#fff}
@media (prefers-color-scheme:dark){:root{--fond:#0B0E14;--carte:#141924;--texte:#F1F4FA;--doux:#9AA3B5;--bleu:#6F8CEB;--bleu2:#5B7BE0;--bord:#273044;--rouge:#FDA29B;--rougef:#3A1512;--surbleu:#0B0E14}}
*{box-sizing:border-box}
body{margin:0;min-height:100vh;background:var(--fond);color:var(--texte);font:16px/1.45 -apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,sans-serif;display:flex;align-items:flex-start;justify-content:center;padding:32px 16px}
main{width:100%;max-width:400px}
.logo{display:flex;align-items:center;gap:10px;margin-bottom:20px}
.logo b{display:inline-flex;align-items:center;justify-content:center;width:40px;height:40px;border-radius:10px;background:var(--bleu);color:var(--surbleu);font-size:15px;letter-spacing:.5px}
.logo span{font-weight:600;font-size:18px}
h1{font-size:24px;line-height:1.2;margin:0 0 8px}
p.intro{color:var(--doux);margin:0 0 20px}
.carte{background:var(--carte);border:1px solid var(--bord);border-radius:16px;padding:20px}
label{display:block;font-weight:600;font-size:14px;margin:0 0 6px}
input[type=email],input[type=password]{width:100%;font-size:17px;padding:12px 14px;border-radius:10px;border:1px solid var(--bord);background:transparent;color:var(--texte);margin-bottom:16px}
input:focus{outline:2px solid var(--bleu);outline-offset:1px}
button{width:100%;font-size:17px;font-weight:600;padding:14px;border:0;border-radius:12px;background:var(--bleu);color:var(--surbleu);cursor:pointer}
button:active{background:var(--bleu2)}
.erreur{background:var(--rougef);color:var(--rouge);border-radius:10px;padding:10px 12px;margin-bottom:16px;font-size:15px}
.liste{list-style:none;padding:0;margin:0 0 20px}
.liste li{display:flex;gap:10px;padding:6px 0;font-size:15px}
.liste li span{color:var(--bleu);font-weight:700;width:16px}
.liste li.non{color:var(--doux)}.liste li.non span{color:var(--doux)}
.pied{color:var(--doux);font-size:13px;margin-top:16px}
</style></head>
<body><main>
<div class="logo"><b>SPM</b><span>SPM Bons</span></div>
<h1>Connecter ${ia}</h1>
<p class="intro">${ia} pourra utiliser l'appli avec <strong>votre compte</strong>, et seulement avec ses droits. Avant chaque changement, il vous demandera de valider.</p>
${liste}
<form class="carte" method="post" action="/oauth/authorize" autocomplete="on">
${o.erreur ? `<div class="erreur" role="alert">${esc(o.erreur)}</div>` : ""}
${caches}
<label for="email">E-mail</label>
<input id="email" name="email" type="email" autocomplete="username" required value="${esc(o.email ?? "")}">
<label for="mdp">Mot de passe SPM</label>
<input id="mdp" name="mot_de_passe" type="password" autocomplete="current-password" required>
<button type="submit">Autoriser ${ia}</button>
</form>
<p class="pied">Pour couper l'accès : retirez le connecteur dans ${ia}, ou changez votre mot de passe SPM.</p>
</main></body></html>`;
}

export function pageErreur(message: string): string {
  return `<!DOCTYPE html><html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>SPM Bons</title>
<style>body{font:16px/1.45 -apple-system,Segoe UI,Roboto,sans-serif;max-width:400px;margin:40px auto;padding:0 16px}</style></head>
<body><h1>Connexion impossible</h1><p>${esc(message)}</p></body></html>`;
}

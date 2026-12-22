// Construit les trois pages de lancement à envoyer (un seul fichier chacune, sans rien à télécharger) :
//   node docs/lancement/construire.js
// Contenu : ludwig.js, secretaire.js et fonctionnement.js (captures/ : démo, données inventées). Aucun secret, aucune adresse mail, aucune donnée réelle.
const fs = require('fs');
const path = require('path');

const css = `
:root{--fond:#fff;--encre:#16181d;--gris:#5a5f69;--trait:#d9dbe0;--doux:#f1f2f4;--plein:#16181d;--surplein:#fff;--alerte:#b3261e}
@media(prefers-color-scheme:dark){:root:not([data-theme=light]){--fond:#121419;--encre:#f1f2f4;--gris:#a9aeb8;--trait:#343841;--doux:#1e2128;--plein:#f1f2f4;--surplein:#121419;--alerte:#ff9d94}}
:root[data-theme=dark]{--fond:#121419;--encre:#f1f2f4;--gris:#a9aeb8;--trait:#343841;--doux:#1e2128;--plein:#f1f2f4;--surplein:#121419;--alerte:#ff9d94}
:root{color-scheme:light dark}:root[data-theme=light]{color-scheme:light}:root[data-theme=dark]{color-scheme:dark}
*{box-sizing:border-box;min-width:0}
html{scroll-padding-top:76px;-webkit-text-size-adjust:100%}
body{margin:0;background:var(--fond);color:var(--encre);font:17px/1.55 system-ui,-apple-system,"Segoe UI",Roboto,sans-serif}
.l{max-width:860px;margin:0 auto;padding:0 max(18px,4vw)}
header{position:relative;overflow:hidden;color:#fff;background:#1d4f78}
header svg{position:absolute;inset:0;width:100%;height:100%}
header .l{position:relative;padding-top:clamp(28px,6vw,56px);padding-bottom:clamp(150px,24vw,210px);color:#16181d}
h1{font-size:clamp(32px,7vw,50px);line-height:1.06;letter-spacing:-.025em;margin:0 0 12px;max-width:15ch;text-wrap:balance}
header p{margin:0;max-width:46ch;font-size:18px}
h2{font-size:clamp(24px,4.6vw,31px);line-height:1.15;letter-spacing:-.018em;margin:0 0 6px;text-wrap:balance}
h3{font-size:19px;line-height:1.3;margin:0}
p,ul,ol{margin:0 0 12px}ul,ol{padding-left:22px}li{margin:5px 0}
a{color:inherit}
.barre{position:sticky;top:0;z-index:2;background:var(--fond);border-bottom:1px solid var(--trait)}
.barre .l{display:flex;gap:14px;align-items:center;min-height:60px}
.jauge{flex:1;height:8px;border-radius:9px;background:var(--trait);overflow:hidden}.jauge i{display:block;height:100%;width:0;background:var(--plein);border-radius:9px}
.barre b{font-variant-numeric:tabular-nums;white-space:nowrap}
section{padding:clamp(30px,5vw,48px) 0 0}
section>.l>p{max-width:66ch}
.plan{list-style:none;padding:0;margin:14px 0 0}
.plan li{margin:0;border-top:1px solid var(--trait)}
.plan a{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:4px 16px;padding:13px 0;text-decoration:none;align-items:baseline;min-height:52px}
.plan a b{font-weight:600}.plan a span{color:var(--gris);font-size:15px;text-align:right}
article{border-top:1px solid var(--trait);padding:6px 0}
.tete{display:grid;grid-template-columns:30px minmax(0,1fr);gap:12px;align-items:start;padding:12px 0;cursor:pointer;min-height:52px}
.tete small{display:block;color:var(--gris);font-size:15px;font-weight:400;margin-top:2px}
input[type=checkbox]{appearance:none;-webkit-appearance:none;width:26px;height:26px;margin:0;border:2px solid var(--gris);border-radius:8px;background:var(--fond);cursor:pointer;flex:none}
input[type=checkbox]:checked{background:var(--plein) url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='%23888' stroke-width='3.4' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpath d='M5 12.5l4.6 4.6L19 7.5'/%3E%3C/svg%3E") center/20px no-repeat;border-color:var(--plein)}
:focus-visible{outline:3px solid #3b82c4;outline-offset:3px}
.corps{padding:0 0 10px 42px}
article:has(.tete input:checked) .corps{display:none}
article:has(.tete input:checked) h3{color:var(--gris);text-decoration:line-through;text-decoration-thickness:1px}
.liste{list-style:none;padding:0}.liste label{display:grid;grid-template-columns:30px minmax(0,1fr);gap:12px;padding:9px 0;cursor:pointer;min-height:44px}
.note{background:var(--doux);border-radius:16px;padding:14px 16px;margin:4px 0 14px}.note>:last-child{margin:0}
.stop{border:2px solid var(--alerte);border-radius:16px;padding:13px 16px;margin:4px 0 14px}.stop>:last-child{margin:0}.stop b:first-child{color:var(--alerte)}
code{font:.88em/1.5 ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;background:var(--doux);border-radius:6px;padding:2px 6px;overflow-wrap:anywhere}
.cmd{position:relative;background:#16202c;color:#eef1f5;border-radius:14px;margin:0 0 12px}
.cmd pre{margin:0;padding:14px 16px;font:14px/1.7 ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;white-space:pre-wrap;overflow-wrap:anywhere}
.cmd button{display:block;width:100%;min-height:44px;border:0;border-top:1px solid #3a4655;background:none;color:inherit;font:600 15px system-ui,sans-serif;cursor:pointer}
dl{margin:0 0 12px}dl div{display:grid;grid-template-columns:minmax(0,15em) minmax(0,1fr);gap:2px 16px;padding:10px 0;border-top:1px solid var(--trait)}dt{font-weight:600}dd{margin:0}
@media(max-width:600px){dl div{grid-template-columns:minmax(0,1fr)}.corps{padding-left:0}}
.champ{display:block;font-weight:600;margin:0 0 6px}.champ+input::placeholder{color:var(--gris)}.envoi{min-height:48px;margin:10px 0;padding:0 20px;border:0;border-radius:14px;background:var(--plein);color:var(--surplein);font:600 16px system-ui,sans-serif;cursor:pointer}.champ+input{width:100%;max-width:380px;min-height:52px;font:17px ui-monospace,Menlo,Consolas,monospace;padding:0 14px;border:2px solid var(--gris);border-radius:14px;background:var(--fond);color:inherit}
footer{margin-top:52px;padding:22px 0 44px;border-top:1px solid var(--trait);color:var(--gris);font-size:15px}
.duo{display:grid;grid-template-columns:minmax(0,270px) minmax(0,1fr);gap:clamp(20px,4vw,44px);align-items:center;padding:26px 0;border-top:1px solid var(--trait)}.duo h3,section h3{font-size:21px;margin:0 0 8px}.duo+h3,figure+h3,dl+h3,ul+h3,p+h3{margin-top:28px!important}.tete h3{font-size:19px;margin:0}
.duo img,.large img{display:block;width:100%;height:auto;border-radius:26px;border:1px solid var(--trait)}.large{margin:10px 0 0}.large img{border-radius:16px}figcaption{color:var(--gris);font-size:15px;padding-top:8px}
.trajet{list-style:none;padding:0;margin:18px 0 26px;display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:12px;counter-reset:t}.trajet li{margin:0;background:var(--doux);border-radius:20px;padding:16px;counter-increment:t}.trajet b{display:block;font-size:19px;line-height:1.25;margin-bottom:4px}.trajet b::before{content:counter(t) ". "}.trajet span{font-size:16px;display:block}
@media(max-width:600px){.plan a{grid-template-columns:minmax(0,1fr)}.plan a span{text-align:left}}
@media(max-width:700px){.trajet{grid-template-columns:minmax(0,1fr)}}
@media(max-width:560px){.duo{grid-template-columns:minmax(0,1fr)}.duo img{max-width:290px;margin:0 auto}}
.js{display:none}.avec-js .js{display:block}
.avec-js .barre.js{display:block}
@media print{.barre,.cmd button,.js{display:none!important}article:has(.tete input:checked) .corps{display:block}article{break-inside:avoid}body{font-size:11pt}.cmd{background:none;color:#000;border:1px solid #999}}
`;

const ciel = `<svg viewBox="0 0 1200 520" preserveAspectRatio="xMidYMax slice" aria-hidden="true"><defs><linearGradient id="c" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#f7cba2"/><stop offset=".5" stop-color="#f4ae8e"/><stop offset=".78" stop-color="#d193a6"/><stop offset="1" stop-color="#86a3c8"/></linearGradient><linearGradient id="m" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#2f6fa0"/><stop offset="1" stop-color="#1b4a70"/></linearGradient></defs><path fill="url(#c)" d="M0 0h1200v450H0z"/><circle cx="600" cy="392" r="54" fill="#ffe0ae"/><path fill="#344154" d="M0 436l170-38 130 30 190-62 180 50 170-34 160 40 200-28v70H0z"/><path fill="url(#m)" d="M0 456h1200v64H0z"/><path stroke="#ffe0ae" stroke-width="4" stroke-linecap="round" opacity=".55" d="M556 468h88M572 482h56M584 496h32"/></svg>`;

const js = `{
const R=document.documentElement;R.classList.add('avec-js');
const cle=document.body.dataset.cle,cases=[...document.querySelectorAll('input[type=checkbox]')],etapes=cases.filter(c=>c.closest('.tete'));
let m={};try{m=JSON.parse(localStorage.getItem(cle))||{}}catch{}
const garde=()=>{try{localStorage.setItem(cle,JSON.stringify(m))}catch{}};
const compte=()=>{if(!etapes.length)return;const n=etapes.filter(c=>c.checked).length;document.getElementById('n').textContent=n+' / '+etapes.length+' étapes';document.getElementById('j').style.width=100*n/etapes.length+'%'};
for(const c of cases){if(m[c.id])c.checked=true;c.addEventListener('change',()=>{m[c.id]=c.checked;garde();compte()})}
compte();addEventListener('coches',()=>{try{m={...m,...JSON.parse(localStorage.getItem(cle))}}catch{}compte()});
const p=document.getElementById('projet');
if(p){const met=()=>{const v=p.value.trim().toLowerCase(),ok=/^[a-z][a-z0-9-]{3,40}$/.test(v);for(const s of document.querySelectorAll('.id'))s.textContent=ok?v:'<identifiant>'};
p.value=typeof m.projet==='string'?m.projet:'';met();p.addEventListener('input',()=>{m.projet=p.value;garde();met()})}
for(const b of document.querySelectorAll('.cmd button'))b.addEventListener('click',async()=>{const pre=b.previousElementSibling;try{await navigator.clipboard.writeText(pre.textContent);b.textContent='Copié'}catch{getSelection().selectAllChildren(pre);b.textContent='Sélectionné : copier avec Ctrl + C (Cmd + C sur Mac)'}setTimeout(()=>b.textContent='Copier',2500)});
}`;

// Artefact partagé seulement : coches et identifiant du projet gardés en commun (base « db »), lus par Ludwig et par Claude.
// Fichier HTML ouvert seul, ou lecteur sans droit d'écriture : tout reste sur l'appareil, et la page le dit.
const jsPartage = `{
const etat=document.getElementById('etat'),dit=(t)=>{etat.textContent=t},cases=[...document.querySelectorAll('input[type=checkbox]')],cle=document.body.dataset.cle;
const idp=document.getElementById('idp'),bouton=document.getElementById('idp-ok'),idpEtat=document.getElementById('idp-etat');
const LOCAL='Vos coches restent sur cet appareil : Ludwig n’est pas prévenu. Pour qu’il le soit, ouvrez le lien avec l’adresse qu’il a invitée, connectée à Claude.';
const OK='Vos coches sont transmises à Ludwig.';
let db=null,moi=null,serveur=null,file=Promise.resolve();
const propre=()=>{const v=idp.value.trim().toLowerCase();return /^[a-z][a-z0-9-]{4,28}[a-z0-9]$/.test(v)?v:''};
const envoie=(chemin,donnees)=>{file=file.then(()=>db.doc(chemin).set({...donnees,le:new Date().toISOString(),par:moi})).then(()=>{dit(OK);return true},()=>{dit('La dernière coche n’est pas partie. Vérifiez internet, puis décochez et recochez la case.');return false});return file};
const coche=c=>envoie('coches/'+c.id,{fait:c.checked});
for(const c of cases)c.addEventListener('change',()=>{if(!db||!serveur)return;coche(c);for(const x of cases)if(x!==c&&x.checked&&!serveur.has(x.id))coche(x)});
bouton.addEventListener('click',async()=>{const v=propre();if(!v){idpEtat.textContent='Cet identifiant n’a pas la bonne forme : lettres minuscules, chiffres et tirets.';return}
if(!db){idpEtat.textContent='Pas transmis. Donnez-le à Ludwig.';return}bouton.disabled=true;idpEtat.textContent=await envoie('infos/projet',{identifiant:v})?'Transmis à Ludwig.':'Pas transmis. Réessayez.';bouton.disabled=false});
(async()=>{dit(LOCAL);if(!window.claude?.use)return;dit('Connexion en cours…');const lent=setTimeout(()=>dit(LOCAL),10000);
const [base,user]=await Promise.all([claude.use('db'),claude.use('user')]);
if(!base||!user||!(await user.canEdit())){clearTimeout(lent);dit(LOCAL);return}
moi=await user.id();
base.collection('coches').onSnapshot(s=>{const recu=new Map(s.docs.map(d=>[d.id,d.data()]));
let m={};try{m=JSON.parse(localStorage.getItem(cle))||{}}catch{}
for(const c of cases){const d=recu.get(c.id);if(d){c.checked=d.fait===true;m[c.id]=c.checked}}
try{localStorage.setItem(cle,JSON.stringify(m))}catch{}dispatchEvent(new Event('coches'));
if(!s.metadata.fromCache){clearTimeout(lent);if(!serveur)dit(OK);serveur=recu;db=base}},()=>{clearTimeout(lent);db=null;dit(LOCAL)});
base.doc('infos/projet').onSnapshot(s=>{const v=s.exists&&s.data().identifiant;if(typeof v==='string'&&document.activeElement!==idp)idp.value=v},()=>{});
})().catch(()=>dit(LOCAL));
}`;

const ID = '<span class="id">&lt;identifiant&gt;</span>';
const cmd = (t) => `<div class="cmd"><pre>${t.trim().replace(/ID/g, ID)}</pre><button type="button" class="js">Copier</button></div>`;
const liste = (pre, items) => `<ul class="liste">${items.map((t, i) => `<li><label><input type="checkbox" id="${pre}-${i + 1}"><span>${t}</span></label></li>`).join('')}</ul>`;
const dl = (rows) => `<dl>${rows.map(([a, b]) => `<div><dt>${a}</dt><dd>${b}</dd></div>`).join('')}</dl>`;

const img = (nom, alt) => {
  const b = fs.readFileSync(path.join(__dirname, 'captures', `${nom}.jpg`));
  return `<img src="data:image/jpeg;base64,${b.toString('base64')}" alt="${alt}">`;
};

// Espaces insécables du français (« », : ? ! ; % €), hors balises et hors commandes
const insecable = (h) => h.split(/(<pre>[\s\S]*?<\/pre>|<[^>]*>)/).map((m, i) => (i % 2 ? m : m.replace(/« /g, '«\u00a0').replace(/ ([»:?!;%€])/g, '\u00a0$1').replace(/(\d) (h|min|To)\b/g, '$1\u00a0$2'))).join('');

function page(d) {
  const parties = d.parties.map((p) => `<section id="${p.id}"><div class="l"><h2>${p.titre}</h2>${p.intro ? `<p>${p.intro}</p>` : ''}${p.avant || ''}${(p.etapes || []).map((e) => `
<article><label class="tete"><input type="checkbox" id="${e.id}"><h3>${e.titre}${e.qui ? `<small>${e.qui}</small>` : ''}</h3></label><div class="corps">${e.corps}</div></article>`).join('')}${p.apres || ''}</div></section>`).join('\n');
  return `<!DOCTYPE html>
<html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>${d.titre}</title><meta name="claude:search" content="${d.resume}">
<style>${css}</style></head><body data-cle="${d.cle}">
${insecable(`<header>${ciel}<div class="l"><h1>${d.h1}</h1><p>${d.chapeau}</p></div></header>
${d.parties.some((p) => p.etapes) ? `<div class="barre js"><div class="l"><div class="jauge"><i id="j"></i></div><b id="n"></b></div></div>
` : ''}<main><section><div class="l"><h2>${d.planTitre}</h2>${d.planIntro}<ol class="plan">${d.parties.map((p) => `<li><a href="#${p.id}"><b>${p.titre}</b><span>${p.duree}</span></a></li>`).join('')}</ol></div></section>
${parties}</main>
<footer><div class="l">${d.pied}</div></footer>`)}
<script>${js}</script>${d.partage ? `<script>${jsPartage}</script>` : ''}</body></html>
`;
}

const pages = { ludwig: 'lancement-spm-ludwig', secretaire: 'lancement-spm-secretaire', fonctionnement: 'comment-fonctionne-l-appli-spm' };
for (const [nom, fichier] of Object.entries(pages)) {
  const d = require(`./${nom}.js`)({ cmd, liste, dl, img });
  const ids = d.parties.flatMap((p) => [p.id, ...(p.etapes || []).map((e) => e.id)]);
  if (new Set(ids).size !== ids.length) throw new Error(`Identifiant en double dans ${nom}.js`);
  const sortie = path.join(__dirname, `${fichier}.html`);
  fs.writeFileSync(sortie, page(d));
  console.log(sortie);
}

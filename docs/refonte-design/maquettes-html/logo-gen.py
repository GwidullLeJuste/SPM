# Logos SPM : SVG 1024 + planches de comparaison 390x844
KEY='<path fill-rule="evenodd" d="M{cx} {t} a{r} {r} 0 1 1 0 {d} a{r} {r} 0 1 1 0 -{d} Z M{cx} {ti} a{ri} {ri} 0 1 0 0 {di} a{ri} {ri} 0 1 0 0 -{di} Z"/>'
def key(x,y,s):
    # clé dessinée dans une boîte 690x270 à (x,y), échelle s
    g=f'<g transform="translate({x} {y}) scale({s})">'
    g+=KEY.format(cx=135,t=0,r=135,d=270,ti=82,ri=53,di=106)
    g+='<rect x="250" y="100" width="440" height="72" rx="22"/><rect x="540" y="150" width="60" height="110" rx="16"/><rect x="630" y="120" width="60" height="110" rx="16"/></g>'
    return g
LET=open('/home/user/SPM/app/assets/expo.icon/Assets/lettres.svg').read()
import re
LPATH=re.search(r'<path[^>]* d="([^"]+)"',LET).group(1)
BG={
'soleil':'<defs><linearGradient id="bg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#F3B58C"/><stop offset=".38" stop-color="#C9807A"/><stop offset=".72" stop-color="#6E5A7E"/><stop offset="1" stop-color="#2B3F5C"/></linearGradient><radialGradient id="sun" cx=".5" cy=".3" r=".4"><stop offset="0" stop-color="#FFE3B0" stop-opacity=".6"/><stop offset="1" stop-color="#FFE3B0" stop-opacity="0"/></radialGradient></defs><rect width="1024" height="1024" fill="url(#bg)"/><rect width="1024" height="1024" fill="url(#sun)"/>',
'noir':'<defs><linearGradient id="bg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#2A2A2E"/><stop offset="1" stop-color="#050506"/></linearGradient></defs><rect width="1024" height="1024" fill="url(#bg)"/>',
'blanc':'<defs><linearGradient id="bg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#FFFFFF"/><stop offset="1" stop-color="#E4E4E8"/></linearGradient></defs><rect width="1024" height="1024" fill="url(#bg)"/>',
}
SH='<filter id="sh" x="-10%" y="-10%" width="120%" height="130%"><feDropShadow dx="0" dy="10" stdDeviation="14" flood-color="#000" flood-opacity=".22"/></filter>'
def svg(bg,ink,lettres=True,cadre=True):
    fg=(key(167,175,1)+f'<path d="{LPATH}"/>') if lettres else key(132,377,1.1)
    body=f'<g fill="{ink}" filter="url(#sh)">{fg}</g>'
    clip='<clipPath id="c"><rect width="1024" height="1024" rx="230"/></clipPath>' if cadre else ''
    return f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1024 1024" width="1024" height="1024"><defs>{SH}{clip}</defs><g {"clip-path=\"url(#c)\"" if cadre else ""}>{BG[bg]}{body}</g></svg>'
V=[('A','soleil','#FFFFFF',True,'Coucher de soleil, clé et SPM en blanc (recommandé)'),
   ('B','soleil','#FFFFFF',False,'Coucher de soleil, clé seule'),
   ('C','noir','#FFFFFF',True,'Noir, clé et SPM en blanc'),
   ('D','blanc','#000000',True,'Blanc, clé et SPM en noir')]
import json
for n,bg,ink,l,t in V:
    open(f'{n}.svg','w').write(svg(bg,ink,l))
    other=lambda c:f'<div class="app"><div class="ic" style="background:{c}"></div><span>&nbsp;</span></div>'
    row=lambda: other('rgba(255,255,255,.35)')+f'<div class="app"><img class="ic" src="{n}.svg"><span>SPM</span></div>'+other('rgba(255,255,255,.35)')+other('rgba(255,255,255,.35)')
    open(f'planche-{n}.html','w').write(f'''<!DOCTYPE html><html><head><meta charset="utf-8"><style>
*{{margin:0;box-sizing:border-box}}body{{width:390px;height:844px;font-family:Inter;background:#F2F2F4;overflow:hidden}}
h2{{font:700 22px 'Inter Display';padding:22px 20px 4px;letter-spacing:-.02em}}p{{font:400 15px/1.35 Inter;color:#666;padding:0 20px}}
.big{{display:block;width:200px;height:200px;margin:22px auto 22px;filter:drop-shadow(0 18px 30px rgba(0,0,0,.25))}}
.home{{height:150px;margin:0 16px 12px;border-radius:24px;background:url(fond-jour.png) center 60%/cover;display:flex;justify-content:space-around;align-items:center;padding:0 10px}}
.home.n{{background-image:url(fond-nuit.png)}}
.app{{display:flex;flex-direction:column;align-items:center;gap:6px}}.ic{{width:62px;height:62px;border-radius:15px}}
.app span{{font:500 12px Inter;color:#fff;text-shadow:0 1px 3px #0008}}
.lab{{font:600 13px Inter;color:#666;margin:0 22px 6px}}</style></head><body>
<h2>Variante {n}</h2><p>{t}</p><img class="big" src="{n}.svg">
<div class="lab">Écran d'accueil, jour</div><div class="home">{row()}</div>
<div class="lab">Écran d'accueil, soir</div><div class="home n">{row()}</div></body></html>''')
json.dump([n for n,*_ in V],open('v.json','w'))
# Fichiers de l'appli (variante A)
open('icone.svg','w').write(svg('soleil','#FFFFFF',True,cadre=False))
open('icone-ronde.svg','w').write(svg('soleil','#FFFFFF',True,cadre=True))
fondseul=f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1024 1024"><defs></defs>{BG["soleil"]}</svg>'
open('fond.svg','w').write(fondseul)
avant=lambda s:f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1024 1024"><g fill="#FFFFFF" transform="translate(512 512) scale({s}) translate(-512 -512)">{key(167,175,1)}<path d="{LPATH}"/></g></svg>'
open('avant.svg','w').write(avant(.62))
# couches Icon Composer (blanches, même dessin que l'icône)
open('cle.svg','w').write(f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1024 1024" width="1024" height="1024"><g fill="#FFFFFF">{key(167,175,1)}</g></svg>')
open('lettres.svg','w').write(f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1024 1024" width="1024" height="1024"><path fill="#FFFFFF" d="{LPATH}"/></svg>')

import os
OUT='/home/user/SPM/docs/refonte-design/maquettes-html'
CSS='''*{box-sizing:border-box;margin:0}body{width:1440px;height:900px;overflow:hidden;font-family:Inter;-webkit-font-smoothing:antialiased;letter-spacing:-.01em;background:#3a3f4a}
.win{position:absolute;inset:0;overflow:hidden;background:url(BG) center/cover}
.L{background:var(--gl);backdrop-filter:blur(var(--bl)) saturate(160%) brightness(var(--br));-webkit-backdrop-filter:blur(var(--bl)) saturate(160%) brightness(var(--br));box-shadow:var(--lsh);position:relative;overflow:hidden}
.L:after{content:"";position:absolute;inset:0;border-radius:inherit;pointer-events:none;background:var(--sheen);z-index:0}.L>*{position:relative;z-index:1}
.light{--gl:rgba(255,255,255,.55);--bl:30px;--br:1.05;--ink:#000;--inv:#fff;--sec:rgba(60,60,67,.66);--sep:rgba(60,60,67,.16);--on:rgba(0,0,0,.07);--red:#D7261E;
 --lsh:inset 0 1px 0 rgba(255,255,255,.95),inset 0 -1px 0 rgba(255,255,255,.4),0 0 0 .5px rgba(0,0,0,.06),0 18px 36px -18px rgba(0,0,0,.25);
 --sheen:linear-gradient(140deg,rgba(255,255,255,.7),rgba(255,255,255,0) 35%,rgba(255,255,255,0) 70%,rgba(255,255,255,.35));color:#000}
.dark{--gl:rgba(22,22,26,.62);--bl:34px;--br:.8;--ink:#fff;--inv:#000;--sec:rgba(235,235,245,.6);--sep:rgba(255,255,255,.14);--on:rgba(255,255,255,.16);--red:#FF5A4F;
 --lsh:inset 0 1px 0 rgba(255,255,255,.38),inset 0 -1px 0 rgba(255,255,255,.08),0 20px 40px -18px rgba(0,0,0,.7);
 --sheen:linear-gradient(140deg,rgba(255,255,255,.22),rgba(255,255,255,0) 32%,rgba(255,255,255,0) 70%,rgba(255,255,255,.07));color:#fff}
.tl{position:absolute;top:18px;left:20px;display:flex;gap:8px;z-index:5}.tl i{width:12px;height:12px;border-radius:50%;background:#FF5F57}.tl i:nth-child(2){background:#FEBC2E}.tl i:nth-child(3){background:#28C840}
.wt{position:absolute;top:0;left:0;right:0;height:34px;display:flex;justify-content:flex-end;z-index:5}.wt i{width:46px;display:grid;place-items:center;color:#fff;font:400 14px Inter;text-shadow:0 1px 2px #0006}
.side{position:absolute;top:12px;left:12px;bottom:12px;width:240px;border-radius:26px;padding:58px 12px 12px}
.side a{display:flex;align-items:center;gap:12px;height:46px;padding:0 14px;border-radius:15px;font:500 16px Inter;color:var(--ink)}.side a.on{background:var(--on);font-weight:600}
.side svg{width:21px;height:21px;flex:none}.side .n{margin-left:auto;font:500 14px Inter;color:var(--sec)}
.side .me{position:absolute;left:12px;right:12px;bottom:12px;display:flex;gap:10px;align-items:center;padding:10px;border-radius:16px}
.av{width:36px;height:36px;border-radius:50%;display:grid;place-items:center;font:700 12px 'Inter Display';background:var(--ink);color:var(--inv);flex:none}
.av.o{background:transparent;color:var(--ink);box-shadow:inset 0 0 0 1.5px var(--ink)}
.side .me b{font:600 15px Inter;display:block}.side .me div span{font:400 13px Inter;color:var(--sec)}
.main{position:absolute;top:12px;left:268px;right:12px;bottom:12px}
.ttl{display:flex;align-items:center;justify-content:space-between;height:64px;padding:0 8px}
h1{font:700 34px 'Inter Display';letter-spacing:-.025em;color:#fff;text-shadow:0 1px 12px rgba(0,0,0,.25)}
.plus{height:44px;border-radius:22px;background:var(--ink);color:var(--inv);font:600 16px Inter;display:flex;align-items:center;gap:8px;padding:0 18px 0 14px}.plus svg{width:18px;height:18px}
.search{height:44px;border-radius:22px;display:flex;align-items:center;gap:10px;padding:0 16px;font:400 16px Inter;color:var(--sec);width:360px}.search svg{width:18px;height:18px}
.seg{display:flex;padding:3px;border-radius:22px;height:44px}.seg span{display:grid;place-items:center;padding:0 18px;border-radius:19px;font:500 15px Inter}.seg .on{background:var(--inv);color:var(--ink);font-weight:600;box-shadow:0 2px 6px rgba(0,0,0,.12)}
.dark .seg .on{background:rgba(255,255,255,.2);color:#fff}
.logo{width:40px;height:40px;border-radius:11px;background:#fff;display:grid;place-items:center;flex:none;box-shadow:0 0 0 .5px rgba(0,0,0,.1)}.logo img{width:31px}
.list{border-radius:26px}
.r{display:flex;align-items:center;gap:14px;padding:12px 16px;position:relative}.r+.r:before{content:"";position:absolute;top:0;left:70px;right:0;height:.5px;background:var(--sep)}
.r.sel{background:var(--on)}
.r b{font:600 16px Inter;display:block}.r span{font:400 14px Inter;color:var(--sec)}.r .t{margin-left:auto;font:500 15px Inter;color:var(--sec);white-space:nowrap;flex:none}
.late{color:var(--red)!important;font-weight:600!important}
.card{border-radius:26px;padding:20px}
.k{font:500 13px Inter;color:var(--sec);margin-bottom:3px}.v{font:500 16px/1.4 Inter}
.btn{height:48px;border-radius:24px;display:flex;align-items:center;justify-content:center;gap:8px;font:600 16px Inter;flex:1}.btn svg{width:18px;height:18px}
.b1{background:var(--ink);color:var(--inv)}.b2{background:var(--on);color:var(--ink);box-shadow:inset 0 1px 0 rgba(255,255,255,.5)}
.sh{font:600 20px 'Inter Display';letter-spacing:-.02em;color:#fff;text-shadow:0 1px 10px rgba(0,0,0,.25);margin:20px 8px 10px}
.pill{display:inline-flex;align-items:center;height:28px;padding:0 12px;border-radius:14px;font:600 13px Inter;background:var(--on)}
'''
I={
'jour':'<svg viewBox="0 0 24 24" fill="currentColor"><path d="M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20m1 10.4 3 1.8-.8 1.3-3.7-2.2V7h1.5z"/></svg>',
'bons':'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><rect x="5" y="3" width="14" height="18" rx="3"/><path d="M9 8h6M9 12h6M9 16h4"/></svg>',
'agenda':'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><rect x="3" y="5" width="18" height="16" rx="3"/><path d="M3 10h18M8 3v4M16 3v4"/></svg>',
'docs':'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M8 3h7l4 4v11H8z"/><path d="M5 7v14h11"/></svg>',
'reg':'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9l2.1 2.1M17 17l2.1 2.1M4.9 19.1 7 17M17 7l2.1-2.1"/></svg>',
'plus':'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6"><path d="M12 5v14M5 12h14"/></svg>',
'loupe':'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="11" cy="11" r="7"/><path d="m20 20-4-4"/></svg>',
'go':'<svg viewBox="0 0 24 24" fill="currentColor"><path d="M21 3 3 10.5l7 2.5 2.5 7z"/></svg>',
'tel':'<svg viewBox="0 0 24 24" fill="currentColor"><path d="M6.6 10.8a15 15 0 0 0 6.6 6.6l2.2-2.2c.3-.3.7-.4 1-.2 1.1.4 2.3.6 3.6.6.6 0 1 .4 1 1V20c0 .6-.4 1-1 1A17 17 0 0 1 3 4c0-.6.4-1 1-1h3.5c.6 0 1 .4 1 1 0 1.3.2 2.5.6 3.6.1.3 0 .7-.2 1z"/></svg>',
'sms':'<svg viewBox="0 0 24 24" fill="currentColor"><path d="M12 3C6.5 3 2 6.8 2 11.5c0 2.4 1.2 4.6 3.1 6.1L4 21l4.2-2c1.2.4 2.5.6 3.8.6 5.5 0 10-3.8 10-8.5S17.5 3 12 3"/></svg>',
}
def side(on,mode,bureau=True):
    items=[('jour','Suivi' if bureau else 'Ma journée',''),('bons','Bons','24'),('agenda','Agenda',''),('docs','Documents','7')]
    h=''.join(f'<a class="{"on" if k==on else ""}">{I[k]}{t}<span class="n">{n}</span></a>' for k,t,n in items)
    h+=f'<div style="height:.5px;background:var(--sep);margin:12px 14px"></div><a>{I["reg"]}Réglages</a>'
    return f'<nav class="side L">{h}<div class="me L"><span class="av">SAM</span><div><b>Samantha</b><span>Secrétaire</span></div></div></nav>'
def page(name,mode,bg,body,chrome='mac'):
    ch='<div class="tl"><i></i><i></i><i></i></div>' if chrome=='mac' else '<div class="wt"><i>&#8211;</i><i>&#9633;</i><i>&#10005;</i></div>'
    open(f'{OUT}/{name}.html','w').write(f'<!DOCTYPE html><html lang="fr"><head><meta charset="utf-8"><style>{CSS.replace("BG",bg)}</style></head><body class="{mode}"><div class="win">{ch}{body}</div></body></html>')

BONS=[('erilia','Mme Benali','BT 2026-11812 · Volet roulant, Cannes','Faite',''),
('cdc-habitat','M. Ortega','BT 2026-11843 · Serrure palière, Nice','Lun. 10:45',''),
('batigere','M. Fabre','BT 87 455 · Crémone, Antibes','Lun. 14:00',''),
('erilia','Mme Rossi','BT 2026-11790 · Porte de garage, Grasse','En retard','late'),
('cdc-habitat','M. Haddad','BT 2026-11701 · Fenêtre PVC, Nice','Devis envoyé',''),
('erilia','Mme Lopez','BT 2026-11688 · Boîte aux lettres, Vallauris','À planifier',''),
('batigere','Résidence Le Parc','BT 87 431 · Porte de hall, Antibes','Mar. 9:00',''),
('erilia','M. Garnier','BT 2026-11652 · Robinet, Cannes','À planifier','')]
def rows(sel=1,n=8): return ''.join(f'<div class="r {"sel" if i==sel else ""}"><div class="logo"><img src="{l}.png"></div><div style="min-width:0"><b>{a}</b><span>{b}</span></div><div class="t {c2}">{c}</div></div>' for i,(l,a,b,c,c2) in enumerate(BONS[:n]))
def fiche():
    kv=lambda k,v:f'<div style="margin-bottom:14px"><div class="k">{k}</div><div class="v">{v}</div></div>'
    return f'''<div style="display:flex;flex-direction:column;gap:12px">
<div class="card L"><div style="display:flex;gap:14px;align-items:center"><div class="logo" style="width:52px;height:52px;border-radius:14px"><img src="cdc-habitat.png" style="width:40px"></div><div><div class="k">CDC Habitat · BT 2026-11843</div><div style="font:700 26px 'Inter Display';letter-spacing:-.02em">M. Ortega</div></div><span class="pill" style="margin-left:auto">Planifié</span></div>
<div style="font:700 40px 'Inter Display';letter-spacing:-.03em;margin:18px 0 2px">Lundi 10:45<small style="font:500 16px Inter;color:var(--sec);margin-left:10px;letter-spacing:0">Ludwig · 1 h</small></div>
<div class="v" style="color:var(--sec)">12 avenue de la Californie, Apt 34, 06200 Nice</div>
<div style="display:flex;gap:10px;margin-top:18px"><div class="btn b1">{I["go"]}Y aller</div><div class="btn b2">{I["tel"]}Appeler</div><div class="btn b2">{I["sms"]}SMS</div></div></div>
<div style="display:grid;grid-template-columns:1fr 1fr;gap:12px"><div class="card L">{kv("Objet","Serrure palière bloquée, le locataire ne peut plus fermer à clé.")}{kv("Locataire","M. Ortega · 06 12 34 56 78")}{kv("Accès","Code 4512B, 3e étage, porte gauche")}</div>
<div class="card L">{kv("Documents","Attestation : brouillon<br>Devis : aucun")}{kv("Matériel","Cylindre Fichet 30×40 · à récupérer")}{kv("Gestionnaire","Mme Dumas · agence Nice Est")}</div></div></div>'''

# 20 : Bons, colonne latérale, liste + fiche (recommandé), Mac, jour
page('20-ordinateur-bons-jour','light','fond-jour.png',side('bons','light')+f'''<div class="main">
<div class="ttl"><h1>Bons</h1><div style="display:flex;gap:10px"><div class="search L">{I["loupe"]}N° de bon, locataire, rue…</div><div class="seg L"><span class="on">Ouverts</span><span>À planifier</span><span>Faits</span></div><div class="plus">{I["plus"]}Nouveau bon</div></div></div>
<div style="display:grid;grid-template-columns:470px 1fr;gap:12px;margin-top:8px"><div class="list L">{rows()}</div>{fiche()}</div></div>''')

# 21 : Agenda, colonnes par technicien, soir
COLS=[('LPA','Ludwig',''),('ROM','Romain','o'),('PHI','Phillipe','o')]
EV={0:[(8.5,1,'erilia','Mme Benali','Volet roulant, Cannes',1),(10.75,1,'cdc-habitat','M. Ortega','Serrure palière, Nice',0),(14,1.5,'batigere','M. Fabre','Crémone, Antibes',0)],
1:[(8,1,'erilia','Mme Lopez','Boîte aux lettres, Vallauris',1),(11,1.5,'batigere','Résidence Le Parc','Porte de hall, Antibes',0),(15.5,1,'erilia','M. Garnier','Robinet, Cannes',0)],
2:[(11,1.5,'batigere','Résidence Le Parc','Porte de hall, Antibes',0),(15,1,'erilia','Mme Rossi','Porte de garage, Grasse',0)]}
H0,PX=8,62
grid=''.join(f'<div style="position:absolute;left:0;right:0;top:{(h-H0)*PX}px;border-top:.5px solid var(--sep)"><span style="position:absolute;left:14px;top:-9px;font:500 12px Inter;color:var(--sec)">{h:02d}h</span></div>' for h in range(8,19))
colw=(1136-60-24)/3
evs=''
for c,lst in EV.items():
    for s,d,l,n,o,done in lst:
        evs+=f'<div class="L" style="position:absolute;left:{60+c*(colw+12)}px;width:{colw}px;top:{(s-H0)*PX+2}px;height:{d*PX-4}px;border-radius:14px;padding:10px 12px;{"opacity:.55" if done else ""}"><div style="display:flex;gap:10px;align-items:center"><div class="logo" style="width:28px;height:28px;border-radius:8px"><img src="{l}.png" style="width:22px"></div><b style="font:600 15px Inter;{"text-decoration:line-through" if done else ""}">{n}</b><span style="margin-left:auto;font:500 13px Inter;color:var(--sec)">{int(s)}:{int((s%1)*60):02d}</span></div><div style="font:400 14px Inter;color:var(--sec);margin-top:4px">{o}</div></div>'
heads=''.join(f'<div style="width:{colw}px;display:flex;align-items:center;gap:10px;font:600 16px Inter"><span class="av {o}">{a}</span>{n}<span style="margin-left:auto;font:500 14px Inter;color:var(--sec)">{len(EV[i])} rdv</span></div>' for i,(a,n,o) in enumerate(COLS))
days=''.join(f'<span style="{"background:var(--inv);color:var(--ink)" if i==0 else ""};padding:0 14px;height:38px;display:grid;place-items:center;border-radius:19px;font:600 15px Inter">{d}</span>' for i,d in enumerate(['Lun. 21','Mar. 22','Mer. 23','Jeu. 24','Ven. 25']))
page('21-ordinateur-agenda-soir','dark','fond-nuit.png',side('agenda','dark')+f'''<div class="main">
<div class="ttl"><h1>Agenda</h1><div style="display:flex;gap:10px"><div class="seg L" style="padding:3px">{days}</div><div class="plus">{I["plus"]}Rendez-vous</div></div></div>
<div class="L" style="border-radius:26px;margin-top:8px;height:796px;padding:16px 12px 0">
<div style="display:flex;gap:12px;margin-left:60px;margin-bottom:18px">{heads}</div>
<div style="position:relative;height:700px">{grid}{evs}<div style="position:absolute;left:52px;right:0;top:{(10.3-H0)*PX}px;height:2px;background:var(--red)"><i style="position:absolute;left:-4px;top:-3px;width:8px;height:8px;border-radius:50%;background:var(--red)"></i></div></div></div></div>''')

# 22 : variante, barre d'onglets en haut (pas de colonne latérale), Windows, jour
tabs=''.join(f'<span style="display:flex;align-items:center;gap:8px;padding:0 18px;height:44px;border-radius:22px;font:{"600" if k=="bons" else "500"} 15px Inter;{"background:var(--on)" if k=="bons" else ""}">{I[k].replace("<svg","<svg width=20 height=20")}{t}</span>' for k,t in [('jour','Suivi'),('bons','Bons'),('agenda','Agenda'),('docs','Documents')])
page('22-ordinateur-variante-onglets-haut','light','fond-jour.png',f'''<div style="position:absolute;top:44px;left:0;right:0;display:flex;justify-content:center"><div class="L" style="display:flex;padding:4px;border-radius:26px">{tabs}</div></div>
<div style="position:absolute;top:110px;left:120px;right:120px">
<div class="ttl"><h1>Bons</h1><div style="display:flex;gap:10px"><div class="search L">{I["loupe"]}N° de bon, locataire, rue…</div><div class="plus">{I["plus"]}Nouveau bon</div></div></div>
<div class="list L" style="margin-top:8px">{rows(sel=-1,n=8)}</div></div>''','win')

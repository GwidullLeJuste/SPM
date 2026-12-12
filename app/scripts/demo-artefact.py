#!/usr/bin/env python3
"""
Prépare l'export web de démo (EXPO_PUBLIC_DEMO=1 expo export -p web) pour être servi
dans un sous-dossier (artefact Claude) :
  - chargeur dans index.html qui calcule la base (window.__B) et remet l'URL sur « / » ;
  - chemins absolus « /_expo/ » et « /assets/ » réécrits relativement à window.__B ;
  - noms de fichiers commençant par « _ » (réservés) et « [id] » renommés.

Usage : python3 scripts/demo-artefact.py <dossier export> <dossier destination (nouveau)>
"""
import os
import re
import shutil
import sys

src, dst = sys.argv[1], sys.argv[2]
if os.path.exists(dst):
    sys.exit(f"{dst} existe déjà : choisissez un nouveau dossier")

SKIP = re.compile(r"@\dx\.|^metadata\.json$")


def new_name(name: str) -> str:
    if name == "_expo":
        return "x"
    if name.startswith("_"):
        name = "r" + name.lstrip("_")
    return name.replace("[", "").replace("]", "")


renames: dict[str, str] = {}
for root, dirs, files in os.walk(src):
    rel = os.path.relpath(root, src)
    out_root = os.path.join(dst, *[new_name(p) for p in rel.split(os.sep) if p != "."])
    os.makedirs(out_root, exist_ok=True)
    for f in files:
        if SKIP.search(f):
            continue
        nf = new_name(f)
        if nf != f:
            renames[f] = nf
        shutil.copyfile(os.path.join(root, f), os.path.join(out_root, nf))


def patch_text(text: str) -> str:
    for old, new in renames.items():
        text = text.replace(old, new)
    return text


js_dir = os.path.join(dst, "x", "static", "js", "web")
for f in os.listdir(js_dir):
    p = os.path.join(js_dir, f)
    t = open(p, encoding="utf-8").read()
    t = t.replace('"/_expo/', 'window.__B+"x/').replace('"/assets/', 'window.__B+"assets/')
    open(p, "w", encoding="utf-8").write(patch_text(t))

index = os.path.join(dst, "index.html")
html = open(index, encoding="utf-8").read()
css = list(dict.fromkeys(re.findall(r'href="/_expo/(static/css/[^"]+)"', html)))
scripts = re.findall(r'<script src="(/_expo/[^"]+)"[^>]*></script>', html)
html = re.sub(r'<link[^>]+href="/_expo/[^"]+"[^>]*>\s*', "", html)
html = re.sub(r'<script src="/_expo/[^"]+"[^>]*></script>\s*', "", html)
scripts = [patch_text(s.replace("/_expo/", "/x/")) for s in scripts]
loader = (
    "<meta name=\"claude:search\" content=\"Démo de l'application SPM Bons : bons de travaux, calendrier, "
    "attestations et devis, annuaire et notes de frais pour une entreprise de maintenance. Connexion sans mot "
    "de passe avec des données d'exemple inventées. Application mobile et ordinateur en style verre.\">\n"
    "<script>(function(){var B=new URL('.',location.href).href;window.__B=B;\n"
    + "".join(
        f"var l=document.createElement('link');l.rel='stylesheet';l.href=B+'x/{c}';document.head.appendChild(l);\n"
        for c in css
    )
    + "var s="
    + repr(scripts).replace("'", '"')
    + ";s.forEach(function(p){var e=document.createElement('script');e.src=B+p.slice(1);e.async=false;"
    "document.head.appendChild(e);});\ntry{history.replaceState(null,'','/');}catch(e){}})();</script>\n"
)
html = html.replace("</title>", "</title>\n" + loader, 1).replace('<html lang="en">', '<html lang="fr">')
open(index, "w", encoding="utf-8").write(html)
print("ok", len(renames), "fichiers renommés,", len(scripts), "scripts,", len(css), "css")

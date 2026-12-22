# Logo SPM « porte-clés » : écrit les SVG dans le dossier courant (V = variante)
import re, sys
ICONE = '/home/user/SPM/app/assets/expo.icon/Assets/'
# tracé des lettres SPM (boîte x 182..842, y 612..788), repris du logo précédent
L = re.search(r' d="([^"]+)"', open(__file__.replace('logo-gen.py', 'logo-lettres.svg')).read()).group(1)
NUIT = '#1F2A40'
# vrai porte-clés : une boucle, l'étiquette et la clé pendues côte à côte (droites)
CX, CY, R = 512, 250, 170           # boucle
TX, KX = 372, 662                   # axes de l'étiquette et de la clé
def sur_boucle(x):
    return CY + (R * R - (x - CX) ** 2) ** .5
def etiquette():
    h = sur_boucle(TX); t = h - 52
    return (f'M{TX-70} {t} H{TX+70} L{TX+165} {t+105} V{t+530} a55 55 0 0 1 -55 55 H{TX-110} a55 55 0 0 1 -55 -55 V{t+105} Z '
            f'M{TX} {h-34} a34 34 0 1 0 0.1 0 Z')
def cle(x):
    h = sur_boucle(x); t = h + 52   # trou près du haut de la tête
    tete = f'M{x} {t-95} a95 95 0 1 1 -0.1 0 Z M{x} {h-34} a34 34 0 1 0 0.1 0 Z'
    return (f'<path fill-rule="evenodd" d="{tete}"/><rect x="{x-32}" y="{t+70}" width="64" height="420" rx="24"/>'
            f'<rect x="{x}" y="{t+345}" width="98" height="54" rx="16"/><rect x="{x}" y="{t+425}" width="98" height="54" rx="16"/>')
def boucle():
    return f'<circle cx="{CX}" cy="{CY}" r="{R}" fill="none" stroke="#D5D7E0" stroke-width="32"/>'
def devant(x):                      # brin de la boucle qui entre dans le trou, par-dessus
    y = sur_boucle(x); s = -1 if x < CX else 1
    x0 = x + s * 26; y0 = sur_boucle(x0) - 92
    x0 = CX + s * (R * R - (y0 - CY) ** 2) ** .5
    return f'<path d="M{x0} {y0} A{R} {R} 0 0 {1 if s > 0 else 0} {x} {y}" fill="none" stroke="#D5D7E0" stroke-width="32" stroke-linecap="round"/>'
def lettres(cx, cy, w=284):
    s = w / 660
    return f'<path transform="translate({cx-512*s} {cy-700*s}) scale({s})" d="{L}"/>'
# variante : (couleur de la clé, clé à gauche)
V = {'A': ('#FFFFFF', False), 'B': ('#F6C445', False), 'C': ('#FFFFFF', True)}
def parties(v):
    teinte, inverse = V[v]
    miroir = (lambda c: f'<g transform="translate(1024 0) scale(-1 1)">{c}</g>') if inverse else (lambda c: c)
    objets = (miroir(f'<path fill="#FFFFFF" fill-rule="evenodd" d="{etiquette()}"/><g fill="{teinte}">{cle(KX)}</g>')
              + miroir(devant(TX) + devant(KX)))
    marque = f'<g fill="{NUIT}">{lettres(1024-TX if inverse else TX, sur_boucle(TX)+300)}</g>'
    return boucle() + objets, marque
FOND = ('<defs><linearGradient id="bg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#F3B58C"/><stop offset=".4" stop-color="#C9807A"/>'
        '<stop offset=".72" stop-color="#6E5A7E"/><stop offset="1" stop-color="#2B3F5C"/></linearGradient></defs><rect width="1024" height="1024" fill="url(#bg)"/>')
def svg(corps):
    return f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1024 1024" width="1024" height="1024">{corps}</svg>'
def blanc():
    return f'{ANNEAU}<path fill="#FFFFFF" fill-rule="evenodd" d="{ETIQUETTE}"/>'
def marque(v):
    return f'<g fill="{NUIT}">{DESSIN[v]}</g>'
def echelle(corps, s):  # recentre le dessin (y 64..900) puis le réduit
    return f'<g transform="translate(512 512) scale({s}) translate(-512 -482)">{corps}</g>'
def fichiers(v):
    objets, marque = parties(v)
    ombre = '<filter id="o" x="-30%" y="-30%" width="160%" height="160%"><feDropShadow dx="0" dy="20" stdDeviation="24" flood-opacity=".28"/></filter>'
    dessin = f'<g filter="url(#o)">{objets}</g>{marque}'
    lettres_trouees = marque.replace(NUIT, '#000')
    blanc = re.sub(r'(fill|stroke)="#(?:D5D7E0|F6C445)"', r'\1="#FFFFFF"', objets)
    troue = f'<mask id="m" maskUnits="userSpaceOnUse" x="0" y="0" width="1024" height="1024"><rect width="1024" height="1024" fill="#fff"/>{lettres_trouees}</mask><g mask="url(#m)">{blanc}</g>'
    return {
        f'icone-{v}': svg(FOND + ombre + echelle(dessin, .93)),
        f'ronde-{v}': svg(f'<clipPath id="c"><rect width="1024" height="1024" rx="230"/></clipPath><g clip-path="url(#c)">{FOND}{ombre}{echelle(dessin, .93)}</g>'),
        f'android-{v}': svg(echelle(objets + marque, .68)),
        f'mono-{v}': svg(echelle(troue, .68)),
        f'splash-{v}': svg(echelle(objets + marque, 1)),
        'fond': svg(FOND),
    }
if __name__ == '__main__':
    v = sys.argv[1] if len(sys.argv) > 1 else 'A'
    for x in 'ABC':
        for n, s in fichiers(x).items():
            open(n + '.svg', 'w').write(s)
    # couches Icon Composer (iPhone, Mac, montre) : mêmes proportions que l'icône
    objets, marque = parties(v)
    open(ICONE + 'etiquette.svg', 'w').write(svg(echelle(objets, .93)))
    open(ICONE + 'marque.svg', 'w').write(svg(echelle(marque, .93)))

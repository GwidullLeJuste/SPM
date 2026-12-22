# Logo SPM « porte-clés » : écrit les SVG dans le dossier courant (V = variante)
import re, sys
ICONE = '/home/user/SPM/app/assets/expo.icon/Assets/'
# tracé des lettres SPM (boîte x 182..842, y 612..788), repris du logo précédent
L = re.search(r' d="([^"]+)"', open(__file__.replace('logo-gen.py', 'logo-lettres.svg')).read()).group(1)
NUIT = '#1F2A40'
# l'étiquette de la toute première piste, en grand ; la clé sur la boucle, un peu derrière
ETIQUETTE = 'M372 232 H652 L762 372 V784 a68 68 0 0 1 -68 68 H330 a68 68 0 0 1 -68 -68 V372 Z M512 232 a50 50 0 1 0 0.1 0 Z'
CLE = ('<path fill-rule="evenodd" d="M512 236 a92 92 0 1 1 -0.1 0 Z M512 246 a36 36 0 1 0 0.1 0 Z"/>'
       '<rect x="478" y="390" width="68" height="340" rx="28"/><rect x="512" y="612" width="112" height="54" rx="17"/><rect x="512" y="686" width="100" height="50" rx="17"/>')
def anneau(d):
    return f'<path d="{d}" fill="none" stroke="#FFFFFF" stroke-width="34" stroke-linecap="round"/>'
def lettres(cx, cy, w):
    s = w / 660
    return f'<path transform="translate({cx-512*s} {cy-700*s}) scale({s})" d="{L}"/>'
# variante : (couleur de la clé, angle de la clé, angle de l'ensemble)
V = {'A': ('#CDD1DC', -42, 0), 'B': ('#F6C445', -42, 0), 'C': ('#CDD1DC', -62, 0)}
def parties(v):
    teinte, angle, penche = V[v]
    tourne = lambda c: f'<g transform="rotate({penche} 512 512)">{c}</g>'
    ombre = '<filter id="d" x="-40%" y="-40%" width="180%" height="180%"><feDropShadow dx="4" dy="12" stdDeviation="14" flood-opacity=".32"/></filter>'
    objets = tourne(anneau('M512 84 a96 96 0 1 1 -0.1 0 Z') + ombre
                    + f'<path filter="url(#d)" fill="#FFFFFF" fill-rule="evenodd" d="{ETIQUETTE}"/>'
                    + anneau('M425 139 A96 96 0 0 0 548 269')       # brin qui passe dans le trou de l'étiquette
                    # la clé devant, sur le côté : elle ne mord que le coin de l'étiquette
                    + f'<g filter="url(#d)"><g fill="{teinte}" transform="translate(599 222) rotate({angle}) scale(.82) translate(-512 -282)">{CLE}</g></g>'
                    + anneau('M590 124 A96 96 0 0 1 600 218'))      # brin qui passe dans le trou de la clé
    marque = tourne(f'<g fill="{NUIT}">{lettres(512, 588, 390)}<rect x="352" y="700" width="320" height="28" rx="14" opacity=".28"/></g>')
    return objets, marque
FOND = ('<defs><linearGradient id="bg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#F3B58C"/><stop offset=".4" stop-color="#C9807A"/>'
        '<stop offset=".72" stop-color="#6E5A7E"/><stop offset="1" stop-color="#2B3F5C"/></linearGradient></defs><rect width="1024" height="1024" fill="url(#bg)"/>')
def svg(corps):
    return f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1024 1024" width="1024" height="1024">{corps}</svg>'
def blanc():
    return f'{ANNEAU}<path fill="#FFFFFF" fill-rule="evenodd" d="{ETIQUETTE}"/>'
def marque(v):
    return f'<g fill="{NUIT}">{DESSIN[v]}</g>'
def echelle(corps, s):  # recentre le dessin puis le redimensionne
    return f'<g transform="translate(512 512) scale({s}) translate(-590 -480)">{corps}</g>'
def fichiers(v):
    objets, marque = parties(v)
    ombre = '<filter id="o" x="-30%" y="-30%" width="160%" height="160%"><feDropShadow dx="0" dy="20" stdDeviation="24" flood-opacity=".28"/></filter>'
    dessin = f'<g filter="url(#o)">{objets}</g>{marque}'
    lettres_trouees = marque.replace(NUIT, '#000')
    blanc = re.sub(r'(fill|stroke)="#(?:CDD1DC|F6C445)"', r'\1="#FFFFFF"', objets)
    blanc = blanc.replace(' filter="url(#d)"', '')
    troue = f'<mask id="m" maskUnits="userSpaceOnUse" x="0" y="0" width="1024" height="1024"><rect width="1024" height="1024" fill="#fff"/>{lettres_trouees}</mask><g mask="url(#m)">{blanc}</g>'
    return {
        f'icone-{v}': svg(FOND + ombre + echelle(dessin, 1.05)),
        f'ronde-{v}': svg(f'<clipPath id="c"><rect width="1024" height="1024" rx="230"/></clipPath><g clip-path="url(#c)">{FOND}{ombre}{echelle(dessin, 1.05)}</g>'),
        f'android-{v}': svg(echelle(objets + marque, .76)),
        f'mono-{v}': svg(echelle(troue, .76)),
        f'splash-{v}': svg(echelle(objets + marque, 1.04)),
        'fond': svg(FOND),
    }
if __name__ == '__main__':
    v = sys.argv[1] if len(sys.argv) > 1 else 'A'
    for x in 'ABC':
        for n, s in fichiers(x).items():
            open(n + '.svg', 'w').write(s)
    # couches Icon Composer (iPhone, Mac, montre) : mêmes proportions que l'icône
    objets, marque = parties(v)
    open(ICONE + 'etiquette.svg', 'w').write(svg(echelle(objets, 1.04)))
    open(ICONE + 'marque.svg', 'w').write(svg(echelle(marque, 1.04)))

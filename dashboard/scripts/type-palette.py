"""Génère les couleurs pastel de l'interface (en-tête, boutons, onglets, liens), en mode jour et nuit :
le rouge Pokédex par défaut et la couleur de chacun des 18 types. Chaque couple texte / fond est
assombri ou éclairci jusqu'à un contraste d'au moins 4,6:1.
Usage : python3 scripts/type-palette.py  → src/types.css et shared/typecolors.json"""
import colorsys, json, os
HERE = os.path.dirname(os.path.abspath(__file__))

BASE = {1:('normal','#9fa19f'),2:('fighting','#ff8000'),3:('flying','#81b9ef'),4:('poison','#9141cb'),5:('ground','#915121'),
6:('rock','#afa981'),7:('bug','#91a119'),8:('ghost','#704170'),9:('steel','#60a1b8'),10:('fire','#e62829'),11:('water','#2980ef'),
12:('grass','#3fa129'),13:('electric','#fac000'),14:('psychic','#ef4179'),15:('ice','#3dcef3'),16:('dragon','#5060e1'),17:('dark','#624d4e'),18:('fairy','#ef70ef')}
DEFAULT = '#dc0a2d'      # rouge Pokédex (sans type choisi)
NIGHT_CTA = '#f5c84c'    # doré des anneaux de Noctali (boutons de nuit par défaut)

def h2r(h): return tuple(int(h[i:i+2],16)/255 for i in (1,3,5))
def r2h(c): return '#'+''.join(f'{round(max(0,min(1,x))*255):02x}' for x in c)
def lum(c):
    f=lambda x: x/12.92 if x<=0.03928 else ((x+0.055)/1.055)**2.4
    r,g,b=map(f,c); return 0.2126*r+0.7152*g+0.0722*b
def cr(a,b):
    la,lb=lum(a),lum(b); return (max(la,lb)+0.05)/(min(la,lb)+0.05)
def hls(c): return colorsys.rgb_to_hls(*c)
def setl(c,l): h,_,s=hls(c); return colorsys.hls_to_rgb(h,max(0,min(1,l)),s)
def mix(a,b,t): return tuple(x*(1-t)+y*t for x,y in zip(a,b))
def soften(c, k=0.72): h,l,s=hls(c); return colorsys.hls_to_rgb(h,l,s*k)
W=h2r('#ffffff'); PAGE_L=h2r('#f7f4fc'); PAGE_D=h2r('#0c0e15'); SURF_D=h2r('#161a24')

def ink_on(bg, hue, target=4.6):
    """Texte foncé de la même teinte, assombri jusqu'au contraste voulu."""
    c=setl(hue,0.30)
    while cr(c,bg)<target and hls(c)[1]>0: c=setl(c,hls(c)[1]-0.01)
    return c
def light_ink_on(bg, hue, target=4.6):
    c=mix(hue,W,0.85)
    while cr(c,bg)<target and hls(c)[1]<1: c=setl(c,hls(c)[1]+0.01)
    return c
def darken_until(c,bg,target=4.6):
    while cr(c,bg)<target and hls(c)[1]>0: c=setl(c,hls(c)[1]-0.01)
    return c
def lighten_until(c,bg,target=4.6):
    while cr(c,bg)<target and hls(c)[1]<1: c=setl(c,hls(c)[1]+0.01)
    return c

def light(base):
    s=soften(h2r(base))
    dex=mix(s,W,0.62); dexd=mix(s,W,0.48)
    cta=mix(s,W,0.50)
    return {'dex':dex,'dexDark':dexd,'dexEdge':mix(s,W,0.32),'dexInk':ink_on(dexd,s),
            'cta':cta,'ctaEdge':mix(s,W,0.30),'ctaInk':ink_on(cta,s),'accent':darken_until(s,PAGE_L)}
def dark(base, cta_base=None):
    s=soften(h2r(base)); c=soften(h2r(cta_base or base))
    dex=mix(s,PAGE_D,0.50); dexd=mix(s,PAGE_D,0.66)
    cta=mix(c,W,0.45)
    return {'dex':dex,'dexDark':dexd,'dexEdge':mix(s,PAGE_D,0.82),'dexInk':light_ink_on(dex,s),
            'cta':cta,'ctaEdge':mix(c,PAGE_D,0.35),'ctaInk':ink_on(cta,c),'accent':lighten_until(mix(c,W,0.25),SURF_D)}

def rule(sel,p,accent=True):
    v={k:r2h(x) for k,x in p.items()}
    return (f"{sel} {{ --dex: {v['dex']}; --dex-dark: {v['dexDark']}; --dex-edge: {v['dexEdge']}; --dex-ink: {v['dexInk']}; "
            f"--cta: {v['cta']}; --cta-edge: {v['ctaEdge']}; --cta-ink: {v['ctaInk']}; " + (f"--accent: {v['accent']}; " if accent else '') + f"--tab-on: {v['cta']}; }}")
def check(name,p,mode):
    bg_link = PAGE_L if mode=='light' else SURF_D
    vals=[cr(p['dexInk'],p['dexDark']),cr(p['dexInk'],p['dex']),cr(p['ctaInk'],p['cta']),cr(p['accent'],bg_link)]
    assert min(vals)>=4.5, (name,mode,vals)
    return vals

css=["/* Couleurs pastel de l'interface, générées par scripts/type-palette.py (contrastes ≥ 4,5:1 vérifiés). */"]
dl, dd = light(DEFAULT), dark(DEFAULT, NIGHT_CTA)
check('défaut',dl,'light'); check('défaut',dd,'dark')
css += [rule(':root', dl, False), rule(':root[data-theme="dark"]', dd, False)]  # liens : lilas le jour, doré la nuit
colors={}
for tid,(slug,hx) in BASE.items():
    L, D = light(hx), dark(hx)
    print(f"{slug:9}", ' '.join(f'{x:4.1f}' for x in check(slug,L,'light')+check(slug,D,'dark')))
    css += [rule(f':root[data-type="{slug}"]', L), rule(f':root[data-theme="dark"][data-type="{slug}"]', D)]
    colors[slug]={'id':tid,'base':hx,'chip':r2h(L['cta']),'chipInk':r2h(L['ctaInk'])}
open(os.path.join(HERE,'../src/types.css'),'w').write('\n'.join(css)+'\n')
json.dump(colors, open(os.path.join(HERE,'../shared/typecolors.json'),'w'), indent=1)

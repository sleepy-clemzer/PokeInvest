"""Génère les couleurs des 18 types pour l'interface (en-tête, boutons, liens) en mode jour et nuit,
en ajustant la luminosité jusqu'à un contraste d'au moins 4,6:1. Usage : python3 scripts/type-palette.py"""
import colorsys, json, os
HERE = os.path.dirname(os.path.abspath(__file__))
BASE = {1:('normal','#9fa19f'),2:('fighting','#ff8000'),3:('flying','#81b9ef'),4:('poison','#9141cb'),5:('ground','#915121'),
6:('rock','#afa981'),7:('bug','#91a119'),8:('ghost','#704170'),9:('steel','#60a1b8'),10:('fire','#e62829'),11:('water','#2980ef'),
12:('grass','#3fa129'),13:('electric','#fac000'),14:('psychic','#ef4179'),15:('ice','#3dcef3'),16:('dragon','#5060e1'),17:('dark','#624d4e'),18:('fairy','#ef70ef')}
def h2r(h): return tuple(int(h[i:i+2],16)/255 for i in (1,3,5))
def r2h(c): return '#'+''.join(f'{round(max(0,min(1,x))*255):02x}' for x in c)
def lum(c):
    f=lambda x: x/12.92 if x<=0.03928 else ((x+0.055)/1.055)**2.4
    r,g,b=map(f,c); return 0.2126*r+0.7152*g+0.0722*b
def cr(a,b):
    la,lb=lum(a),lum(b); return (max(la,lb)+0.05)/(min(la,lb)+0.05)
def setl(c,l):
    h,_,s=colorsys.rgb_to_hls(*c); return colorsys.hls_to_rgb(h,max(0,min(1,l)),s)
def getl(c): return colorsys.rgb_to_hls(*c)[1]
W=h2r('#ffffff'); K=h2r('#1a1406'); SURF_D=h2r('#161a24'); PAGE_D=h2r('#0c0e15'); PAGE_L=h2r('#f7f4fc')
def darken_until(c, bg, target=4.6):
    l=getl(c)
    while cr(c,bg)<target and l>0: l-=0.01; c=setl(c,l)
    return c
def lighten_until(c, bg, target=4.6):
    l=getl(c)
    while cr(c,bg)<target and l<1: l+=0.01; c=setl(c,l)
    return c
def ink(c): return '#ffffff' if cr(c,W)>=4.5 else '#1a1406'
out={}
for tid,(slug,hx) in BASE.items():
    b=h2r(hx)
    dex=darken_until(b,W)                      # en-tête jour : texte blanc lisible
    dexd=setl(dex,getl(dex)*0.78); edge=setl(dex,getl(dex)*0.5)
    cta=b if (cr(b,W)>=4.5 or cr(b,K)>=4.5) else darken_until(b,W)
    acc=darken_until(b,PAGE_L)                 # liens sur fond clair
    ndex=setl(dex,getl(dex)*0.72); ndexd=setl(dex,getl(dex)*0.5); nedge=setl(dex,getl(dex)*0.3)
    nacc=lighten_until(b,SURF_D)               # liens sur fond sombre
    ncta=nacc if cr(nacc,K)>=4.5 else b
    out[slug]={'id':tid,'base':hx,
      'light':{'dex':r2h(dex),'dexDark':r2h(dexd),'dexEdge':r2h(edge),'cta':r2h(cta),'ctaEdge':r2h(setl(cta,getl(cta)*0.65)),'ctaInk':ink(cta),'accent':r2h(acc)},
      'dark':{'dex':r2h(ndex),'dexDark':r2h(ndexd),'dexEdge':r2h(nedge),'cta':r2h(ncta),'ctaEdge':r2h(setl(ncta,getl(ncta)*0.6)),'ctaInk':ink(ncta),'accent':r2h(nacc)}}
    L=out[slug]['light']; D=out[slug]['dark']
    chk=[cr(h2r(L['dex']),W),cr(h2r(L['cta']),h2r(L['ctaInk'])),cr(h2r(L['accent']),PAGE_L),cr(h2r(D['dex']),W),cr(h2r(D['cta']),h2r(D['ctaInk'])),cr(h2r(D['accent']),SURF_D)]
    print(f"{slug:9}", ' '.join(f'{x:4.1f}' for x in chk))
json.dump({k: {'id': v['id'], 'base': v['base'], 'chip': v['light']['cta'], 'chipInk': v['light']['ctaInk']} for k, v in out.items()}, open(os.path.join(HERE, '../shared/typecolors.json'), 'w'), indent=1)
css=["/* Couleur du type préféré du dresseur (générée par scripts/type-palette.py, contrastes ≥ 4,5:1 vérifiés) */"]
for slug,v in out.items():
    for mode,sel in (('light',f':root[data-type="{slug}"]'),('dark',f':root[data-theme="dark"][data-type="{slug}"]')):
        p=v[mode]
        css.append(f"{sel} {{ --dex: {p['dex']}; --dex-dark: {p['dexDark']}; --dex-edge: {p['dexEdge']}; --cta: {p['cta']}; --cta-edge: {p['ctaEdge']}; --cta-ink: {p['ctaInk']}; --accent: {p['accent']}; --tab-on: {p['cta']}; }}")
open(os.path.join(HERE, '../src/types.css'), 'w').write('\n'.join(css)+'\n')

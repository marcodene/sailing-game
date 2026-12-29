#!/usr/bin/env python3
"""Indirizzi delle immagini aperte da cui nascono i paesaggi di San Francisco e Nazaré (le usa tools/luoghi.py). Vedi docs/PAESAGGI.md.
Uso: python3 tools/luoghi_dati.py <serie> x0 y0 x1 y1     stampa l'indirizzo di un'immagine PNG di 1500x800
  sf_c colori NAIP (EPSG:26910) - sf_q quote 3DEP vicine (0-357 m) - sf_f quote 3DEP lontane (0-1275 m) - nz_c ortofoto DGT 2018 (EPSG:3763) - nz_h ombreggiatura DGT del rilievo a 2 m (EPSG:3763)
     python3 tools/luoghi_dati.py edifici 'filtro' quanti [scarto]     stampa una scheda Vega che disegna gli edifici DataSF come pixel di una sola immagine
Le quote arrivano come colori: rosso = h su 0-51 m, verde su 51-102, blu su 102-357 (vicine); 0-255, 255-510, 510-1275 (lontane). Il nome del file dice passo e angolo in basso a sinistra: sf_c2_548000_4184000.png."""
import json, re, sys
from urllib.parse import quote
def stira(a, b): return {"rasterFunction": "Stretch", "rasterFunctionArguments": {"StretchType": 5, "Statistics": [[a, b, (a + b) / 2, 6]], "DRA": False, "UseGamma": False, "Min": 0, "Max": 255}, "outputPixelType": "U8"}
def regola(R): return quote(json.dumps({"rasterFunction": "CompositeBand", "rasterFunctionArguments": {"Rasters": [stira(*r) for r in R]}, "outputPixelType": "U8"}, separators=(',', ':')))
def indirizzo(k, x0, y0, x1, y1, w=1500, h=800):
    q = f"{x0},{y0},{x1},{y1}"; b = f"bbox={q}&bboxSR=26910&imageSR=26910&size={w},{h}&format=png"; g = f"SERVICE=WMS&VERSION=1.3.0&REQUEST=GetMap&STYLES=&CRS=EPSG:3763&BBOX={q}&WIDTH={w}&HEIGHT={h}&FORMAT=image/png"
    if k == 'sf_c': return f"https://imagery.nationalmap.gov/arcgis/rest/services/USGSNAIPImagery/ImageServer/exportImage?{b}&f=image"
    if k in ('sf_q', 'sf_f'): return f"https://elevation.nationalmap.gov/arcgis/rest/services/3DEPElevation/ImageServer/exportImage?{b}&pixelType=U8&interpolation=RSP_BilinearInterpolation&renderingRule={regola([(0, 51), (51, 102), (102, 357)] if k == 'sf_q' else [(0, 255), (255, 510), (510, 1275)])}&f=image"
    if k == 'nz_c': return f"https://cartografia.dgterritorio.gov.pt/wms/ortos2018?LAYERS=Ortos2018-RGB&{g}"
    if k == 'nz_h': return f"https://geo2.dgterritorio.gov.pt/wms/sombreadoMDT2014-2015-litoral?LAYERS=Sombreado2M-2014-2015-litoral&{g}"
    raise SystemExit('serie sconosciuta: ' + k)
def edifici(dove, quanti, scarto='0', W=1400):  # quattro numeri di testa per edificio, poi i vertici come scarti in milionesimi di grado: li legge leggi_edifici in tools/luoghi.py
    url = "https://data.sf.gov/resource/ynuv-fyni.json?$select=simplify_preserve_topology(shape,0.000008) as s,hgt_mediancm as h,hgt_maxcm as m,gnd_mediancm as g&$where=" + dove + "&$limit=" + quanti + ("&$offset=" + scarto if scarto != '0' else '') + "&$order=:id"
    val = "k==0?floor((r[0][0]+122.5)*1e8):k==1?floor((r[0][1]-37.7)*1e8):k==2?min(4095,max(0,round(h/10)))*4096+min(4095,max(0,round(m/10))):k==3?min(255,n)*65536+min(65535,max(0,round(g/10)+100)):clamp(round((r[k-4][0]-r[0][0])*1e6)+2048,0,4095)*4096+clamp(round((r[k-4][1]-r[0][1])*1e6)+2048,0,4095)"; val = re.sub(r"(?<![A-Za-z0-9_.])([krhmng])(?![A-Za-z0-9_(])", r"datum.\1", val)
    return {"width": W, "height": 720, "padding": 0, "background": "#ffffff", "data": [{"name": "b", "url": url, "transform": [{"type": "formula", "as": "r", "expr": "datum.s.coordinates[0][0]"}, {"type": "formula", "as": "n", "expr": "length(datum.r)-1"}, {"type": "formula", "as": "k", "expr": "sequence(0,datum.n+4)"}, {"type": "flatten", "fields": ["k"]}, {"type": "formula", "as": "v", "expr": val}, {"type": "aggregate", "ops": ["values"], "fields": ["v"], "as": ["a"]}, {"type": "formula", "as": "p", "expr": "{width:%d,height:ceil(length(datum.a)/%d),values:pluck(datum.a,'v')}" % (W, W)}, {"type": "heatmap", "field": "p", "color": {"expr": "rgb(floor(datum.$value/65536),floor(datum.$value/256)%256,datum.$value%256)"}, "opacity": 1}]}], "marks": [{"type": "image", "from": {"data": "b"}, "encode": {"enter": {"image": {"field": "image"}, "y": {"value": 20}, "width": {"value": W}, "height": {"signal": "datum.p.height"}, "aspect": {"value": False}, "smooth": {"value": False}}}}]}
if __name__ == '__main__':
    a = sys.argv[1:]
    if not a: raise SystemExit(__doc__)
    print(json.dumps(edifici(*a[1:])) if a[0] == 'edifici' else indirizzo(a[0], *map(float, a[1:5])))

# L'icona del gioco, disegnata qui: lo skiff visto da dietro, piatto sulla linea dell'acqua, i due distesi al trapezio, e l'albero con due stecche che fanno una F.
#   python3 tools/icona.py      rifa' icone/ e favicon.ico (servono rsvg-convert e Pillow)
import io, os, subprocess
from PIL import Image, ImageDraw
QUI = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'); CORALLO = '#ff5434'
TINTE = '''<defs>
<linearGradient id="b" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#22a0ab"/><stop offset=".5" stop-color="#0e6470"/><stop offset="1" stop-color="#083a45"/></linearGradient>
<linearGradient id="s" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#ffffff"/><stop offset="1" stop-color="#d5e8e8"/></linearGradient>
<linearGradient id="h" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffffff"/><stop offset="1" stop-color="#c9dcdc"/></linearGradient>
<linearGradient id="w" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#07404c"/><stop offset="1" stop-color="#03212a"/></linearGradient>
<clipPath id="q"><path d="M560 111 L804 86 C880 302 910 496 902 668 L626 698 V730 H560 Z"/></clipPath></defs>'''
# una persona al trapezio: piedi all'origine, testa verso sinistra, un corpo solo che si stringe verso i piedi
def uomo(x, y, gradi, colore, gambe, s=1.0): return f'''<g transform="translate({x} {y}) rotate({gradi}) scale({s})"><path d="M8 -16 C-60 -22 -110 -30 -160 -40 C-214 -52 -262 -56 -300 -46 C-330 -36 -334 12 -304 24 C-262 36 -210 28 -158 20 C-104 14 -52 14 8 14 Q24 -1 8 -16 Z" fill="{colore}"/><path d="M8 -16 C-60 -22 -110 -30 -152 -38 Q-140 -8 -150 19 C-104 14 -52 14 8 14 Q24 -1 8 -16 Z" fill="{gambe}"/><circle cx="-369" cy="-22" r="42" fill="#ffffff"/></g>'''
def acqua(y, linea): return f'<path d="M-200 {y} H1224 V1224 H-200 Z" fill="url(#w)"/><path d="M-200 {y} H1224" stroke="#ffffff" stroke-width="{linea}"/>'
def righe(L, s): return f'<g stroke="#35cdb8" stroke-opacity=".55" stroke-width="{s}" stroke-linecap="round">' + ''.join(f'<path d="M{a} {y} H{b}"/>' for a, b, y in L) + '</g>'
def barca(gente):
    g = f'<g stroke="#f2f7f6" stroke-width="9" stroke-linecap="round"><path d="M580 316 L254 566"/><path d="M580 316 L290 646"/></g>' + uomo(456, 684, 17, '#35cdb8', '#1d9a8b', .98) + uomo(470, 738, 8, '#ffc43a', '#e39c12') if gente else ''
    return g + f'<path d="M596 108 L804 87 C880 302 910 496 902 668 L612 700 Z" fill="url(#s)"/><g clip-path="url(#q)" fill="{CORALLO}"><rect x="570" y="60" width="56" height="720"/><path d="M570 60 H920 V136 L570 172 Z"/><path d="M570 376 L930 339 V398 L570 435 Z"/></g><path d="M404 706 H926 Q936 706 932 718 Q904 796 786 802 H560 Q438 796 400 718 Q396 706 404 706 Z" fill="url(#h)"/>'
def svg(dentro, r=0): return f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1024 1024">{TINTE}' + (f'<clipPath id="r"><rect width="1024" height="1024" rx="{r}"/></clipPath><g clip-path="url(#r)">' if r else '<g>') + f'<rect width="1024" height="1024" fill="url(#b)"/>{dentro}</g></svg>'
RIGHE = [(90, 452, 882), (590, 760, 882), (290, 710, 948)]
GRANDE = acqua(806, 14) + righe(RIGHE, 14) + barca(True)
PICCOLA = acqua(900, 30) + f'<g transform="translate(-248 -52) scale(1.17)">{barca(False)}</g>' # nella scheda del browser le persone non si vedono: solo la vela con la F e la linea dell'acqua
TONDA = acqua(776, 11) + f'<g transform="translate(118 131) scale(.8)">{barca(True)}</g>' + righe([(190, 480, 838), (590, 726, 838), (350, 686, 890)], 11) # Android la ritaglia come vuole: quello che conta sta nel cerchio di mezzo
def foto(testo, lato): return Image.open(io.BytesIO(subprocess.run(['rsvg-convert', '-w', str(lato * 4), '-h', str(lato * 4)], input=testo.encode(), capture_output=True, check=True).stdout)).convert('RGBA').resize((lato, lato), Image.LANCZOS)
def salva(im, nome, pieno=False): im = im.convert('RGB') if pieno else im; im.save(os.path.join(QUI, 'icone', nome), optimize=True)
if __name__ == '__main__':
    os.makedirs(os.path.join(QUI, 'icone'), exist_ok=True); open(os.path.join(QUI, 'icone', 'icona.svg'), 'w').write(svg(PICCOLA, 230)); open(os.path.join(QUI, 'icone', 'icona-grande.svg'), 'w').write(svg(GRANDE, 230))
    salva(foto(svg(GRANDE), 180), 'icona-180.png', True); salva(foto(svg(GRANDE, 230), 192), 'icona-192.png'); salva(foto(svg(GRANDE, 230), 512), 'icona-512.png'); salva(foto(svg(TONDA), 512), 'icona-tonda-512.png', True)
    P = svg(PICCOLA, 200); foto(P, 48).save(os.path.join(QUI, 'favicon.ico'), sizes=[(16, 16), (32, 32), (48, 48)], append_images=[foto(P, 16), foto(P, 32)])

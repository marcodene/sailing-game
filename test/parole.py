# Otto lingue, tre misure: nessuna parola esce dal suo pulsante, dal suo riquadro o dallo schermo, e nessuna sta sopra un'altra. Menu (da soli, in due, ogni gioco, ogni luogo, ogni percorso), «La mia barca», la stanza online.
# PORTA=8131 npm run locale, poi: python3 test/parole.py [--url http://127.0.0.1:8131] [--dir cartella]
import argparse, collections, json, sys, time
from playwright.sync_api import sync_playwright
P = argparse.ArgumentParser(); P.add_argument('--url', default='http://127.0.0.1:8131'); P.add_argument('--dir', default=''); P.add_argument('--lingue', default='it,en,es,fr,de,zh,ja,ko'); P.add_argument('--misure', default='1440x820,1024x640,390x844'); o = P.parse_args()
FUORI = r"""() => {
  const vede = e => { if (e.checkVisibility && !e.checkVisibility({ contentVisibilityAuto: true, opacityProperty: true, visibilityProperty: true })) return false; for (let q = e; q && q !== document.documentElement; q = q.parentElement) { const s = getComputedStyle(q); if (s.visibility === 'hidden' || s.display === 'none' || +s.opacity === 0) return false; } return true; }, L = new Set(), TT = [];
  const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT); let x;
  while ((x = w.nextNode())) { const t = x.nodeValue.trim(); if (!t) continue; const p = x.parentElement; if (/^(SCRIPT|STYLE|OPTION|TITLE)$/.test(p.tagName) || !p.getClientRects().length || !vede(p)) continue;
    const R = document.createRange(); R.selectNodeContents(x); const rr = [...R.getClientRects()].filter(r => r.width > 1 && r.height > 1); if (!rr.length) continue;
    const q = { l: Math.min(...rr.map(r => r.left)), r: Math.max(...rr.map(r => r.right)), t: Math.min(...rr.map(r => r.top)), b: Math.max(...rr.map(r => r.bottom)) }, B = p.closest('button,summary,td,th,label,li,.seg') || p, b = B.getBoundingClientRect(), nome = (p.id || p.className || B.id || B.className || p.tagName) + ': ' + t.slice(0, 60);
    if (q.r > b.right + 1.5 || q.l < b.left - 1.5) L.add('esce di lato da ' + (B.id || B.dataset.v || B.className || B.tagName) + ' ' + Math.round(Math.max(q.r - b.right, b.left - q.l)) + ' px | ' + nome);
    if (B.tagName === 'BUTTON' && (q.b > b.bottom + 2 || q.t < b.top - 2)) L.add('esce in alto o in basso | ' + nome);
    const S = getComputedStyle(p); if (S.overflowX !== 'visible' && p.scrollWidth > p.clientWidth + 1 && !/^(auto|scroll)$/.test(S.overflowX)) L.add('tagliata | ' + nome);
    let sc = false; for (let z = p; z && z !== document.body; z = z.parentElement) if (/auto|scroll/.test(getComputedStyle(z).overflowX) && z.scrollWidth > z.clientWidth + 1) sc = true;
    if (!sc && (q.r > innerWidth + 1 || q.l < -1)) L.add('fuori dallo schermo | ' + nome);
    for (const r of rr) { const cx = (r.left + r.right) / 2, cy = (r.top + r.bottom) / 2, e = document.elementFromPoint(cx, cy); if (e && (e === p || p.contains(e) || e.contains(p) && !/^(CANVAS)$/.test(e.tagName))) TT.push([r, p, nome]); } }
  for (let i = 0; i < TT.length; i++) for (let j = i + 1; j < TT.length; j++) { const [a, p, n] = TT[i], [b, q, m] = TT[j]; if (p === q) continue; const dx = Math.min(a.right, b.right) - Math.max(a.left, b.left), dy = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top); if (dx > 3 && dy > Math.min(a.height, b.height) * .35) L.add('una sull’altra | ' + n + ' | ' + m); }
  if (document.documentElement.scrollWidth > innerWidth + 1) L.add('pagina piu’ larga dello schermo');
  return [...L]; }"""
C = collections.OrderedDict(); fatte = 0; creati = []
with sync_playwright() as p:
    br = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox', '--no-first-run', '--disable-background-networking', '--disable-component-update', '--disable-sync', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader']); er = []; c = br.new_context(viewport={'width': 1440, 'height': 820}, locale='it-IT'); c.add_init_script("window.__hold=true"); g = c.new_page(); g.on('pageerror', lambda e: er.append(str(e)[:300])); g.goto(o.url + '/'); g.wait_for_function("window.__v && __v.online && document.getElementById('load').hidden", timeout=240000); J = g.evaluate
    J("()=>{__v.cfg.sound=false;__v.cfg.quality='bassa';__v.setQ&&__v.setQ()}")
    def guarda(dove):
        global fatte
        fatte += 1; L = J(FUORI)
        for t in L: C.setdefault((t.split(' | ')[0].split(' px')[0].rstrip('0123456789 '), dove, t.split(' | ', 1)[-1][:150]), []).append(f'{lingua} {w}')
        if L and o.dir: g.screenshot(path=f"{o.dir}/p_{lingua}_{w}_{fatte}.jpg", type='jpeg', quality=70, timeout=120000)
    vals = lambda q: J("q=>[...document.querySelectorAll(q)].filter(b=>b.offsetWidth&&!b.disabled).map(b=>b.dataset.v)", q)
    def tocca(q): J("q=>document.querySelector(q)?.click()", q); g.wait_for_timeout(40)
    for m in o.misure.split(','):
        w, h = map(int, m.split('x')); g.set_viewport_size({'width': w, 'height': h})
        for lingua in o.lingue.split(','):
            t0 = time.time(); tocca(f'#oLang [data-v={lingua}]'); g.wait_for_function("l=>document.documentElement.lang.startsWith(l)", arg=lingua, timeout=20000); g.wait_for_timeout(150)
            for eq in vals('#oEq button') or [None]:
                if eq: tocca(f'#oEq [data-v={eq}]')
                for mo in vals('#oMode button'):
                    tocca(f'#oMode [data-v={mo}]'); g.wait_for_timeout(200 if mo in ('giorno', 'online') else 60); guarda(f'{eq} {mo}')
                    if mo == 'regata':
                        for pe in vals('#oPer button'): tocca(f'#oPer [data-v={pe}]'); guarda(f'{eq} regata {pe}')
                        tocca('#avvb'); guarda(f'{eq} avversari'); tocca('#avvb'); tocca('#oPer [data-v=bastone]')
                        for lu in vals('#oLuogo button'): tocca(f'#oLuogo [data-v={lu}]'); g.wait_for_timeout(120); guarda(f'{eq} {lu}')
                        tocca('#oLuogo [data-v=garda]')
                    if mo == 'libera': J("()=>document.querySelectorAll('#panel details').forEach(d=>d.open=true)"); g.wait_for_timeout(60); guarda(f'{eq} opzioni aperte'); J("()=>document.querySelectorAll('#panel details').forEach(d=>d.open=false)")
                    if mo == 'online' and eq != 'due':
                        while len(creati) > 4 and time.time() - creati[-5] < 61: time.sleep(1)
                        creati.append(time.time()); J("()=>document.querySelector('.rcasa .rdue button')?.click()")
                        try:
                            g.wait_for_function("()=>{const s=document.querySelector('.rsala');return s&&s.offsetWidth>0&&document.querySelector('.rcodice')}", timeout=15000); g.wait_for_timeout(150); guarda('stanza')
                            for tipo in ('libera', 'sfida', 'regata'): J("t=>__v.online.filo.manda({t:'conf',conf:{tipo:t}})", tipo); g.wait_for_timeout(250); guarda('stanza ' + tipo)
                            for pe in ('trapezio', 'slalom', 'lunga', 'staffetta', 'bastone'): J("t=>__v.online.filo.manda({t:'conf',conf:{percorso:t}})", pe); g.wait_for_timeout(200); guarda('stanza ' + pe)
                            J("()=>__v.online.filo.manda({t:'conf',conf:{prove:4}})"); g.wait_for_timeout(200); guarda('stanza torneo'); J("()=>(document.querySelector('.rsala [data-f=esci]')||document.querySelector('.rsala .esci'))?.click()"); g.wait_for_timeout(250); J("()=>{if(__v.online.stanza)__v.online.lascia();}"); g.wait_for_timeout(150); print('   esco:', J("()=>[__v.online.stanza,document.querySelector('.rsala').hidden,document.getElementById('panel').hidden,document.getElementById('menu').className,document.getElementById('oMode').offsetWidth].join()"), flush=True) if lingua=='it' else None
                        except Exception as e: er.append(f'{lingua} {w} stanza: ' + str(e)[:200])
                tocca('#oMode [data-v=libera]')
            if vals('#oEq button'): tocca('#oEq [data-v=solo]')
            tocca('#bmia'); g.wait_for_timeout(80)
            for k in range(J("()=>document.querySelectorAll('.mparti button').length")): J("k=>document.querySelectorAll('.mparti button')[k].click()", k); g.wait_for_timeout(40); guarda('la mia barca %d' % k)
            J("()=>__v.mia.chiudi()"); print(f'  {m} {lingua}: {fatte} pagine guardate, {time.time() - t0:.0f} s', flush=True)
    br.close()
for (che, dove, t), L in C.items(): print(f'NO  {che} [{dove}] {t}  ({len(L)}: {", ".join(L[:9])})')
print('errori', er[:6]); print(f'{fatte} pagine guardate, {len(C)} cose fuori posto')

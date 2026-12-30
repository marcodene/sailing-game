# Un pezzo del gioco che non arriva: la pagina riprova da sola, e se proprio non va lo dice. PORTA=8125 python3 test/riprova.py
import os, sys, time
from playwright.sync_api import sync_playwright
U='http://localhost:'+os.environ.get('PORTA','8125')+'/index.html'; ok=no=0
def T(n,c,x=''):
    global ok,no
    ok,no=(ok+1,no) if c else (ok,no+1); print('ok  ' if c else 'NO  ',n,x,flush=True)
with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox','--no-first-run','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'])
    def apri(f): # f(quante volte e' stato chiesto js/ui.js): cosa rispondere
        c=b.new_context(viewport={'width':320,'height':180},locale='it-IT'); c.add_init_script("window.__hold=1;localStorage.getItem('ventinove-1')||localStorage.setItem('ventinove-1',JSON.stringify({quality:'minima',sound:false}))"); g=c.new_page(); n=[0]
        def via(r): n[0]+=1; f(r,n[0])
        g.route('**/js/ui.js',via); return c,g,n
    partita="window.__v&&__v.state==='menu'&&document.getElementById('load').hidden"
    c,g,n=apri(lambda r,k: r.abort() if k<3 else r.continue_()); g.goto(U); g.wait_for_function(partita,timeout=180000); T('due volte non arriva, alla terza parte da solo',n[0]==3,n[0]); T('e il conto torna da capo',g.evaluate("sessionStorage.getItem('riprova')")is None); c.close()
    c,g,n=apri(lambda r,k: r.fulfill(content_type='text/javascript',body='export const niente=1;') if k<2 else r.continue_()); g.goto(U); g.wait_for_function(partita,timeout=180000); T('un file di un’altra versione: riprova e parte',n[0]==2,n[0]); c.close()
    c,g,n=apri(lambda r,k: r.abort()); t=time.time(); g.goto(U); g.wait_for_function("!document.getElementById('loadr').hidden",timeout=60000); T('non arriva mai: dopo sei volte lo dice',n[0]==6 and 'non si è caricato' in g.inner_text('#loadt'),(n[0],round(time.time()-t))); g.unroute('**/js/ui.js'); g.click('#loadr'); g.wait_for_function(partita,timeout=180000); T('«Ricarica» riparte',True); c.close(); b.close()
print(f'{ok} superati, {no} falliti'); sys.exit(1 if no else 0)

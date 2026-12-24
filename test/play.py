import asyncio, sys, json, time
from playwright.async_api import async_playwright
# usa la pagina vera; ogni scena e' uno script JS che prepara lo stato, poi una foto
async def run(scenes, w=1280, h=720, mobile=False, outdir='/tmp/s'):
    async with async_playwright() as p:
        b=await p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist','--no-sandbox'])
        ctx=await b.new_context(locale=__import__('os').environ.get('LINGUA','it-IT'),viewport={'width':w,'height':h},has_touch=mobile,is_mobile=mobile,device_scale_factor=1)
        await ctx.add_init_script('window.__hold=1'); pg=await ctx.new_page(); msgs=[]
        pg.on('console',lambda m:msgs.append(m.type+': '+m.text[:500]) if m.type in('error','warning') and 'GPU stall' not in m.text and 'ERR_' not in m.text and '404' not in m.text else None); pg.on('pageerror',lambda e:msgs.append('PAGEERR '+str(e)[:700]))
        T=time.time(); await pg.goto('http://localhost:'+__import__('os').environ.get('PORTA','8125')+'/index.html'); await pg.wait_for_function("(window.__v&&document.getElementById('load').hidden)||/storto|riesce/.test(document.getElementById('loadt').textContent)",timeout=100000); print('boot', round(time.time()-T,1), await pg.evaluate("document.getElementById('loadt').textContent"))
        for name,js,wait in scenes:
            try:
                T=time.time(); r=await pg.evaluate(js) if js else None; t1=time.time()-T
                await pg.wait_for_timeout(wait); await pg.screenshot(path=f'{outdir}/{name}.jpg',type='jpeg',quality=88,timeout=90000); print(name, round(t1,1), round(time.time()-T,1), r if r is not None else '')
            except Exception as e: print(name,'EXC',str(e)[:400])
        print('\n'.join(msgs[:20])); await b.close()
if __name__=='__main__':
    a=json.load(open(sys.argv[1])); asyncio.run(run(a['scenes'],a.get('w',1280),a.get('h',720),a.get('mobile',False)))

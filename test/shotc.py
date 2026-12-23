import sys, asyncio, json
from playwright.async_api import async_playwright
# uso: shot.py out.jpg "query" [w h]  oppure lista json
async def main():
    jobs=json.load(open(sys.argv[1])) if sys.argv[1].endswith('.json') else [[sys.argv[1],sys.argv[2]]]
    async with async_playwright() as p:
        b=await p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist','--no-sandbox'])
        for j in jobs:
            pg=await b.new_page(viewport={'width':j[2] if len(j)>2 else 1280,'height':j[3] if len(j)>3 else 720}); msgs=[]
            pg.on('console',lambda m:msgs.append(m.type+': '+m.text[:600])); pg.on('pageerror',lambda e:msgs.append('ERR '+str(e)[:600]))
            await pg.goto('http://localhost:8123/crewproto.html?'+j[1]);
            try: await pg.wait_for_function('window.OK===1',timeout=120000)
            except Exception as e: msgs.append('TIMEOUT')
            await pg.screenshot(path=j[0],type='jpeg',quality=88); print(j[0],await pg.title(),'\n   '.join(['']+[m for m in msgs if 'GPU stall' not in m][:8])); await pg.close()
        await b.close()
asyncio.run(main())

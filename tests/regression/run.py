from pathlib import Path
import subprocess as sp,sys,tempfile,re,concurrent.futures
import os
os.chdir(Path(__file__).resolve().parent)
root=Path('../../src').resolve()
out=Path('qa').resolve()
out.mkdir(exist_ok=True)
def render(item):
 label,_,scale=item.partition('@')
 mode=label.split('-')[0]
 css='''html:root {background:radial-gradient(ellipse 72% 118% at 100% 103%,#f9b87f 0%,#df7464 27%,transparent 66%),radial-gradient(ellipse 80% 95% at 10% 115%,#82c9ff,#3356a4 49%,transparent 87%),linear-gradient(125deg,#111c3c 4%,#3b3877 44%,#c681a4);}'''
 src=(root/'index.html').read_text().replace('<head>',f'<head><base href="{root.as_uri()}/"><style>{css}</style><script>addEventListener("error", e=>document.title="ERROR "+e.message+" "+e.lineno);addEventListener("unhandledrejection",e=>document.title="ERROR "+e.reason)</script>')
 js='''const $=id=>document.getElementById(id),q=s=>document.querySelector(s);
 const tab=id=>q('[data-tab="'+id+'"]').click();
 const hover=()=>q('.compact-bar').click();
 const click=id=>$(id).click();
 const input=(id,value)=>{$(id).value=value; $(id).dispatchEvent(new Event('input'))};
 const wait=ms=>new Promise(r=>setTimeout(r,ms));
 const press=(el,key)=>el.dispatchEvent(new KeyboardEvent('keydown',{key,bubbles:true}));
 const report=r=>{if(!document.title.includes("ERROR"))document.title=JSON.stringify(r)};
 (async()=>{await wait(120);
 '''
 extra=''
 if label=='test-native':src=src.replace('<script src="bridge.js"','<script>'+Path('mock.js').read_text()+'</script><script src="bridge.js"')
 if mode=='test':
  extra=Path(label+'.js').read_text()
 elif mode not in ['welcome','compact']:
  extra='hover();tab("'+mode+'");'
  if mode=='files':extra+='click("btnShelfClip");'
  if mode=='focus':extra+='q("[data-qt-min=\"10\"]").click();'.replace('[data-qt-min="10"]',"[data-qt-min='10']")
  if mode=='notes':extra+='input("scratchpadInput","Studio session\\nAudio interface  4,800\\nMonitor stands  1,250 × 2\\n= 4800 + 1250 * 2");'
  if label.endswith('drawer'):extra+='click("btnToggleAlertDrawer");'
  if label.endswith('mixer'):extra+='click("btnAppMixer");'
  if label.endswith('settings'):extra+='click("btnOpenSettings");'
  if label.endswith('timer'):extra+='press(document.body,"Escape");'
  if label.endswith('float'):extra+='q("[data-style=floating]").click();'
  extra+='''await wait(160);const p=q(".tab-panel.active");report([p.id,p.clientWidth,p.scrollWidth,p.clientHeight,p.scrollHeight,[...p.querySelectorAll("button,select,input")].filter(b=>{let r=b.getBoundingClientRect();return r.width&& (r.bottom>218||r.right>innerWidth/2+280||r.top<4)}).map(x=>x.id||x.className)]);'''
 js+=extra+"})();"
 src=src.replace('</body>','<script>'+js+'</script></body>')
 path=out/(label+".html")
 path.write_text(src)
 size='800,324' if not label.endswith('settings') else '800,520'
 page=engine.new_page(viewport={'width':800,'height':384 if label=='test-motion' else int(size.split(',')[1])},offline=True,device_scale_factor=int(scale or 1),reduced_motion='no-preference' if label.endswith("motion") else 'reduce')
 page.on('pageerror',lambda err:print(label,str(err),err.stack[:180]))
 page.goto(path.as_uri()+('' if label in ['welcome','test-fresh'] else '?preview'))
 return label,page
from playwright.sync_api import sync_playwright
with sync_playwright() as p:
 engine=p.chromium.launch(executable_path=os.getenv('CHROMIUM'),args=['--disable-gpu','--no-sandbox'])
 pages=[render(label) for label in sys.argv[1:]]
 pages[-1][1].wait_for_timeout(880 if not any(i.startswith('test') for i in sys.argv[1:]) else 5800)
 for label,page in pages:
  print(label,page.title())
  page.screenshot(path=str(out/(label+'.png')))
 engine.close()

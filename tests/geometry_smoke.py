"""Check the cover and Pip against both labels throughout the hover transition."""
from pathlib import Path
from playwright.sync_api import sync_playwright
import os
root = Path(__file__).resolve().parents[1]
with sync_playwright() as w:
 b=w.chromium.launch(executable_path=os.getenv("CHROMIUM","/tmp/chromium"),args=['--disable-gpu','--no-sandbox'])
 for pref in ('reduce','no-preference'):
  p=b.new_page(viewport={"width":820,"height":540},reduced_motion=pref,offline=True)
  p.clock.install()
  p.goto((root/'src/index.html').as_uri()+'?preview')
  p.clock.run_for(500)
  p.clock.pause_at(p.evaluate('Date.now()+1100'))
  p.mouse.move(410,14)
  rows=[]
  for i in range(36):
   p.clock.run_for(16)
   gaps=p.evaluate("""()=>{
    const el=s=>document.querySelector(s).getBoundingClientRect();
    if(!notchShell.matches('.morphing.cover-flight')||getComputedStyle(document.querySelector('.expanded-view')).opacity<.03)return null;
    return [el('#expLeftLabel span').left-el('#pip').right,el('#trackTitle').left-el('#compactArt').right]
   }""")
   if gaps:rows.append(gaps)
  assert len(rows)>6 and min(map(min,rows))>1, rows
  print(pref,len(rows),'visible samples, minimum horizontal gaps (Pip, cover)',[round(min(g),2) for g in zip(*rows)])
  p.close()
 b.close()

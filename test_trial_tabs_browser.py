from playwright.sync_api import sync_playwright
from pathlib import Path
root=Path(__file__).resolve().parent
with sync_playwright() as p:
 b=p.chromium.launch(executable_path='/usr/bin/chromium',args=['--no-sandbox']); page=b.new_page(viewport={'width':390,'height':844}); errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
 def route(r):
  name=r.request.url.split('?',1)[0].split('http://localhost:8765/',1)[-1]; f=root/(name or 'index.html'); r.fulfill(path=str(f)) if f.is_file() else r.fulfill(status=404)
 page.route('http://localhost:8765/**',route);page.goto('http://localhost:8765/index.html');page.locator('[data-panel=ascend]').click();page.locator('#asc-tab-trial').click();assert page.locator('#trial-list').is_visible();assert '解放' in page.locator('#trial-list').inner_text();page.locator('#asc-tab-main').click();page.evaluate('state.ascensionCount=1;state.ascensionUnlocked=true;render()');assert page.locator('#asc-tab-trial').evaluate("e=>e.classList.contains('has-auto-new')");page.locator('#asc-tab-trial').click();assert page.locator('.trial-start-btn').count()==6;assert not page.locator('#asc-tab-trial').evaluate("e=>e.classList.contains('has-auto-new')");assert not page.locator('#asc-pane-main').is_visible();page.locator('#asc-tab-research').click();assert not page.locator('#trial-list').is_visible();assert page.locator('.mobile-nav button').count()==8;assert not errors,errors;print('PASS mobile tabs, locked state, six trials, notification, eight main tabs');b.close()

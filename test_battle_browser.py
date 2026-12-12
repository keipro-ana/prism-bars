from pathlib import Path
from playwright.sync_api import sync_playwright
root=Path(__file__).resolve().parent
with sync_playwright() as p:
    browser=p.chromium.launch(executable_path='/usr/bin/chromium',args=['--no-sandbox'])
    page=browser.new_page(viewport={'width':390,'height':844}); errors=[]
    page.on('pageerror',lambda e:errors.append(str(e)))
    def route(r):
        name=r.request.url.split('?',1)[0].split('http://localhost:8765/',1)[-1];f=root/(name or 'index.html');r.fulfill(path=str(f)) if f.is_file() else r.fulfill(status=404)
    page.route('http://localhost:8765/**',route);page.goto('http://localhost:8765/index.html')
    page.evaluate("state.awakening=cleanAwakening({count:1});state.awakening.battle.gold=1000;render()")
    page.locator('[data-panel=awaken]').click()
    page.locator('#aw-tab-stars').click();page.locator('.battle-star').first.wait_for()
    assert page.locator('.battle-star').count()==20
    page.locator('[data-battle-star="0"]').click();page.locator('#battle-buy').click()
    assert page.evaluate('state.awakening.battle.levels.atk')==1
    page.locator('[data-battle-star="1"]').click();assert page.locator('#battle-buy').is_disabled()
    page.locator('[data-battle-star="15"]').click();assert '縁結び' in page.locator('#battle-skill-detail').inner_text()
    box=page.locator('#battle-star-map').bounding_box();assert box['width']<=390
    page.locator('#aw-tab-battle').click();page.locator('#battle-open-auto').click();assert page.locator('#auto-battle-settings').is_visible();page.locator('#battle-run').click();page.wait_for_timeout(1250)
    assert page.evaluate('state.awakening.battle.kills')>=1
    page.locator('#battle-run').click();page.evaluate('save()');page.reload();assert page.evaluate('state.awakening.battle.levels.atk')==1
    assert not errors,errors
    print('PASS mobile star selection, upgrade, locked prerequisite, battle start/stop, save reload; no JS errors')
    page.set_viewport_size({'width':1280,'height':900});page.locator('#aw-tab-stars').click();assert page.locator('.battle-star').count()==20;assert not errors,errors
    print('PASS desktop star map and tab switching; no JS errors');browser.close()

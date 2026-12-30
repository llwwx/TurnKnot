from pathlib import Path
from playwright.sync_api import sync_playwright
import json, os, tempfile
with sync_playwright() as p:
    browser=p.chromium.launch(executable_path=os.getenv('TURNKNOT_BROWSER'),args=['--no-sandbox','--disable-dev-shm-usage','--disable-gpu'])
    page=browser.new_page(viewport={'width':1440,'height':1040},accept_downloads=True)
    errors=[]; external=[]
    page.on('pageerror',lambda e:errors.append(str(e)))
    page.on('request',lambda r: external.append(r.url) if not r.url.startswith('file:') else None)
    page.goto(Path('index.html').resolve().as_uri())
    page.locator('#status').get_by_text('FAIL · Context regression detected').wait_for(timeout=10000)
    page.screenshot(path='demo-preview.png')
    page.get_by_role('button',name='Load passing demo').click()
    assert 'PASS' in page.locator('#status').inner_text()
    with page.expect_download() as info: page.get_by_role('button',name='Export findings').click()
    assert json.loads(Path(info.value.path()).read_text())['pass'] is True
    page.locator('#protectAll').check()
    assert 'FAIL' in page.locator('#status').inner_text()
    assert json.loads(page.locator('#bundle').input_value())['protectAllCalls'] is True
    with page.expect_download() as info: page.locator('#download').click()
    result=json.loads(Path(info.value.path()).read_text())
    assert result['protectedCalls'][-1]=={'id':'call_read','status':'removed_or_broken'}
    page.locator('#protectAll').uncheck()
    assert 'PASS' in page.locator('#status').inner_text()
    page.locator('#bundle').fill('bad json')
    assert page.locator('#result').is_hidden()
    page.get_by_role('button',name='Run audit').click()
    assert page.locator('#error').is_visible()
    page.locator('#file').set_input_files('examples/broken.json')
    page.locator('#status').get_by_text('FAIL · Context regression detected').wait_for()
    page.get_by_role('button',name='Load passing demo').click()
    raw=json.loads(page.locator('#bundle').input_value());raw['pins'][0]['label']='<img src=x onerror=alert(1)>'
    page.locator('#bundle').fill(json.dumps(raw));page.get_by_role('button',name='Run audit').click()
    assert '<img src=x onerror=alert(1)>' in page.locator('#pins').inner_text()
    assert page.locator('#pins img').count()==0
    page.get_by_role('button',name='Load passing demo').click()
    page.locator('#pinRole').select_option('user');page.locator('#pinText').fill('Preserve the existing public API.')
    page.get_by_role('button',name='Add pin').click()
    assert page.locator('#pinCount').inner_text()=='3 pins'
    with tempfile.TemporaryDirectory() as d:
        before=Path(d)/'before.json'; after=Path(d)/'after.json'
        f=json.loads(Path('examples/safe.json').read_text())
        before.write_text(json.dumps(f['before']));after.write_text(json.dumps(f['after']))
        page.locator('#beforeFile').set_input_files(str(before))
        page.locator('#afterFile').set_input_files(str(after))
        page.locator('#status').get_by_text('PASS · Declared checks satisfied').wait_for()
    assert not errors,errors
    assert not external,external
    page.set_viewport_size({'width':390,'height':844});page.get_by_role('button',name='Load broken demo').click()
    assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
    page.screenshot(path='mobile-preview.png')
    browser.close()
print('Browser smoke passed: default demo, pass switch, download, invalid input, file upload, literal HTML display, add pin, snapshot upload, mobile overflow; zero page errors/external requests')

"""Exercise the LuCI view on mobile with mocked RPC and DOM helpers."""
from pathlib import Path
from playwright.sync_api import sync_playwright
import shutil
with sync_playwright() as p:
    browser = p.chromium.launch(executable_path=shutil.which('chromium'))
    page = browser.new_page(viewport={'width':360, 'height':800})
    page.set_default_timeout(2200)
    page.set_content('<body></body>')
    page.add_style_tag(content=Path('src/design.css').read_text())
    page.evaluate("""() => {
      window.L={media:()=>'/hornet',resource:x=>x,hasViewPermission:()=>true};
      window._=s=>s;
      window.view=window.baseclass={extend:o=>o};
      window.rpc={declare:()=>async (id,on)=>{window.last=[id,on];return {saved:true}}};
      window.E=(name,attrs={},kids=[])=>{
        let el=document.createElement(name);
        Object.entries(attrs).forEach(([k,v])=>typeof v==='function'?el.addEventListener(k,v):el.setAttribute(k,v));
        el.append(...[kids].flat());return el;
      };
    }""")
    for name in ('design','block'):
        page.evaluate('() => { window.'+name+'=(function(){'+Path('src/'+name+'.js').read_text()+'})(); }')
    page.evaluate("""() => document.body.append(block.render({services:[{id:'youtube',category:'stream',name:'YouTube'}],ads_enabled:false}))""")
    assert page.locator('.hab-levels select').count()==0
    panel=page.locator('.hab-levels')
    assert not panel.is_visible()
    page.locator('.hab-switch-label input').click()
    assert panel.is_visible()
    assert panel.locator('.hab-primary').first.inner_text()=='Balanced'
    panel.locator('summary').click()
    for key,mask in [('Basic','1000'),('Strict','1111'),('Balanced','1110')]:
        panel.get_by_text(key,exact=True).click()
        assert panel.evaluate("el=>Array.from(el.querySelectorAll('input'),x=>+x.checked).join('')")==mask
    panel.locator('input').last.click()
    panel.get_by_text('Save changes').click()
    assert page.evaluate('window.last')==['profile:balanced:1111',True]
    panel.get_by_text('Reset').click()
    panel.get_by_text('Save changes').click()
    assert page.evaluate('window.last')==['profile:balanced:1110',True]
    assert panel.evaluate("el=>el.scrollWidth<=el.clientWidth+1")
    page.evaluate("""()=>{
      document.documentElement.dataset.darkmode='true';
      document.body.style='background:#090d12;font:14px Arial;margin:12px';
      const services=[{id:'youtube',category:'stream',name:'YouTube'},{id:'tiktok',category:'social',name:'TikTok'},{id:'instagram',category:'social',name:'Instagram'}];
      document.body.replaceChildren(block.render({services,ads_enabled:true,level:'balanced'}))
    }""")
    for width in [320,390,1320]:
        page.set_viewport_size({'width':width,'height':980})
        assert page.evaluate("document.body.scrollWidth<=innerWidth")
        page.screenshot(path='/tmp/services'+str(width)+'.png')
    page.get_by_placeholder('Search services').fill('tik')
    page.locator('.hab-services input').click()
    assert page.evaluate('window.last')==['tiktok',True]
    page.get_by_role('button',name='Blocked 1').click()
    assert page.locator('.hab-services .hab-row').count()==1
    page.locator('.hab-category').nth(4).click()
    page.once('dialog',lambda d:d.dismiss())
    page.get_by_text('Block category',exact=True).click()
    assert page.evaluate('window.last')==['tiktok',True]
    page.once('dialog',lambda d:d.accept())
    page.get_by_text('Block category',exact=True).click()
    assert page.evaluate('window.last')==['social',True]
    assert page.locator('.hab-services [data-blocked=true]').count()==2
    print('Mobile UI, search, blocked filter, category confirmation OK')
    page.evaluate("""async()=>{
      window.uci={load:async()=>{},get:()=>[]};L.toArray=x=>x||[];
      window.data=['good.test\\n','# old\\nold.test\\n'];
      window.fs={read_direct:async f=>data[+f.endsWith('blocklist')],write:async(f,s)=>{data[+f.endsWith('blocklist')]=s},exec_direct:async()=>{window.reloaded=true}};
      window.rpc.declare=()=>async()=>({services:[{id:'youtube',name:'YouTube',category:'stream'}]});
    }""")
    page.evaluate('() => { window.block=(function(){'+Path('src/block.js').read_text()+'})(); }')
    page.evaluate('async()=>document.body.replaceChildren(block.render(await block.load()))')
    tabs=page.locator('.hab-tabs button')
    tabs.nth(2).click()
    area=page.locator('.hab-editor')
    for width in [320,390,1320]:
        page.set_viewport_size({'width':width,'height':920})
        assert page.evaluate('document.body.scrollWidth<=innerWidth')
        page.screenshot(path='/tmp/dom'+str(width)+'.png')
    def add(d):
        area.get_by_placeholder('example.com').fill(d)
        area.locator('form button').click()
    add('GOOD.TEST.')
    assert 'priority' in area.inner_text()
    add('old.test')
    assert 'Already listed' in area.inner_text()
    page.once('dialog',lambda d:d.accept())
    area.locator('input[type=file]').set_input_files({'name':'domains.txt','mimeType':'text/plain','buffer':b'old.test\ngood.test\nnew.test\nNew.Test\n!\n'})
    area.get_by_text('Save changes').click()
    assert page.evaluate('data[1]')=='new.test\n# old\nold.test\n'
    assert page.evaluate('reloaded')
    with page.expect_download() as download:
        area.get_by_text('Export').click()
    assert download.value.path().read_text()==page.evaluate('data[1]')
    page.once('dialog',lambda d:d.accept())
    area.get_by_label('Remove old.test').click()
    area.get_by_text('Save changes').click()
    assert 'old.test' not in page.evaluate('data[1]')
    tabs.nth(1).click()
    area.get_by_text('Edit as text').click()
    area.locator('textarea').fill('good.test\nnew.test')
    page.once('dialog',lambda d:d.accept())
    area.get_by_text('Save changes').click()
    assert page.evaluate('data[0]')=='good.test\nnew.test\n'
    area.locator('textarea').fill('extra.test')
    page.evaluate("data[1]='remote.test'")
    page.once('dialog',lambda d:d.accept())
    area.get_by_text('Save changes').click()
    assert 'Refresh before' in area.inner_text()
    assert page.evaluate('data[0]')=='good.test\nnew.test\n'
    print('Tabs, priority, import/export, removal, stale edits OK')
    page.evaluate('async()=>document.body.replaceChildren(block.render(await block.load()))')
    page.get_by_text('Schedules',exact=True).click()
    page.get_by_text('Add schedule',exact=True).click()
    assert '22:00 – 07:00 (+1)' in page.locator('.hab-clock').inner_text()
    page.get_by_text('Remove',exact=True).click()
    assert '22:00 – 07:00' not in page.locator('.hab-clock').inner_text()
    page.evaluate('() => { window.checker=(function(){'+Path('src/checker.js').read_text()+'})();document.body.replaceChildren(checker.render()) }')
    page.evaluate('''()=>{fs.read_direct=async f=>f.endsWith('.json')?JSON.stringify({adblock_status:'enabled'}):'good.test';
       fs.exec_direct=async()=> 'in active blocklist\\n  - no match\\nin backups\\n  + good.test'}''')
    page.get_by_placeholder('example.com').fill('GOOD.test.')
    page.get_by_text('Check domain',exact=True).click()
    assert 'Allowlist · No active match' in page.locator('[role=status]').inner_text()
    page.evaluate('''()=>fs.exec_direct=async()=> 'in active blocklist\\n  + example.test' ''')
    page.get_by_placeholder('example.com').fill('example.test')
    page.get_by_text('Check domain',exact=True).click()
    assert 'Blocklist match' in page.locator('[role=status]').inner_text()
    print('Schedule editor and Domain Checker OK')
    browser.close()

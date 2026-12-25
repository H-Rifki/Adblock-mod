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
    assert page.locator('select').count()==0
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
    print('Mobile UI OK')
    browser.close()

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
    page.evaluate("""() => {
        Object.assign(L,{bind:(fn,o)=>fn.bind(o),toArray:x=>x||[],resolveDefault:x=>x});
        String.prototype.format=function(s){return this.replace('%s',s)};
        window.sel=['certpl','adaway'];
        window.run={active_feeds:['certpl','adaway'],adblock_status:'enabled'};
        window.poll={add:f=>window.tick=f};
        window.fs={read_direct:async()=>JSON.stringify(run),exec_direct:async (cmd,argv)=>window.action=argv[0]};
        window.dom={callClassMethod:async()=>window.saved=sel.slice()};
        window.ui={changes:{apply:async()=>{}}};
        window.widgets={};
        window.form={Map:class {
          section(){return {tab(){},taboption(){return {value(){},depends(){},getUIElement(){return {
            getValue:()=>sel,setValue:v=>sel=v
          }}}}}}
          async render(){return E('div',{class:'cbi-map'},[E('li',{'data-tab':'feeds'},E('a',{click:()=>window.visited=true},'Feed Selection'))])}
        }};
    }""")
    for name in ('design','overview'):
        page.evaluate('() => { window.'+name+'=(function(){'+Path('src/'+name+'.js').read_text()+'})(); }')
    page.evaluate("""async () => {
        const catalog=Object.fromEntries(['certpl','adaway','adguard_tracking','oisd_big'].map(k=>[k,{size:'M',descr:'general'}]));
        document.body.append(await overview.render(['',JSON.stringify(catalog),'']));
        await tick();
    }""")
    tile=page.locator('.hab-feed-tile')
    panel=page.locator('#hab-feed-panel')
    assert not panel.is_visible() and tile.locator('strong').inner_text()=='2'
    assert page.locator('.hab-metric').evaluate_all('els=>new Set(els.map(e=>e.offsetTop)).size')==1
    tile.click()
    assert panel.locator('input').count()==4
    panel.get_by_text('Manage All Feeds').click()
    assert page.evaluate('window.visited')
    panel.get_by_text('Reset Default Feeds').click()
    assert page.evaluate('sel')==['certpl','adaway']
    panel.locator('input').first.click()
    assert page.evaluate('sel.includes("adaway") && sel.includes("adguard_tracking")')
    page.once('dialog',lambda d:d.accept())
    panel.get_by_text('Reset Default Feeds').click()
    assert page.evaluate('!window.saved')
    panel.get_by_text('Apply',exact=True).click()
    assert page.evaluate('window.saved')==['adguard_tracking','certpl','oisd_big']
    assert page.evaluate('window.action')=='restart'
    page.evaluate("""async()=>{run={active_feeds:['-'],adblock_status:'error'};await tick()}""")
    assert tile.locator('strong').inner_text()=='0'
    tile.click()
    assert not panel.is_visible()
    page.evaluate('L.hasViewPermission=()=>false')
    tile.click()
    assert panel.locator('input:enabled').count()==0
    assert panel.get_by_text('Apply',exact=True).is_disabled()
    print('Feed panel OK')
    browser.close()

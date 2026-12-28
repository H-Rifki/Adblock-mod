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
        window.ui={changes:{apply:()=>{window.action='waiting';setTimeout(()=>document.dispatchEvent(new Event('uci-applied')),40)}}};
        window.uci={get:(p,s,k)=>k==='adb_feed'?sel:'1',set:(p,s,k,v)=>window.saved=v,save:async()=>{}};window.widgets={};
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
    assert not panel.is_visible() and tile.locator('strong').inner_text()=='2 / 2'
    assert page.locator('.hab-metric').evaluate_all('els=>new Set(els.map(e=>e.offsetTop)).size')==1
    tile.click()
    assert panel.locator('input').count()==4
    page.evaluate("L.url=(...a)=>{window.visited=a.at(-1);return '#'}")
    panel.get_by_text('Manage All Feeds').click()
    assert page.evaluate('window.visited')=='settings'
    panel.get_by_text('Reset Default Feeds').click()
    assert page.evaluate('sel')==['certpl','adaway']
    panel.locator('input').first.click()
    assert panel.locator('input:checked').count()==3
    page.once('dialog',lambda d:d.accept())
    panel.get_by_text('Reset Default Feeds').click()
    assert page.evaluate('!window.saved')
    panel.get_by_text('Apply',exact=True).click()
    assert page.evaluate('window.saved')==['adguard_tracking','certpl','oisd_big']
    page.wait_for_function("window.action==='restart'")
    page.evaluate("""async()=>{run={active_feeds:['-'],adblock_status:'error'};await tick()}""")
    assert tile.locator('strong').inner_text()=='0 / 2'
    tile.click()
    assert not panel.is_visible()
    page.evaluate('L.hasViewPermission=()=>false')
    tile.click()
    assert panel.locator('input:enabled').count()==0
    assert panel.get_by_text('Apply',exact=True).is_disabled()
    page.evaluate("""async()=>{
       document.documentElement.dataset.darkmode='true';
       document.body.style='background:#090d12;font:14px Arial;margin:12px';
       window.uci={get:(p,s,k)=>['adb_report','adb_enabled'].includes(k)?'1':undefined,set:()=>{}};
       L.hasViewPermission=()=>true;
       run={active_feeds:['certpl','adguard_tracking','oisd_big'],feed_health:'certpl=updated adguard_tracking=restored oisd_big=failed',adblock_status:'enabled',blocked_domains:'405 482',dns_backend:'dnsmasq (2.93-r4), /tmp/dnsmasq.long, 37.53 MB',last_run:'mode: retry, 2026-12-28T01:04:37+08:00, duration: 0m 17s, 1216 MB'};
       fs.exec_direct=async(cmd,args)=>{window.action=args[0];return args[0]==='dashboard'?['backup 3 4200000 1798430000','event 1798430000 retry 405482','dns 210 42 1798430000','hours '+Array.from({length:24},(_,i)=>i%5).join(' '),'top example.net 12'].join(String.fromCharCode(10)):'3 0'};
       document.body.replaceChildren(await overview.render(['','{}','',{}, {level:'balanced',ads_enabled:true}]));
       await tick();
    }""")
    assert page.locator('.hab-toolbar button').evaluate_all("els=>els.map(b=>b.getAttribute('aria-label'))")==['Reload','Domain Checker','Notifications','Settings']
    assert page.locator('.hab-toolbar button[data-alert=true]').count()==1
    for width in [320,360,412,1280]:
        page.set_viewport_size({'width':width,'height':800})
        assert page.evaluate("document.body.scrollWidth<=innerWidth")
    page.set_viewport_size({'width':360,'height':800})
    page.evaluate("async()=>{window.prev=run.feed_health;run.feed_health='certpl=updated';await tick()}")
    assert page.locator('#status svg').evaluate("s=>getComputedStyle(s).animationName")=='habGlow'
    page.evaluate("document.documentElement.dataset.performance='true'")
    assert page.locator('#status svg').evaluate("s=>getComputedStyle(s).animationName")=='none'
    page.evaluate("async()=>{delete document.documentElement.dataset.performance;run.feed_health=prev;await tick()}")
    assert not page.locator('.hab-chart').count()
    for label in ['Blocked Services ›','DNS statistics','DNS Report','Activity log','Controls','Suspend','Settings ›']:
        assert not page.get_by_text(label,exact=True).count(),label
    for label in ['Advanced information','Appearance','Feed health','Auto recovery']:
        assert page.get_by_text(label,exact=True).is_visible(),label
    picker=page.locator('.hab-picker')
    menu=page.locator('.hab-pop')
    assert picker.inner_text()=='Balanced' and not menu.is_visible()
    assert not page.locator('.hab-options').count()
    assert page.locator('.hab-badge').all_inner_texts()==['Updated','Restored','Failed']
    assert page.locator('.hab-feed-tile strong').inner_text()=='2 / 3'
    assert page.locator('.hab-metric').first.inner_text().find('405,482')>=0
    for width in [320,390,1360]:
        page.set_viewport_size({'width':width,'height':870})
        assert page.evaluate("document.body.scrollWidth<=innerWidth")
        page.screenshot(path='/tmp/overview'+str(width)+'.png')
        picker.click()
        assert menu.is_visible()
        assert menu.evaluate('el=>{const r=el.getBoundingClientRect();return r.left>=0&&r.right<=innerWidth&&el.contains(document.elementFromPoint(r.left+25,r.bottom-32))}')
        assert all(x in menu.inner_text() for x in ['463','499','45,923'])
        page.screenshot(path='/tmp/picker'+str(width)+'.png')
        page.keyboard.press('Escape')
        assert not menu.is_visible()
    def choose(key):
        picker.click()
        menu.locator('[data-key='+key+']').click()
    choose('basic')
    assert picker.inner_text()=='Basic' and page.evaluate('last')==['profile:basic:1000',True]
    page.once('dialog',lambda d:d.dismiss())
    choose('strict')
    assert picker.inner_text()=='Basic' and page.evaluate('last')==['profile:basic:1000',True]
    page.once('dialog',lambda d:d.accept())
    choose('strict')
    assert picker.inner_text()=='Strict' and page.evaluate('last')==['profile:strict:1111',True]
    choose('balanced')
    assert picker.inner_text()=='Balanced' and page.evaluate('last')==['profile:balanced:1110',True]
    page.get_by_text('Backup now',exact=True).click()
    assert page.get_by_text('Backup · 3 OK · 0 Failed',exact=True).is_visible()
    page.once('dialog',lambda d:d.accept())
    page.get_by_text('Restore now',exact=True).click()
    assert page.evaluate("window.action")=='restore'
    print('Feed panel and dashboard OK')
    switch=page.get_by_role('switch',name='Enable Adblock')
    assert switch.is_checked() and not page.locator('.cbi-map').count()
    page.once('dialog',lambda d:d.dismiss())
    switch.click()
    assert switch.is_checked()
    page.once('dialog',lambda d:d.accept())
    switch.click()
    assert not switch.is_checked() and page.evaluate('last')==[':power',False]
    page.evaluate("async()=>{run.adblock_status='disabled';await tick()}")
    assert tile.locator('strong').inner_text()=='—'
    choose('basic')
    assert not switch.is_checked() and picker.inner_text()=='Basic'
    switch.click()
    assert page.evaluate('last')==[':power',True]
    page.evaluate("async()=>{run.adblock_status='enabled';await tick()}")
    assert switch.is_checked() and switch.is_enabled()
    page.evaluate('''() => {
      form.Map=class {
       constructor(){this.tabs=[]}
       section(){return {tab:(id,title)=>this.tabs.push([id,title]),taboption:(group,type,id)=>{if(id==='adb_enabled')throw Error('duplicate switch');return {value(){},depends(){}}}}}
       async save(){window.savedMap=true}
       async render(){return E('div',{class:'cbi-map'},E('ul',{class:'cbi-tabmenu'},this.tabs.map(([id,title])=>E('li',{'data-tab':id},E('a',{click:e=>{
         document.querySelectorAll('li').forEach(li=>li.className='');e.target.parentElement.className='cbi-tab';window.selected=id;
       }},title)))))}
      }
      location.hash='feeds';
    }''')
    page.evaluate('async()=>{const settings=(function(){'+Path('src/settings.js').read_text()+'})();document.body.replaceChildren(await settings.render(["","{}",""]))}')
    picker=page.locator('.hab-section select')
    assert picker.locator('option').count()==6 and picker.input_value()=='feeds'
    for key in ['general','additional','adv_dns','adv_report','adv_email','feeds']:
        picker.select_option(key)
        assert page.evaluate('selected')==key
    for label,action in [('Save & Reload','reload'),('Save & Restart','restart')]:
        page.get_by_text(label,exact=True).click()
        page.wait_for_function('x=>savedMap && window.action===x',arg=action)
    print('Power, cancel, stats, Settings picker and save actions OK')
    browser.close()

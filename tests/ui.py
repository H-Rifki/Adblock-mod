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
    page.locator('.hab-hero .hab-switch-label input').click()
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
    # Read the catalog from the package we are about to ship.
    import tarfile
    with tarfile.open(next(Path('dist').glob('*.ipk'))) as ipk:
        with tarfile.open(fileobj=ipk.extractfile('./data.tar.gz')) as files:
            catalog=[dict(zip(['id','category','name'],line.split(chr(9))[:3])) for line in files.extractfile('./usr/share/hornet-adblock/services.tsv').read().decode().splitlines()]
    assert len(catalog)==145
    page.evaluate('c=>window.catalog=c',catalog)
    page.evaluate("""()=>{
      window.rpc.declare=()=>async()=>({services:catalog,adblock_enabled:true,filter_status:'enabled',
         applied_schedule:'tiktok',telegram_firewall:'inactive'});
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
    # Exercise selection after focus leaves the button, including Hornet's generic skin.
    import os
    page.evaluate("document.body.id='maincontent'")
    theme=os.getenv('HORNET_CSS')
    sheet=page.add_style_tag(content=Path(theme).read_text() if theme else
        '#maincontent .btn:not(.hab-primary){background:#303641;color:white;border:1px solid gray}')
    tabs=page.locator('.hab-tabs button')
    def check_group(group, selected):
        page.evaluate("document.activeElement.blur()")
        actual=group.evaluate_all("""buttons=>buttons.map(b=>{
          const css=getComputedStyle(b);
          return [b.getAttribute('aria-pressed'),css.backgroundColor,css.color,
            b.scrollWidth<=b.clientWidth+1];
        })""")
        for i,state in enumerate(actual):
            expected=['true','rgb(255, 186, 56)','rgb(33, 22, 5)',True] if i in selected else ['false','rgb(48, 54, 65)','rgb(245, 247, 250)',True]
            assert state==expected,(i,state,expected)
    for i in [0,1,2,3]:
        tabs.nth(i).click()
        check_group(tabs,{i})
    service=page.locator('select[aria-label=Service]')
    section=page.locator('.hab-mode')
    assert section.is_hidden()
    assert page.get_by_text('Add schedule',exact=True).is_disabled()
    page.evaluate('''()=>{
      const sel=document.querySelector('select[aria-label=Service]');
      for(const s of catalog){
        sel.value=s.id;sel.dispatchEvent(new Event('change'));
        const box=document.querySelector('.hab-mode');
        if(box.hidden||box.querySelector('small').textContent!==s.name||
            box.querySelector('select').hidden!==(s.id!=='telegram')||
            box.querySelector('.hab-dns-mode').hidden!==(s.id==='telegram'))throw Error(s.id);
      }
    }''')
    service.select_option('tiktok')
    assert 'DNS schedule applied' in section.inner_text()
    service.select_option('youtube')
    assert 'Telegram' not in section.inner_text()
    print('All 145 catalog selections passed')
    days=page.locator('.hab-days button')
    picked=set(range(5))
    check_group(days,picked)
    for i in [1,3,4,5,0,2,5,1,3,4,0,2]:
        days.nth(i).click()
        picked.symmetric_difference_update({i})
        check_group(days,picked)
        assert days.nth(i).evaluate("el=>getComputedStyle(el,'::before').content.includes('✓')")==(i in picked)
    assert picked==set(range(5))

    page.get_by_text('Add schedule',exact=True).click()
    assert '22:00 – 07:00 (+1)' in page.locator('.hab-clock').inner_text()
    assert 'Sun Mon Tue Wed Thu' in page.locator('.hab-schedule-rule').inner_text()
    for mode in ['false','true']:
        page.evaluate('v=>document.documentElement.dataset.darkmode=v',mode)
        for width in [320,349,360,390,412,1280]:
            page.set_viewport_size({'width':width,'height':900})
            check_group(tabs,{3})
            check_group(days,picked)
            assert page.locator('.hab-schedule-rule button').evaluate("""b=>{
              const r=document.createRange();r.selectNodeContents(b);
              return r.getClientRects().length===1&&b.getBoundingClientRect().right<=innerWidth;
            }""")
            assert page.evaluate("document.body.scrollWidth<=innerWidth")
            if theme and width==349 and mode=='true':
                page.screenshot(path='/tmp/hornet-rc2.png')
    print('Selection colors, day checks, mobile Remove and light/dark layouts OK')

    page.get_by_text('Remove',exact=True).click()
    assert '22:00 – 07:00' not in page.locator('.hab-clock').inner_text()
    page.evaluate('''()=>{
      window.savedRules=[];
      window.uci={...uci,get:(p,s,k)=>k==='adb_schedule'?savedRules:'0',save:async()=>{},set:(p,s,k,v)=>{savedRules=v.slice()}};
      window.ui={changes:{apply:()=>document.dispatchEvent(new Event('uci-applied'))}};
    }''')
    assert section.is_hidden()
    service.select_option('youtube')
    for toggles,wanted in [([2,4,5],{0,1,3,5}),([0,1,2,3,4,5,6],{2,4,6})]:
        for i in toggles:
            days.nth(i).click()
        check_group(days,wanted)
        page.get_by_text('Add schedule',exact=True).click()
    page.once('dialog',lambda d:d.accept())
    page.locator('.hab-clock').get_by_text('Save changes',exact=True).click()
    page.wait_for_function("savedRules.length===2")
    assert page.evaluate('savedRules')==['youtube:0135:1320:420','youtube:246:1320:420']
    page.evaluate('async()=>document.body.replaceChildren(block.render(await block.load()))')
    page.get_by_text('Schedules',exact=True).click()
    assert 'Sun Mon Wed Fri' in page.locator('.hab-schedule-rule').first.inner_text()
    assert 'Tue Thu Sat' in page.locator('.hab-schedule-rule').last.inner_text()
    assert section.is_hidden()
    assert page.locator('.hab-schedule-rule button').first.is_enabled()
    service.select_option('youtube')
    page.get_by_label('24 Hours').check()
    assert page.get_by_label('Start',exact=True).is_disabled()
    page.get_by_text('Add schedule',exact=True).click()
    assert '24 Hours' in page.locator('.hab-schedule-rule').last.inner_text()
    service.select_option('telegram')
    level=page.locator('select[aria-label="Blocking Mode"]')
    assert level.input_value()=='enhanced'
    level.select_option('strict')
    page.evaluate("uci.set=(p,s,k,v)=>{if(k==='adb_schedule')savedRules=v.slice();else window.savedMode=v}")
    page.once('dialog',lambda d:d.accept())
    page.locator('.hab-clock').get_by_text('Save changes',exact=True).click()
    page.wait_for_function("window.savedMode==='strict'")
    assert page.evaluate("savedRules[2]")=='youtube:01234:0:1440'
    page.get_by_text('Add schedule',exact=True).click()
    assert 'Schedule' in section.inner_text()
    page.locator('.hab-schedule-rule button').last.click()
    assert service.input_value()=='' and section.is_hidden()
    page.evaluate("catalog.find(s=>s.id==='telegram').enabled=true")
    service.select_option('telegram')
    page.get_by_text('Add schedule',exact=True).click()
    page.locator('.hab-schedule-rule button').last.click()
    assert section.is_visible() and 'Manual block' in section.inner_text()
    service.select_option('4chan')
    assert 'Telegram' not in section.inner_text() and level.is_hidden()
    sheet.evaluate('el=>el.remove()')
    print('Saved day selection round trip OK')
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
    page.evaluate("""()=>{
        window.writeGuard=async(id,on)=>{
          if(id.startsWith('learn:')){
            const keys=id==='learn:all'?['tiktok','youtube']:[id.slice(6)];
            const list=new Set(prefs.adb_ipguard||[]);
            for(const key of keys)if(on)list.add(key);else list.delete(key);
            if(list.size)prefs.adb_ipguard=[...list];else delete prefs.adb_ipguard;
          }else if(id===':video')prefs.adb_video=on?'1':'0';
          else if(id.startsWith('mode:'))prefs.adb_telegram=id.slice(5);
          return {saved:true}
        };
        window.rpc.declare=spec=>spec.method==='set'?writeGuard:async()=>({});
        window.prefs={adb_enabled:'1'};
        window.uci={unload:()=>{},load:async()=>{},get:(p,s,k)=>prefs[k],set:(p,s,k,v)=>prefs[k]=v,unset:(p,s,k)=>delete prefs[k],save:async()=>{}};
        window.ui={changes:{apply:()=>document.dispatchEvent(new Event('uci-applied'))}};
        window.applied=0;ui.changes.apply=()=>{applied++};
    }""")
    page.evaluate('() => { window.block=(function(){'+Path('src/block.js').read_text()+'})(); }')
    page.evaluate("""()=>{
        const services=['tiktok','youtube','telegram'].map(id=>({id,name:id,category:'stream',enabled:id==='tiktok'}));
        document.body.replaceChildren(block.render({services,adblock_enabled:true,filter_status:'enabled',applied_manual:'tiktok',guarding:'tiktok',drops:'tiktok=8',applied_schedule:'youtube'}));
    }""")
    assert '8 drops' in page.locator('.hab-services').inner_text()
    assert 'Scheduled' in page.locator('.hab-services').inner_text()
    page.locator('.hab-auto summary').click()
    picker=page.locator('.hab-auto select').first
    picker.select_option('tiktok')
    enable=page.locator('.hab-auto input')
    page.once('dialog',lambda d:d.dismiss())
    enable.click()
    assert not enable.is_checked()
    page.on('dialog',lambda d:d.accept())
    enable.click()
    assert page.evaluate('prefs.adb_ipguard')==['tiktok']
    assert picker.input_value()=='tiktok'
    enable.click()
    assert not enable.is_checked() and picker.input_value()=='tiktok'
    assert page.locator('.hab-auto').evaluate('el=>el.open')
    assert page.evaluate('applied')==0
    enable.click()
    picker.select_option('')
    enable.click()
    assert sorted(page.evaluate('prefs.adb_ipguard'))==['tiktok','youtube']
    enable.click()
    assert page.evaluate('prefs.adb_ipguard') is None
    picker.select_option('telegram')
    page.locator('.hab-auto select').last.select_option('strict')
    assert page.evaluate('prefs.adb_telegram')=='strict'
    print('Services IP controls, cancellation, reload, scheduled status and drops OK')
    page.evaluate("""()=>{
      window.snap={filter_status:'enabled',applied_manual:'tiktok',adblock_enabled:true,video_hits:'4',drops:'tiktok=17'};
      window.rpc.declare=spec=>spec.method==='get'?async()=>({...snap}):writeGuard;
      window.setInterval=fn=>{window.tick=fn;return 77};
    }""")
    page.evaluate('() => { window.block=(function(){'+Path('src/block.js').read_text()+'})(); }')
    page.evaluate("""()=>{
      const services=['telegram','tiktok','reddit'].map(id=>({id,name:id,category:'stream',enabled:id==='tiktok'}));
      document.body.replaceChildren(block.render({services,...snap}));
    }""")
    rows=page.locator('.hab-services .hab-row')
    for value in ['tiktok telegram','tiktok']:
        rows.filter(has_text='telegram').locator('input').click()
        page.evaluate("async()=>{snap.filter_status='running';snap.applied_manual='';await tick()}")
        assert rows.filter(has_text='Pending').count()==1
        assert 'Pending' in rows.filter(has_text='telegram').inner_text()
        assert '17 drops' in rows.filter(has_text='tiktok').inner_text()
        assert '4 drops' in rows.filter(has_text='tiktok').inner_text()
        assert 'Allowed' in rows.filter(has_text='reddit').inner_text()
        page.evaluate("async value=>{snap.filter_status='enabled';snap.applied_manual=value;await tick()}",value)
        assert rows.filter(has_text='Pending').count()==0
    page.locator('.hab-auto summary').click()
    page.locator('.hab-auto select').first.select_option('tiktok')
    page.locator('.hab-auto button').click()
    assert page.evaluate('prefs.adb_video')=='1'
    print('PASS isolated Pending on block/unblock and Video + LIVE toggle')
    browser.close()

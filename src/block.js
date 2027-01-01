'use strict';
'require view';
'require rpc';
'require fs';
'require uci';
'require ui';
'require hornet-adblock.design as design';

const tr=design.tr;
const getState = rpc.declare({ object: 'hornet.adblock', method: 'get', expect: { '': {} }, reject: true });
const setState = rpc.declare({
	object: 'hornet.adblock', method: 'set', params: ['id', 'enabled'], expect: { '': {} }, reject: true
});

const groups = [
	['browser', tr('Browser'), '◎'], ['stream', tr('Stream'), '▶'],
	['gaming', tr('Gamers'), '◆'], ['shop', tr('Shop'), '▣'],
	['social', tr('Social & Chat'), '◉'], ['ai', tr('AI'), '✦'],
	['cloud', tr('Cloud'), '☁'], ['other', tr('Other'), '⋯']
];
const errors = {
	busy: tr('Adblock is updating. Try again when it finishes.'),
	service_disabled: tr('Enable the Adblock service in System → Startup first.'),
	storage: tr('Could not write the selection.'),
	config: tr('Could not enable Adblock.'),
	reload: tr('Adblock could not reload. The change was rolled back.'),
	invalid: tr('This service is not valid.'),
	invalid_domain: tr('Enter a valid domain such as example.com.')
};

const files=['/etc/adblock/adblock.allowlist','/etc/adblock/adblock.blocklist'];
const readLists=()=>Promise.all(files.map(file=>fs.read_direct(file)));
const limit=100000;
const bytes=s=>new TextEncoder().encode(s).length;
const key=line=>line.trim().split(/\s+/)[0].toLowerCase().replace(/\.$/,'');
const names=text=>new Set(text.split('\n').map(key).filter(d=>d&&!d.startsWith('#')));

// Hornet's generic .btn skin overrides aria-pressed colors.
function choice(label,click){
 return E('button',{type:'button',class:'hab-btn hab-choice',click},label);
}
function workspace(services,state,loaded,locked){
 const labels=['Services','Allowlist','Blocklist','Schedules'].map(tr);
 const tabs=E('div',{class:'hab-tabs',role:'group','aria-label':tr('Blocked Services')});
 const panel=E('div',{class:'hab-domains'});
 const buttons=labels.map((label,i)=>choice(label,()=>open(i)));
 tabs.append(...buttons);
 let active=0,busy=false,dirty=false;
 let base=loaded;
 function counts(){
  buttons.forEach((b,i)=>{
   b.setAttribute('aria-pressed',String(i===active));
   b.disabled=busy;
   b.replaceChildren(document.createTextNode(labels[i]));
   if(i&&i<3&&base)b.append(E('span',{},String(names(base[i-1]).size)));
  });
 }
 function open(i){
  if(locked()||busy||i===active||dirty&&!confirm(tr('Discard unsaved changes?')))return;
  dirty=false;active=i;counts();services.hidden=!!i;panel.hidden=!i;
  panel.replaceChildren();
  if(!i)return;
  if(i===3){schedule();return}
  if(!base){panel.append(E('p',{},tr('Cannot read domain lists. Refresh to retry.')));return}
  editor(i-1);
 }
 function schedule(){
  const choices=state.services.filter(s=>/^[a-z0-9_-]+$/.test(s.id)).sort((a,b)=>a.name.localeCompare(b.name));
  const service=E('select',{'aria-label':tr('Service')},choices.map(s=>E('option',{value:s.id},s.name)));
  service.prepend(E('option',{value:''},tr('Select an app or website')));service.value='';
  const days=['Sun','Mon','Tue','Wed','Thu','Fri','Sat'].map((label,i)=>{
   const b=choice(tr(label),()=>{
    b.setAttribute('aria-pressed',String(b.getAttribute('aria-pressed')!=='true'));
    note.textContent=dirty?tr('Unsaved changes'):'';
   });
   b.setAttribute('aria-pressed',String(i<5));return b;
  });
  const [start,end]=['22:00','07:00'].map((value,i)=>E('input',{type:'time',value,'aria-label':tr(i?'End':'Start')}));
  const minutes=v=>v?Number(v.slice(0,2))*60+Number(v.slice(3)):NaN;
  const time=v=>String(Math.floor(v/60)).padStart(2,'0')+':'+String(v%60).padStart(2,'0');
  const rules=L.toArray(uci.get('adblock','global','adb_schedule')).slice();
  const list=E('div'),note=E('p',{role:'status'});
  const full=E('input',{type:'checkbox',class:'hab-switch','aria-label':tr('24 Hours')});
  const mode=E('select',{'aria-label':tr('Blocking Mode')},[
   E('option',{value:'standard'},'Standard · DNS'),
   E('option',{value:'enhanced'},'Enhanced · DNS + IPv4 / IPv6'),
   E('option',{value:'strict'},'Strict · Enhanced + conntrack')
  ]);
  let configured=uci.get('adblock','global','adb_telegram');
  mode.value=['standard','enhanced','strict'].includes(configured)?configured:'enhanced';
  configured=mode.value;
  const live=E('div',{class:'hab-mode-state',role:'status'});
  const configuredIds=uci.get('adblock','global','adb_ipguard');
  const learners=new Set(Array.isArray(configuredIds)?configuredIds:[]);
  let learningDirty=false;
  const learn=E('input',{type:'checkbox','aria-label':'Learn IPs'});
  const app=E('small'),basic=E('div',{class:'hab-dns-mode'},[
   E('label',{},[learn,' '+tr('Learn IPs')]),
   E('small',{},tr('Enable while allowed. Router DNS can learn shared IPs for one hour. Blocking can affect other sites. Requires dnsmasq nftset.'))
  ]);
  learn.onchange=()=>{
   if(!L.hasViewPermission()||busy||!service.value||service.value==='telegram')return updateMode();
   if(learn.checked)learners.add(service.value);else learners.delete(service.value);
   learningDirty=dirty=true;note.textContent=tr('Unsaved changes');draw();
  };
  const section=E('div',{class:'hab-mode'},[E('strong',{},tr('Blocking Mode')),app,mode,basic,live]);
  const manual=id=>state.services.some(x=>x.id===id&&x.enabled);
  const scheduled=id=>rules.some(x=>x.startsWith(id+':'));
  const firewall={inactive:'Firewall inactive',standard:'DNS only',enhanced:'IPv4 + IPv6 active',
   strict:'IP rules active · cleanup requested',limited:'IP rules active · conntrack unavailable',
   unavailable:'nft unavailable',failed:'Rule installation failed',cleanup_failed:'Rule removal failed',missing:'Rules missing'};
  let snapshot=state,reading=false;
  function updateMode(){
   const id=service.value;
   section.hidden=!id;
   add.disabled=!id||busy||!L.hasViewPermission();
   if(!id)return;
   const tg=id==='telegram';
   mode.hidden=!tg;basic.hidden=tg;learn.checked=learners.has(id);
   app.textContent=choices.find(x=>x.id===id)?.name||'';
   const running=snapshot?.filter_status==='enabled';
   const applied=running&&(snapshot?.applied_schedule||'').split(/\s+/).includes(id);
   const source=manual(id)?'Manual block':scheduled(id)?'Schedule':'No rule';
   const fw=snapshot?.telegram_firewall;
   const active=tg&&['enhanced','strict','limited'].includes(fw);
   const info=tg?(firewall[fw]||'Status unavailable'):
    (snapshot?.guarding||'').split(/\s+/).includes(id)?'IP rules loaded':
    (snapshot?.learning||'').split(/\s+/).includes(id)?'IP learning ready':
    learners.has(id)?'Learning pending or unavailable':'DNS only';
   live.replaceChildren(E('span',{},tr(source)),E('b',{'data-active':String(active)},tr(info)));
   if(!snapshot||snapshot.adblock_enabled===false||scheduled(id)||applied)
    live.append(E('small',{},tr(!snapshot?'Status unavailable':snapshot.adblock_enabled===false?'Adblock off':
     applied?'DNS schedule applied':running?'DNS schedule inactive':'DNS status pending')));
  }
  service.onchange=()=>{updateMode();refresh()};
  async function refresh(){
   if(reading||document.hidden||!section.isConnected||section.hidden)return;
   reading=true;
   try{snapshot=await getState()}catch(e){snapshot=null}
   finally{reading=false;updateMode()}
  }
  const timer=setInterval(()=>section.isConnected?refresh():clearInterval(timer),10000);
  mode.onchange=()=>{dirty=true;note.textContent=tr('Unsaved changes');draw()};
  full.onchange=()=>{start.disabled=end.disabled=full.checked||full.disabled};
  const valid=r=>{
   const [id,d,a,b]=r.split(':');
   return /^[a-z0-9_-]+:[0-6]{1,7}:\d{1,4}:\d{1,4}$/.test(r)&&choices.some(s=>s.id===id)&&+a<1440&&(+b<1440||(+a===0&&+b===1440))&&+a!==+b;
  };
  const add=design.button(tr('Add schedule'),()=>{
   const d=days.map((b,i)=>b.getAttribute('aria-pressed')==='true'?i:'').join('');
   const r=[service.value,d,full.checked?0:minutes(start.value),full.checked?1440:minutes(end.value)].join(':');
   if(!valid(r)||rules.includes(r)){note.textContent=tr('Choose days and different times. Avoid duplicates.');return}
   rules.push(r);dirty=true;note.textContent=tr('Unsaved changes');draw();
  });
  const save=design.button(tr('Save changes'),async()=>{
   if(!rules.every(valid)||!confirm(tr('Save all pending settings and reload?')))return;
   busy=true;counts();draw();
   try{
    if(rules.length)uci.set('adblock','global','adb_schedule',rules);
    else uci.unset('adblock','global','adb_schedule');
    if(mode.value!==configured)uci.set('adblock','global','adb_telegram',mode.value);
    if(learningDirty){
     if(learners.size)uci.set('adblock','global','adb_ipguard',Array.from(learners));
     else uci.unset('adblock','global','adb_ipguard');
    }
    await uci.save();await design.applyChanges(ui);dirty=learningDirty=false;
    configured=mode.value;
    if(uci.get('adblock','global','adb_enabled')==='1'){
     try{await fs.exec_direct('/etc/init.d/adblock',['reload'])}
     catch(e){note.textContent=tr('Settings saved. Reload failed. Use Reload in Overview.');return}
    }
    note.textContent=tr('Saved');await refresh();
   }catch(e){note.textContent=e.message}finally{busy=false;counts();draw()}
  },true);
  function draw(){
   add.disabled=busy||!L.hasViewPermission();save.disabled=add.disabled||!dirty;
   for(const control of [service,mode,learn,full,...days])control.disabled=add.disabled;
   full.onchange();updateMode();
   list.replaceChildren(...rules.map((r,i)=>{
    const [id,d,a,b]=r.split(':');
    const remove=design.button(tr('Remove'),()=>{
     rules.splice(i,1);
     if(!scheduled(id)&&!manual(id)&&service.value===id)service.value='';
     dirty=true;note.textContent=tr('Unsaved changes');draw();
    });
    remove.disabled=busy||!L.hasViewPermission();
    const label=valid(r)?[
     E('strong',{},choices.find(s=>s.id===id).name+' · '+(id==='telegram'?mode.value:'DNS')),
     E('small',{},[...d].map(n=>days[n].textContent).join(' ')),
     E('small',{},+b===1440?tr('24 Hours'):time(a)+' – '+time(b)+(+a>+b?' (+1)':''))
    ]:r;
    return E('div',{class:'hab-row hab-schedule-rule'},[E('span',{},label),remove]);
   }));
  }
  panel.append(E('section',{class:'hab-box hab-clock'},[E('h3',{},tr('Scheduled blocking')),
   E('p',{},tr('Router time · Manual blocks stay active outside schedules.')),service,section,E('div',{class:'hab-days'},days),
   E('label',{class:'hab-row'},[tr('24 Hours'),full]),
   E('div',{class:'hab-quick'},[E('label',{},[tr('Start'),start]),E('label',{},[tr('End'),end])]),add,list,
   note,save]));
  draw();
 }
 function editor(index){
  const allow=index===0,other=names(base[1-index]);
  const writable=L.hasViewPermission()&&bytes(base[index])<limit;
  const box=E('section',{class:'hab-box hab-editor','data-kind':allow?'allow':'block'});
  const summary=E('aside',{class:'hab-box'}),help=E('aside',{class:'hab-box'});
  const status=E('div',{role:'status',class:'hab-note'});
  const search=E('input',{type:'search',placeholder:tr('Search domains'),'aria-label':tr('Search domains')});
  const input=E('input',{placeholder:'example.com',maxlength:254,'aria-label':tr('Domain'),autocapitalize:'none',spellcheck:'false'});
  const add=E('button',{class:'btn hab-btn hab-primary',type:'submit'},tr('Add'));
  const form=E('form',{class:'hab-add'},[input,add]);
  const area=E('textarea',{rows:9,spellcheck:'false','aria-label':tr('Edit as text')});
  const rows=E('div',{class:'hab-domainrows'});
  const pick=E('input',{type:'file',accept:'.txt,text/plain',hidden:'hidden'});
  const imp=design.button(tr('Import'),()=>pick.click());
  const exp=design.button(tr('Export'),()=>{
   const a=E('a',{download:'hornet-'+(allow?'allowlist':'blocklist')+'.txt'});
   a.href=URL.createObjectURL(new Blob([area.value],{type:'text/plain'}));a.click();
   setTimeout(()=>URL.revokeObjectURL(a.href),3000);
   note(tr('Export requested')+' · '+a.download);
  });
  const edit=design.button(tr('Edit as text'),()=>{
   area.hidden=!area.hidden;edit.textContent=tr(area.hidden?'Edit as text':'Done');
   if(!area.hidden)area.focus();draw();
  });
  const save=design.button(tr('Save changes'),commit,true);
  const total=E('small'),confirmed=new Set();
  let page=0;
  area.value=base[index];area.hidden=true;
  function note(s){status.textContent=s}
  function set(text){area.value=text;search.value='';page=0;draw();note(tr('Unsaved changes'))}
  function append(ds){
   const next=ds.join('\n')+'\n'+area.value;
   if(bytes(next)>=limit)return note(tr('List too large'));
   set(next);
  }
  function draw(){
   dirty=area.value!==base[index].replace(/\r\n?/g,'\n');
   const items=names(area.value),q=search.value.trim().toLowerCase();
   const visible=[...items].filter(d=>d.includes(q));
   total.textContent=String(items.size);
   summary.replaceChildren(E('h3',{},tr('Protection summary')));
   [state.services.filter(s=>s.enabled).length,...base.map((s,i)=>i===index?items.size:names(s).size)].forEach((n,i)=>
    summary.append(E('div',{class:'hab-statline'},[i?labels[i]:tr('Blocked Services'),E('strong',{},String(n))])));
   rows.hidden=form.hidden=search.hidden=!area.hidden;
   rows.replaceChildren();
   page=Math.min(page,Math.max(0,Math.ceil(visible.length/20)-1));
   visible.slice(page*20,page*20+20).forEach(d=>{
    const remove=design.button('×',()=>{
     if(confirm(tr('Remove domain?')+'\n'+d)){confirmed.add(d);set(area.value.split('\n').filter(s=>key(s)!==d).join('\n'))}
    });
    remove.setAttribute('aria-label',tr('Remove')+' '+d);remove.disabled=!writable||busy;
    const label=E('span',{},[document.createTextNode(d)]);
    if(other.has(d))label.append(E('small',{},tr('Allowlist takes priority')));
    rows.append(E('div',{class:'hab-domain'},[label,remove]));
   });
   if(!visible.length)rows.append(E('p',{},tr('No matching domains.')));
   if(visible.length>20){
    const prev=design.button('‹',()=>{page--;draw()}),next=design.button('›',()=>{page++;draw()});
    prev.disabled=!page;next.disabled=(page+1)*20>=visible.length;
    rows.append(E('div',{class:'hab-actions'},[prev,(page+1)+' / '+Math.ceil(visible.length/20),next]));
   }
   add.disabled=input.disabled=imp.disabled=area.readOnly=!writable||busy;
   edit.disabled=busy;save.disabled=!dirty||busy||!writable;counts();
  }
  form.onsubmit=e=>{
   e.preventDefault();
   if(!writable||busy)return;
   const d=input.value.trim().toLowerCase().replace(/\.$/,'');
   if(!design.isDomain(d))return note(errors.invalid_domain);
   if(names(area.value).has(d))return note(tr('Already listed')+' · '+d);
   if(other.has(d)){
    if(!allow)return note(tr('Allowlist takes priority')+' · '+d);
    append([d]);input.value='';note(tr('Allowlist takes priority')+' · '+d);return;
   }
   append([d]);input.value='';
  };
  pick.onchange=async()=>{
   const file=pick.files[0];pick.value='';
   if(!file||busy||!writable)return;
   if(file.size>limit)return note(tr('List too large'));
   try{
    const text=await file.text();
    if(!box.isConnected||busy)return;
    const seen=names(area.value),fresh=[];
    let duplicates=0,conflicts=0,invalid=0;
    for(const raw of text.split(/\r?\n/)){
     const d=raw.split('#')[0].trim().toLowerCase().replace(/\.$/,'');
     if(!d)continue;
     if(!design.isDomain(d)){invalid++;continue}
     if(seen.has(d)){duplicates++;continue}
     seen.add(d);
     if(other.has(d)){conflicts++;if(!allow)continue}
     fresh.push(d);
    }
    const info=[tr('Import')+' · '+fresh.length,tr('Duplicates')+' · '+duplicates,tr('Conflicts')+' · '+conflicts,tr('Invalid')+' · '+invalid,tr('Allowlist takes priority'),...fresh.slice(0,4)].join('\n');
    if(!fresh.length)return note(info);
    if(confirm(info))append(fresh);
   }catch(e){note(e.message)}
  };
  async function commit(){
   if(!writable||busy||!dirty)return;
   const seen=new Set(),out=[];
   for(const line of area.value.split('\n')){
    if(!line.trim()||line.trim().startsWith('#')){out.push(line);continue}
    const d=key(line);
    if(!design.isDomain(d)||!/^[^\s]+(?:\s+#.*)?$/.test(line.trim()))return note(errors.invalid_domain+' · '+line.slice(0,48));
    if(seen.has(d))return note(tr('Already listed')+' · '+d);
    seen.add(d);
    if(!allow&&other.has(d)&&!original.has(d))return note(tr('Allowlist takes priority')+' · '+d);
    out.push(line.trim().replace(/^\S+/,d));
   }
   const value=out.join('\n').replace(/\n*$/,seen.size||out.some(s=>s.trim())?'\n':'');
   if(bytes(value)>=limit)return note(tr('List too large'));
   const removed=[...original].filter(d=>!seen.has(d)&&!confirmed.has(d));
   if(removed.length&&!confirm(tr('Remove domains')+' · '+removed.length+'?\n'+removed.slice(0,4).join('\n')))return;
   if(allow&&[...seen].some(d=>other.has(d)&&!original.has(d))&&!confirm(tr('Allowlist takes priority')+'. '+tr('Save changes')+'?'))return;
   busy=true;draw();note(tr('Saving…'));
   try{
    const now=await readLists();
    if(now.some((s,i)=>s!==base[i]))throw Error(tr('Lists changed. Refresh before saving.'));
    await fs.write(files[index],value);
    base[index]=area.value=value;original=names(value);confirmed.clear();
    try{await fs.exec_direct('/etc/init.d/adblock',['reload']);note(tr('Saved. Reload requested.'))}
    catch(e){note(tr('Saved. Reload from Overview.'))}
   }catch(e){note(e.message)}finally{busy=false;draw()}
  }
  let original=names(base[index]);
  search.oninput=()=>{page=0;draw()};
  area.oninput=()=>{draw();note(tr('Unsaved changes'))};
  box.append(E('h3',{},[labels[index+1],total]),E('p',{},tr(allow?'Allow domains through Adblock.':'Blocking Mode · Standard DNS')),search,form,status,rows,area,pick,
   E('div',{class:'hab-filetools'},[imp,exp,edit]),save);
  help.append(E('h3',{},tr('Rule priority')),E('strong',{},tr('Allowlist takes priority')),E('p',{},tr('Use one domain per line. Save changes to apply.')));
  panel.append(summary,box,help);
  draw();
  if(!writable)note(tr('Read only'));
  if(index&&state.manual?.length)note(tr('Legacy rules still active')+' · '+state.manual.join(', '));
 }
 counts();panel.hidden=true;
 if(location.hash==='#allowlist')open(1);
 if(location.hash==='#blocklist')open(2);
 return [tabs,services,panel];
}

return view.extend({
 async load(){
  await uci.load("adblock");
  const [state,lists]=await Promise.all([getState(),readLists().catch(()=>null)]);
  return Object.assign(state,{lists});
 },
 render(initial){
		if (!Array.isArray(initial.services) || !initial.services.length)
			throw new Error(tr('Could not load the service list.'));

		let state = initial;
		let busy = false;
		let category = 'stream', onlyBlocked=false, onlyStars=false;
		const stars=new Set();
		const starKey='hornet.service.favourites';
		try {
			const saved=JSON.parse(localStorage.getItem(starKey));
			if(Array.isArray(saved)) initial.services.forEach(s=>{if(saved.includes(s.id)) stars.add(s.id)});
		} catch (_) {}
		const favourites=design.button('★',()=>{onlyStars=true;onlyBlocked=false;search.value='';update()});
		favourites.setAttribute('aria-label',tr('Favourites'));
		const count=E('small',{class:'hab-summary-count'});
		const all=design.button(tr('All services'),()=>{onlyBlocked=false;onlyStars=false;search.value='';update()});
		const blocked=design.button(tr('Blocked'),()=>{onlyBlocked=true;onlyStars=false;search.value='';update()});
		const bulk=on=>{
			const n=state.services.filter(s=>s.category===category).length;
			if(window.confirm(tr('Apply this action to %s services?').replace('%s',n)+' '+(on?tr('Block category'):tr('Unblock category'))))
				return change(category,on);
		};
		const canWrite = L.hasViewPermission();
		const feedback = E('p', { class: 'hab-status', role: 'status', 'aria-live': 'polite' });
		const search = E('input', { type: 'search', class: 'hab-search cbi-input-text',
			placeholder: tr('Search services'), 'aria-label': tr('Search services') });
		const list = E('div', { class: 'hab-list hab-services' });
		const heading = E('h3');
		const ads = E('input', { type: 'checkbox', role: 'switch', class: 'hab-switch' });
		const presets = {
			basic: [tr('Basic'), '1000', tr('Common advertising domains.')],
			balanced: [tr('Balanced'), '1110', tr('Common ads, mobile ad networks and trackers.')],
			strict: [tr('Strict'), '1111', tr('All bundled ad domains. Some sites or apps may stop working.')]
		};
		const levels = Object.keys(presets);
		let active = levels.includes(state.level) ? state.level : 'balanced';
		let current = active;
		const drafts = {};
		const saved = {};
		levels.forEach(key => {
			saved[key] = drafts[key] = /^[01]{4}$/.test(state[key]) ? state[key] : presets[key][1];
		});
		const summary = E('summary');
		const description = E('p');
		const status = E('p', { role: 'status' });
		const labels = [tr('Website ads'), tr('Mobile ad networks'), tr('Ad trackers'), tr('Extra ad domains')];
		const switches = labels.map((label, index) => {
			const input = E('input', { type: 'checkbox', role: 'switch', class: 'hab-switch' });
			input.addEventListener('change', () => {
				const bits = drafts[current].split('');
				bits[index] = input.checked ? '1' : '0';
				drafts[current] = bits.join('');
				refreshProfiles();
			});
			return input;
		});
		const tabs = levels.map(key => design.button(presets[key][0], () => {
			current = key;
			refreshProfiles();
		}));
		const reset = design.button(tr('Reset'), () => {
			drafts[current] = presets[current][1];
			refreshProfiles();
		});
		const save = design.button(tr('Save changes'), async () => {
			const key = current;
			const mask = drafts[key];
			if (await change('profile:' + key + ':' + mask, true)) {
				active = key;
				saved[key] = mask;
				refreshProfiles();
			}
		}, true);
		const panel = E('div', { class: 'hab-levels' }, [
			E('strong', {}, tr('Blocking level')),
			E('div', { class: 'hab-options' }, tabs), description,
			E('details', {}, [summary, ...switches.map((input, i) =>
				E('label', { class: 'hab-row' }, [labels[i], input]))]),
			E('div', { class: 'hab-actions' }, [reset, save]), status
		]);
		function refreshProfiles() {
			panel.hidden = !state.ads_enabled;
            const disabled = busy || !canWrite;
			tabs.forEach((tab, i) => {
				tab.disabled = busy;
				const total=design.entries(drafts[levels[i]]);
				tab.dataset.count=total;
				tab.setAttribute('aria-label',presets[levels[i]][0]+' · '+total);
				tab.setAttribute('aria-pressed', String(levels[i] === current));
				tab.classList.toggle('hab-primary', levels[i] === current);
			});
			switches.forEach((input, i) => {
				input.disabled = disabled;
				input.checked = drafts[current][i] === '1';
			});
			summary.textContent = tr('Edit') + ' ' + presets[current][0];
			description.textContent = drafts[current] === presets[current][1] ? presets[current][2] :
				labels.filter((label, i) => drafts[current][i] === '1').join(', ') || tr('No bundled groups selected.');
			const pending = current !== active || drafts[current] !== saved[current];
			status.textContent = tr('Active') + ': ' + presets[active][0] + (pending ? ' · ' + tr('Unsaved changes') : '');
			reset.disabled = disabled;
			save.disabled = disabled || !pending;
		}
		const groupBtn = design.button(tr('Block category'), () => bulk(true));
		const clearBtn = design.button(tr('Unblock category'), () => bulk(false));
		const categories = groups.map(([id, label, icon]) => [
			id, E('button', { type: 'button', class: 'hab-category', 'aria-pressed': 'false',
				click: () => { category = id; onlyBlocked=false; onlyStars=false; search.value = ''; update(); } }, [
				E('span', { class: 'hab-category-icon', 'aria-hidden': 'true' }, icon), label,E('small',{},String(initial.services.filter(x=>x.category===id).length))
			])
		]);

		const rows = new Map(initial.services.map(service => {
			const input = E('input', { type: 'checkbox', role: 'switch', class: 'hab-switch' });
			const icon = E('span', { class: 'hab-icon', 'aria-hidden': 'true' });
			if (service.icon && /^[a-z0-9_]+$/.test(service.id))
				icon.style.maskImage = 'url(/luci-static/hornetwrt/service-icons/' + service.id + '.svg)';
			const tag=E('small',{class:'hab-service-state'});
			const name = [service.name,tag];
			if (service.id === 'youtube')
				name.push(E('small', {}, tr('Block access to YouTube')));
			input.addEventListener('change', () => change(service.id, input.checked));
			const star=design.button('',()=>{
				if(stars.has(service.id)) stars.delete(service.id); else stars.add(service.id);
				try { localStorage.setItem(starKey,JSON.stringify([...stars])); }
				catch (_) { feedback.textContent=tr('Favourites are temporary in this browser.'); }
				update();
			});
			star.classList.add('hab-star');
			star.setAttribute('aria-label',tr('Favourites')+' · '+service.name);
			return [service.id, { input, tag, star, row: E('div',{class:'hab-service-line'},[star,E('label', { class: 'hab-row' }, [
				icon, E('span', { class: 'hab-name' }, name), input
			])]) }];
		}));
		const ordered = initial.services.slice().sort((a, b) => a.name.localeCompare(b.name));
		const empty = E('p', {}, tr('No matching services.'));
        let runtime=state, polling=false, generation=0;
        const pending=new Map();
        const preference=k=>typeof uci==='undefined'?undefined:uci.get('adblock','global',k);
        const ids=ordered.filter(x=>x.id!=='telegram').map(x=>x.id);
        const selectedIds=()=>new Set([].concat(preference('adb_ipguard')||[]).filter(id=>ids.includes(id)));
        const target=E('select',{'aria-label':tr('IP filtering service')},[
            E('option',{value:''},tr('All except Telegram')),...ordered.map(x=>E('option',{value:x.id},x.name))
        ]);
        const auto=E('input',{type:'checkbox',class:'hab-switch',role:'switch','aria-label':'Auto Learn IPs'});
        const tg=E('select',{'aria-label':'Telegram firewall'},['standard','enhanced','strict'].map(m=>E('option',{value:m},m)));
        const info=E('small',{role:'status'});
        const label=E('label',{class:'hab-switch-label'},[auto,tr('Auto Learn IPs')]);
        const video=E('button',{type:'button',class:'btn'},'');
        const notice=E('small',{role:'status'});
        const guard=E('details',{class:'hab-auto'},[
            E('summary',{},tr('Auto Learn IPs')),target,label,tg,info,video,notice,
            E('small',{},tr('For manual and scheduled blocks. Learn via router DNS while allowed. Shared IPs may affect other sites. Telegram uses separate firewall modes.'))
        ]);
        function showGuard(){
            const id=target.value, chosen=selectedIds(), telegram=id==='telegram';
            video.hidden=id!=='tiktok';
            video.disabled=busy||!canWrite;
            video.textContent=tr('TikTok Video + LIVE IP filter')+' · '+(preference('adb_video')==='1'?'ON':'OFF');
            label.hidden=telegram;tg.hidden=!telegram;
            auto.checked=id?chosen.has(id):ids.length>0&&chosen.size===ids.length;
            auto.indeterminate=!id&&chosen.size>0&&chosen.size<ids.length;
            const mode=preference('adb_telegram');
            tg.value=['standard','enhanced','strict'].includes(mode)?mode:'enhanced';
            target.disabled=auto.disabled=tg.disabled=busy||!canWrite;
            const loaded=new Set((runtime.learning||'').split(/\s+/).filter(Boolean));
            info.textContent=telegram?(runtime.telegram_firewall||tr('Status unavailable')):
                !id?chosen.size+' '+tr('selected')+' · '+loaded.size+' '+tr('ready'):
                id==='tiktok'&&preference('adb_video')==='1'?
                    [loaded.has(id)?tr('Learning ready'):chosen.has(id)?tr('Learning not ready'):tr('Learning off'),
                    runtime.video_monitor||tr('Watcher unknown'),runtime.video_status||tr('No video status yet'),
                    /^\d+$/.test(runtime.video_hits)?runtime.video_hits+' '+tr('drops'):tr('IP rules not confirmed')].join(' · '):
                loaded.has(id)?tr('Learning configured'):chosen.has(id)?tr('Pending or nftset unavailable'):tr('DNS only');
        }
        async function saveGuard(key,on){
            if(busy||!canWrite)return showGuard();
            busy=true;
            const y=guard.getBoundingClientRect().top;
            update();
            notice.textContent=tr('Saving…');
            try{
                const reply=await setState(key,on);
                if(!reply.saved)throw Error(errors[reply.error]||tr('Could not save the change.'));
                uci.unload('adblock');
                await uci.load('adblock');
                notice.textContent=reply.reload_failed?tr('Saved. Reload failed. Use Reload in Overview.'):tr('Saved');
            }catch(e){notice.textContent=e.message}
            finally{
                busy=false;update();
                if(guard.open)window.scrollBy(0,guard.getBoundingClientRect().top-y);
            }
        }
        video.onclick=()=>{
            const on=preference('adb_video')!=='1';
            if(on&&!confirm(tr('Query TikTok video and LIVE hosts via WAN DNS while blocked? Shared IPs may affect other sites.')))return;
            return saveGuard(':video',on);
        };
        function applyGuard(){
            if(target.value==='telegram')return saveGuard('mode:'+tg.value,true);
            if(auto.checked&&!confirm(tr('Enable IP learning? Shared IPs may block unrelated sites and use extra memory.')))return showGuard();
            return saveGuard('learn:'+(target.value||'all'),auto.checked);
        }
        target.onchange=()=>{notice.textContent='';showGuard()};
        auto.onchange=tg.onchange=applyGuard;
        function renderStatus(item,id){
            const has=k=>(runtime[k]||'').split(/\s+/).includes(id);
            const applied=has('applied_manual'),scheduled=has('applied_schedule');
            const live=id==='tiktok' && /^\d+$/.test(runtime.video_hits);
            const ip=live||has('guarding')||(id==='telegram'&&['enhanced','strict','limited'].includes(runtime.telegram_firewall));
            const active=scheduled||applied||ip;
            item.row.dataset.blocked=String(item.input.checked||active);
            const hits=(runtime.drops||'').split(/\s+/).find(x=>x.startsWith(id+'='));
            const waiting=pending.get(id);
            if(waiting && waiting.saved && applied===waiting.value && runtime.filter_status==='enabled')pending.delete(id);
            item.tag.textContent=runtime.unavailable?tr('Status unavailable'):
                runtime.adblock_enabled===false?tr('Adblock off'):
                pending.has(id)?(Date.now()-waiting.at<60000?tr('Pending'):tr('Check status')):
                applied!==item.input.checked?tr('Check status'):
                !active?(has('learning')?tr('Allowed · learning'):tr('Allowed')):
                (scheduled?tr('Scheduled')+' · ':'')+(ip?tr('DNS + IP rules'):tr('DNS rules loaded'))+
                (live?' · Video + LIVE · '+runtime.video_hits+' '+tr('drops')+(hits?' · '+tr('Learned IPs')+': '+hits.split('=')[1]+' '+tr('drops'):''):
                 id==='tiktok'&&preference('adb_video')==='1'?' · '+tr('Video IP filter unavailable'):
                 hits?' · '+hits.split('=')[1]+' '+tr('drops'):'');
        }

		function update() {
			showGuard();
            const disabled = busy || !canWrite;
			const byId = new Map(state.services.map(service => [service.id, service]));
			const q = search.value.trim().toLowerCase();
			const selected = ordered.filter(service => service.category === category);
			const n=ordered.filter(s=>s.enabled).length;
			count.textContent=ordered.length+' '+tr('Services')+'  ·  '+n+' '+tr('Blocked');
			blocked.textContent=tr('Blocked')+'  '+n;
			blocked.setAttribute('aria-pressed',String(onlyBlocked));
			all.setAttribute('aria-pressed',String(!onlyBlocked && !onlyStars));
            favourites.setAttribute('aria-pressed',String(onlyStars));
			const visible = onlyStars ? ordered.filter(s=>stars.has(s.id)&&s.name.toLowerCase().includes(q)) : onlyBlocked ? ordered.filter(s=>s.enabled&&s.name.toLowerCase().includes(q)) : q ? ordered.filter(service => service.name.toLowerCase().includes(q)) : selected;
			categories.forEach(([id, button]) => {
				button.setAttribute('aria-pressed', String(!onlyStars && !onlyBlocked && !q && id === category));
				const members = ordered.filter(s=>s.category===id);
				const n = members.filter(s=>s.enabled).length;
				button.querySelector('small').textContent = (n ? n+'/' : '') + members.length;
			});
			heading.textContent = onlyStars ? tr("Favourites") : onlyBlocked ? tr('Blocked') : q ? tr('Search results') : groups.find(group => group[0] === category)[1];
			groupBtn.hidden = clearBtn.hidden = Boolean(q)||onlyBlocked||onlyStars;
			groupBtn.disabled = disabled || !selected.some(service => !byId.get(service.id)?.enabled);
			clearBtn.disabled = disabled || !selected.some(service => byId.get(service.id)?.enabled);
			ads.checked = Boolean(state.ads_enabled);
			refreshProfiles();
			ads.disabled = disabled;
			rows.forEach((item, id) => {
				item.star.textContent=stars.has(id)?'★':'☆';
				item.star.setAttribute('aria-pressed',String(stars.has(id)));
				item.input.checked = pending.get(id)?.value ?? Boolean(byId.get(id)?.enabled);
				item.input.disabled = disabled;
				renderStatus(item,id);

			});
			empty.textContent=onlyBlocked&&!q?tr('No services blocked'):tr('No matching services.');
			const entries = visible.map(service => rows.get(service.id).row);
			if (entries.length !== list.children.length || entries.some((entry, i) => entry !== list.children[i]))
				list.replaceChildren(...(entries.length ? entries : [empty]));

		}

		async function change(id, enabled) {
			if (busy || !canWrite) return false;
			if(enabled && ['other','anydesk','teamviewer','rustdesk','tailscale'].includes(id) &&
				!window.confirm(tr('Blocking remote access may disconnect you. Continue?'))) {
				update(); return false;
			}
			busy = true;
            generation++;
            const changed=state.services.filter(s=>(s.id===id||s.category===id)&&Boolean(s.enabled)!==enabled);
            const previous=new Map(pending);
            changed.forEach(s=>pending.set(s.id,{value:enabled,at:Date.now(),saved:false}));
            update();
			feedback.textContent = tr('Saving…');
			try {
				const reply = await setState(id, enabled);
				if (!reply.saved) throw new Error(errors[reply.error] || tr('Could not save the change.'));
				changed.forEach(s=>{
                    if(state.adblock_enabled)pending.get(s.id).saved=true;
                    else pending.delete(s.id);
                });
                if (id === 'ads') state.ads_enabled = enabled;
				else {
					state.services.forEach(service => {
						if (id === service.id || id === service.category) service.enabled = enabled;
					});
				}
				feedback.textContent = tr(state.adblock_enabled?'Saved. Adblock was asked to reload DNS filtering.':'Saved. Enable Adblock in Overview to apply.');
				return true;
			} catch (error) {
				changed.forEach(s=>previous.has(s.id)?pending.set(s.id,previous.get(s.id)):pending.delete(s.id));
                feedback.textContent = error.message;
                return false;
			} finally {
				busy = false;
				update();
			}
		}

		ads.addEventListener('change', () => change('ads', ads.checked));
		search.addEventListener('input', update);
		update();
        const services=E('div',{class:'hab-servicepanel'},[
            design.hero([E('div', {class:'hab-ad-note'}, [
				E('p', {}, tr('YouTube video ads may still appear. Other enabled feeds can also block ads.'))]),
				E('label', { class: 'hab-switch-label' }, [ads, tr('Block ads')]), panel]),
			feedback, guard,

			E('h3', {}, tr('Categories')), E('div', { class: 'hab-categories' }, categories.map(pair => pair[1])),
			E('div',{class:'hab-tools'},[search,E('div',{class:'hab-actions'},[all,blocked,favourites])]),
			E('div', { class: 'hab-actions hab-heading' }, [heading, E('div', { class: 'hab-actions' }, [groupBtn, clearBtn])]),
			list
        ]);
        const page=design.page(tr('Blocked Services'),[
            E('div',{class:'hab-banner'},[design.brand(),E('div',{},[E('strong',{},tr('Blocked Services')),count])]),
            ...workspace(services,state,initial.lists,()=>busy)
        ]);
        let lastPoll=0;
        const timer=setInterval(async()=>{
            if(!page.isConnected)return clearInterval(timer);
            if(busy||polling||services.hidden||document.hidden)return;
            if(Date.now()-lastPoll<9500&&![...pending.values()].some(x=>Date.now()-x.at<60000))return;
            lastPoll=Date.now();
            const serial=generation;
            polling=true;
            try{
                const next=await getState();
                if(!busy&&serial===generation){
                    if(next.filter_status!=='enabled'&&!runtime.unavailable){
                        for(const key of ['applied_manual','applied_schedule','guarding','learning','drops','telegram_firewall','video_hits'])next[key]=runtime[key];
                    }
                    runtime=next;rows.forEach(renderStatus);showGuard();
                }
            }
            catch(e){runtime={unavailable:true};rows.forEach(renderStatus)}
            finally{polling=false}
        },2000);
        const banner=page.querySelector('.hab-banner');
        const headingNode=page.querySelector('header h2');
        banner.querySelector('strong').replaceWith(headingNode);
        page.querySelector('header').remove();
        return page;
	},
	handleSaveApply: null,
	handleSave: null,
	handleReset: null
});

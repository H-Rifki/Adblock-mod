'use strict';'require dom';'require view';'require poll';'require fs';'require ui';'require uci';'require form';'require tools.widgets as widgets';
'require hornet-adblock.design as design';
'require rpc';
const tr=design.tr;
const glyphs={shield:'M12 2L21 6V11Q21 18 12 22Q3 18 3 11V6Z M8 12L11 15L16 9',reload:'M20 9A8.5 8.5 0 1 0 20 16 M20 3V9H14',server:'M3 3H21V10H3Z M3 14H21V21H3Z M6 6.5H7 M6 17.5H7',feed:'M4 4Q20 4 20 20M4 10Q14 10 14 20 M4 18A1.5 1.5 0 1 0 7 18A1.5 1.5 0 1 0 4 18',check:'M4 12L10 18L20 6',down:'M6 9L12 15L18 9',clock:'M12 3A9 9 0 1 0 12.01 3M12 7V12L16 14',arrow:'M9 6L15 12L9 18',search:'M17 10A7 7 0 1 0 3 10A7 7 0 1 0 17 10M15 15L21 21',block:'M12 3A9 9 0 1 0 12.01 3M6 6L18 18',alert:'M12 3L22 21H2Z M12 9V14M12 17V17.1',cloud:'M7 18H5A4 4 0 1 1 6 10A6 6 0 0 1 18 10A4 4 0 0 1 18 18H17 M12 21V11 M8 15L12 11L16 15',gear:'M3 6H8M13 6H21M3 17H13M18 17H21 M8 4H13V8H8Z M13 15H18V19H13Z',bell:'M3 18H21L19 14V10A7 7 0 0 0 5 10V14Z M10 21H14',doc:'M5 2H14L19 7V22H5Z M9 12H15M9 16H15'};
function icon(name){
 const ns='http://www.w3.org/2000/svg',svg=document.createElementNS(ns,'svg'),path=document.createElementNS(ns,'path');
 for(const [k,v] of Object.entries({viewBox:'0 0 24 24',width:20,height:20,fill:'none',stroke:'currentColor','stroke-width':1.9,'stroke-linecap':'round','stroke-linejoin':'round','aria-hidden':true}))svg.setAttribute(k,v);
 path.setAttribute('d',glyphs[name]);svg.append(path);return svg;
}
const getProfile=rpc.declare({object:'hornet.adblock',method:'get',expect:{'':{}}});
const setProfile=rpc.declare({object:'hornet.adblock',method:'set',params:['id','enabled'],expect:{'':{}},reject:true});
async function handleAction(action){
 await uci.save();
 await design.applyChanges(ui);
 return fs.exec_direct('/etc/init.d/adblock',[action]);
}
return view.extend({load:function(){return Promise.all([L.resolveDefault(fs.read_direct('/etc/adblock/adblock.custom.feeds'),''),L.resolveDefault(fs.read_direct('/etc/adblock/adblock.feeds'),''),L.resolveDefault(fs.read_direct('/etc/adblock/adblock.categories'),''),uci.load('adblock'),L.resolveDefault(getProfile(),{})]);},render:function(result){
const status = E('strong', { id: 'status' }, '—');
const domains = E('strong', {}, '—');
const feedsTotal = E('strong', {}, '—');
const backend = E('strong', {}, '—');
const detail = E('p', { role: 'status' });
const runtime = E('dl');
const runtimePanel = E('details', {}, [E('summary', {}, tr('Advanced information')), runtime]);
const labels = {
	enabled: tr('Protection active'), running: tr('Updating'), disabled: tr('Disabled'),
	stopped: tr('Stopped'), paused: tr('Paused'), error: tr('Error')
};
const reload = design.button(tr('Reload'), () => fs.exec_direct('/etc/init.d/adblock',['reload']).catch(error => {
	detail.textContent = error.message;
}), true);
reload.disabled = !L.hasViewPermission();
const writable=L.hasViewPermission();
const row=(a,b)=>E('div',{class:'hab-row'},[E('span',{},a),b]);
const box=(title,children)=>E('section',{class:'hab-box'},[E('h3',{},tr(title)),...children]);
const setting=(key,d)=>uci.get?.('adblock','global',key)??d;
const health=E('div'),healthNote=E('small'),last=E('small');
const totalMemory=E('small'),backupSize=E('span',{},'—'),backupAt=E('small'), recoveryNote=E('small',{role:'status'});
const retries=E('select',{'aria-label':tr('Retry interval')},[15,30,60,120].map(n=>E('option',{value:String(n)},n+' s')));
retries.value=setting('adb_retryseconds','30');
const restore=E('input',{type:'checkbox',class:'hab-switch',role:'switch','aria-label':tr('Auto Restore')});
const retry=E('input',{type:'checkbox',class:'hab-switch',role:'switch','aria-label':tr('Auto Retry')});
restore.checked=setting('adb_autorestore','1')==='1';retry.checked=setting('adb_autoretry','1')==='1';
const writeBtn=(text,fn,cls='')=>{
 const b=design.button(tr(text),async()=>{
  if(!writable||b.disabled)return;
  b.disabled=true;
  try{await fn()}catch(e){ui.addNotification?.(null,E('p',{},e.message||String(e)));detail.textContent=e.message||String(e)}
  finally{b.disabled=false}
 });
 b.disabled=!writable;if(cls)b.classList.add(cls);return b
};
const saveRecovery=writeBtn('Save',async()=>{
 if(!confirm(tr('Save all pending settings and reload?')))return;
 for(const [id,v] of [['adb_autorestore',+restore.checked],['adb_autoretry',+retry.checked],['adb_retryseconds',retries.value]])
  uci.set('adblock','global',id,String(v));
 await handleAction('reload');recoveryNote.textContent=tr('Saved. Adblock was asked to reload DNS filtering.');saveRecovery.hidden=true;
},'hab-primary');
saveRecovery.hidden=true;
for(const field of [restore,retry,retries]){
 field.disabled=!writable;field.onchange=()=>{saveRecovery.hidden=false;recoveryNote.textContent=tr('Unsaved changes');retries.disabled=!retry.checked}
}
retries.disabled=!writable||!retry.checked;
const snapshot=writeBtn('Backup now',async()=>{
 const [n,missed]=String(await fs.exec_direct('/usr/bin/adblock.sh',['backup'])).trim().split(' ');
 recoveryNote.textContent=tr('Backup')+' · '+n+' OK · '+(missed||0)+' '+tr('Failed');
 await readDashboard()
});
const recover=writeBtn('Restore now',async()=>{
 if(!confirm(tr('Restore the matching saved lists?')))return;
 await fs.exec_direct('/etc/init.d/adblock',['restore']);
 recoveryNote.textContent=tr('Updating')+'…';lastFetch=0
});
recover.disabled=true;
const recovery=box('Auto recovery',[
 row(tr('Auto Restore'),restore),row(tr('Auto Retry'),retry),row(tr('Retry interval'),retries),saveRecovery,
 row(tr('Backup'),backupSize),backupAt,E('div',{class:'hab-actions'},[snapshot,recover]),recoveryNote
]);
const historyList=E('div'),delta=E('small'),toast=E('small',{role:'status'});
const historyBox=box('Notifications',[historyList]);
historyBox.hidden=true;
let lastGood=0,toastTimer;
function notify(message){
 if(setting('adb_notify','1')==='0')return;
 toast.textContent=message;clearTimeout(toastTimer);
 toastTimer=setTimeout(()=>toast.textContent='',6000);
}
function events(raw){
 const rows=raw.split('\n').filter(s=>s.startsWith('event ')).map(s=>s.trim().split(/\s+/));
 historyList.replaceChildren(...rows.map(([,stamp,action,n,...flags])=>
  row(new Date(stamp*1000).toLocaleString(),E('span',{},[action,...flags,Number(n).toLocaleString('en')].join(' · ')))));
 if(!rows.length)historyList.textContent=tr('No recent status');
 lastGood=Number(rows.find(r=>r.length===4)?.[1]||0);
 const diff=rows.length>1?rows[0][3]-rows[1][3]:0;
 delta.textContent=diff?(diff>0?'+':'')+diff.toLocaleString('en'):'';
}
const quick=E('div',{class:'hab-quick'},[
 design.button(tr('Domain Checker'),()=>{location.href=L.url('admin','tools','adblock','more','checker')}),
 design.button(tr('Notifications'),()=>{historyBox.hidden=!historyBox.hidden;if(!historyBox.hidden)readDashboard()}),
 design.button(tr('Settings'),()=>{location.href=L.url('admin','tools','adblock','settings')})
]);
let lastFetch=0,reading=false;
async function readDashboard(){
 if(reading)return;
 reading=true;lastFetch=Date.now();
 try{
  const raw=await fs.exec_direct('/usr/bin/adblock.sh',['dashboard']);
  const [kind,n,size,stamp]=raw.split('\n',1)[0].split(' ');
  if(kind!=='backup')throw new Error('No dashboard data');
  events(raw);
  backupSize.textContent=+n?n+' · '+(+size/1048576).toFixed(2)+' MiB':tr('No saved lists');
  backupAt.textContent=+stamp?new Date(stamp*1000).toLocaleString():'';
  recover.disabled=!writable||!+n||status.dataset.phase!=='enabled';
 }catch(e){backupSize.textContent=tr('Unavailable');backupAt.textContent='';recover.disabled=true}finally{reading=false}
}
quick.className='hab-toolbar';
quick.prepend(reload);
const bell=quick.children[2];
[...quick.children].forEach((button,i)=>{
 const label=button.textContent;
 button.title=label;button.setAttribute('aria-label',label);
 button.replaceChildren(icon(['reload','search','bell','gear'][i]));
});
const profileState=result[4]||{};
const profileButtons=[],currentProfile=E('small',{role:'status',class:'hab-profile-note'});
const profileLabel=E('button',{type:'button',class:'btn hab-btn hab-picker','aria-expanded':'false','aria-controls':'hab-profiles'});
const popup=E('div',{id:'hab-profiles',class:'hab-pop',role:'group','aria-label':tr('Protection profile')},[
 E('div',{class:'hab-pop-head'},[E('strong',{},tr('Protection profile')),E('small',{},tr('Entries'))])
]);
popup.hidden=true;
const profileRow=row(status,profileLabel);
profileRow.classList.add('hab-profile-row');
profileRow.append(popup);
let profileBusy=false;
function closePicker(focus=false){
 popup.hidden=true;
 profileLabel.setAttribute('aria-expanded','false');
 document.removeEventListener('pointerdown',outside,true);
 document.removeEventListener('focusin',outside,true);
 if(focus)profileLabel.focus({preventScroll:true});
}
function outside(ev){
 if(!popup.contains(ev.target)&&!profileLabel.contains(ev.target))closePicker();
}
function openPicker(){
 popup.hidden=false;
 profileLabel.setAttribute('aria-expanded','true');
 document.addEventListener('pointerdown',outside,true);
 document.addEventListener('focusin',outside,true);
 (profileButtons.find(b=>b.getAttribute('aria-pressed')==='true')||profileButtons[0]).focus({preventScroll:true});
}
profileLabel.onclick=()=>popup.hidden?openPicker():closePicker();
profileRow.onkeydown=ev=>{
 if(ev.key==='Escape'&&!popup.hidden){ev.preventDefault();closePicker(true)}
 if(['ArrowUp','ArrowDown'].includes(ev.key)){
  ev.preventDefault();
  if(popup.hidden)return openPicker();
  const index=profileButtons.indexOf(document.activeElement);
  profileButtons[(index+(ev.key==='ArrowDown'?1:2))%3].focus();
 }
};
function profileDisplay(){
 const active=profileButtons.find(b=>b.dataset.key===profileState.level);
 const label=profileBusy?tr('Saving…'):!active?'—':profileState.ads_enabled?active.dataset.title:tr('Disabled');
 profileLabel.textContent=label;
 profileLabel.setAttribute('aria-label',tr('Protection profile')+' · '+label);
 profileLabel.disabled=!active||!writable||profileBusy;
 for(const b of profileButtons){
  b.setAttribute('aria-pressed',String(!!profileState.ads_enabled&&b===active));
  b.disabled=profileLabel.disabled;
 }
}
for(const [name,mask,desc] of [['Basic','1000','Common ads'],['Balanced','1110','Ads & trackers'],['Strict','1111','All ad groups']]){
 const k=name.toLowerCase(),bits=profileState[k]||mask;
 const b=design.button('',async()=>{
  closePicker(true);
  if(!writable||profileBusy||!profileState.level||switching||pendingUntil)return;
  if(profileState.ads_enabled&&profileState.level===k)return;
  if(powered&&!profileState.ads_enabled&&!confirm(tr('Enable ad blocking?')))return;
  if(k==='strict'&&!confirm(tr('All bundled ad domains. Some sites or apps may stop working.')))return;
  profileBusy=true;profileDisplay();power.disabled=true;currentProfile.textContent='';
  try{
   const reply=await setProfile('profile:'+k+':'+bits,true);
   if(!reply.saved)throw Error(reply.error==='busy'?tr('Adblock is busy.'):tr('Failed'));
   profileState.level=k;profileState.ads_enabled=true;
   currentProfile.textContent=tr(powered?'Saved. Adblock was asked to reload DNS filtering.':'Saved. Enable Adblock in Overview to apply.');
  }catch(e){currentProfile.textContent=e.message}
  finally{profileBusy=false;profileDisplay();updatePower(status.dataset.phase);profileLabel.focus({preventScroll:true})}
 });
 b.dataset.key=k;b.dataset.title=tr(name);
 b.replaceChildren(E('span',{},[E('strong',{},tr(name)),E('small',{},tr(bits===mask?desc:'Custom'))]),E('span',{},design.entries(bits)));
 profileButtons.push(b);popup.append(b);
}
profileDisplay();
const feedBox=box('Feed health',[health,healthNote,design.button(tr('Manage feeds'),()=>{if(panel.hidden)feedTile.click();panel.scrollIntoView({block:'nearest'})})]);
let previousRun='';
function renderStatus(info,active,phase){
 const healthMap=Object.fromEntries((info?.feed_health||'').trim().split(/\s+/).filter(Boolean).map(v=>v.split('=')));
 const ids=[...new Set([...active,...Object.keys(healthMap),...L.toArray(setting('adb_feed',[]))])];
 const states={restored:'Restored',failed:'Failed',updated:'Updated',retrying:'Retrying',disabled:'Disabled',active:'Active'};
 const counts=Object.fromEntries((info?.feed_counts||'').trim().split(/\s+/).map(pair=>pair.split('=')));
 const failed=Object.values(healthMap).includes('failed');
 const cached=Object.values(healthMap).includes('restored');
 status.dataset.health=phase==='enabled'?(failed?'failed':cached?'cached':'ok'):'';
 const description=phase==='enabled'&&(failed||cached)?tr(failed?'Partial protection':'Backup active'):labels[phase]||(phase||_('No recent status'));
 const warn=phase==='error'||(phase==='enabled'&&(failed||cached));
 bell.dataset.alert=String(warn);
 summary.dataset.phase=quick.dataset.phase=phase;
 if(status.textContent!==description||!status.firstElementChild)
  status.replaceChildren(icon(phase==='running'?'reload':warn?'alert':phase==='enabled'?'shield':'block'),description);
 delta.hidden=phase!=='enabled';
 delta.title=tr('Change since previous run');
 const age=Math.floor((Date.now()/1000-lastGood)/60);
 const since=lastGood&&age>=0?tr('Last success')+' · '+(age<1?tr('just now'):age<60?age+' min ago':Math.floor(age/60)+' h ago'):'';
 let good=0;
 health.replaceChildren(...ids.map(id=>{
  let state=phase==='running'?'retrying':phase!=='enabled'?'disabled':healthMap[id]||(active.includes(id)?'active':'disabled');
  if(['restored','updated','active'].includes(state))good++;
  const name=feedNames.get(id)||id;
  return row(counts[id]?E('span',{title:tr('Before deduplication')},[name,E('small',{},Number(counts[id]).toLocaleString('en')+' '+tr('domains'))]):name,E('b',{class:'hab-badge','data-state':state},tr(states[state]||'Failed')))
 }));
 if(ids.length)feedsTotal.textContent=good+' / '+ids.length;
 const run=info?.last_run||'',match=run.match(/mode: ([^,]+), ([^,]+), duration: ([^,]+)/);
 healthNote.textContent=info?.retry_pending?tr('Retrying')+' · '+info.retry_pending:'';
 if(info?.smart_guard?.trim())healthNote.textContent=tr('Smart Protection · previous list retained')+' · '+info.smart_guard;
 if(match){
  const [,action,stamp,duration]=match,when=stamp.slice(0,16).replace('T',' ');
  detail.textContent=since||tr('Last update')+' · '+when;
  detail.title=tr('Last update')+' · '+when;
  last.textContent=action+' · '+duration;
  if(run!==previousRun){if(previousRun&&phase==='enabled')notify(status.textContent+' · '+action);previousRun=run;lastFetch=0}
 }else{detail.textContent='';last.textContent=''}
 backend.textContent=info?.dns_backend?.split(' ')[0]||'—';
 totalMemory.textContent=info?.dns_backend?.split(', ').pop()?.match(/[\d.]+ MB/)?.[0]||'';
 domains.textContent=info?.blocked_domains&&/^[\d ]+$/.test(info.blocked_domains)?Number(info.blocked_domains.replace(/ /g,'')).toLocaleString('en'): '—';
 if(phase!=='enabled')recover.disabled=true;
 reload.disabled=!writable||phase==='running';
 if(Date.now()-lastFetch>60000&&phase!=='running')readDashboard();
}

let powered=profileState.adblock_enabled!=null?!!profileState.adblock_enabled:setting('adb_enabled','0')==='1';
let switching=false,pendingUntil=0;
const power=E('input',{class:'hab-switch',type:'checkbox',role:'switch','aria-label':tr('Enable Adblock')});
const powerText=E('b'),powerNote=E('small',{role:'status',class:'hab-power-note'});
const powerRow=E('label',{class:'hab-power'},[E('strong',{},tr('Enable Adblock')),powerText,power]);
function updatePower(phase){
 power.checked=powered;
 powerText.textContent=powered?'ON':'OFF';
 powerRow.dataset.on=String(powered);
 if(pendingUntil){
  if(phase===(powered?'enabled':'disabled')){pendingUntil=0;powerNote.textContent=''}
  else if(phase==='error'||Date.now()>pendingUntil){pendingUntil=0;powerNote.textContent=tr('Check service status in Logs.')}
 }
 profileLabel.disabled=!writable||!profileState.level||switching||!!pendingUntil||profileBusy;
 power.disabled=!writable||profileBusy||switching||!!pendingUntil||phase==='running';
 reload.disabled=!writable||!powered||power.disabled;
}
power.onchange=async()=>{
 const next=power.checked;
 if(!writable||switching||pendingUntil||(!next&&!confirm(tr('Disable Adblock for all devices? Your rules will be kept.')))){
  power.checked=powered;return;
 }
 switching=true;profileLabel.disabled=true;currentProfile.textContent="";power.disabled=true;reload.disabled=true;
 powerNote.textContent=tr('Saving…');
 try{
  const reply=await setProfile(':power',next);
  if(!reply.saved)throw Error(tr(({busy:'Adblock is busy.',service_disabled:'Enable Adblock in System → Startup first.',reload:'Restart failed. Check Logs.'})[reply.error]||'Failed'));
  powered=next;pendingUntil=Date.now()+30000;
  powerNote.textContent=tr(next?'Starting protection…':'Stopping protection…');
  status.textContent=tr('Updating');status.dataset.phase='running';
  domains.textContent=feedsTotal.textContent='—';
 }catch(err){powerNote.textContent=err.message}
 finally{switching=false;updatePower(status.dataset.phase)}
};
updatePower('');

const summary=design.hero([E('div',{class:'hab-banner'},[design.brand(),E('div',{},[E('strong',{},['HORNET ',E('em',{},'ADBLOCK')]),E('small',{},'Adblock-mod  /  v4.6.0 RC4')]),E('small',{class:'hab-still'},tr('Performance ON'))]),powerRow,powerNote,profileRow,currentProfile,row(detail,last),toast,historyBox]);

let feeds={};
for(const text of result.slice(0,2)){
 try{feeds=JSON.parse(text||'{}')||{}}catch(_){feeds={}}
 if(Object.keys(feeds).length)break;
}
let draft=L.toArray(setting('adb_feed',[])).slice();

let liveFeeds = [];
let applying = false;
const defaults = ['adguard_tracking', 'certpl', 'oisd_big'];
const feedNames = new Map([
	['adguard_tracking', 'AdGuard Tracking'], ['certpl', 'CERT Polska'], ['oisd_big', 'OISD Big'],
	['adaway', 'AdAway'], ['adguard', 'AdGuard'], ['oisd_small', 'OISD Small'], ['hagezi', 'HaGeZi']
]);
const feedTile = E('button', { type: 'button', class: 'hab-metric hab-feed-tile',
	'aria-expanded': 'false', 'aria-controls': 'hab-feed-panel' },
	[E('span', {}, tr('Active feeds')), feedsTotal, E('span', { 'aria-hidden': 'true' }, '⌄')]);
const feedRows = E('div', { class: 'hab-feed-rows' });
const notice = E('p', { role: 'status' });
const chosen=()=>draft;
const available = id => Object.prototype.hasOwnProperty.call(feeds || {}, id);
const manage=design.button(tr('Manage All Feeds'),()=>{
 location.href=L.url('admin','tools','adblock','settings')+'#feeds';
});
const reset = design.button(_('Reset Default Feeds'), () => {
	if (!window.confirm(_('Replace selected feeds with AdGuard Tracking, CERT Polska and OISD Big? Other feeds will be deselected.'))) return;
	draft=defaults.slice();
	fillFeeds();
	notice.textContent = _('Defaults selected. Press Apply to save.');
});
const apply = design.button(_('Apply'), async () => {
	if (applying || !L.hasViewPermission()) return;
	applying = true;
	fillFeeds();
	notice.textContent = _('Saving…');
	try {
		uci.set('adblock','global','adb_feed',draft.slice());
        await handleAction('restart');
		notice.textContent = _('Restart requested. Check the status above.');
	} catch (error) {
		notice.textContent = error.message || _('Could not apply settings.');
	} finally {
		applying = false;
		fillFeeds();
	}
}, true);
const panel = E('section', { id:'hab-feed-panel', class:'hab-feed-panel' }, [
	E('h3', {}, tr('Feed selection')), feedRows, manage,
	E('p', {}, _('Apply saves pending settings and restarts Adblock.')),
	E('div', { class:'hab-actions' }, [reset, apply]), notice
]);
panel.hidden = true;
function fillFeeds() {
	const selected = chosen();
	const locked = applying || !L.hasViewPermission();
	const ids = [...new Set([...defaults, ...selected, ...liveFeeds])];
	feedRows.replaceChildren(...ids.map(id => {
		const input = E('input', { type:'checkbox', class:'hab-switch', role:'switch' });
		input.checked = selected.includes(id);
		input.disabled = locked || !available(id);
		input.addEventListener('change', () => {
			const next = new Set(chosen());
			if (input.checked) next.add(id); else next.delete(id);
			draft=[...next];
			notice.textContent = _('Selection changed. Press Apply to save.');
		});
		const label = feedNames.get(id) || id.replace(/_/g, ' ');
		return E('label', {class:'hab-row'}, [E('span', {}, available(id) ? label : label + ' — ' + _('Unavailable')), input]);
	}));
	reset.disabled = locked || !defaults.every(available);
	apply.disabled = locked;
	manage.disabled = applying;
}
feedTile.addEventListener('click', () => {
	panel.hidden = !panel.hidden;
	feedTile.setAttribute('aria-expanded', String(!panel.hidden));
	if (!panel.hidden) fillFeeds();
});
const dnsTile=design.metric('DNS Backend',backend);dnsTile.append(totalMemory);
const stats = E('div', { class: 'hab-metrics' }, [
	design.metric(tr('Blocked domains'), domains), feedTile,
	dnsTile
]);
stats.firstElementChild.append(delta);
 Array.from(stats.children).forEach((tile,i)=>tile.prepend(icon(['shield','feed','server'][i])));
 health.className='hab-sources';
poll.add(() => document.hidden?Promise.resolve():L.resolveDefault(fs.read_direct('/var/run/adb_runtime.json'), '').then(raw => {
	let info;
	try { info = JSON.parse(raw); } catch (error) { info = null; }
	if (!document.contains(status)) return;
	const phase = info?.adblock_status || '';
	status.dataset.phase = phase;

	const before=domains.textContent;
	const active = Array.isArray(info?.active_feeds) ? info.active_feeds.filter(id => id && id !== '-') : [];
	feedsTotal.textContent = info ? String(active.length) : '—';
	if (active.join() !== liveFeeds.join()) {
		liveFeeds = active;
		if (!panel.hidden) fillFeeds();
	}
	renderStatus(info,active,phase);
 if(before!==domains.textContent&&phase==='enabled'&&!domains.closest('[data-performance=true],[data-still=true]')&&!matchMedia('(prefers-reduced-motion: reduce)').matches)
  {
   const from=Number(before.replace(/,/g,'')),to=Number(domains.textContent.replace(/,/g,''));
   if(Number.isFinite(from)&&Number.isFinite(to)){
    const started=performance.now(),target=domains.textContent;
    const step=now=>{
     if(!document.contains(domains)||status.dataset.phase!=='enabled'||pendingUntil||!powered)return;
     const t=Math.min(1,Math.max(0,(now-started)/600));
     domains.textContent=t===1?target:Math.round(to+(from-to)*(1-t)**3).toLocaleString('en');
     if(t<1)requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
   }
  }
 updatePower(phase);
 if(pendingUntil)status.textContent=tr('Updating');
 if(pendingUntil || !powered || phase==='disabled' || phase==='stopped')domains.textContent=feedsTotal.textContent='—';
	const rows = [
        ['DNS Backend',info?.dns_backend],[tr('Last action'),info?.last_run],
		[tr('Active feeds'), active.join(', ')],
		[_('Status / Version'), info?.adblock_version], [_('Run Interfaces'), info?.run_ifaces],
		[_('Run Directories'), info?.run_directories], [_('Run Flags'), info?.run_flags],
		[_('System Info'), info?.system_info]
	];
	runtime.replaceChildren(...rows.flatMap(([label, value]) => [E('dt', {}, label), E('dd', {}, value || '—')]));
}), 2);

 runtimePanel.className='hab-box';
const dashboard=E('div',{class:'hab-dashboard'},[
	 E('div',{class:'hab-stack'},[summary,stats]),
	 E('div',{class:'hab-stack'},[feedBox,panel,recovery,runtimePanel])
	]);
	const page=design.page(tr('Overview'),[dashboard]);
 page.querySelector('.hab-heading').append(quick);
 return page;
},handleSaveApply:null,handleSave:null,handleReset:null});

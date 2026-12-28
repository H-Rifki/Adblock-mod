'use strict';'require dom';'require view';'require poll';'require fs';'require ui';'require uci';'require form';'require tools.widgets as widgets';
'require hornet-adblock.design as design';
'require rpc';
const tr=design.tr;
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
const go=path=>{location.href=L.url('admin','tools','adblock',...path.split('/'))};
const setting=(key,d)=>uci.get?.('adblock','global',key)??d;
const health=E('div'),healthNote=E('small'),history=E('div'),last=E('small');
const totalMemory=E('small'),backupSize=E('span',{},'—'),backupAt=E('small'), recoveryNote=E('small',{role:'status'});
const dns=E('div'),dnsNote=E('small',{role:'status'});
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
const refresh=writeBtn('Refresh report',async()=>{
 dnsNote.textContent=tr('Updating')+'…';
 await fs.exec_direct('/etc/init.d/adblock',['report','gen','10','50','+']);
 await readDashboard()
});
const reporting=setting('adb_report','0')==='1';
refresh.hidden=!reporting;
const graph=box('DNS statistics',[dns,dnsNote,E('div',{class:'hab-actions'},[refresh,design.button('DNS Report',()=>go('more/dnsreport'))])]);
let lastFetch=0,reading=false;
async function readDashboard(){
 if(reading)return;
 reading=true;lastFetch=Date.now();
 try{
  const raw=await fs.exec_direct('/usr/bin/adblock.sh',['dashboard']);
  const rows=raw.trim().split('\n').map(line=>line.split(' '));
  const [kind,n,size,stamp]=rows[0];
  history.replaceChildren(...rows.filter(a=>a[0]==='event').map(([,ts,action,domains])=>
    row(new Date(+ts*1000).toLocaleTimeString(),action+' · '+Number(domains).toLocaleString('en'))));
  if(kind!=='backup')throw new Error('No dashboard data');
  backupSize.textContent=+n?n+' · '+(+size/1048576).toFixed(2)+' MiB':tr('No saved lists');
  backupAt.textContent=+stamp?new Date(stamp*1000).toLocaleString():'';
  recover.disabled=!writable||!+n||status.dataset.phase!=='enabled';
  const stats=rows.find(a=>a[0]==='dns'),hours=rows.find(a=>a[0]==='hours')?.slice(1).map(Number);
  dns.replaceChildren();
  dnsNote.textContent=reporting?tr('No report yet'):tr('Use DNS Report to enable capture.');
  if(reporting&&stats&&hours?.length===24){
   const [,total,hits,end]=stats,peak=Math.max(1,...hours);
   const chart=E('div',{class:'hab-chart'},hours.map((n,i)=>{
    const bar=E('i',{title:'−'+(24-i)+' h · '+n});bar.style.height=Math.max(2,n/peak*100)+'%';if(!n)bar.style.opacity='.18';return bar
   }));
   dns.append(E('div',{class:'hab-metrics'},[design.metric(tr('Queries'),total),design.metric('NX',hits),design.metric(tr('Estimated'),(100*hits/total).toFixed(1)+'%')]),chart,
    row('−24 h','0 h'),E('strong',{},tr('Top domains')));
   for(const [,name,count] of rows.filter(a=>a[0]==='top'))dns.append(row(name,count));
   dnsNote.textContent='NX ≈ '+tr('Blocked')+' · '+tr('Last update')+' '+new Date(end*1000).toLocaleString()
  }
 }catch(e){dnsNote.textContent=e.message;recover.disabled=true}finally{reading=false}
}
const activity=box('Activity log',[history,design.button('Log View ›',()=>go('more/logread'))]);
const profileState=result[4]||{};
const profileButtons=[],currentProfile=E('small'),profileLabel=E('span',{class:'hab-profile-tag'});
let profileBusy=false;
function profileDisplay(){
 const level=profileState.level;
 profileLabel.textContent=level?(profileState.ads_enabled?level:tr('Disabled')):'—';
 for(const b of profileButtons){
  b.setAttribute('aria-pressed',String(profileState.ads_enabled&&b.dataset.key===level));
  b.disabled=!level||!writable||profileBusy
 }
}
for(const [k,mask] of [['basic','1000'],['balanced','1110'],['strict','1111']]){
 const b=design.button(k,async()=>{
  if(!writable||profileBusy||!profileState.level)return;
  if(powered&&!profileState.ads_enabled&&!confirm(tr('Enable ad blocking?')))return;
  if(k==='strict'&&!confirm(tr('All bundled ad domains. Some sites or apps may stop working.')))return;
  profileBusy=true;profileDisplay();
  try{
   const reply=await setProfile('profile:'+k+':'+(profileState[k]||mask),true);
   if(!reply.saved)throw Error(reply.error||tr('Failed'));
   profileState.level=k;profileState.ads_enabled=true;
   currentProfile.textContent=tr(powered?'Saved. Adblock was asked to reload DNS filtering.':'Saved. Enable Adblock in Overview to apply.')
  }catch(e){currentProfile.textContent=e.message}finally{profileBusy=false;profileDisplay()}
 });
 b.dataset.key=k;b.dataset.count=design.entries(profileState[k]||mask);profileButtons.push(b)
}
profileDisplay();
const profile=box('Protection profile',[E('div',{class:'hab-options'},profileButtons),currentProfile,design.button(tr('Blocked Services')+' ›',()=>go('block'))]);
const feedBox=box('Feed health',[health,healthNote,design.button(tr('Manage feeds'),()=>{if(panel.hidden)feedTile.click();panel.scrollIntoView({block:'nearest'})})]);
let previousRun='';
function renderStatus(info,active,phase){
 const healthMap=Object.fromEntries((info?.feed_health||'').trim().split(/\s+/).filter(Boolean).map(v=>v.split('=')));
 const ids=[...new Set([...active,...Object.keys(healthMap),...L.toArray(setting('adb_feed',[]))])];
 const states={restored:'Restored',failed:'Failed',updated:'Updated',retrying:'Retrying',disabled:'Disabled',active:'Active'};
 let good=0;
 health.replaceChildren(...ids.map(id=>{
  let state=phase==='running'?'retrying':phase!=='enabled'?'disabled':healthMap[id]||(active.includes(id)?'active':'disabled');
  if(['restored','updated','active'].includes(state))good++;
  return row(feedNames.get(id)||id,E('b',{class:'hab-badge','data-state':state},tr(states[state]||'Failed')))
 }));
 if(ids.length)feedsTotal.textContent=good+' / '+ids.length;
 const run=info?.last_run||'',match=run.match(/mode: ([^,]+), ([^,]+), duration: ([^,]+)/);
 healthNote.textContent=info?.retry_pending?tr('Retrying')+' · '+info.retry_pending:'';
 if(match){
  const [,action,stamp,duration]=match,when=stamp.slice(0,16).replace('T',' ');
  detail.textContent=tr('Last update')+' · '+when;
  last.textContent=action+' · '+duration;
  if(run!==previousRun){previousRun=run;lastFetch=0}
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
 power.disabled=!writable||switching||!!pendingUntil||phase==='running';
 reload.disabled=!writable||!powered||power.disabled;
}
power.onchange=async()=>{
 const next=power.checked;
 if(!writable||switching||pendingUntil||(!next&&!confirm(tr('Disable Adblock for all devices? Your rules will be kept.')))){
  power.checked=powered;return;
 }
 switching=true;power.disabled=true;reload.disabled=true;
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

const summary=design.hero([E('div',{class:'hab-banner'},[design.brand(),E('div',{},[E('strong',{},['HORNET ',E('em',{},'ADBLOCK')]),E('small',{},'Adblock-mod  /  v4.5.2')]),reload]),powerRow,powerNote,row(status,profileLabel),row(detail,last)]);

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
poll.add(() => L.resolveDefault(fs.read_direct('/var/run/adb_runtime.json'), '').then(raw => {
	let info;
	try { info = JSON.parse(raw); } catch (error) { info = null; }
	if (!document.contains(status)) return;
	const phase = info?.adblock_status || '';
	status.dataset.phase = phase;
	status.textContent = labels[phase] || (phase || _('No recent status'));
	domains.textContent = info?.blocked_domains ?? '—';
	const active = Array.isArray(info?.active_feeds) ? info.active_feeds.filter(id => id && id !== '-') : [];
	feedsTotal.textContent = info ? String(active.length) : '—';
	if (active.join() !== liveFeeds.join()) {
		liveFeeds = active;
		if (!panel.hidden) fillFeeds();
	}
	renderStatus(info,active,phase);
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
 suspend.textContent=phase==='paused'?tr('Resume'):tr('Suspend');
 suspend.disabled=!writable||!powered||!['enabled','paused'].includes(phase)||switching;
}), 2);

 runtimePanel.className='hab-box';
 const suspend=writeBtn('Suspend',async()=>fs.exec_direct('/etc/init.d/adblock',[status.dataset.phase==='paused'?'resume':'suspend']));
 suspend.disabled=true;
 const controlCard=box('Controls',[E('div',{class:'hab-actions'},[suspend,design.button(tr('Settings')+' ›',()=>go('settings'))])]);
const dashboard=E('div',{class:'hab-dashboard'},[
	 E('div',{class:'hab-stack'},[summary,stats,profile]),
	 E('div',{class:'hab-stack'},[feedBox,panel,recovery]),
	 E('div',{class:'hab-stack'},[graph,activity,runtimePanel,controlCard])
	]);
	return design.page(tr('Overview'),[dashboard]);
},handleSaveApply:null,handleSave:null,handleReset:null});

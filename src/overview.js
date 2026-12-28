'use strict';'require dom';'require view';'require poll';'require fs';'require ui';'require uci';'require form';'require tools.widgets as widgets';
'require hornet-adblock.design as design';
'require rpc';
const tr=design.tr;
const getProfile=rpc.declare({object:'hornet.adblock',method:'get',expect:{'':{}}});
const setProfile=rpc.declare({object:'hornet.adblock',method:'set',params:['id','enabled'],expect:{'':{}},reject:true});
function handleAction(ev){if(ev==='restart'||ev==='reload'){const map=document.querySelector('.cbi-map');return dom.callClassMethod(map,'save').then(L.bind(ui.changes.apply,ui.changes)).then(function(){document.querySelectorAll('.cbi-page-actions button').forEach(function(btn){btn.disabled=true;btn.blur();});return fs.exec_direct('/etc/init.d/adblock',[ev]);})}else{if(ev!=='stop'){document.querySelectorAll('.cbi-page-actions button').forEach(function(btn){btn.disabled=true;btn.blur();});if(document.getElementById('status')&&document.getElementById('status').dataset.phase==='paused'){ev='resume';}}
return fs.exec_direct('/etc/init.d/adblock',[ev]);}}
return view.extend({load:function(){return Promise.all([L.resolveDefault(fs.read_direct('/etc/adblock/adblock.custom.feeds'),''),L.resolveDefault(fs.read_direct('/etc/adblock/adblock.feeds'),''),L.resolveDefault(fs.read_direct('/etc/adblock/adblock.categories'),''),uci.load('adblock'),L.resolveDefault(getProfile(),{})]);},render:function(result){let m,s,o;m = new form.Map('adblock');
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
const go=path=>{location.href=L.url('admin','tools','adblock',path)};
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
const graph=box('DNS statistics',[dns,dnsNote,E('div',{class:'hab-actions'},[refresh,design.button('DNS Report',()=>go('dnsreport'))])]);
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
const activity=box('Activity log',[history,design.button('Log View ›',()=>go('logread'))]);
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
  if(!profileState.ads_enabled&&!confirm(tr('Enable ad blocking?')))return;
  if(k==='strict'&&!confirm(tr('All bundled ad domains. Some sites or apps may stop working.')))return;
  profileBusy=true;profileDisplay();
  try{
   const reply=await setProfile('profile:'+k+':'+(profileState[k]||mask),true);
   if(!reply.saved)throw Error(reply.error||tr('Failed'));
   profileState.level=k;profileState.ads_enabled=true;
   currentProfile.textContent=profileState.ads_enabled?tr('Saved. Adblock was asked to reload DNS filtering.'):tr('Block ads')+' · '+tr('Disabled')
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

const summary=design.hero([E('div',{class:'hab-banner'},[design.brand(),E('div',{},[E('strong',{},['HORNET ',E('em',{},'ADBLOCK')]),E('small',{},'Adblock-mod  /  v4.5.0')]),reload]),row(status,profileLabel),row(detail,last)]);

let feedOption;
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
const widget = () => feedOption?.getUIElement('global');
const chosen = () => L.toArray(widget()?.getValue());
const available = id => Object.prototype.hasOwnProperty.call(feeds || {}, id);
const manage = design.button(_('Manage All Feeds'), () => {
	const tab = document.querySelector('.hab li[data-tab="feeds"] a');
	if (!tab) { notice.textContent = _('Open Settings → Feed Selection.'); return; }
	tab.click();
	tab.closest('li').scrollIntoView({block:'center', inline:'nearest'});
});
const reset = design.button(_('Reset Default Feeds'), () => {
	if (!window.confirm(_('Replace selected feeds with AdGuard Tracking, CERT Polska and OISD Big? Other feeds will be deselected.'))) return;
	widget().setValue(defaults.slice());
	fillFeeds();
	notice.textContent = _('Defaults selected. Press Apply to save.');
});
const apply = design.button(_('Apply'), async () => {
	if (applying || !L.hasViewPermission() || !widget()) return;
	applying = true;
	fillFeeds();
	notice.textContent = _('Saving…');
	try {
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
	const locked = applying || !L.hasViewPermission() || !widget();
	const ids = [...new Set([...defaults, ...selected, ...liveFeeds])];
	feedRows.replaceChildren(...ids.map(id => {
		const input = E('input', { type:'checkbox', class:'hab-switch', role:'switch' });
		input.checked = selected.includes(id);
		input.disabled = locked || !available(id);
		input.addEventListener('change', () => {
			const next = new Set(chosen());
			if (input.checked) next.add(id); else next.delete(id);
			widget().setValue([...next]);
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
	const rows = [
        ['DNS Backend',info?.dns_backend],[tr('Last action'),info?.last_run],
		[tr('Active feeds'), active.join(', ')],
		[_('Status / Version'), info?.adblock_version], [_('Run Interfaces'), info?.run_ifaces],
		[_('Run Directories'), info?.run_directories], [_('Run Flags'), info?.run_flags],
		[_('System Info'), info?.system_info]
	];
	runtime.replaceChildren(...rows.flatMap(([label, value]) => [E('dt', {}, label), E('dd', {}, value || '—')]));
	const suspend = document.querySelector('#btn_suspend');
	if (suspend) suspend.textContent = phase === 'paused' ? tr('Resume') : tr('Suspend');
	if (phase !== 'running' && L.hasViewPermission())
		document.querySelectorAll('.hab .cbi-page-actions button').forEach(button => { button.disabled = false; });
}), 2);
s=m.section(form.NamedSection,'global','adblock',tr('Settings'));s.addremove=false;s.tab('general',_('General Settings'));s.tab('additional',_('Additional Settings'));s.tab('adv_dns',_('Advanced DNS Settings'));s.tab('adv_report',_('Advanced Report Settings'));s.tab('adv_email',_('Advanced E-Mail Settings'));s.tab('feeds',_('Feed Selection'));o=s.taboption('general',form.DummyValue,'_sub');o.rawhtml=true;o.default='<em style="color:#37c;font-weight:bold;">'+_('Changes on this tab needs an adblock service restart to take effect.')+'</em>'
+'<hr style="width: 200px; height: 1px;" />';o=s.taboption('general',form.Flag,'adb_enabled',_('Enabled'),_('Enable the adblock service.'));o.rmempty=false;o=s.taboption('general',widgets.NetworkSelect,'adb_trigger',_('Startup Trigger Interface'),_('List of available network interfaces to trigger the adblock start.'));o.multiple=true;o.nocreate=true;o.rmempty=true;o=s.taboption('general',form.Value,'adb_triggerdelay',_('Trigger Delay'),_('Additional trigger delay in seconds before adblock processing begins.'));o.placeholder='5';o.datatype='range(1,300)';o.rmempty=true;o=s.taboption('general',form.Flag,'adb_dnsforce',_('Force Local DNS'),_('Redirect all DNS queries from specified zones to the local DNS resolver, applies to UDP and TCP protocol.'));o.rmempty=false;o=s.taboption('general',widgets.ZoneSelect,'adb_zonelist',_('Forced Zones'),_('Firewall source zones that should be forced locally.'));o.depends('adb_dnsforce','1');o.multiple=true;o.nocreate=true;o.rmempty=true;o=s.taboption('general',form.DynamicList,'adb_portlist',_('Forced Ports'),_('Firewall ports that should be forced locally.'));o.depends('adb_dnsforce','1');o.multiple=true;o.nocreate=false;o.datatype='port';o.value('53');o.value('853');o.value('5353');o.rmempty=true;o=s.taboption('general',form.Flag,'adb_tld',_('TLD Compression'),_('The top level domain compression removes thousands of needless host entries from the final DNS blocklist.'));o.default=1
o.rmempty=true;o=s.taboption('general',form.Flag,'adb_safesearch',_('Enable SafeSearch'),_('Enforcing SafeSearch for google, bing, brave, duckduckgo, yandex, youtube and pixabay.'));o.rmempty=false;o=s.taboption('general',form.MultiValue,'adb_safesearchlist',_('Limit SafeSearch'),_('Limit SafeSearch to certain providers.'));o.depends('adb_safesearch','1');o.value('google');o.value('bing');o.value('brave');o.value('duckduckgo');o.value('yandex');o.value('youtube');o.value('pixabay');o.rmempty=true;o=s.taboption('general',form.Flag,'adb_report',_('DNS Report'),_('Gather DNS related network traffic via tcpdump and provide a DNS Report on demand. \
   This needs the additional \'tcpdump\' or \'tcpdump-mini\' package installation and a full adblock service restart to take effect.'));o.rmempty=false;o=s.taboption('general',form.Flag,'adb_mail',_('E-Mail Notification'),_('Send adblock related notification e-mails. \
   This needs the additional \'msmtp\' package installation.'));o.rmempty=false;o=s.taboption('general',form.Value,'adb_mailreceiver',_('E-Mail Receiver Address'),_('Receiver address for adblock notification e-mails.'));o.depends('adb_mail','1');o.placeholder='name@example.com';o.rmempty=true;o=s.taboption('additional',form.DummyValue,'_sub');o.rawhtml=true;o.default='<em style="color:#37c;font-weight:bold;">'+_('Changes on this tab needs an adblock service restart to take effect.')+'</em>'
+'<hr style="width: 200px; height: 1px;" />';o=s.taboption('additional',form.Flag,'adb_debug',_('Verbose Debug Logging'),_('Enable verbose debug logging in case of any processing errors.'));o.rmempty=false;o=s.taboption('additional',form.ListValue,'adb_nicelimit',_('Nice Level'),_('The selected priority will be used for adblock background processing.'));o.value('-20',_('Highest Priority'));o.value('-10',_('High Priority'));o.value('0',_('Normal Priority'));o.value('10',_('Less Priority'));o.value('19',_('Least Priority'));o.default='0';o.placeholder=_('-- default --');o.create=true;o.optional=true;o.rmempty=true;o=s.taboption('additional',form.Value,'adb_basedir',_('Base Directory'),_('Base working directory during adblock processing.'));o.placeholder='/tmp';o.rmempty=true;o=s.taboption('additional',form.Value,'adb_backupdir',_('Backup Directory'),_('Target directory for blocklist backups.'));o.placeholder='/tmp/adblock-backup';o.rmempty=true;o=s.taboption('additional',form.ListValue,'adb_fetchcmd',_('Download Utility'),_('List of supported and fully pre-configured download utilities.'));o.value('uclient-fetch');o.value('wget');o.value('curl');o.optional=true;o.rmempty=true;o=s.taboption('additional',form.Flag,'adb_fetchinsecure',_('Download Insecure'),_('Don\'t check SSL server certificates during download.'));o.default=0
o.rmempty=true;o=s.taboption('adv_dns',form.DummyValue,'_sub');o.rawhtml=true;o.default='<em style="color:#37c;font-weight:bold;">'+_('Changes on this tab needs an adblock service restart to take effect.')+'</em>'
+'<hr style="width: 200px; height: 1px;" />';o=s.taboption('adv_dns',form.ListValue,'adb_dns',_('DNS Backend'),_('List of supported DNS backends.'));o.value('dnsmasq',_('dnsmasq'));o.value('unbound',_('unbound'));o.value('named',_('bind'));o.value('smartdns',_('smartdns'));o.value('kresd',_('kresd'));o.value('raw',_('raw'));o.optional=true;o.rmempty=true;o=s.taboption('adv_dns',form.Flag,'adb_dnsshift',_('Shift DNS Blocklist'),_('Shift the final DNS blocklist to the backup directory and only set a soft link to this file in memory. \
   As long as your backup directory resides on an external drive, enable this option to save memory.'));o.rmempty=true;o=s.taboption('adv_dns',form.Flag,'adb_dnsflush',_('Flush DNS Cache'),_('Empty the DNS cache before adblock processing starts to reduce the memory consumption.'));o.rmempty=true;o=s.taboption('adv_dns',form.Value,'adb_lookupdomain',_('DNS Lookup Domain'),_('Domain to check for a successful DNS backend restart.'));o.placeholder='localhost';o.rmempty=true;o=s.taboption('adv_dns',form.Value,'adb_dnsdir',_('DNS Directory'),_('Overwrite the default target directory for the generated blocklist.'));o.rmempty=true;o=s.taboption('adv_dns',form.ListValue,'adb_dnsinstance',_('DNS Instance'),_('Set the dns backend instance used by adblock.'));o.depends('adb_dns','dnsmasq');o.value('0',_('First instance (default)'));o.value('1',_('Second instance'));o.value('2',_('Third instance'));o.optional=true;o.rmempty=true;o=s.taboption('adv_dns',form.Value,'adb_dnstimeout',_('DNS Restart Timeout'),_('Timeout to wait for a successful DNS backend restart.'));o.placeholder='20';o.datatype='range(5,60)';o.rmempty=true;o=s.taboption('adv_dns',form.DynamicList,'adb_denyip',_('Block Local Client IPs'),_('Block all requests of certain DNS clients based on their IP address (RPZ-CLIENT-IP).'));o.datatype='or(ip4addr("nomask"),ip6addr("nomask"))';o.depends('adb_dns','bind');o.optional=true;o.rmempty=true;o=s.taboption('adv_dns',form.DynamicList,'adb_allowip',_('Allow Local Client IPs'),_('Allow all requests of certain DNS clients based on their IP address (RPZ-CLIENT-IP).'));o.datatype='or(ip4addr("nomask"),ip6addr("nomask"))';o.depends('adb_dns','bind');o.optional=true;o.rmempty=true;o=s.taboption('adv_dns',form.Flag,'adb_jail',_('Jail Blocklist'),_('Builds an additional restrictive DNS blocklist to block access to all domains except those listed in the allowlist. \
   You can use this restrictive blocklist e.g. for guest wifi or kidsafe configurations.'));o.rmempty=true;o=s.taboption('adv_dns',form.Value,'adb_jaildir',_('Jail Directory'),_('Target directory for the generated jail blocklist. \
   If this directory points to your DNS directory, the jail blocklist replaces your default blocklist.'));o.depends('adb_jail','1');o.placeholder='/tmp';o.rmempty=true;o=s.taboption('adv_report',form.DummyValue,'_sub');o.rawhtml=true;o.default='<em style="color:#37c;font-weight:bold;">'+_('Changes on this tab needs an adblock service restart to take effect.')+'</em>'
+'<hr style="width: 200px; height: 1px;" />';o=s.taboption('adv_report',form.DummyValue,'_sub');o.rawhtml=true;o.default='<em><b>Changes on this tab needs a full adblock service restart to take effect.</b></em>';o=s.taboption('adv_report',widgets.DeviceSelect,'adb_repiface',_('Report Interface'),_('List of available network devices used by tcpdump.'));o.nocreate=false;o.rmempty=true;o=s.taboption('adv_report',form.Value,'adb_reportdir',_('Report Directory'),_('Target directory for DNS related report files.'));o.placeholder='/tmp/adblock-report';o.rmempty=true;o=s.taboption('adv_report',form.Value,'adb_repchunkcnt',_('Report Chunk Count'),_('Report chunk count used by tcpdump.'));o.placeholder='5';o.datatype='range(1,10)';o.rmempty=true;o=s.taboption('adv_report',form.Value,'adb_repchunksize',_('Report Chunk Size'),_('Report chunk size used by tcpdump in MByte.'));o.placeholder='1';o.datatype='range(1,10)';o.rmempty=true;o=s.taboption('adv_report',form.Value,'adb_replisten',_('Report Ports'),_('Space separated list of ports used by tcpdump.'));o.placeholder='53';o.rmempty=true;o=s.taboption('adv_report',form.Flag,'adb_represolve',_('Resolve IPs'),_('Resolve reporting IP addresses by using reverse DNS (PTR) lookups.'));o.rmempty=true;o=s.taboption('adv_report',form.Flag,'adb_map',_('GeoIP Map'),_('Enable a GeoIP map that shows the geographical location of the blocked domains. This requires external requests to get the map tiles and geolocation data.'));o.optional=true;o.rmempty=true;o=s.taboption('adv_email',form.DummyValue,'_sub');o.rawhtml=true;o.default='<em style="color:#37c;font-weight:bold;">'+_('Changes on this tab needs an adblock service restart to take effect.')+'</em>'
+'<hr style="width: 200px; height: 1px;" />';o=s.taboption('adv_email',form.Value,'adb_mailsender',_('E-Mail Sender Address'),_('Sender address for adblock notification E-Mails.'));o.placeholder='no-reply@adblock';o.rmempty=true;o=s.taboption('adv_email',form.Value,'adb_mailtopic',_('E-Mail Topic'),_('Topic for adblock notification E-Mails.'));o.placeholder='adblock notification';o.rmempty=true;o=s.taboption('adv_email',form.Value,'adb_mailprofile',_('E-Mail Profile'),_('Profile used by \'msmtp\' for adblock notification E-Mails.'));o.placeholder='adb_notify';o.rmempty=true;let feed,feeds,chain,descr;if(result&&Object.keys(result).length){if(result[0]){try{feeds=JSON.parse(result[0]);}catch(e){ui.addNotification(null,E('p',_('Unable to parse the custom feed file!')),'error');}}
if(result[1]&&(!feeds||(feeds&&!Object.keys(feeds).length))){try{feeds=JSON.parse(result[1]);}catch(e){ui.addNotification(null,E('p',_('Unable to parse the default feed file!')),'error');}}}
o=s.taboption('feeds',form.DummyValue,'_sub');o.rawhtml=true;o.default='<em style="color:#37c;font-weight:bold;">'+_('Changes on this tab needs an adblock service reload to take effect.')+'</em>'
+'<hr style="width: 200px; height: 1px;" />'
+'<em style="color:#37c;font-weight:bold;">'+_('External Blocklist Feeds')+'</em>';if(feeds&&Object.keys(feeds).length){feedOption=o=s.taboption('feeds',form.MultiValue,'adb_feed',_('Blocklist Feed'));for(let i=0;i<Object.keys(feeds).length;i++){feed=Object.keys(feeds)[i].trim();chain=feeds[feed].size.trim()||'in';descr=feeds[feed].descr.trim()||'-';o.value(feed,feed+' ('+chain+', '+descr+')');}
o.optional=true;o.rmempty=true;}
var code,category,list,path,categories=[];if(result[2]){categories=result[2].trim().split('\n');}
o=s.taboption('feeds',form.DummyValue,'_sub');o.rawhtml=true;o.default='<hr style="width: 200px; height: 1px;" /><em style="color:#37c;font-weight:bold;">'+_('UTCapitole Archive Selection')+'</em>';o=s.taboption('feeds',form.DynamicList,'adb_utc_feed',_('Categories'));for(var i=0;i<categories.length;i++){code=categories[i].match(/^(\w+);/)?.[1]?.trim();if(code==='utc'){category=categories[i].match(/^\w+;(.*$)/)[1].trim();o.value(category);}}
o.optional=true;o.rmempty=true;o=s.taboption('feeds',form.DummyValue,'_sub');o.rawhtml=true;o.default='<hr style="width: 200px; height: 1px;" /><em style="color:#37c;font-weight:bold;">'+_('StevenBlack List Selection')+'</em>';o=s.taboption('feeds',form.DynamicList,'adb_stb_feed',_('Categories'));for(var i=0;i<categories.length;i++){code=categories[i].match(/^(\w+);/)?.[1]?.trim();if(code==='stb'){list=categories[i].match(/^\w+;(.*);/)[1].trim();path=categories[i].match(/^.*;(.*$)/)[1].trim();o.value(path,list);}}
o.optional=true;o.rmempty=true;o=s.taboption('feeds',form.DummyValue,'_sub');o.rawhtml=true;o.default='<hr style="width: 200px; height: 1px;" /><em style="color:#37c;font-weight:bold;">'+_('Hagezi List Selection')+'</em>';o=s.taboption('feeds',form.DynamicList,'adb_hag_feed',_('Categories'));for(var i=0;i<categories.length;i++){code=categories[i].match(/^(\w+);/)?.[1]?.trim();if(code==='hag'){list=categories[i].match(/^\w+;(.*);/)[1].trim();path=categories[i].match(/^.*;(.*$)/)[1].trim();o.value(path,list);}}
o.optional=true;o.rmempty=true;o=s.taboption('feeds',form.DummyValue,'_sub');o.rawhtml=true;o.default='<hr style="width: 200px; height: 1px;" /><em style="color:#37c;font-weight:bold;">'+_('1Hosts List Selection')+'</em>';o=s.taboption('feeds',form.DynamicList,'adb_hst_feed',_('Categories'));for(var i=0;i<categories.length;i++){code=categories[i].match(/^(\w+);/)?.[1]?.trim();if(code==='hst'){list=categories[i].match(/^\w+;(.*);/)[1].trim();path=categories[i].match(/^.*;(.*$)/)[1].trim();o.value(path,list);}}
o.optional=true;o.rmempty=true;s=m.section(form.NamedSection,'global');s.render=L.bind(function(){return E('div',{'class':'cbi-page-actions'},[E('button',{'class':'btn cbi-button cbi-button-negative important','style':'float:none;margin-right:.4em;','click':function(){if(window.confirm(tr('Stop DNS filtering for all devices?')))return handleAction('stop');}},[tr('Stop')]),E('button',{'class':'btn cbi-button cbi-button-apply important','style':'float:none;margin-right:.4em;','id':'btn_suspend','click':function(){return handleAction('suspend');}},[tr('Suspend')]),E('button',{'class':'btn cbi-button cbi-button-positive important','style':'float:none;margin-right:.4em;','click':function(){return handleAction('reload');}},[tr('Save & Reload')]),E('button',{'class':'btn cbi-button cbi-button-positive important','style':'float:none','click':function(){handleAction('restart');}},[tr('Save & Restart')])])});return m.render().then(settings => {
	runtimePanel.className='hab-box';
	const controls=settings.querySelector('.cbi-page-actions');
	const controlCard=box('Controls',controls?[controls]:[]);
	controlCard.hidden=!controls;
    if(controls)controls.querySelectorAll('button').forEach(b=>b.type='button');
	if(controls)controls.querySelectorAll('button').forEach(b=>b.disabled=!writable);
	const dashboard=E('div',{class:'hab-dashboard'},[
	 E('div',{class:'hab-stack'},[summary,stats,profile]),
	 E('div',{class:'hab-stack'},[feedBox,panel,recovery]),
	 E('div',{class:'hab-stack'},[graph,activity,runtimePanel,controlCard])
	]);
	const page = design.page(tr('Overview'), [dashboard,settings]);
	page.addEventListener('cbi-dropdown-change', ev => {
		if (!panel.hidden && ev.target.closest('[data-tab="feeds"]')) queueMicrotask(fillFeeds);
	});
	return page;
});},handleSaveApply:null,handleSave:null,handleReset:null});
'use strict';
'require view';
'require fs';
'require hornet-adblock.design as design';

const tr=design.tr;
return view.extend({
 render(){
  const input=E('input',{type:'text',placeholder:'example.com','aria-label':tr('Domain'),maxlength:254,autocapitalize:'off',spellcheck:'false'});
  const result=E('p',{role:'status'});
  const check=design.button(tr('Check domain'),async()=>{
   const name=input.value.trim().toLowerCase().replace(/\.$/,'');
   if(!design.isDomain(name)){result.textContent=tr('Enter a valid domain.');return}
   input.disabled=check.disabled=true;
   result.textContent=tr('Checking…');
   try{
    const [allow,block,raw]=await Promise.all(['adblock.allowlist','adblock.blocklist'].map(f=>fs.read_direct('/etc/adblock/'+f)).concat(fs.read_direct('/var/run/adb_runtime.json')));
    const contains=text=>text.split(/\r?\n/).some(line=>line.trim().split(/\s+/)[0].toLowerCase()===name);
    const local=contains(allow)?'Allowlist':contains(block)?'Blocklist':tr('No exact local rule');
    let live=tr('Filtering inactive or updating');
    if(JSON.parse(raw).adblock_status==='enabled'){
     const output=await fs.exec_direct('/etc/init.d/adblock',['query',name]);
     const active=output.split('in backups')[0];
     live=!active.includes('in active blocklist')?tr('Unavailable'):/^\s*\+\s/m.test(active)?tr('Blocklist match (domain or parent)'):tr('No active match');
    }
    result.textContent=name+' · '+local+' · '+live;
   }catch(e){result.textContent=tr('Check unavailable')+' · '+e.message}
   finally{input.disabled=check.disabled=false}
  },true);
  check.disabled=!L.hasViewPermission();
  input.addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();check.click()}});
  const links=['Allowlist','Blocklist'].map(label=>design.button(tr(label),()=>{location.href=L.url('admin','tools','adblock','block')+'#'+label.toLowerCase()}));
  return design.page(tr('Domain Checker'),[E('section',{class:'hab-box'},[
   E('p',{},tr('Allowlist takes priority')),input,check,result,
   E('small',{},tr('Checks saved rules and the active DNS list. This is not a live DNS lookup.')),E('div',{class:'hab-quick'},links)
  ])]);
 },handleSaveApply:null,handleSave:null,handleReset:null
});

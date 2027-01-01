const assert = require('node:assert/strict');
const read = name => require('node:fs').readFileSync('src/'+name+'.js','utf8');
const overview=read('overview');
const fragment=overview.slice(overview.indexOf('const setting='),overview.indexOf('const snapshot='));
const render=new Function('uci','writable','E','tr','design',fragment+';return {restore,retry,retries}');
const allowed=new Function(read('settings').match(/const allowed=\{adb_interval:.*?\};/)[0]+'return allowed')();
for(const key of ['adb_autorestore','adb_autoretry'])assert.equal(allowed[key][0],'0');
for(const a of [undefined,'0','1'])for(const b of [undefined,'0','1']){
 const config={adb_autorestore:a,adb_autoretry:b};
 const controls=render({get:(_,__,key)=>config[key]},true,()=>({}),s=>s,{button:()=>({classList:{add(){}}})});
 assert.equal(controls.restore.checked,a==='1');
 assert.equal(controls.retry.checked,b==='1');
 assert.equal(controls.retries.disabled,b!=='1');
 assert.equal(controls.retries.value,'30');
 controls.retry.checked=!controls.retry.checked;
 controls.retry.onchange();
 assert.equal(controls.retries.disabled,b==='1');
}
console.log('PASS: recovery preferences and interval');

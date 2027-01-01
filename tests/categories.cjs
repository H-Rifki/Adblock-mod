// Run with node tests/categories.cjs path/to/merged/services.tsv
const fs = require('node:fs'), assert = require('node:assert/strict');
const services = fs.readFileSync(process.argv[2],'utf8').trim().split('\n').map(line => {
 const [id,category,name] = line.split('\t');
 return {id, category, name, enabled:false};
});
const nodes = [], calls = [];
global.E = (tag,attrs={},kids=[]) => {
 const el = {remove(){},tag,attrs,value:'',children:[kids].flat(),dataset:{},style:{removeProperty(){}},classList:{toggle(){},add(){}},
  setAttribute(k,v){attrs[k]=v}, addEventListener(k,v){attrs[k]=v},
  querySelector(t){return this.children.find(n=>n.tag===t)||{remove(){},replaceWith(){},querySelector(){return {replaceWith(){}}}}},
  append(...kids){this.children.push(...kids)}, replaceChildren(...kids){this.children=kids}};
 nodes.push(el);
 return el;
};
global.document={createTextNode:x=>x,documentElement:{hasAttribute:()=>true}};global.location={hash:''};global.setInterval=()=>0;global.localStorage={getItem:()=>null,setItem(){}};
global._=x=>x;
global.L={media:()=>'',resource:x=>x,hasViewPermission:()=>true};
global.view=global.baseclass={extend:x=>x};
global.window={confirm:msg=>!msg.includes('disconnect')};
global.rpc={declare:()=>async (...args)=>{calls.push(args);return {saved:true}}};
const load = name=>new Function(fs.readFileSync('src/'+name+'.js','utf8'))();
global.design=load('design');
load('block').render({services});
const tiles=nodes.filter(n=>n.attrs.class==='hab-category');
assert.equal(tiles.length,8);
assert.deepEqual(tiles.map(t=>t.children[1]),['Browser','Stream','Gamers','Shop','Social & Chat','AI','Cloud','Other']);
const list=nodes.find(n=>n.attrs.class==='hab-list hab-services');
const btn=text=>nodes.find(n=>n.tag==='button' && n.children.includes(text));
(async()=>{
 let total=0;
 for(const tile of tiles){
  tile.attrs.click();
  const count=Number(tile.querySelector('small').textContent);
  assert(count>0);
  assert.equal(list.children.length,count);
  total+=count;
 }
 assert.equal(total,services.length);
 await btn('Block category').attrs.click();
 assert.equal(calls.length,0);
 btn('Stream').attrs.click();
 await btn('Block category').attrs.click();
 assert.deepEqual(calls,[['stream',true]]);
 const streams=services.filter(s=>s.category==='stream').length;
 assert.equal(services.filter(s=>s.enabled).length,streams);
 nodes.find(n=>n.textContent==='Blocked  '+streams).attrs.click();
 assert.equal(list.children.length,streams);
 const search=nodes.find(n=>n.attrs.type==='search');
 search.value='SOOKA'; search.attrs.input();
 assert.equal(list.children.length,1);
 assert(btn('Block category').hidden);
 list.children[0].children[0].attrs.click();
 btn('★').attrs.click();
 assert.equal(list.children.length,1);
 assert.equal(list.children[0].children[0].textContent,'★');
 assert.equal(calls.length,1);
 console.log('OK',total,'services in 8 categories');
})();

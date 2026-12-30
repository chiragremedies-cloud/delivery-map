// node test-github.cjs <folder for pictures> [live]   Tests docs/ as GitHub would serve it, or the real link with "live".
const fs=require('fs'),path=require('path');const {chromium}=require(path.resolve(__dirname,'../../../brag-output/work/node_modules/playwright-core'));
const out=process.argv[2],live=process.argv[3]==='live',top=path.resolve(__dirname,'../..'),docs=path.join(top,'docs');
const U=live?'https://chiragremedies-cloud.github.io/delivery-map/':'https://dmap.test/delivery-map/',key=fs.readFileSync(path.join(top,'private/key.txt'),'utf8').trim();
const T={'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json','.png':'image/png'};
const r=[],ok=(n,c)=>r.push((c?'ok   ':'FAIL ')+n),bad=[],hosts=new Set();
async function ctx(b,viewport){const c=await b.newContext({viewport,hasTouch:viewport.width<500});c.on('request',q=>{const u=new URL(q.url());if(/^http/.test(u.protocol))hosts.add(u.host);if(q.url().includes(key))bad.push('key sent in a request')});
 if(!live)await c.route('**/*',q=>{const u=new URL(q.request().url());if(u.host!=='dmap.test')return q.abort();let f=path.join(docs,decodeURIComponent(u.pathname.replace('/delivery-map/','/')));if(u.pathname.endsWith('/'))f=path.join(docs,'index.html');
  if(!fs.existsSync(f))return q.fulfill({status:404,body:''});q.fulfill({contentType:T[path.extname(f)]||'application/octet-stream',body:fs.readFileSync(f)})});return c}
const watch=(p,n)=>{p.on('pageerror',e=>bad.push(n+' '+e.message));p.on('console',m=>{if(m.type()==='error')bad.push(n+' '+m.text())})};
async function main(b,name,vp){const c=await ctx(b,vp),p=await c.newPage();watch(p,name);await p.goto(U+'#'+key);await p.waitForSelector('#find',{timeout:20000});
 const count=()=>p.locator('#panel p[role=status].soft').innerText();ok(name+' opens straight away, '+await count(),/^1064 shops, 2 on/.test(await count()));ok(name+' stays on the link',p.url().startsWith(U));
 ok(name+' no edit buttons',await p.locator('#add').count()===0);await p.waitForTimeout(5000);await p.screenshot({path:`${out}/g-${name}-1.png`});
 ok(name+' map credit',/OpenStreetMap/.test(await p.innerText('.maplibregl-ctrl-attrib')));ok(name+' no sideways scroll',await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
 await p.selectOption('#p-pin','yes');await p.locator('li button').first().click();ok(name+' phone and directions',await p.locator('a[href^="tel:"]').count()===1&&/destination=22\.\d+,75\.\d+$/.test(await p.getAttribute('#dir','href')));
 ok(name+' nothing editable',await p.locator('#edit,#del,#move,#place').count()===0&&await p.isDisabled('#s-Mon'));await p.waitForTimeout(1500);await p.screenshot({path:`${out}/g-${name}-2.png`});
 await p.goto('about:blank');await p.goto(U);await p.waitForSelector('#find');ok(name+' plain link works after first time',true);await c.close()}
async function gate(b){const c=await ctx(b,{width:375,height:740}),p=await c.newPage();watch(p,'gate');await p.goto(U);await p.waitForSelector('#gate');ok('stranger sees no shops',await p.locator('li').count()===0);await p.screenshot({path:`${out}/g-gate.png`});
 await p.fill('#gate-code','hello');await p.click('#gate button');ok('short code refused',/full link/.test(await p.innerText('#gate-note')));
 await p.fill('#gate-code','A'.repeat(43));await p.click('#gate button');await p.waitForFunction(()=>/does not open/.test(document.querySelector('#gate-note')?.textContent));ok('wrong code refused',await p.locator('li').count()===0);
 await p.fill('#gate-code',U+'#'+key);await p.click('#gate button');await p.waitForSelector('#find');ok('pasted staff link opens',true);await c.close()}
(async()=>{const b=await chromium.launch({channel:'chrome',headless:true,args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']});
 try{for(const x of await Promise.allSettled([main(b,'pc',{width:1280,height:760}),main(b,'phone',{width:375,height:740}),gate(b)]))if(x.status==='rejected')r.push('FAIL '+String(x.reason).slice(0,500))}
 finally{console.log(r.join('\n'));console.log('sites contacted:',[...hosts].join(', '));console.log('page errors:',[...new Set(bad)]);await b.close()}})();

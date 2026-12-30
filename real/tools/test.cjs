// node test.cjs <folder for pictures>   Tests the page with the real list and a stand-in for Claude's storage.
const fs=require('fs'),path=require('path');const {chromium}=require(path.resolve(__dirname,'../../../brag-output/work/node_modules/playwright-core'));
const out=process.argv[2],site=path.resolve(__dirname,'../site'),data=path.resolve(__dirname,'../data');
const seed=Object.fromEntries(fs.readdirSync(data).filter(f=>/^\d\d\.json$/.test(f)).map(f=>['areas/'+f.slice(0,2),JSON.parse(fs.readFileSync(path.join(data,f),'utf8'))]));
const T={'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json','.png':'image/png','.woff2':'font/woff2'};
const CSP="default-src 'self';script-src 'self' 'unsafe-inline' blob:;style-src 'self' 'unsafe-inline';img-src 'self' data: blob:;worker-src blob: 'self';connect-src 'self' blob: data:";
const shim=fs.readFileSync(path.join(__dirname,'shim.js'),'utf8');
async function ctx(b,opt){const c=await b.newContext(opt);await c.route('**/*',r=>{const u=new URL(r.request().url());if(u.hostname!=='dmap.test')return r.abort();
  if(u.pathname==='/dev/seed.json')return r.fulfill({contentType:'application/json',body:JSON.stringify(seed)});const f=path.join(site,u.pathname==='/'?'index.html':decodeURIComponent(u.pathname));
  if(!fs.existsSync(f))return r.fulfill({status:404,body:''});r.fulfill({contentType:T[path.extname(f)]||'application/octet-stream',body:fs.readFileSync(f),headers:{'content-security-policy':CSP}})});await c.addInitScript(shim);return c}
const bad=[],watch=(p,n)=>{p.on('pageerror',e=>bad.push(n+' '+e.message));p.on('console',m=>{if(['error','warning'].includes(m.type())&&!/GL Driver|Expected value to be of type number/.test(m.text()))bad.push(n+' '+m.text())})};
const U='http://dmap.test/';
async function main(b,name,viewport){const r=[],ok=(n,c)=>r.push((c?'ok   ':'FAIL ')+name+': '+n);const c=await ctx(b,{viewport,hasTouch:name==='phone'}),p=await c.newPage();watch(p,name);
 const t=Date.now();await p.goto(U);await p.waitForSelector('#find');r.push('     '+name+' list ready ms '+(Date.now()-t));const count=()=>p.locator('#panel p[role=status].soft').innerText();
 ok('1065 shops',(await count()).startsWith('1065 shops, 0 on'));await p.waitForTimeout(5000);await p.screenshot({path:out+`/r-${name}-1.png`});
 ok('no sideways scroll',await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth&&document.querySelector('#panel').scrollWidth<=document.querySelector('#panel').clientWidth));
 ok('credit',/OpenStreetMap/.test(await p.innerText('.maplibregl-ctrl-attrib')));
 await p.selectOption('#p-area','09');ok('area filter 35',(await count()).startsWith('35 '));await p.selectOption('#p-buys','yes');await p.selectOption('#p-buys','');
 await p.locator('li button').first().click();const shop=await p.innerText('h2');await p.click('#s-Tue');await p.click('#s-Fri');await p.waitForTimeout(300);ok('two days set',/Tuesday, Friday/.test(await p.innerText('#panel')));
 await p.click('#place');await p.waitForTimeout(1500);ok('save off without pin',await p.isDisabled('#savepin'));
 await p.fill('#p-find','khatiwala');await p.waitForSelector('#near button');await p.screenshot({path:out+`/r-${name}-2.png`});await p.locator('#near button').first().click();await p.waitForTimeout(1500);
 const m=await p.locator('#map').boundingBox();await p.mouse.click(m.x+m.width/2,m.y+m.height/2);await p.waitForTimeout(1500);await p.screenshot({path:out+`/r-${name}-3.png`});await p.click('#savepin');await p.waitForSelector('#dir');
 ok('directions',/destination=22\.\d{6},75\.\d{6}$/.test(await p.getAttribute('#dir','href')));ok('days kept',/Tuesday, Friday/.test(await p.innerText('#panel')));
 await p.waitForTimeout(1200);await p.screenshot({path:out+`/r-${name}-4.png`});
 await p.click('#next');ok('next shop',await p.innerText('h2')!==shop&&await p.isVisible('#place'));
 await p.click('#place');await p.fill('#p-paste','https://maps.app.goo.gl/abc');ok('short link explained',/press and hold/.test(await p.innerText('#msg')));await p.fill('#p-paste','28.6,77.2090');await p.fill('#p-paste','28.6139, 77.2090');ok('outside refused',/outside/.test(await p.innerText('#msg'))&&await p.isDisabled('#savepin'));
 await p.fill('#p-paste','https://www.google.com/maps/place/X/@22.70,75.86,17z/data=!3d22.7011!4d75.8622');await p.click('#savepin');await p.waitForSelector('#dir');ok('link pasted',(await p.getAttribute('#dir','href')).endsWith('22.701100,75.862200'));
 await p.click('#back');ok('2 on map',/2 on the map/.test(await count()));await p.waitForTimeout(1200);await p.click('#d-Tue');ok('Tuesday 1',(await count()).startsWith('1 shop,'));await p.waitForTimeout(1500);
 await p.mouse.click(m.x+m.width/2,m.y+m.height/2+15);await p.waitForTimeout(400);ok('tap pin opens shop',await p.locator('h2').count()&&await p.innerText('h2')===shop);
 if(await p.locator('#back').count())await p.click('#back');await p.click('#d-All');await p.selectOption('#p-area','');await p.click('#add');await p.click('#save');ok('name needed',/shop name/.test(await p.innerText('#msg')));await p.fill('#f-name','<img src=x onerror=alert(1)>');await p.selectOption('#f-area','16');await p.click('#save');await p.waitForSelector('#place');ok('added as plain text',await p.innerText('h2')==='<img src=x onerror=alert(1)>');
 await p.click('#edit');await p.fill('#f-note','Back gate');await p.selectOption('#f-area','17');await p.click('#save');await p.waitForSelector('#place');ok('edited, moved area',/Back gate/.test(await p.innerText('#panel'))&&/17\. Rau/.test(await p.innerText('#panel')));
 await p.click('#del');await p.waitForSelector('#undo');ok('removed',(await count()).startsWith('1065'));await p.click('#undo');await p.waitForTimeout(300);ok('undo',(await count()).startsWith('1066'));
 await p.reload();await p.waitForSelector('#find');ok('kept after reopening',(await count()).startsWith('1066 shops, 2 on'));await c.close();return r}
async function team(b){const r=[],ok=(n,c)=>r.push((c?'ok   ':'FAIL ')+'team: '+n);const c=await ctx(b,{viewport:{width:900,height:700}});const a=await c.newPage(),z=await c.newPage();watch(a,'a');watch(z,'z');await a.goto(U);await a.waitForSelector('#find');await z.goto(U+'?as=ravi&role=interact');await z.waitForSelector('#find');
 const open=async(p,i)=>{await p.selectOption('#p-area','13');await p.locator('li button').nth(i).click();return p.innerText('h2')};const n1=await open(a,0),n2=await open(z,1);
 await Promise.all([a.click('#s-Mon'),z.click('#s-Wed')]);await a.waitForTimeout(800);const read=(n)=>a.evaluate(n=>Object.values(JSON.parse(localStorage['db:areas/13']).shops).find(s=>s.name===n),n);
 ok('both kept',(await read(n1)).days+''==='Mon'&&(await read(n2)).days+''==='Wed');
 await a.click('#back');await a.locator('li button').nth(1).click();ok('sees colleague change and name',/Wednesday/.test(await a.innerText('#panel'))&&/Last changed by Ravi/.test(await a.innerText('#panel')));
 await z.click('#edit');await z.fill('#f-note','typing');await a.click('#s-Sat');await a.waitForTimeout(500);ok('typing not disturbed',await z.inputValue('#f-note')==='typing');await z.click('#save');await z.waitForTimeout(500);ok('edit did not undo days',(await read(n2)).days+''==='Wed,Sat');
 await z.evaluate(()=>{window.__fail=1});await z.click('#s-Mon');await z.waitForTimeout(3500);ok('failed save told and put back',/Not saved/.test(await z.innerText('#msg'))&&!/Monday/.test(await z.innerText('#panel p.soft')));
 const v=await c.newPage();await v.goto(U+'?as=x&role=view');await v.waitForTimeout(1500);ok('viewer sees no shops',await v.locator('li').count()===0);r.push('     viewer text: '+(await v.innerText('#panel')).slice(0,160).replace(/\n/g,' '));await c.close();return r}
(async()=>{const b=await chromium.launch({channel:'chrome',headless:true,args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']});try{const res=await Promise.allSettled([main(b,'pc',{width:1280,height:760}),main(b,'phone',{width:375,height:740}),team(b)]);for(const x of res)console.log(x.status==='fulfilled'?x.value.join('\n'):'FAIL '+String(x.reason).slice(0,700))}finally{console.log('page errors:',[...new Set(bad)].slice(0,8));await b.close()}})();

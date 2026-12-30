"use strict";
// Route planner (views plan, routes), the delivery boy's screen (run) and delivery reports (report).
// The plan is planner/now = {date, at, mins, back, start:{lat,lng}, boys:[name], stops:[shop id], routes:[[shop id]]|null}. Where the page can't save, it stays on this device.
// A delivery boy's link is #r=<details>.<13 letters a stop: 6 for the shop, 7 for its spot>. It holds no shop name, phone or key.
{
const A=()=>window.DApp,PAGE="https://chiragremedies-cloud.github.io/delivery-map/",KEEP="delivery-plan",MAX=150;
const COL=["#1f5fbf","#b3244f","#0b6e4f","#a3480a","#7a3ba8","#00697a","#8a6100","#4a4f8f"];
const $=s=>document.querySelector(s),el=(...a)=>A().el(...a),btn=(...a)=>A().btn(...a),say=(...a)=>A().say(...a),get=i=>A().get(i);
const iso=(d=new Date())=>d.getFullYear()+"-"+String(d.getMonth()+1).padStart(2,"0")+"-"+String(d.getDate()).padStart(2,"0");
const nice=d=>new Date(d+"T12:00").toLocaleDateString("en-IN",{weekday:"short",day:"numeric",month:"short"}),dow=d=>(new Date(d+"T12:00").getDay()+6)%7;
const long=s=>{const m=Math.max(1,Math.round(s/60));return m<60?m+" min":Math.floor(m/60)+" h"+(m%60?" "+m%60+" min":"")},km=m=>(m/1000).toFixed(m<9950?1:0)+" km",min=t=>{const[h,m]=t.split(":");return+h*60+ +m};
const many=(n,w)=>n+" "+w+(n===1?"":"s");
const disk={get(k){try{return JSON.parse(localStorage.getItem(k))}catch{return null}},set(k,v){try{localStorage.setItem(k,JSON.stringify(v))}catch{}}};

/* ---- the plan ---- */
const fresh=()=>({date:iso(),at:"10:00",mins:5,back:true,start:null,boys:["Delivery boy 1"],stops:[],routes:null});
let P=fresh(),loaded=null,canKeep=false,legs=null,busy="",openStop="",play=null,pasted=null,findText="",groupDay="Mon",groupArea="",R=null,rep=null,ran=0;
const shared=()=>A().db()?.doc&&A().canWrite();
async function load(){let d=null;if(shared()){try{const s=await A().db().doc("planner/now").get();d=s.exists?s.data():null;canKeep=s.exists||!s.metadata?.fromCache}catch{canKeep=false}if(!canKeep)say("The saved plan did not open. Changes here will not be saved.",{bad:true})}else{d=disk.get(KEEP);canKeep=true}
 P={...fresh(),...(d?JSON.parse(JSON.stringify(d)):{})};legs=null;if(P.date<iso()){P.date=iso();P.stops=[];P.routes=null}}
let t,line=Promise.resolve();
function keep(){if(!canKeep)return;clearTimeout(t);t=setTimeout(()=>{const v=JSON.parse(JSON.stringify(P));if(!shared())return disk.set(KEEP,v);line=line.catch(()=>{}).then(()=>A().db().doc("planner/now").set(v)).catch(()=>say("The plan was not saved. Check the internet.",{bad:true}))},500)}
const changed=()=>{P.routes=null;legs=null;keep()};
const stops=()=>P.stops.map(get).filter(Boolean);
// where a stop is: its pin, or the middle of its area if it has no pin yet
const spot=s=>A().placed(s)?{lat:s.lat,lng:s.lng}:(a=>a?{lat:a.at[1],lng:a.at[0],rough:true}:null)(A().areaOf(s));
function addStops(l){const has=new Set(P.stops),n=l.filter(s=>!has.has(s.id)),room=MAX-P.stops.length;for(const s of n.slice(0,room))P.stops.push(s.id);if(n.length)changed();
 say(n.length>room?"A plan can hold "+MAX+" shops. "+(n.length-room)+" were not added.":n.length?many(n.length,"shop")+" added to the route.":"Already in the route.",{bad:n.length>room})}

/* ---- finding shops from pasted names ---- */
const JUNK=/medicalstores|medicalstore|medicals|medical|medicose|medicos|medico|pharmacy|pharma|chemists|chemist|druggists|druggist|general|stores|store|shop|shree|shri|and/g;
const flat=t=>t.toLowerCase().replace(/[^a-z0-9]+/g,""),core=t=>{const f=flat(t),c=f.replace(JUNK,"");return c.length>2?c:f};
const pairs=t=>{const m=new Map();for(let i=0;i<t.length-1;i++){const k=t.slice(i,i+2);m.set(k,(m.get(k)||0)+1)}return m},alike=(a,b)=>{if(a===b)return 1;const x=pairs(a),y=pairs(b);let n=0;for(const[k,v]of x)n+=Math.min(v,y.get(k)||0);return 2*n/(a.length+b.length-2||1)};
function readList(text){const all=A().shops().map(s=>({s,f:flat(s.name),c:core(s.name)})),yes=[],ask=[];
 for(const raw of text.split(/\n/)){const line=raw.replace(/^\s*\d+[.)\s]+/,"").replace(/[\t|].*$/,"").replace(/\s[\d,.]+\s*$/,"").trim();if(!line)continue;const tel=(raw.match(/[6-9]\d{9}/)||[])[0],f=flat(line),c=core(line);if(!f)continue;
  let m=tel?all.filter(x=>(x.s.phone||"").replace(/\D/g,"").includes(tel)):[];if(m.length!==1){const same=all.filter(x=>x.c===c),own=same.filter(x=>x.s.src!=="file"),full=own.filter(x=>x.f===f);m=own.length===1&&full.length===1?full:same.sort((a,b)=>(b.f===f)-(a.f===f)||(a.s.src==="file")-(b.s.src==="file"))}
  if(m.length===1)yes.push(m[0].s);else ask.push({line,near:(m.length?m:all.map(x=>({...x,k:alike(c,x.c)})).filter(x=>x.k>.45).sort((a,b)=>b.k-a.k)).slice(0,6).map(x=>x.s.id)})}
 return{yes,ask}}

/* ---- working out ---- */
async function work(){const l=stops().map(s=>({s,p:spot(s)})).filter(x=>x.p);if(!P.start)return say("Set the start point first.",{bad:true});if(!l.length)return say("Add some shops first.",{bad:true});const run=++ran;
 const tell=t=>{busy=t;const b=$("#go-plan");if(b){b.textContent=t;b.disabled=true}};tell("Opening the roads…");
 try{const T=await DRoute.table([P.start,...l.map(x=>x.p)],(a,b)=>tell("Checking roads, "+a+" of "+b));if(run!==ran)return;tell("Finding the best order…");
  const r=await DRoute.solve(T,{k:P.boys.length,back:P.back,stop:P.mins*60,ms:Math.min(6000,1200+l.length*50)});if(run!==ran)return;P.routes=P.boys.map((_,i)=>(r[i]||[]).map(j=>l[j-1].s.id));await measure();if(run!==ran)return;busy="";keep();openStop="";A().go("routes");zoom()}
 catch(e){console.warn(e);busy="";if(run===ran){A().view()==="plan"&&A().render();say("The road map did not open. Check the internet and try again.",{bad:true})}}}
async function measure(){const m=[];for(const ids of P.routes){const L=[];let a=P.start;for(const i of ids){const s=get(i),p=s&&spot(s);if(!p)continue;L.push(await DRoute.leg(a,p));a=p}m.push({to:L,home:P.back&&ids.length?await DRoute.leg(a,P.start):null})}legs=m}
function sums(i){const ids=P.routes[i].filter(get),L=legs[i];let t=0,m=0;const at=ids.map((_,j)=>{t+=L.to[j].s;m+=L.to[j].m;const x=t;t+=P.mins*60;return x});if(L.home){t+=L.home.s;m+=L.home.m}return{ids,at,t,m}}
async function redo(){legs=null;await measure();keep();A().render()}
const late=(s,m)=>{const h=A().hoursOn(s,dow(P.date));if(!h)return"";return h.some(([a,b])=>(m>=a&&m<=b)||(m+1440>=a&&m+1440<=b))?"":h.length?"Google says open "+A().hoursText(h):"Google says closed this day"};

/* ---- the delivery boy's link ---- */
const code=id=>{let h=2166136261;for(let i=0;i<id.length;i++){h^=id.charCodeAt(i);h=Math.imul(h,16777619)}h^=h>>>15;h=Math.imul(h,2246822507);h^=h>>>13;return((h>>>0)%36**6).toString(36).padStart(6,"0")};
const pack=p=>Math.round((p.lat-22.5)*1e5).toString(36).padStart(3,"0")+Math.round((p.lng-75.56)*1e5).toString(36).padStart(4,"0"),unpack=t=>({lat:+(22.5+parseInt(t.slice(0,3),36)/1e5).toFixed(6),lng:+(75.56+parseInt(t.slice(3),36)/1e5).toFixed(6)});
const enc=o=>btoa(String.fromCharCode(...new TextEncoder().encode(JSON.stringify(o)))).replace(/\+/g,"-").replace(/\//g,"_").replace(/=+$/,""),dec=t=>JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(t.replace(/-/g,"+").replace(/_/g,"/")),c=>c.charCodeAt(0))));
const token=i=>enc({n:P.boys[i],d:P.date,t:P.at,m:P.mins,b:P.back?1:0,s:pack(P.start)})+"."+P.routes[i].filter(get).map(id=>{const s=get(id);return code(id)+(A().placed(s)?pack(s):"-------")}).join("");
function message(i){const x=sums(i),rough=x.ids.some(id=>!A().placed(get(id)));return P.boys[i]+", "+nice(P.date)+"\n"+many(x.ids.length,"stop")+", about "+km(x.m)+(rough?" (rough)":"")+", start "+A().clock(min(P.at))+"\n\nOpen your route:\n"+PAGE+"#r="+token(i)+"\n\nIf it asks for a code, paste the staff link once."}

/* ---- screens ---- */
const pickList=(id,label,opts,val,set)=>{const s=el("select",{id,"aria-label":label},...opts.map(([v,t])=>el("option",{value:v,textContent:t})));s.value=val;s.onchange=()=>{set(s.value);A().render();$("#"+id)?.focus()};return s};
function planView(){const l=stops(),rough=l.filter(s=>!A().placed(s)).length,D=A().DAYS;
 const found=el("ul",{id:"r-found"}),q=el("input",{type:"search",id:"r-find",placeholder:"Type a shop name to add it",value:findText,"aria-label":"Type a shop name to add it",autocomplete:"off"});
 const look=()=>{findText=q.value;const w=q.value.toLowerCase().trim().split(/\s+/).filter(Boolean),has=new Set(P.stops);found.replaceChildren(...(w.length&&q.value.trim().length>1?A().shops().filter(s=>!has.has(s.id)&&w.every(x=>(s.name+" "+(s.address||"")+" "+(s.phone||"")).toLowerCase().includes(x))).slice(0,6):[]).map(s=>{const b=el("button",{type:"button"},el("span",{},s.name,el("small",{textContent:(s.address||A().areaOf(s)?.name||"")+(A().placed(s)?"":" (no pin yet)")})));b.onclick=()=>{addStops([s]);findText="";A().render();$("#r-find").focus()};return el("li",{},b)}))};q.oninput=look;look();
 const group=A().shops().filter(s=>(groupDay==="any"||A().days(s).includes(groupDay))&&(!groupArea||s.area===groupArea)&&!P.stops.includes(s.id));
 const box=el("textarea",{id:"r-paste","aria-label":"Shop names, one on each line",placeholder:"One shop name on each line"});
 const names=el("div",{id:"boys"},...P.boys.map((n,i)=>{const x=el("input",{id:"boy-"+i,value:n,maxLength:30,"aria-label":"Name of delivery boy "+(i+1),autocomplete:"off"});x.oninput=()=>{P.boys[i]=x.value.trim()||"Delivery boy "+(i+1);keep()};const b=btn("Remove","boy-x"+i,()=>{P.boys.splice(i,1);changed();A().render()});b.setAttribute("aria-label","Remove "+n);b.style.flex="none";x.style.margin=0;return el("div",{className:"row"},x,P.boys.length>1&&b||"")}));
 const date=el("input",{id:"r-date",type:"date",value:P.date});date.onchange=()=>{if(date.value){P.date=date.value;keep()}};const at=el("input",{id:"r-at",type:"time",value:P.at});at.onchange=()=>{if(at.value){P.at=at.value;keep()}};
 const mins=el("input",{id:"r-mins",type:"number",min:0,max:60,inputMode:"numeric",value:P.mins});mins.onchange=()=>{P.mins=Math.max(0,Math.min(60,Math.round(+mins.value)||0));mins.value=P.mins;changed()};
 const back=el("input",{id:"r-back",type:"checkbox",checked:P.back});back.onchange=()=>{P.back=back.checked;changed()};
 const go=btn(busy||"Plan the best routes","go-plan",work,"main wide");go.disabled=!!busy;
 return[btn("All shops","back",()=>{A().toList()}),el("h2",{tabIndex:-1,textContent:"Plan routes"}),
  el("h3",{textContent:"1. Shops to visit"}),q,found,
  el("details",{id:"d-group",open:grpOpen},el("summary",{onclick:e=>{grpOpen=!e.target.parentNode.open},textContent:"Add a whole day or area"}),el("div",{className:"two"},pickList("g-day","Day",[...Object.keys(D).map(d=>[d,A().FULL[d]+" shops"]),["any","Any day"]],groupDay,v=>groupDay=v),pickList("g-area","Area",[["","All areas"],...A().areas().map(a=>[a.id,a.no+". "+a.name])],groupArea,v=>groupArea=v)),
   (b=>{b.disabled=!group.length;return b})(btn(group.length?"Add "+many(group.length,"shop"):"No shops to add here","g-add",()=>{addStops(group);A().render()},"wide"))),
  el("details",{id:"d-paste",open:!!pasted},el("summary",{textContent:"Paste a list of names"}),box,btn("Find these shops","r-read",()=>{const r=readList(box.value);addStops(r.yes);pasted={yes:r.yes.length,ask:r.ask};A().render()},"wide"),
   pasted&&el("div",{id:"r-asked"},el("p",{role:"status",textContent:many(pasted.yes,"shop")+" found and added. "+(pasted.ask.length?many(pasted.ask.length,"name")+" to check:":"")}),...pasted.ask.map(a=>el("div",{className:"card"},el("b",{textContent:a.line}),a.near.length?el("ul",{},...a.near.map(get).filter(Boolean).map(s=>{const b=el("button",{type:"button"},el("span",{},s.name,el("small",{textContent:s.address||A().areaOf(s)?.name||""})));b.onclick=()=>{addStops([s]);pasted.ask=pasted.ask.filter(x=>x!==a);A().render()};return el("li",{},b)})):el("p",{className:"soft",textContent:"No shop with a name like this."}),btn("Skip","skip",()=>{pasted.ask=pasted.ask.filter(x=>x!==a);A().render()}))))),
  l.length?el("details",{id:"d-stops",open:listOpen},el("summary",{onclick:e=>{listOpen=!e.target.parentNode.open},textContent:many(l.length,"shop")+" in this route"}),el("ul",{},...l.map(s=>{const b=btn("Take out","o-"+s.id,()=>{P.stops=P.stops.filter(i=>i!==s.id);changed();A().render()});b.setAttribute("aria-label","Take out "+s.name);return el("li",{className:"line"},el("span",{},s.name,el("small",{textContent:(s.address||"")+(A().placed(s)?"":" (no pin yet)")})),b)})),btn("Take out all","r-clear",()=>{P.stops=[];pasted=null;changed();A().render()},"wide")):el("p",{className:"soft",textContent:"No shops chosen yet."}),
  rough?el("p",{className:"card",id:"r-rough",textContent:many(rough,"shop")+(rough===1?" has":" have")+" no pin. The plan uses the middle of the area instead, so the order there is only a rough guess."}):null,
  el("h3",{textContent:"2. Start point"}),P.start?el("p",{className:"soft",textContent:"Set. It is the black S on the map."}):el("p",{className:"soft",textContent:"The place your delivery boys leave from. You set this once."}),btn(P.start?"Change the start point":"Set the start point","r-start",()=>A().placeStart(P.start),"wide"),
  el("h3",{textContent:"3. Delivery boys"}),names,P.boys.length<COL.length?btn("Add a delivery boy","boy-add",()=>{let n=P.boys.length+1;while(P.boys.includes("Delivery boy "+n))n++;P.boys.push("Delivery boy "+n);changed();A().render();$("#boy-"+(P.boys.length-1)).select()},"wide"):null,
  el("div",{className:"two"},el("div",{},el("label",{htmlFor:"r-date",textContent:"Date"}),date),el("div",{},el("label",{htmlFor:"r-at",textContent:"Leave at"}),at)),
  el("label",{htmlFor:"r-mins",textContent:"Minutes at each shop"}),mins,el("label",{className:"check"},back,"Come back to the start at the end"),
  P.routes&&legs?btn("See the planned routes","r-see",()=>A().go("routes"),"wide"):null,go]}
let grpOpen=false,listOpen=false;
function routesView(){if(!P.routes||!legs)return[btn("Plan routes","back",()=>A().go("plan")),el("p",{textContent:"Plan the routes first."})];
 const all=P.routes.map((_,i)=>sums(i)),on=all.filter(x=>x.ids.length),rough=on.some(x=>x.ids.some(id=>!A().placed(get(id)))),st=min(P.at);
 return[btn("Change the plan","back",()=>A().go("plan")),el("h2",{tabIndex:-1,textContent:"Routes for "+nice(P.date)}),
  el("p",{id:"r-total"},el("b",{textContent:many(on.reduce((n,x)=>n+x.ids.length,0),"stop")+", about "+km(on.reduce((n,x)=>n+x.m,0))+" in all"}),". Last one done about "+A().clock(Math.round(st+Math.max(...on.map(x=>x.t))/60))+"."),
  el("p",{className:"soft",textContent:rough?"Stops with a white circle have no pin, so their distance and time are only rough.":"Times are estimates for a two-wheeler and do not know today's traffic."}),
  player(all,st),
  ...all.map((x,i)=>{if(!x.ids.length)return null;const ul=el("ul",{},...x.ids.map((id,j)=>{const s=get(id),m=Math.round(st+x.at[j]/60),w=late(s,m),b=el("button",{type:"button",id:"st-"+id},el("i",{className:"num"+(A().placed(s)?"":" rough"),style:"--c:"+COL[i],textContent:j+1}),el("span",{},s.name,el("small",{textContent:"About "+A().clock(m)+", "+km(legs[i].to[j].m)+" from the last stop"}),w?el("small",{className:"warn",textContent:w}):null));
    b.setAttribute("aria-expanded",openStop===id);b.onclick=()=>{openStop=openStop===id?"":id;A().render();$("#st-"+id)?.focus({preventScroll:true});const p=spot(s);if(openStop&&p)A().fly(p.lng,p.lat,Math.max(15,A().map()?.getZoom()||0))};
    const move=async d=>{const r=P.routes[i];const k=r.indexOf(id);r.splice(k,1);r.splice(k+d,0,id);await redo()};
    const more=openStop===id?el("div",{className:"grid",style:"margin:8px 0 12px"},(b=>{b.disabled=j===0;return b})(btn("Earlier","m-up",()=>move(-1))),(b=>{b.disabled=j===x.ids.length-1;return b})(btn("Later","m-dn",()=>move(1))),
     P.boys.length>1?(sel=>{sel.style.margin=0;sel.onchange=async()=>{const k=+sel.value;P.routes[i]=P.routes[i].filter(y=>y!==id);P.routes[k].push(id);await best(k);await redo()};return sel})(el("select",{id:"m-to","aria-label":"Give this stop to"},el("option",{value:"",textContent:"Give to…"}),...P.boys.map((n,k)=>k===i?null:el("option",{value:k,textContent:n})).filter(Boolean))):null,
     btn("Take out","m-out",async()=>{P.routes[i]=P.routes[i].filter(y=>y!==id);P.stops=P.stops.filter(y=>y!==id);openStop="";if(P.routes.every(r=>!r.length)){changed();return A().go("plan")}await redo()})):null;return el("li",{},b,more||"")}));
   return el("section",{className:"boy",style:"--c:"+COL[i]},el("h3",{textContent:P.boys[i]}),el("p",{textContent:many(x.ids.length,"stop")+", about "+km(x.m)+", "+long(x.t)+(P.back?". Back about ":". Done about ")+A().clock(Math.round(st+x.t/60))}),
    el("div",{className:"row"},A().out("Send on WhatsApp","https://wa.me/?text="+encodeURIComponent(message(i)),"btn main"),btn("Open this route","open-"+i,()=>openRun(token(i)))),ul)})]}
/* ---- play the day ---- */
// where each boy is, s seconds after leaving
function whereAt(i,all,s){const L=legs[i],x=all[i];if(!x.ids.length)return null;let t=0;const along=(l,k)=>{const p=l.line;if(!p?.length)return null;const d=[0];for(let j=1;j<p.length;j++)d.push(d[j-1]+Math.hypot((p[j][0]-p[j-1][0])*.923,p[j][1]-p[j-1][1]));const w=k*d.at(-1);let j=1;while(j<p.length-1&&d[j]<w)j++;const q=(w-d[j-1])/((d[j]-d[j-1])||1);return[p[j-1][0]+q*(p[j][0]-p[j-1][0]),p[j-1][1]+q*(p[j][1]-p[j-1][1])]},here=j=>{const p=spot(get(x.ids[j]));return[p.lng,p.lat]};
 for(let j=0;j<x.ids.length;j++){const l=L.to[j];if(s<t+l.s)return{at:along(l,(s-t)/l.s)||here(j),n:j,say:"going to stop "+(j+1)};t+=l.s;if(s<t+P.mins*60)return{at:here(j),n:j,say:"at stop "+(j+1)};t+=P.mins*60}
 if(L.home&&s<t+L.home.s)return{at:along(L.home,(s-t)/L.home.s),n:x.ids.length,say:"coming back"};return{at:L.home?[P.start.lng,P.start.lat]:here(x.ids.length-1),n:x.ids.length,say:"finished"}}
function player(all,st){const end=Math.max(...all.map(x=>x.t)),r=el("input",{type:"range",id:"p-time",min:0,max:Math.ceil(end),step:10,"aria-label":"Time of day"}),now=el("p",{id:"p-now"});r.value=play?.s||0;
 const show=()=>{const s=+r.value,m=A().map(),F=[];now.replaceChildren(el("b",{textContent:A().clock(Math.round(st+s/60))}),...all.map((x,i)=>{const w=whereAt(i,all,s);if(!w)return null;F.push({type:"Feature",geometry:{type:"Point",coordinates:w.at},properties:{c:COL[i],t:P.boys[i][0].toUpperCase()+(P.boys.filter(n=>n[0].toLowerCase()===P.boys[i][0].toLowerCase()).length>1?i+1:"")}});return el("span",{style:"--c:"+COL[i],textContent:P.boys[i]+", "+w.say})}).filter(Boolean));m?.getSource("riders")?.setData({type:"FeatureCollection",features:s?F:[]})};
 const b=btn(play?.on?"Pause":"Play the day","p-play",()=>{if(play?.on){play.on=false;b.textContent="Play the day";return}if(+r.value>=end)r.value=0;play={on:true,s:+r.value};b.textContent="Pause";openStop="";zoom();let was=performance.now();const step=t=>{const e=$("#p-time");if(!play?.on||A().view()!=="routes"||!e)return play&&(play.on=false);play.s=Math.min(end,play.s+(t-was)/1000*end/40);was=t;e.value=play.s;e.oninput(null);if(play.s>=end){play.on=false;const z=$("#p-play");if(z)z.textContent="Play the day"}else requestAnimationFrame(step)};requestAnimationFrame(step)},"main");
 r.oninput=e=>{if(e)play={on:false,s:+r.value};if(e)b.textContent="Play the day";show()};show();return el("div",{className:"card",id:"player"},el("div",{className:"row"},b,r),now)}
async function best(k){const ids=P.routes[k].filter(get);if(ids.length<3)return;const T=await DRoute.table([P.start,...ids.map(i=>spot(get(i)))]),[r]=await DRoute.solve(T,{back:P.back,ms:500});P.routes[k]=r.map(j=>ids[j-1])}

/* ---- the delivery boy's screen ---- */
const saveRun=()=>disk.set("run:"+R.key,{st:R.st,order:R.list.map(x=>x.c),spots:R.spots,out:R.away});
async function openRun(tok){let o;try{const[h,b]=tok.split(".");o=dec(h);if(!o.s||b.length%13)throw 0;const by=new Map(A().shops().map(s=>[code(s.id),s.id])),was=disk.get("run:"+tok)||{};
  const list=b.match(/.{13}/g).map(x=>{const c=x.slice(0,6);return{c,id:by.get(c),pin:x[6]==="-"?null:unpack(x.slice(6))}});if(was.order)list.sort((a,b)=>was.order.indexOf(a.c)-was.order.indexOf(b.c));
  R={key:tok,name:String(o.n||"Delivery boy"),date:o.d,at:o.t,mins:o.m,back:!!o.b,start:unpack(o.s),list,st:was.st||{},spots:was.spots||{},line:null}}catch(e){console.warn(e);say("This route link is not complete. Ask for it again.",{bad:true});return}
 openStop="";A().go("run");zoom();lines();Extra.awake(true)}
async function lines(){const r=R;try{const l=[];let a=r.start;for(const x of r.list){const p=where(x);if(!p)continue;l.push({c:x.c,...await DRoute.leg(a,p)});a=p}if(r.back)l.push({c:"",...await DRoute.leg(a,r.start)});if(R!==r)return;r.line=l;if(A().view()==="run")A().render()}catch(e){console.warn(e)}}
const shopOf=x=>get(x.id)||{id:x.c,name:"A shop that is not in this list yet",address:"Ask the office for its name."};
const where=x=>{const s=get(x.id);return s&&A().placed(s)?{lat:s.lat,lng:s.lng}:x.pin||(R.spots[x.c]?{lat:R.spots[x.c][0],lng:R.spots[x.c][1]}:s?spot(s):null)};
const exact=x=>{const w=where(x);return!!w&&!w.rough};
const WHY=["Shop closed","Nobody to receive it","Payment not ready","Order refused","Other reason"];
const pinLine=(c,p,n)=>"Pin "+c+" "+p[0].toFixed(6)+","+p[1].toFixed(6)+" "+n;
function reportText(){const ok=R.list.filter(x=>R.st[x.c]?.r==="ok"),no=R.list.filter(x=>R.st[x.c]?.r==="no"),left=R.list.filter(x=>!R.st[x.c]),sp=R.list.filter(x=>R.spots[x.c]);
 return["Delivery report: "+R.name+", "+nice(R.date),"Delivered "+ok.length+" of "+R.list.length,...no.map(x=>"Not delivered: "+shopOf(x).name+" ("+R.st[x.c].why+")"),...left.map(x=>"Not visited: "+shopOf(x).name),...(sp.length?["","Shop spots",...sp.map(x=>pinLine(x.c,R.spots[x.c],shopOf(x).name))]:[])].join("\n")}
const whereAmI=()=>new Promise((ok,no)=>navigator.geolocation.getCurrentPosition(p=>ok(p.coords),no,{enableHighAccuracy:true,timeout:20000,maximumAge:0}));
async function here(good){say("Finding where you are…",{stay:true});try{const p=await whereAmI();if(!DMap.inside({lat:p.latitude,lng:p.longitude}))return say("You are outside this map.",{bad:true});if(p.accuracy>good)return say("The phone is only sure to about "+Math.round(p.accuracy)+" metres. Stand outside the shop, wait a moment and try again.",{bad:true});say("");return[+p.latitude.toFixed(6),+p.longitude.toFixed(6),Math.round(p.accuracy)]}
 catch(e){say(e?.code===1?"Allow location for this page in your phone's browser, then try again.":"The phone could not find where you are. Try again outside.",{bad:true})}}
function runView(){const st=R.st,left=R.list.filter(x=>!st[x.c]),cur=R.list.find(x=>x.c===openStop&&!st[x.c])||left[0],done=R.list.length-left.length;
 const tell=x=>{if(!x)return Extra.speak("All stops are done. Send the report to the office.");const s=shopOf(x),l=R.line?.find(l=>l.c===x.c);Extra.speak("Next stop, "+s.name+". "+(s.address||"")+". "+(l&&exact(x)?"About "+km(l.m).replace("km","kilometres")+".":""))};
 const mark=(x,v)=>{st[x.c]={...v,at:Date.now()};openStop="";saveRun();A().render("h2");const n=R.list.find(y=>!st[y.c]),p=n&&where(n);tell(n);if(p)A().fly(p.lng,p.lat,15)};
 let card=null;if(cur){const s=shopOf(cur),tel=(s.phone||"").replace(/[^\d+]/g,""),w=A().wa(s),leg=R.line?.find(l=>l.c===cur.c),target=exact(cur)?{...s,...where(cur)}:s;const day=dow(iso()),hr=A().hoursOn(s,day);
  const why=el("select",{id:"why","aria-label":"Could not deliver, choose why"},el("option",{value:"",textContent:"Could not deliver…"}),...WHY.map(x=>el("option",{value:x,textContent:x})));why.style.margin=0;why.onchange=()=>why.value&&mark(cur,{r:"no",why:why.value});
  card=el("div",{className:"card now",id:"now"},el("p",{className:"soft",textContent:"Stop "+(R.list.indexOf(cur)+1)+" of "+R.list.length+(leg&&exact(cur)?", about "+km(leg.m):"")}),el("h3",{style:"margin:0;font-size:19px",textContent:s.name}),s.address?el("p",{textContent:s.address}):null,s.gaddr?el("p",{className:"soft",textContent:s.gaddr}):null,s.contact?el("p",{textContent:"Ask for "+s.contact}):null,s.note?el("p",{},el("b",{textContent:"Note: "}),s.note):null,hr?el("p",{className:"soft",textContent:"Today: "+A().hoursText(hr)}):null,
   (a=>{a.id="r-dir";return a})(A().out(exact(cur)?"Directions":"Search in Google Maps",A().google(target),"btn main wide")),exact(cur)?null:el("p",{className:"soft",textContent:"This shop has no pin yet. Call them if you can't find it."}),
   el("div",{className:"row"},tel.length>5?el("a",{className:"btn",href:"tel:"+tel,textContent:"Call"}):"",w?A().out("WhatsApp",w):""),
   el("div",{className:"grid"},btn("Delivered","r-ok",()=>mark(cur,{r:"ok"}),"main"),why,btn("Do it last","r-last",()=>{R.list=R.list.filter(x=>x!==cur).concat(cur);openStop="";saveRun();A().render();lines()}),
    A().here&&!(get(cur.id)&&A().placed(get(cur.id)))?btn(R.spots[cur.c]?"Save spot again":"Save shop spot","r-spot",async()=>{const p=await here(60);if(p){R.spots[cur.c]=p;saveRun();A().render();lines();say("Spot saved. It goes to the office with your report.")}}):""))}
 return[btn("Close route","back",()=>{if(location.hash.startsWith("#r="))history.replaceState(null,"",location.pathname+location.search);R=null;openStop="";Extra.awake(false);Extra.speak("");A().toList()}),el("h2",{tabIndex:-1,textContent:R.name+", "+nice(R.date)}),el("p",{role:"status",id:"r-prog",textContent:done+" of "+R.list.length+" done"}),el("div",{className:"meter"},el("div",{},el("i",{style:"width:"+Math.round(done/R.list.length*100)+"%"}))),
  Extra.canSpeak?(b=>{b.setAttribute("aria-pressed",Extra.voiceOn());return b})(btn(Extra.voiceOn()?"Voice is on":"Read stops aloud","r-voice",()=>{Extra.setVoice(!Extra.voiceOn());A().render();if(Extra.voiceOn())tell(cur);$("#r-voice").focus({preventScroll:true})},"wide")):null,
  R.date!==iso()?el("p",{className:"warn",textContent:"This route is for "+nice(R.date)+", not today."}):null,card,
  left.length>1&&A().here?btn("Find the best order from where I am","r-again",again,"wide"):null,
  el("div",{className:"row"},(a=>{a.id="r-send";return a})(A().out("Send report to office","https://wa.me/?text="+encodeURIComponent(reportText()),"btn"+(left.length?"":" main")))),
  el("ul",{},...R.list.map((x,j)=>{const s=shopOf(x),v=st[x.c],b=el("button",{type:"button"},el("i",{className:"num"+(v?" done":exact(x)?"":" rough"),style:"--c:"+COL[0],textContent:v?(v.r==="ok"?"✓":"✕"):j+1}),el("span",{},s.name,el("small",{textContent:v?(v.r==="ok"?"Delivered. ":v.why+". ")+"Tap to undo":s.address||""})));b.onclick=()=>{if(v){delete st[x.c];saveRun()}openStop=x.c;A().render("h2");const p=where(x);if(p)A().fly(p.lng,p.lat,15)};return el("li",{},b)}))]}
async function again(){const p=await here(500);if(!p||!R)return;const r=R,open=r.list.filter(x=>!r.st[x.c]),good=open.filter(where);say("Finding the best order…",{stay:true});
 try{const pts=[{lat:p[0],lng:p[1]},...good.map(where)],T=await DRoute.table(pts);if(r.back){const E=await DRoute.table([r.start,...good.map(where)]);good.forEach((_,i)=>T[i+1][0]=E[i+1][0])}const[o]=await DRoute.solve(T,{back:r.back,ms:1200});if(R!==r)return;r.list=[...r.list.filter(x=>r.st[x.c]),...o.map(j=>good[j-1]),...open.filter(x=>!good.includes(x))];openStop="";saveRun();A().render("h2");lines();say("New order ready.")}catch(e){console.warn(e);say("The road map did not open. Check the internet.",{bad:true})}}

/* ---- shop spots sent by the delivery boys ---- */
function readReport(text){const by=new Map(A().shops().map(s=>[code(s.id),s])),o=new Map();for(const m of text.matchAll(/Pin ([0-9a-z]{6}) (\d{2}\.\d{4,}),\s*(\d{2}\.\d{4,})/g)){const s=by.get(m[1]),p={lat:+m[2],lng:+m[3]};if(s&&DMap.inside(p))o.set(s.id,{id:s.id,...p,use:!A().placed(s)})}return[...o.values()]}
function reportView(){const box=el("textarea",{id:"rep-text","aria-label":"Delivery report",value:rep.text,placeholder:"Paste the delivery boy's WhatsApp report here"});const use=rep.list?.filter(x=>x.use)||[];
 const save=btn("Save "+many(use.length,"pin"),"rep-save",async()=>{save.disabled=true;const by=new Map(use.map(x=>[x.id,x]));if(await A().saveMany(use.map(x=>get(x.id)).filter(Boolean),s=>({lat:by.get(s.id).lat,lng:by.get(s.id).lng}))){A().go("over");say(many(use.length,"pin")+" saved.")}else save.disabled=false},"main wide");
 return[btn("Overview","back",()=>A().go("over")),el("h2",{tabIndex:-1,textContent:"Save shop spots"}),el("p",{className:"soft",textContent:"Delivery boys can save a shop's spot while standing there. The spots come at the end of their report."}),box,btn("Read the report","rep-read",()=>{rep={text:box.value,list:readReport(box.value)};A().render()},"wide"),
  rep.list?el("p",{role:"status",textContent:rep.list.length?many(rep.list.length,"shop spot")+" found.":"No shop spots in this text."}):null,
  rep.list?.length?el("div",{},...rep.list.map(x=>{const s=get(x.id),a=A().areaOf(s),far=a?Math.hypot((x.lng-a.at[0])*102.7,(x.lat-a.at[1])*111.2):0,c=el("input",{type:"checkbox",checked:x.use});c.onchange=()=>{x.use=c.checked;A().render()};return el("label",{className:"check"},c,el("span",{},s.name,el("small",{className:"soft",style:"display:block",textContent:(A().placed(s)?"Already has a pin; tick to replace it. ":"")+(far>6?Math.round(far)+" km from the middle of its area, please check.":"")})))})):null,use.length?save:null]}
function spotButton(s){if(!A().here)return null;return btn("I am at this shop: send its spot","send-spot",async()=>{const p=await here(60);if(!p||A().view()!=="shop")return;const a=A().out("Send the spot on WhatsApp","https://wa.me/?text="+encodeURIComponent(pinLine(code(s.id),p,s.name)),"btn main wide");$("#send-spot")?.replaceWith(a);a.focus()},"wide")}

/* ---- on the map ---- */
const EMPTY={type:"FeatureCollection",features:[]},owns=v=>["plan","routes","run"].includes(v);
function layers(map,font){map.addSource("ways",{type:"geojson",data:EMPTY});map.addSource("stops",{type:"geojson",data:EMPTY});
 map.addLayer({id:"ways-u",type:"line",source:"ways",layout:{"line-cap":"round","line-join":"round"},paint:{"line-color":"#fff","line-width":7}});map.addLayer({id:"ways",type:"line",source:"ways",layout:{"line-cap":"round","line-join":"round"},paint:{"line-color":["get","c"],"line-width":4}});
 map.addLayer({id:"stops",type:"circle",source:"stops",paint:{"circle-color":["case",["get","rough"],"#fff",["get","c"]],"circle-stroke-color":["case",["get","on"],"#14231d",["get","rough"],["get","c"],"#fff"],"circle-stroke-width":["case",["get","on"],4,2],"circle-radius":["case",["get","small"],8,14]}});
 map.addLayer({id:"stops-t",type:"symbol",source:"stops",layout:{"text-field":["get","t"],"text-font":font,"text-size":13,"text-allow-overlap":true,"symbol-sort-key":["get","k"]},paint:{"text-color":["case",["get","rough"],["get","c"],"#fff"],"text-halo-color":["case",["get","rough"],["get","c"],"#fff"],"text-halo-width":.3}});
 map.addSource("riders",{type:"geojson",data:EMPTY});map.addLayer({id:"riders",type:"circle",source:"riders",paint:{"circle-color":["get","c"],"circle-radius":17,"circle-stroke-color":"#ffd23f","circle-stroke-width":5}});map.addLayer({id:"riders-t",type:"symbol",source:"riders",layout:{"text-field":["get","t"],"text-font":font,"text-size":17,"text-allow-overlap":true},paint:{"text-color":"#fff","text-halo-color":"#fff","text-halo-width":.5}})}
function shapes(v){const W=[],S=[];const way=(l,c)=>l?.line?.length>1&&W.push({type:"Feature",geometry:{type:"LineString",coordinates:l.line},properties:{c}}),dot=(p,o)=>p&&S.push({type:"Feature",geometry:{type:"Point",coordinates:[p.lng,p.lat]},properties:{id:"",t:"",c:"#14231d",rough:!!p.rough,on:false,small:false,k:S.length,...o}});
 if(v==="plan"){for(const s of stops())dot(spot(s),{id:s.id,c:COL[0],small:true});dot(P.start,{t:"S"})}
 if(v==="routes"&&P.routes&&legs){P.routes.forEach((r,i)=>{legs[i].to.forEach(l=>way(l,COL[i]));way(legs[i].home,COL[i]);r.filter(get).forEach((id,j)=>dot(spot(get(id)),{id,t:String(j+1),c:COL[i],on:openStop===id}))});dot(P.start,{t:"S"})}
 if(v==="run"&&R){for(const l of R.line||[])if(!R.st[l.c])way(l,COL[0]);R.list.forEach((x,j)=>dot(where(x),{id:x.c,t:String(j+1),c:R.st[x.c]?"#59645e":COL[0],on:openStop===x.c}));dot(R.start,{t:"S"})}
 return{W,S}}
let blank=true;function draw(map,v){if(!owns(v)&&blank)return;blank=!owns(v);const{W,S}=blank?{W:[],S:[]}:shapes(v);map.getSource("ways").setData({type:"FeatureCollection",features:W});map.getSource("stops").setData({type:"FeatureCollection",features:S});if(v!=="routes"){play=null;map.getSource("riders").setData(EMPTY)}}
function zoom(){const map=A().map(),l=shapes(A().view()).S;if(!map||!l.length)return;const b=new maplibregl.LngLatBounds();l.forEach(f=>b.extend(f.geometry.coordinates));map.fitBounds(b,{padding:{top:60,bottom:40,left:40,right:60},maxZoom:15,animate:!A().still})}
function click(map,p,v){if(!owns(v))return false;const h=map.queryRenderedFeatures([[p.x-8,p.y-8],[p.x+8,p.y+8]],{layers:["stops"]}).find(f=>f.properties.id);if(h&&v==="routes"){openStop=h.properties.id;A().render();document.getElementById("st-"+openStop)?.scrollIntoView({block:"center"})}else if(h&&v==="run"&&!R.st[h.properties.id]){openStop=h.properties.id;A().render("h2")}return true}

async function ready(){if(!loaded)loaded=load();await loaded}
window.Plan={zoom,views:{plan:planView,routes:routesView,run:runView,report:reportView},owns,layers,draw,click,spotButton,code,
 async open(){loaded=null;say("Opening the plan…",{stay:true});await ready();say("");if(P.routes)try{await measure()}catch{P.routes=null}A().go("plan");zoom()},
 async add(l){await ready();addStops(l);A().go("plan");zoom()},
 setStart(p){P.start=p;changed();A().go("plan");say("Start point saved.")},
 report(){rep={text:"",list:null};A().go("report")},
 boot(){const h=()=>location.hash.startsWith("#r=")&&openRun(location.hash.slice(3));h();addEventListener("hashchange",h)}};
}

"use strict";
{
// Saved data: areas/01 to areas/20 = {no, name, rep, at:[lng,lat], shops:{id:{name,phone,contact,address,buys,days,note,lat,lng,area,gone,by,when}}}
// A change writes only that shop's own fields, so two people can work in one area at the same time.
const DAYS={Mon:"#0b6e4f",Tue:"#1f5fbf",Wed:"#a3480a",Thu:"#7a3ba8",Fri:"#b3244f",Sat:"#00697a"},NONE="#59645e",MANY="#14231d";
const FULL={All:"All days",Mon:"Monday",Tue:"Tuesday",Wed:"Wednesday",Thu:"Thursday",Fri:"Friday",Sat:"Saturday",Not:"No day set"};
const BUYS={yes:"Buys, or bought since August",maybe:"Maybe buying (name is similar to a bill)",no:"No bill yet"};
const $=s=>document.querySelector(s),panel=$("#panel");
let db,user,me=null,canWrite=true,areas=[],shops=[],byId=new Map(),ready=false,names={};
let f={day:"All",area:"",buys:"",pin:"",find:""},view="list",cur=null,draft=null,undo=null,more=100,map=null,mapOK=false,draftPin=null,scroll=0;
const el=(tag,props={},...kids)=>{const e=document.createElement(tag);for(const[k,v]of Object.entries(props)){if(k==="style")e.style.cssText=v;else if(k in e)e[k]=v;else e.setAttribute(k,v)}e.append(...kids.filter(x=>x!=null&&x!==false));return e};
let sayT;const say=(t,{bad=false,stay=bad}={})=>{clearTimeout(sayT);const m=$("#msg");m.textContent=t;m.hidden=!t;m.className=bad?"bad":"";if(t&&!stay)sayT=setTimeout(()=>m.hidden=true,6000)};
const btn=(text,id,go,cls="")=>{const b=el("button",{type:"button",textContent:text,id,className:cls});b.onclick=go;return b};
const days=s=>Object.keys(DAYS).filter(d=>(s.days||[]).includes(d));
const placed=s=>Number.isFinite(s.lat)&&Number.isFinite(s.lng);
const areaOf=s=>areas.find(a=>a.id===s.area);

/* ---- saving ---- */
const queue={};
function write(s,patch){ // one at a time per area
 const home=s.home,body={...patch,by:me,when:new Date().toISOString()};
 const run=(queue[home]||Promise.resolve()).catch(()=>{}).then(async()=>{const go=()=>db.doc("areas/"+home).update({shops:{[s.id]:body}});
  try{await go()}catch(e){if(e&&e.code==="unavailable"){await new Promise(r=>setTimeout(r,600+Math.random()*900));await go()}else throw e}});
 queue[home]=run;return run}
const why=e=>e&&e.code==="invalid_argument"?"Not saved. You need Contributor access to change shops. Ask the owner of this page.":e&&e.code==="quota_exceeded"?"Not saved. The storage for this page is full.":"Not saved. Check the internet and try again.";
async function save(s,patch,done){try{await write(s,patch);done&&done();return true}catch(e){say(why(e),{bad:true});return false}}

/* ---- filters and pins ---- */
const hit=(s,skipDay)=>(skipDay||f.day==="All"||(f.day==="Not"?!days(s).length:days(s).includes(f.day)))&&(!f.area||s.area===f.area)&&(!f.buys||s.buys===f.buys)&&(!f.pin||(f.pin==="yes")===placed(s))&&f.find.toLowerCase().split(/\s+/).every(w=>(s.name+" "+(s.address||"")+" "+(s.phone||"")).toLowerCase().includes(w));
const shown=()=>shops.filter(s=>hit(s));
function pinLook(s){const d=days(s);if(f.day in DAYS)return[f.day,DAYS[f.day]];return d.length===1?[d[0],DAYS[d[0]]]:d.length?[d.length+"d",MANY]:["?",NONE]}
function drawPins(){if(!mapOK)return;
 const list=view==="place"?[]:shown().filter(placed);if(view==="shop"&&cur&&placed(cur)&&!list.includes(cur))list.push(cur);
 map.getSource("shops").setData({type:"FeatureCollection",features:list.map(s=>{const[t,c]=pinLook(s);return{type:"Feature",geometry:{type:"Point",coordinates:[s.lng,s.lat]},properties:{id:s.id,t,c,on:view==="shop"&&s===cur?1:0}}})});
 if(draftPin){draftPin.remove();draftPin=null}
 if(view==="place"&&placed(draft)){draftPin=new maplibregl.Marker({color:"#b3244f",draggable:true}).setLngLat([draft.lng,draft.lat]).addTo(map);draftPin.on("dragend",()=>{const p=draftPin.getLngLat();draft.lat=p.lat;draft.lng=p.lng})}}
const still=matchMedia("(prefers-reduced-motion:reduce)").matches;
const fly=(lng,lat,zoom)=>map&&map.easeTo({center:[lng,lat],zoom,animate:!still});
function fit(){if(!mapOK)return;const l=shown().filter(placed),a=areas.find(x=>x.id===f.area);if(!l.length){if(a)fly(a.at[0],a.at[1],13.5);return}const b=new maplibregl.LngLatBounds();l.forEach(s=>b.extend([s.lng,s.lat]));map.fitBounds(b,{padding:{top:70,bottom:40,left:40,right:60},maxZoom:15,animate:!still})}
async function startMap(){try{map=await DMap.make("map");
  map.on("error",e=>console.warn(e.error&&e.error.message));
  map.on("styleimagemissing",e=>{if(!map.hasImage(e.id))map.addImage(e.id,{width:1,height:1,data:new Uint8Array(4)})});
  map.on("load",()=>{const src={type:"geojson",data:{type:"FeatureCollection",features:[]},cluster:true,clusterRadius:36,clusterMaxZoom:13};map.addSource("shops",src);
   const font=["Noto Sans Regular"],alone=["!",["has","point_count"]];
   map.addLayer({id:"many",type:"circle",source:"shops",filter:["has","point_count"],paint:{"circle-color":"#fff","circle-stroke-color":"#005a49","circle-stroke-width":3,"circle-radius":["step",["get","point_count"],17,10,20,50,25]}});
   map.addLayer({id:"many-n",type:"symbol",source:"shops",filter:["has","point_count"],layout:{"text-field":["to-string",["get","point_count"]],"text-font":font,"text-size":15,"text-allow-overlap":true},paint:{"text-color":"#005a49","text-halo-color":"#005a49","text-halo-width":.4}});
   map.addLayer({id:"one",type:"circle",source:"shops",filter:alone,paint:{"circle-color":["get","c"],"circle-stroke-color":["case",["==",["get","on"],1],"#14231d","#fff"],"circle-stroke-width":["case",["==",["get","on"],1],4,2],"circle-radius":["case",["==",["get","on"],1],20,17]}});
   map.addLayer({id:"one-t",type:"symbol",source:"shops",filter:alone,layout:{"text-field":["get","t"],"text-font":font,"text-size":13,"text-allow-overlap":true},paint:{"text-color":"#fff","text-halo-color":"#fff","text-halo-width":.3}});
   mapOK=true;drawPins();if(ready&&view==="list")fit();if(view==="place")toPlaceStart()});
  map.on("click",async e=>{if(view==="place")return put(e.lngLat.lat,e.lngLat.lng);if(!mapOK)return;const r=8,p=e.point,h=map.queryRenderedFeatures([[p.x-r,p.y-r],[p.x+r,p.y+r]],{layers:["one","many"]})[0];if(!h)return;
   if(h.layer.id==="many"){const z=await map.getSource("shops").getClusterExpansionZoom(h.properties.cluster_id);map.easeTo({center:h.geometry.coordinates,zoom:Math.max(z,map.getZoom()+1),animate:!still})}
   else{const s=byId.get(h.properties.id);if(s)open(s)}});
  for(const l of["one","many"]){map.on("mouseenter",l,()=>map.getCanvas().style.cursor="pointer");map.on("mouseleave",l,()=>map.getCanvas().style.cursor="")}
 }catch(e){console.warn(e);say("The street map did not open. The shop list still works.",{bad:true})}}

/* ---- screens ---- */
function render(focus){const y=panel.scrollTop;panel.replaceChildren(...({list:listView,shop:shopView,edit:editView,place:placeView}[view])().filter(x=>x!=null&&x!==false));panel.scrollTop=focus===undefined?y:0;if(focus){const h=panel.querySelector(focus);h&&h.focus({preventScroll:true})}drawPins()}
function go(v,focus="h2"){if(view==="list")scroll=panel.scrollTop;view=v;render(focus)}
function open(s){cur=s;draft=null;undo=null;say("");go("shop");if(placed(s)&&map)fly(s.lng,s.lat,Math.max(map.getZoom(),15))}
function toList(){cur=draft=null;say("");view="list";render(null);panel.scrollTop=scroll}
function pick(id,label,opts,val,set){const s=el("select",{id,"aria-label":label},...opts.map(([v,t])=>el("option",{value:v,textContent:t})));s.value=val;s.onchange=()=>{set(s.value);more=100;render();fit();$("#"+id).focus()};return s}
function listView(){
 const chips=el("div",{id:"days",role:"group","aria-label":"Delivery day"});
 for(const d of["All",...Object.keys(DAYS),"Not"]){const b=btn(d==="Not"?"None":d,"d-"+d,()=>{f.day=d;more=100;render();fit();$("#d-"+d).focus()});b.style.cssText=DAYS[d]?"--c:"+DAYS[d]:d==="Not"?"--c:"+NONE:"";b.setAttribute("aria-pressed",d===f.day);b.setAttribute("aria-label",FULL[d]);chips.append(b)}
 const count=el("p",{className:"soft",role:"status"}),ul=el("ul");
 const fill=()=>{const l=shown(),p=l.filter(placed).length;count.textContent=l.length+(l.length===1?" shop":" shops")+", "+p+" on the map";
  ul.replaceChildren(...l.slice(0,more).map(s=>{const[t,c]=pinLook(s),b=el("button",{type:"button"},el("i",{className:"tag",style:"font-style:normal;--c:"+c,textContent:t}),el("span",{},s.name,el("small",{textContent:(s.address||areaOf(s)?.name||"")+(placed(s)?"":" (not on the map yet)")})));b.onclick=()=>open(s);return el("li",{},b)}));
  if(l.length>more)ul.append(el("li",{},btn("Show "+Math.min(100,l.length-more)+" more","more",()=>{more+=100;fill()},"wide")));
  if(!l.length)ul.append(el("li",{className:"soft",style:"padding:14px 4px",textContent:shops.length?"No shops match. Change the choices above.":"No shops have been added yet."}))};
 const q=el("input",{type:"search",id:"find",placeholder:"Find a shop, address or phone",value:f.find,"aria-label":"Find a shop, address or phone"});let t;q.oninput=()=>{f.find=q.value.trim();more=100;clearTimeout(t);t=setTimeout(()=>{fill();drawPins()},120)};
 let u=null;if(undo){const x=undo;u=el("div",{className:"row undo",role:"status"},el("p",{textContent:x.name+" removed."}),btn("Undo","undo",async()=>{undo=null;await save(x,{gone:false});render()}))}
 fill();
 return[el("div",{className:"head"},el("h1",{textContent:"Delivery map"}),el("claude-share")),u,chips,q,
  el("div",{className:"two"},pick("p-area","Area",[["","All areas"],...areas.map(a=>[a.id,a.no+". "+a.name])],f.area,v=>f.area=v),pick("p-buys","Which shops",[["","All shops"],["yes","Buys"],["maybe","Maybe buying"],["no","No bill yet"]],f.buys,v=>f.buys=v),
   pick("p-pin","On the map or not",[["","Pin or no pin"],["yes","On the map"],["no","Not on the map yet"]],f.pin,v=>f.pin=v),canWrite&&btn("Add a shop","add",()=>{cur=null;undo=null;draft={isNew:true,name:"",phone:"",contact:"",address:"",note:"",buys:"no",area:f.area||areas[0]?.id};go("edit")},"main")),
  count,ul]}
function nextShop(){const l=shops.filter(s=>!placed(s)&&s.area===cur.area&&(!f.buys||s.buys===f.buys));return l.find(s=>s.name.localeCompare(cur.name)>0)||l[0]}
function shopView(){const s=cur,d=days(s),a=areaOf(s);
 const set=el("div",{id:"days",className:"set",role:"group","aria-label":"Delivery days"});
 for(const k of Object.keys(DAYS)){const b=btn(k,"s-"+k,async()=>{const now=days(cur),next=now.includes(k)?now.filter(x=>x!==k):[...now,k];cur.days=next;render();$("#s-"+k)?.focus();const mine=cur;if(!await save(mine,{days:next})){mine.days=now;if(cur===mine)render()}});b.style.cssText="--c:"+DAYS[k];b.disabled=!canWrite;b.setAttribute("aria-pressed",d.includes(k));b.setAttribute("aria-label",FULL[k]);set.append(b)}
 const tel=(s.phone||"").replace(/[^\d+]/g,""),fact=(t,v)=>v?el("p",{},t?el("b",{textContent:t+": "}):null,v):null,nx=canWrite&&placed(s)&&nextShop();
 return[btn("All shops","back",toList),el("h2",{tabIndex:-1,textContent:s.name}),
  el("div",{className:"facts"},s.phone?el("p",{},el("b",{textContent:"Phone: "}),tel.length>5?el("a",{href:"tel:"+tel,textContent:s.phone}):s.phone):null,fact("Contact",s.contact),fact("Address",s.address),fact("Area",a?a.no+". "+a.name:""),fact("Rep",a?.rep),fact("",BUYS[s.buys]),fact("Note",s.note)),
  el("h3",{textContent:"Delivery days"}),set,el("p",{className:"soft",textContent:d.length?d.map(x=>FULL[x]).join(", "):canWrite?"Not set. Tap one or more days.":"Not set."}),
  placed(s)?el("a",{className:"btn main wide",id:"dir",target:"_blank",rel:"noopener noreferrer",href:"https://www.google.com/maps/dir/?api=1&destination="+s.lat.toFixed(6)+","+s.lng.toFixed(6),textContent:"Directions in Google Maps"}):canWrite?btn("Put on the map","place",place,"main wide"):el("p",{textContent:"Not on the map yet."}),
  nx&&btn("Next shop without a pin","next",()=>open(nx),"wide"),
  canWrite&&el("div",{className:"row"},btn("Edit details","edit",()=>{draft={...s};go("edit")}),placed(s)&&btn("Move pin","move",place),btn("Remove","del",async()=>{const x=s;if(await save(x,{gone:true})){undo=x;toList()}})),
  s.by?el("p",{className:"soft",style:"margin-top:12px",textContent:"Last changed by "+(names[s.by]||"a colleague")+", "+new Date(s.when).toLocaleString("en-IN",{day:"numeric",month:"short",hour:"numeric",minute:"2-digit"})}):null]}
function editView(){const d=draft;
 const inp=(k,t,max,type="text")=>{const i=el("input",{id:"f-"+k,type,value:d[k]||"",maxLength:max,autocomplete:"off"});i.oninput=()=>d[k]=i.value;return[el("label",{htmlFor:"f-"+k,textContent:t}),i]};
 const sel=(k,t,o)=>{const i=el("select",{id:"f-"+k},...o.map(([v,x])=>el("option",{value:v,textContent:x})));i.value=d[k]||o[0]?.[0];i.onchange=()=>d[k]=i.value;return[el("label",{htmlFor:"f-"+k,textContent:t}),i]};
 const ok=el("button",{type:"submit",className:"main",id:"save",textContent:"Save"});
 const form=el("form",{noValidate:true},...inp("name","Shop name",80),...inp("phone","Phone",40,"tel"),...inp("contact","Contact person",60),...inp("address","Address",200),...sel("area","Area",areas.map(a=>[a.id,a.no+". "+a.name])),...sel("buys","Buying from us?",Object.entries(BUYS)),...inp("note","Note for the delivery person",200),
  el("div",{className:"row"},btn("Cancel","cancel",()=>{draft=null;say("");cur?go("shop"):toList()}),ok));
 form.onsubmit=async e=>{e.preventDefault();const o={};for(const k of["name","phone","contact","address","area","buys","note"])o[k]=(d[k]||"").trim();
  if(!o.name){say("Type the shop name first.");$("#f-name").focus();return}
  ok.disabled=true;const s=d.isNew?{id:"n"+Date.now().toString(36)+Math.random().toString(36).slice(2,6),home:o.area}:cur;
  if(!d.isNew)for(const k in o)if(o[k]===(s[k]||""))delete o[k];
  if(!Object.keys(o).length||await save(s,d.isNew?{...o,days:[]}:o)){if(draft!==d)return;if(d.isNew){cur=byId.get(s.id)||{...s,...o,days:[]}}else Object.assign(cur,o);draft=null;go("shop");say("Saved.")}else ok.disabled=false};
 return[el("h2",{tabIndex:-1,style:"margin-top:0",textContent:d.isNew?"Add a shop":"Edit "+cur.name}),form]}
function place(){draft={lat:cur.lat,lng:cur.lng,find:"",paste:""};go("place");toPlaceStart()}
function toPlaceStart(){if(placed(draft))return fly(draft.lng,draft.lat,16);const a=areaOf(cur);if(a)fly(a.at[0],a.at[1],14)}
function put(lat,lng){if(!DMap.inside({lat,lng})){say("That spot is outside this map (Indore, Mhow, Pithampur and nearby).",{bad:true});return false}draft.lat=lat;draft.lng=lng;$("#savepin").disabled=false;drawPins();return true}
function placeView(){const s=cur,d=draft;
 const near=el("ul",{id:"near"}),q=el("input",{type:"search",id:"p-find",placeholder:"Road, hospital, temple, colony…",value:d.find,autocomplete:"off"});let n=0;
 const look=async()=>{const k=++n;d.find=q.value;let l=[];try{l=await DMap.find(q.value)}catch{say("The place list did not open. Check the internet.",{bad:true})}if(k!==n)return;
  near.replaceChildren(...l.map(p=>{const b=el("button",{type:"button"},el("span",{},p.name,el("small",{textContent:p.kind})));b.onclick=()=>{fly(p.lng,p.lat,16.5);say("Now tap the exact spot of the shop on the map.")};return el("li",{},b)}));
  if(!l.length&&q.value.trim().length>2)near.append(el("li",{className:"soft",style:"padding:8px 4px",textContent:"Nothing with that name on this map. Try a nearby road or landmark."}))};
 let t;q.oninput=()=>{clearTimeout(t);t=setTimeout(look,150)};if(d.find)look();
 const paste=el("input",{id:"p-paste",placeholder:"22.71960, 75.85770",value:d.paste,autocomplete:"off"});paste.oninput=()=>{d.paste=paste.value;if(!paste.value.trim())return;const p=DMap.read(paste.value);if(p){if(put(p.lat,p.lng)){fly(p.lng,p.lat,17);say("Pin placed. Check the spot, then save.")}}else if(/https?:/.test(paste.value))say("This link does not hold the exact spot. In Google Maps, press and hold on the shop, then copy the two numbers it shows.",{stay:true})};
 const ok=btn("Save pin","savepin",async()=>{ok.disabled=true;const p={lat:+d.lat.toFixed(6),lng:+d.lng.toFixed(6)};if(await save(s,p)){if(draft!==d)return;Object.assign(cur,p);draft=null;go("shop");say("Pin saved.")}else ok.disabled=false},"main");ok.disabled=!placed(d);
 return[el("h2",{tabIndex:-1,style:"margin-top:0",textContent:s.name}),s.address?el("p",{className:"soft",textContent:s.address}):null,el("p",{textContent:"Tap the map where the shop is. You can drag the pin."}),
  el("div",{className:"row"},btn("Cancel","cancel",()=>{draft=null;say("");go("shop")}),ok),
  el("label",{htmlFor:"p-find",textContent:"Find a road or place on the map"}),q,near,
  el("label",{htmlFor:"p-paste",textContent:"Or paste the spot from Google Maps"}),paste,el("p",{className:"soft",textContent:"At the shop, open Google Maps, press and hold on the blue dot, and copy the two numbers."})]}

/* ---- data ---- */
function take(docs){areas=docs.map(d=>({id:d.id,...d.data()})).sort((a,b)=>a.no-b.no);const old=byId;byId=new Map();shops=[];
 for(const a of areas)for(const[id,s]of Object.entries(a.shops||{})){if(!s||s.gone||!s.name)continue;const o={...s,id,home:a.id,area:s.area||a.id};shops.push(o);byId.set(id,o)}
 shops.sort((a,b)=>a.name.localeCompare(b.name));
 if(cur){const x=byId.get(cur.id);if(x)cur=x;else if(old.has(cur.id)&&!undo){const n=cur.name;toList();say(n+" was removed by a colleague.")}}
 if(!ready){ready=true;render();fit()}
 else if(view==="list"){const a=document.activeElement?.id,q=$("#find"),c=q&&a==="find"?q.selectionStart:0;if(q)f.find=q.value.trim();const typed=q?.value;render();if(a){const e=document.getElementById(a);if(e){if(a==="find"){e.value=typed;e.focus({preventScroll:true});e.setSelectionRange(c,c)}else e.focus({preventScroll:true})}}}
 else if(view==="shop"){const a=document.activeElement?.id;render();a&&document.getElementById(a)?.focus({preventScroll:true})}else drawPins();
 who()}
let asked="";async function who(){const ids=[...new Set(shops.map(s=>s.by).filter(Boolean))],k=ids.sort().join();if(!k||k===asked||!user)return;asked=k;const p=await user.profiles(ids);for(const i of ids)if(p[i]?.name)names[i]=p[i].name;if(view==="shop")render()}
let mapStarted=false;const mapOnce=()=>{if(!mapStarted){mapStarted=true;requestAnimationFrame(()=>setTimeout(startMap,0))}};
const NOACCESS="You can open this page but not see the shops. Ask the owner to give you Contributor access.";
async function start(was){
 const slow=setTimeout(()=>{const w=$("#wait");if(w)w.textContent="The shop list can't be reached yet. Still trying…"},10000);
 [db,user]=await Promise.all([claude.use("db"),claude.use("user")]);
 if(!db){clearTimeout(slow);$("#wait").textContent="Sign in to Claude with your work account to see the shops.";return}
 if(user){me=await user.id();canWrite=(await user.can("data.write"))!==false}
 db.collection("areas").onSnapshot(q=>{if(q.metadata.fromCache&&!q.docs.length)return;clearTimeout(slow);
   if(!q.docs.length&&!canWrite){$("#wait")&&($("#wait").textContent=NOACCESS);return}
   const first=!ready;take(q.docs);if(first&&was?.id&&byId.has(was.id)){cur=byId.get(was.id);if(was.draft)draft=was.draft;view=was.view;render("h2")}else if(first&&was?.view==="edit"&&was.draft){draft=was.draft;view="edit";render("h2")}mapOnce()},
  e=>{clearTimeout(slow);const t=!canWrite||e?.code==="invalid_argument"?NOACCESS:"The shop list can't be reached. Close this page and open it again.";const w=$("#wait");w?w.textContent=t:say(t,{bad:true})})}
const hot=window.claude?.hot;hot?.snapshot?.(()=>({view,id:cur?.id,draft}));
hot?.ready?hot.ready(start):start(hot?.data);
}

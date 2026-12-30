"use strict";
{
// Saved data: areas/01 to areas/20 = {no, name, rep, at:[lng,lat], shops:{id:{name,phone,contact,address,buys,days,note,lat,lng,area,gone,by,when}}}
// From the pharmacies file also: hrs (minutes from midnight, Monday first, one part if all days are the same), rating, revs, site, gid (Google place), kind, gaddr, src, maybe (id of a shop it could be the same as).
// planner/now = the route plan (see plan.js). A change writes only that shop's own fields, so two people can work in one area at the same time.
const DAYS={Mon:"#0b6e4f",Tue:"#1f5fbf",Wed:"#a3480a",Thu:"#7a3ba8",Fri:"#b3244f",Sat:"#00697a"},NONE="#59645e",MANY="#14231d";
const FULL={All:"All days",Mon:"Monday",Tue:"Tuesday",Wed:"Wednesday",Thu:"Thursday",Fri:"Friday",Sat:"Saturday",Not:"No day set"};
const BUYS={yes:"Buys, or bought since August",maybe:"Maybe buying (name is similar to a bill)",no:"No bill yet"};
const $=s=>document.querySelector(s),panel=$("#panel");
let db,user,me=null,canWrite=true,areas=[],shops=[],byId=new Map(),ready=false,names={};
let gone=[],sel=null,sure=false;
let f={day:"All",area:"",buys:"",pin:"",find:""},view="list",cur=null,draft=null,undo=null,more=100,map=null,mapOK=false,draftPin=null,scroll=0;
const el=(tag,props={},...kids)=>{const e=document.createElement(tag);for(const[k,v]of Object.entries(props)){if(v==null)continue;if(k==="style")e.style.cssText=v;else if(k in e)e[k]=v;else e.setAttribute(k,v)}e.append(...kids.filter(x=>x!=null&&x!==false));return e};
let sayT;const say=(t,{bad=false,stay=bad}={})=>{clearTimeout(sayT);const m=$("#msg");m.textContent=t;m.hidden=!t;m.className=bad?"bad":"";if(t&&!stay)sayT=setTimeout(()=>m.hidden=true,6000)};
const btn=(text,id,go,cls="")=>{const b=el("button",{type:"button",textContent:text,id,className:cls});b.onclick=go;return b};
const days=s=>Object.keys(DAYS).filter(d=>(s.days||[]).includes(d));
const placed=s=>Number.isFinite(s.lat)&&Number.isFinite(s.lng);
const areaOf=s=>areas.find(a=>a.id===s.area);

/* ---- saving ---- */
const queue={};
const write=(s,patch)=>writeArea(s.home,{[s.id]:patch});
function writeArea(home,patches){ // one at a time per area
 const stamp={by:me,when:new Date().toISOString()},body=Object.fromEntries(Object.entries(patches).map(([id,p])=>[id,{...p,...stamp}]));
 const run=(queue[home]||Promise.resolve()).catch(()=>{}).then(async()=>{const go=()=>db.doc("areas/"+home).update({shops:body});
  try{await go()}catch(e){if(e&&e.code==="unavailable"){await new Promise(r=>setTimeout(r,600+Math.random()*900));await go()}else throw e}});
 queue[home]=run;return run}
const why=e=>e&&e.code==="invalid_argument"?"Not saved. You need Contributor access to change shops. Ask the owner of this page.":e&&e.code==="quota_exceeded"?"Not saved. The storage for this page is full.":"Not saved. Check the internet and try again.";
async function save(s,patch,done){try{await write(s,patch);done&&done();return true}catch(e){say(why(e),{bad:true});return false}}

async function saveMany(list,patch){const by={};for(const s of list)(by[s.home]||={})[s.id]=patch(s);let bad=0;for(const[h,p]of Object.entries(by))try{await writeArea(h,p)}catch(e){bad+=Object.keys(p).length;say(why(e),{bad:true})}if(bad&&bad<list.length)say(bad+" of "+list.length+" shops were not saved. Try those again.",{bad:true});return!bad}

/* ---- filters and pins ---- */
const twin=s=>s.maybe&&byId.get(s.maybe);
const hit=(s,skipDay)=>(skipDay||f.day==="All"||(f.day==="Not"?!days(s).length:days(s).includes(f.day)))&&(!f.area||s.area===f.area)&&(!f.buys||(f.buys==="file"?s.src==="file":f.buys==="twin"?!!twin(s):s.buys===f.buys))&&(!f.pin||(f.pin==="yes")===placed(s))&&Extra.match(s,Extra.read(f.find));
const shown=()=>{const l=shops.filter(s=>hit(s)),n=Extra.read(f.find).near;return n?l.sort((a,b)=>Extra.metres(a,n)-Extra.metres(b,n)):l};
function pinLook(s){const d=days(s);if(f.day in DAYS)return[f.day,DAYS[f.day]];return d.length===1?[d[0],DAYS[d[0]]]:d.length?[d.length+"d",MANY]:["",(Extra.LOOK[s.buys]||Extra.LOOK.no)[0]]}
function drawPins(){if(!mapOK)return;
 Plan.draw(map,view);const list=view==="place"||Plan.owns(view)?[]:shown().filter(placed);if(view==="shop"&&cur&&placed(cur)&&!list.includes(cur))list.push(cur);Extra.drawTowers(map,list,view==="list");Extra.legend();
 map.getSource("shops").setData({type:"FeatureCollection",features:list.map(s=>{const[t,c]=pinLook(s);return{type:"Feature",geometry:{type:"Point",coordinates:[s.lng,s.lat]},properties:{id:s.id,t,c,on:(view==="shop"&&s===cur)||(sel&&sel.has(s.id))?1:0}}})});
 if(draftPin){draftPin.remove();draftPin=null}
 if(view==="place"&&placed(draft)){draftPin=new maplibregl.Marker({color:"#b3244f",draggable:true}).setLngLat([draft.lng,draft.lat]).addTo(map);draftPin.on("dragend",()=>{const p=draftPin.getLngLat();put(p.lat,p.lng)||drawPins()})}}
const still=matchMedia("(prefers-reduced-motion:reduce)").matches;
const fly=(lng,lat,zoom)=>map&&map.easeTo({center:[lng,lat],zoom,animate:!still});
function fit(){if(!mapOK)return;const l=shown().filter(placed),a=areas.find(x=>x.id===f.area);if(!l.length){if(a)fly(a.at[0],a.at[1],13.5);return}const b=new maplibregl.LngLatBounds();l.forEach(s=>b.extend([s.lng,s.lat]));map.fitBounds(b,{padding:{top:70,bottom:40,left:40,right:60},maxZoom:15,animate:!still})}
async function startMap(){try{map=await DMap.make("map");
  map.on("error",e=>console.warn(e.error&&e.error.message));
  map.on("styleimagemissing",e=>{if(!map.hasImage(e.id))map.addImage(e.id,{width:1,height:1,data:new Uint8Array(4)})});
  map.on("load",()=>{const src={type:"geojson",data:{type:"FeatureCollection",features:[]},cluster:true,clusterRadius:36,clusterMaxZoom:13};map.addSource("shops",src);
   const font=["Noto Sans Regular"],alone=["!",["has","point_count"]];
   map.addLayer({id:"many",type:"circle",source:"shops",filter:["has","point_count"],paint:{"circle-color":"#006b54","circle-stroke-color":"#00936b","circle-stroke-opacity":.28,"circle-stroke-width":7,"circle-radius":["step",["get","point_count"],14,10,18,50,23,200,30]}});
   map.addLayer({id:"many-n",type:"symbol",source:"shops",filter:["has","point_count"],layout:{"text-field":["to-string",["get","point_count"]],"text-font":font,"text-size":15,"text-allow-overlap":true},paint:{"text-color":"#fff","text-halo-color":"#fff","text-halo-width":.4}});
   map.addLayer({id:"one",type:"circle",source:"shops",filter:alone,paint:{"circle-color":["get","c"],"circle-stroke-color":["case",["==",["get","on"],1],"#14231d","#fff"],"circle-stroke-width":["case",["==",["get","on"],1],4,2],"circle-radius":["case",["==",["get","t"],""],["case",["==",["get","on"],1],12,8],["==",["get","on"],1],19,16]}});
   map.addLayer({id:"one-t",type:"symbol",source:"shops",filter:alone,layout:{"text-field":["get","t"],"text-font":font,"text-size":13,"text-allow-overlap":true},paint:{"text-color":"#fff","text-halo-color":"#fff","text-halo-width":.3}});
   mapOK=true;Extra.layers(map);Plan.layers(map,font);Extra.paintMap();if(DApp.here)map.addControl(new maplibregl.GeolocateControl({positionOptions:{enableHighAccuracy:true},trackUserLocation:true}),"top-right");drawPins();if(ready&&view==="list")fit();if(Plan.owns(view))Plan.zoom();if(view==="place")toPlaceStart()});
  map.on("click",async e=>{if(view==="place")return put(e.lngLat.lat,e.lngLat.lng);if(!mapOK||Plan.click(map,e.point,view)||Extra.tapTower(map,e.point))return;const r=11,p=e.point,h=map.queryRenderedFeatures([[p.x-r,p.y-r],[p.x+r,p.y+r]],{layers:["one","many"]})[0];if(!h)return;
   if(h.layer.id==="many"){const z=await map.getSource("shops").getClusterExpansionZoom(h.properties.cluster_id);map.easeTo({center:h.geometry.coordinates,zoom:Math.max(z,map.getZoom()+1),animate:!still})}
   else{const s=byId.get(h.properties.id);if(s)sel?flip(s):open(s)}});
  for(const l of["one","many"]){map.on("mouseenter",l,()=>map.getCanvas().style.cursor="pointer");map.on("mouseleave",l,()=>map.getCanvas().style.cursor="")}
 }catch(e){console.warn(e);say("The street map did not open. The shop list still works.",{bad:true})}}

/* ---- screens ---- */
function render(focus){const y=panel.scrollTop;panel.replaceChildren(...({list:listView,shop:shopView,edit:editView,place:placeView,over:overView,gone:goneView,bulk:bulkView,...Plan.views}[view])().filter(x=>x!=null&&x!==false));panel.scrollTop=focus===undefined?y:0;if(focus){const h=panel.querySelector(focus);h&&h.focus({preventScroll:true})}drawPins()}
function go(v,focus="h2"){if(Extra.drawing())Extra.stopInk();if(view==="list")scroll=panel.scrollTop;view=v;render(focus)}
function flip(s){sel.has(s.id)?sel.delete(s.id):sel.add(s.id);sure=false;render()}
function open(s){cur=s;draft=null;undo=null;say("");go("shop");if(placed(s)&&map)fly(s.lng,s.lat,Math.max(map.getZoom(),15))}
function toList(){cur=draft=null;say("");view="list";render(null);panel.scrollTop=scroll}
function pick(id,label,opts,val,set){const s=el("select",{id,"aria-label":label},...opts.map(([v,t])=>el("option",{value:v,textContent:t})));s.value=val;s.onchange=()=>{set(s.value);more=100;render();fit();$("#"+id).focus()};return s}
function listView(){
 const chips=el("div",{id:"days",role:"group","aria-label":"Delivery day"});
 for(const d of["All",...Object.keys(DAYS),"Not"]){const b=btn(d==="Not"?"None":d,"d-"+d,()=>{f.day=d;more=100;render();fit();$("#d-"+d).focus()});b.style.cssText=DAYS[d]?"--c:"+DAYS[d]:d==="Not"?"--c:"+NONE:"";b.setAttribute("aria-pressed",d===f.day);b.setAttribute("aria-label",FULL[d]);chips.append(b)}
 const count=el("p",{className:"soft",role:"status"}),ul=el("ul");
 const understood=el("p",{id:"understood"}),say2=()=>{const q=Extra.read(f.find);understood.textContent=q.says.length?"Showing shops: "+q.says.join(", ")+(q.words.length?", with “"+q.words.join(" ")+"”":""):"";understood.hidden=!q.says.length};refill=()=>{fill();drawPins();fit()};
 const fill=()=>{const l=shown(),p=l.filter(placed).length;count.textContent=l.length+(l.length===1?" shop":" shops")+", "+p+" on the map";
  ul.replaceChildren(...l.slice(0,more).map(s=>{const[t,c]=pinLook(s),b=el("button",{type:"button"},el("i",{className:t?"tag":"tag dot",style:"--c:"+c,textContent:t}),el("span",{},s.name,el("small",{textContent:(s.address||areaOf(s)?.name||"")+(placed(s)?"":" (not on the map yet)")})));if(sel){b.setAttribute("aria-pressed",sel.has(s.id));b.prepend(el("i",{className:"tick",textContent:sel.has(s.id)?"✓":""}))}b.onclick=()=>sel?flip(s):open(s);if(sel||!canWrite)return el("li",{},b);const x=el("button",{type:"button",className:"x","aria-label":"Remove "+s.name,title:"Remove "+s.name},Extra.icon("bin"));x.onclick=()=>removeOne(s,x);return el("li",{className:"shop"},b,x)}));say2()
  if(l.length>more)ul.append(el("li",{},btn("Show "+Math.min(100,l.length-more)+" more","more",()=>{more+=100;fill()},"wide")));
  if(!l.length)ul.append(el("li",{className:"soft",style:"padding:14px 4px",textContent:shops.length?"No shops match. Change the choices above.":"No shops have been added yet."}))};
 const q=el("input",{type:"search",id:"find",placeholder:"Try: open now near palasia",value:f.find,"aria-label":"Find a shop, address or phone"});let t;q.oninput=()=>{f.find=q.value.trim();more=100;clearTimeout(t);t=setTimeout(()=>{fill();drawPins();if(Extra.read(f.find).near)fit()},120)};
 let u=null;if(undo){const x=undo;u=el("div",{className:"row undo",id:"undobar",role:"status"},el("p",{textContent:(x.length===1?x[0].name:x.length+" shops")+" removed."}),btn("Undo","undo",async()=>{undo=null;await saveMany(x,()=>({gone:false}));render()}))}
 fill();
 const picked=sel&&[...sel].map(i=>byId.get(i)).filter(Boolean),bar=sel?el("div",{className:"card",id:"selbar"},el("b",{role:"status",textContent:picked.length+(picked.length===1?" shop":" shops")+" selected"}),
   sure?el("div",{},el("p",{textContent:"Remove "+picked.length+" shops from the map? You can bring them back from Overview, Removed shops."}),el("div",{className:"row"},btn("Keep them","s-no",()=>{sure=false;render()}),btn("Remove "+picked.length,"s-yes",removePicked,"danger"))):
   el("div",{className:"grid"},btn("Select all "+shown().length,"s-all",()=>{for(const s of shown())sel.add(s.id);render()}),btn("Finish","s-end",()=>{sel=null;sure=false;render()}),
    btn("Add to route","s-route",()=>{const l=picked;sel=null;Plan.add(l)}),canWrite&&btn("Set days","s-days",()=>{draft={bulk:picked.map(s=>s.id),days:[]};go("bulk")}),canWrite&&btn("Remove","s-del",()=>{if(picked.length>1){sure=true;render()}else removePicked()},"danger"))):null;
 if(bar&&!picked.length)for(const i of["s-route","s-days","s-del"]){const b=bar.querySelector("#"+i);if(b)b.disabled=true}
 const TRY=["open now","top rated no bill","buys no days","no pin","open late","open sunday"],tips=el("div",{id:"tips",role:"group","aria-label":"Quick searches"},...TRY.map((x,i)=>{const b=btn(x[0].toUpperCase()+x.slice(1),"tip-"+i,()=>{f.find=f.find===x?"":x;more=100;render();fit();$("#tip-"+i).focus({preventScroll:true})});b.setAttribute("aria-pressed",f.find===x);return b}));
 return[el("div",{className:"top"},el("div",{className:"head"},el("h1",{textContent:"Delivery map"}),canWrite&&btn("+ Add shop","add",()=>{cur=null;undo=null;draft={isNew:true,name:"",phone:"",contact:"",address:"",note:"",buys:"no",area:f.area||areas[0]?.id};go("edit")},"main"),el("claude-share")),
  sel?bar:el("div",{className:"row nav"},btn("Plan routes","plan",()=>Plan.open(),"main"),btn("Select shops","sel",()=>{undo=null;sel=new Set();render()}),btn("Overview","over",()=>go("over"))),q),u,tips,understood,chips,
  el("div",{className:"two three"},pick("p-area","Area",[["","All areas"],...areas.map(a=>[a.id,a.no+". "+a.name])],f.area,v=>f.area=v),pick("p-buys","Which shops",[["","All shops"],["yes","Buys"],["maybe","Maybe buying"],["no","No bill yet"],["file","From the pharmacies file"],["twin","May be a double"]],f.buys,v=>f.buys=v),
   pick("p-pin","On the map or not",[["","Pin or no pin"],["yes","On the map"],["no","Not on the map yet"]],f.pin,v=>f.pin=v)),
  count,ul]}
let refill=()=>{};
async function removeOne(s,b){b.disabled=true;undo=null;if(await saveMany([s],()=>({gone:true}))){undo=[s];cur=null;if(view==="list")render();else toList();$("#undo")?.focus({preventScroll:true})}else b.disabled=false}
async function removePicked(){const l=[...sel].map(i=>byId.get(i)).filter(Boolean);sel=null;sure=false;undo=null;if(!l.length)return render();say("Removing…",{stay:true});if(await saveMany(l,()=>({gone:true}))){say("");undo=l}render(null)}
function bulkView(){const l=draft.bulk.map(i=>byId.get(i)).filter(Boolean),d=draft;const set=el("div",{id:"days",className:"set",role:"group","aria-label":"Delivery days"});
 for(const k of Object.keys(DAYS)){const b=btn(k,"b-"+k,()=>{d.days=d.days.includes(k)?d.days.filter(x=>x!==k):[...d.days,k];render();$("#b-"+k).focus()});b.style.cssText="--c:"+DAYS[k];b.setAttribute("aria-pressed",d.days.includes(k));b.setAttribute("aria-label",FULL[k]);set.append(b)}
 const had=l.filter(s=>days(s).length).length,ok=btn("Save for "+l.length+(l.length===1?" shop":" shops"),"b-save",async()=>{ok.disabled=true;say("Saving…",{stay:true});const v=Object.keys(DAYS).filter(k=>d.days.includes(k));if(await saveMany(l,()=>({days:v}))){draft=null;sel=null;view="list";render(null);say("Days saved for "+l.length+" shops.")}else ok.disabled=false},"main");
 return[el("h2",{tabIndex:-1,style:"margin-top:0",textContent:"Delivery days for "+l.length+(l.length===1?" shop":" shops")}),set,el("p",{className:"soft",textContent:d.days.length?"":"No day chosen: saving now clears their days."}),had?el("p",{textContent:had+" of them already have days. Saving replaces those days."}):null,el("div",{className:"row"},btn("Cancel","cancel",()=>{draft=null;view="list";render(null)}),ok)]}
function overView(){const n=(l,t)=>l.filter(t).length,pc=(a,b)=>b?Math.round(a/b*100):0,p=n(shops,placed),d=n(shops,s=>days(s).length),tw=n(shops,twin);
 const bar=(t,a,b)=>el("div",{className:"meter"},el("p",{},el("b",{textContent:a+" of "+b+" "}),t),el("div",{role:"img","aria-label":pc(a,b)+" percent"},el("i",{style:"width:"+pc(a,b)+"%"})));
 const filter=o=>{f={day:"All",area:"",buys:"",pin:"",find:"",...o};more=100;scroll=0;toList();fit()};
 return[btn("All shops","back",toList),el("h2",{tabIndex:-1,textContent:"Overview"}),canWrite?null:el("p",{className:"card",textContent:"This page only shows the shop list. Shops are added, changed and removed in the Claude map."}),el("div",{className:"nums"},...[["","All shops"],["yes","Buy from us"],["maybe","Maybe buying"],["no","No bill yet"]].map(([k,t])=>{const b=el("button",{type:"button",id:"n-"+(k||"all"),style:"--c:"+(Extra.LOOK[k]?.[0]||"var(--ink)")},el("b",{textContent:n(shops,s=>!k||s.buys===k).toLocaleString("en-IN")}),t);b.onclick=()=>filter({buys:k});return b})),bar("shops are on the map",p,shops.length),bar("shops have delivery days",d,shops.length),
  tw?btn("Check possible doubles ("+tw+")","twins",()=>filter({buys:"twin"}),"wide"):null,canWrite&&btn("Save shop spots from a delivery report","report",()=>Plan.report(),"wide"),gone.length&&canWrite?btn("Removed shops ("+gone.length+")","goners",()=>{more=100;go("gone")},"wide"):null,
  el("h3",{textContent:"By area"}),el("p",{className:"soft",textContent:"Tap an area to see its shops that still need a pin."}),
  el("ul",{},...areas.map(a=>{const l=shops.filter(s=>s.area===a.id),q=n(l,placed),b=el("button",{type:"button"},el("span",{},a.no+". "+a.name,el("small",{textContent:l.length+" shops, "+q+" on the map, "+n(l,s=>days(s).length)+" with days"}),el("i",{className:"strip"},...["yes","maybe","no"].map(k=>el("i",{style:"width:"+pc(n(l,s=>s.buys===k),l.length)+"%;background:"+Extra.LOOK[k][0]})))));b.onclick=()=>filter({area:a.id,pin:q<l.length?"no":""});return el("li",{},b)}))]}
function goneView(){const l=gone.slice(0,more);return[btn("Overview","back",()=>go("over")),el("h2",{tabIndex:-1,textContent:"Removed shops"}),el("p",{className:"soft",textContent:gone.length?"Bring a shop back if it was removed by mistake.":"Nothing here."}),
 el("ul",{},...l.map(s=>{const b=btn("Bring back","g-"+s.id,async()=>{b.disabled=true;if(await save(s,{gone:false}))say(s.name+" is back.");else b.disabled=false});b.setAttribute("aria-label","Bring back "+s.name);return el("li",{className:"line"},el("span",{},s.name,el("small",{textContent:s.address||areaOf(s)?.name||""})),b)})),gone.length>more?btn("Show more","more",()=>{more+=100;render()},"wide"):null]}
async function join(s,t){const o={};for(const k of["hrs","rating","revs","site","gid","kind"])if(s[k]&&!t[k])o[k]=s[k];if(!placed(t)&&placed(s)){o.lat=s.lat;o.lng=s.lng}if(s.address&&!t.gaddr)o.gaddr=s.address;if(s.phone&&!/\d{6}/.test(t.phone||""))o.phone=s.phone;
 if(await save(t,o)&&await save(s,{gone:true})){open(byId.get(t.id)||t);say("Joined. "+t.name+" now has the pin and details.")}}
const clock=m=>{m=m%1440;const h=Math.floor(m/60),n=m%60;return(h%12||12)+(n?":"+String(n).padStart(2,"0"):"")+(h<12?" AM":" PM")};
// opening times on a day (0 = Monday): null if not known, [] if closed
function hoursOn(s,day){if(!s.hrs)return null;const p=s.hrs.split(","),v=p.length===1?p[0]:p[day]||"";return v?v.split("+").map(x=>x.split("-").map(Number)):[]}
const hoursText=h=>!h.length?"closed":h.map(([a,b])=>b-a>=1440?"open 24 hours":clock(a)+" to "+clock(b)).join(", ");
const wa=s=>{const m=(s.phone||"").replace(/\D/g,"").replace(/^(91|0)(?=\d{10}$)/,"");return/^[6-9]\d{9}$/.test(m)&&!/^794/.test(m)?"https://wa.me/91"+m:""};
const out=(text,href,cls="btn")=>el("a",{className:cls,target:"_blank",rel:"noopener noreferrer",href,textContent:text});
const google=s=>placed(s)?"https://www.google.com/maps/dir/?api=1&destination="+s.lat.toFixed(6)+","+s.lng.toFixed(6):"https://www.google.com/maps/search/?api=1&query="+encodeURIComponent([s.name,s.address,"Indore"].filter(Boolean).join(", ").slice(0,250));
function nextShop(){const l=shops.filter(s=>!placed(s)&&s.area===cur.area&&(!f.buys||s.buys===f.buys));return l.find(s=>s.name.localeCompare(cur.name)>0)||l[0]}
function shopView(){const s=cur,d=days(s),a=areaOf(s);
 const set=el("div",{id:"days",className:"set",role:"group","aria-label":"Delivery days"});
 for(const k of Object.keys(DAYS)){const b=btn(k,"s-"+k,async()=>{const now=days(cur),next=now.includes(k)?now.filter(x=>x!==k):[...now,k];cur.days=next;render();$("#s-"+k)?.focus();const mine=cur;if(!await save(mine,{days:next})){mine.days=now;if(cur===mine)render()}});b.style.cssText="--c:"+DAYS[k];b.disabled=!canWrite;b.setAttribute("aria-pressed",d.includes(k));b.setAttribute("aria-label",FULL[k]);set.append(b)}
 const tel=(s.phone||"").replace(/[^\d+]/g,""),fact=(t,v)=>v?el("p",{},t?el("b",{textContent:t+": "}):null,v):null,nx=canWrite&&placed(s)&&nextShop();
 const t=twin(s),w=wa(s),links=[w&&out("WhatsApp",w),s.gid&&out("Google page","https://www.google.com/maps/search/?api=1&query="+encodeURIComponent(s.name)+"&query_place_id="+encodeURIComponent(s.gid)),/^https:\/\//.test(s.site||"")&&out("Website",s.site)].filter(Boolean);
 return[btn("All shops","back",toList),el("h2",{tabIndex:-1,textContent:s.name}),
  t?el("div",{className:"card",id:"twin"},el("p",{},el("b",{textContent:"Is this the same shop as "+t.name+"?"})),el("p",{className:"soft",textContent:[t.address,t.phone,areaOf(t)?.name].filter(Boolean).join(", ")}),canWrite?el("div",{className:"row"},btn("Same shop","t-yes",()=>join(s,t)),btn("Different","t-no",async()=>{const x=s;if(await save(x,{maybe:""}))say("Kept as two shops.")})):null,btn("See "+t.name,"t-see",()=>open(t),"wide")):null,
  el("div",{className:"facts"},s.phone?el("p",{},el("b",{textContent:"Phone: "}),tel.length>5?el("a",{href:"tel:"+tel,textContent:s.phone}):s.phone):null,fact("Contact",s.contact),fact("Address",s.address),fact("Address on Google",s.gaddr),s.hrs?fact("Today",hoursText(hoursOn(s,(new Date().getDay()+6)%7))):null,s.rating?fact("Google rating",s.rating+" from "+(s.revs||0)+(s.revs===1?" review":" reviews")):null,fact("Area",a?a.no+". "+a.name:""),fact("Rep",a?.rep),fact("",BUYS[s.buys]),fact("Note",s.note)),
  links.length?el("div",{className:"row"},...links):null,
  el("h3",{textContent:"Delivery days"}),set,el("p",{className:"soft",textContent:d.length?d.map(x=>FULL[x]).join(", "):canWrite?"Not set. Tap one or more days.":"Not set."}),
  placed(s)?el("a",{className:"btn main wide",id:"dir",target:"_blank",rel:"noopener noreferrer",href:google(s),textContent:"Directions in Google Maps"}):canWrite?btn("Put on the map","place",place,"main wide"):el("p",{textContent:"Not on the map yet."}),
  btn("Add to route","toroute",()=>Plan.add([s]),"wide"),!placed(s)&&Plan.spotButton(s),
  nx&&btn("Next shop without a pin","next",()=>open(nx),"wide"),
  canWrite&&el("div",{className:"row"},btn("Edit details","edit",()=>{draft={...s};go("edit")}),placed(s)&&btn("Move pin","move",place),null),
  canWrite&&(b=>{b.prepend(Extra.icon("bin"));b.onclick=()=>removeOne(s,b);return b})(btn("Remove this shop","del",null,"danger wide")),
  ...closeBy(s),
  s.by?el("p",{className:"soft",style:"margin-top:12px",textContent:"Last changed by "+(names[s.by]||"a colleague")+", "+new Date(s.when).toLocaleString("en-IN",{day:"numeric",month:"short",hour:"numeric",minute:"2-digit"})}):null]}
function closeBy(s){if(!placed(s))return[];const l=Extra.near(s);if(!l.length)return[];return[el("h3",{textContent:"Closest shops"}),el("ul",{id:"close"},...l.map(({s:x,m})=>{const b=el("button",{type:"button"},el("i",{className:"tag dot",style:"--c:"+(Extra.LOOK[x.buys]||Extra.LOOK.no)[0]}),el("span",{},x.name,el("small",{textContent:(m<950?Math.max(10,Math.round(m/10)*10)+" m":(m/1000).toFixed(1)+" km")+" away, "+(BUYS[x.buys]||BUYS.no)})));b.onclick=()=>open(x);return el("li",{},b)})),btn("Add this and these "+l.length+" to the route","close-add",()=>Plan.add([s,...l.map(x=>x.s)]),"wide")]}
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
function toPlaceStart(){if(placed(draft))return fly(draft.lng,draft.lat,16);const a=cur&&areaOf(cur);if(a)fly(a.at[0],a.at[1],14)}
function put(lat,lng){if(!DMap.inside({lat,lng})){say("That spot is outside this map (Indore, Mhow, Pithampur and nearby).",{bad:true});return false}draft.lat=lat;draft.lng=lng;$("#savepin").disabled=false;drawPins();return true}
function placeView(){const s=draft.start?{name:"Start point",address:"The place your delivery boys leave from."}:cur,d=draft;
 const near=el("ul",{id:"near"}),q=el("input",{type:"search",id:"p-find",placeholder:"Road, hospital, temple, colony…",value:d.find,autocomplete:"off"});let n=0;
 const look=async()=>{const k=++n;d.find=q.value;let l=[];try{l=await DMap.find(q.value)}catch{say("The place list did not open. Check the internet.",{bad:true})}if(k!==n)return;
  near.replaceChildren(...l.map(p=>{const b=el("button",{type:"button"},el("span",{},p.name,el("small",{textContent:p.kind})));b.onclick=()=>{fly(p.lng,p.lat,16.5);say("Now tap the exact spot of the shop on the map.")};return el("li",{},b)}));
  if(!l.length&&q.value.trim().length>2)near.append(el("li",{className:"soft",style:"padding:8px 4px",textContent:"Nothing with that name on this map. Try a nearby road or landmark."}))};
 let t;q.oninput=()=>{clearTimeout(t);t=setTimeout(look,150)};if(d.find)look();
 const paste=el("input",{id:"p-paste",placeholder:"22.71960, 75.85770",value:d.paste,autocomplete:"off"});paste.oninput=()=>{d.paste=paste.value;if(!paste.value.trim())return;const p=DMap.read(paste.value);if(p){if(put(p.lat,p.lng)){fly(p.lng,p.lat,17);say("Pin placed. Check the spot, then save.")}}else if(/https?:/.test(paste.value))say("This link does not hold the exact spot. In Google Maps, press and hold on the shop, then copy the two numbers it shows.",{stay:true})};
 const ok=btn("Save pin","savepin",async()=>{ok.disabled=true;const p={lat:+d.lat.toFixed(6),lng:+d.lng.toFixed(6)};if(d.start){draft=null;return Plan.setStart(p)}if(await save(s,p)){if(draft!==d)return;Object.assign(cur,p);draft=null;go("shop");say("Pin saved.")}else ok.disabled=false},"main");ok.disabled=!placed(d);
 return[el("h2",{tabIndex:-1,style:"margin-top:0",textContent:s.name}),s.address?el("p",{className:"soft",textContent:s.address}):null,el("p",{textContent:"Tap the exact spot on the map. You can drag the pin."}),
  el("div",{className:"row"},btn("Cancel","cancel",()=>{const st=d.start;draft=null;say("");go(st?"plan":"shop")}),ok),
  el("label",{htmlFor:"p-find",textContent:"Find a road or place on the map"}),q,near,
  el("label",{htmlFor:"p-paste",textContent:"Or paste the spot from Google Maps"}),paste,el("p",{className:"soft",textContent:"At the shop, open Google Maps, press and hold on the blue dot, and copy the two numbers."})]}

/* ---- data ---- */
function take(docs){areas=docs.map(d=>({id:d.id,...d.data()})).sort((a,b)=>a.no-b.no);const old=byId;byId=new Map();shops=[];gone=[];
 for(const a of areas)for(const[id,s]of Object.entries(a.shops||{})){if(!s||!s.name)continue;const o={...s,id,home:a.id,area:s.area||a.id};if(s.gone){gone.push(o);continue}shops.push(o);byId.set(id,o)}
 shops.sort((a,b)=>a.name.localeCompare(b.name));
 if(cur){const x=byId.get(cur.id);if(x)cur=x;else if(old.has(cur.id)&&!undo){const n=cur.name;toList();say(n+" was removed by a colleague.")}}
 if(!ready){ready=true;render();fit();Plan.boot()}
 else if(view==="list"){const a=document.activeElement?.id,q=$("#find"),c=q&&a==="find"?q.selectionStart:0;if(q)f.find=q.value.trim();const typed=q?.value;render();if(a){const e=document.getElementById(a);if(e){if(a==="find"){e.value=typed;e.focus({preventScroll:true});e.setSelectionRange(c,c)}else e.focus({preventScroll:true})}}}
 else if(["shop","over","gone"].includes(view)){const a=document.activeElement?.id;render();a&&document.getElementById(a)?.focus({preventScroll:true})}else drawPins();
 who()}
let asked="";async function who(){const ids=[...new Set(shops.map(s=>s.by).filter(Boolean))],k=ids.sort().join();if(!k||k===asked||!user)return;asked=k;const p=await user.profiles(ids);for(const i of ids)if(p[i]?.name)names[i]=p[i].name;if(view==="shop")render()}
window.DApp={shown,home(){if(view!=="list"){cur=draft=null;view="list"}render(null)},choose(l){undo=null;sel=sel||new Set();for(const s of l)sel.add(s.id);sure=false;view="list";document.body.classList.remove("tall");render(null)},refind(){if(view==="list")refill()},el,btn,say,go,render,fly,out,clock,hoursOn,hoursText,google,wa,areas:()=>areas,shops:()=>shops,get:i=>byId.get(i),db:()=>db,canWrite:()=>canWrite,view:()=>view,map:()=>mapOK?map:null,placed,areaOf,days,DAYS,FULL,toList,saveMany,still,here:!!window.DMAP_LOCAL&&!!navigator.geolocation,
 placeStart(p){draft={start:true,lat:p?.lat,lng:p?.lng,find:"",paste:""};cur=null;go("place");toPlaceStart()}};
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

"use strict";
// Search that understands plain words, night look, 3D towers, drawing around shops, spoken stops. All of it works inside this page.
{
const A=()=>window.DApp,$=s=>document.querySelector(s),NS="http://www.w3.org/2000/svg";
const disk={get(k){try{return localStorage.getItem(k)}catch{return null}},set(k,v){try{localStorage.setItem(k,v)}catch{}}};
const PATHS={bin:"M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3",tower:"M12 3l8 4.5v9L12 21l-8-4.5v-9zM12 12l8-4.5M12 12v9M12 12L4 7.500",loop:"M12 4c5 0 9 2.500 9 6s-4 6-9 6-9-2.500-9-6 4-6 9-6M8 16c0 2 .5 3.500-2 5",moon:"M20 14A8.500 8.500 0 1 1 10 4a7 7 0 0 0 10 10z",sun:"M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8M12 2v2M12 20v2M2 12h2M20 12h2M5 5l1.500 1.500M17.500 17.500L19 19M5 19l1.500-1.500M17.500 6.500L19 5"};
const icon=n=>{const s=document.createElementNS(NS,"svg"),p=document.createElementNS(NS,"path");s.setAttribute("viewBox","0 0 24 24");s.setAttribute("aria-hidden","true");s.setAttribute("class","ic");p.setAttribute("d",PATHS[n]);s.append(p);return s};
const metres=(a,b)=>Math.hypot((a.lng-b.lng)*102700,(a.lat-b.lat)*111200);

/* ---- search in plain words ---- */
const DAY=["Mon","Tue","Wed","Thu","Fri","Sat"],dayNo=()=>(new Date().getDay()+6)%7;
const isOpen=s=>{const d=dayNo(),n=new Date(),m=n.getHours()*60+n.getMinutes(),h=A().hoursOn(s,d),y=A().hoursOn(s,(d+6)%7);return!!h&&(h.some(([a,b])=>m>=a&&m<b)||y.some(([,b])=>m+1440<b))};
const RULES=[
 [/\bopen now\b/,()=>["open now",isOpen]],
 [/\bopen late\b/,()=>["open till 11 PM or later",s=>(A().hoursOn(s,dayNo())||[]).some(([,b])=>b>=1380)]],
 [/\bopen (?:on )?sundays?\b/,()=>["open on Sunday",s=>(A().hoursOn(s,6)||[]).length>0]],
 [/\b24 ?(?:hours?|hrs)\b/,()=>["open 24 hours",s=>(A().hoursOn(s,dayNo())||[]).some(([a,b])=>b-a>=1440)]],
 [/\b(?:no bill(?: yet)?|not buying)\b/,()=>["no bill yet",s=>s.buys==="no"]],
 [/\bmaybe buying\b/,()=>["maybe buying",s=>s.buys==="maybe"]],
 [/\b(?:buys|buying)\b/,()=>["buys from us",s=>s.buys==="yes"]],
 [/\b(?:no pin|not on (?:the )?map)\b/,()=>["not on the map yet",s=>!A().placed(s)]],
 [/\bno (?:delivery )?days?\b/,()=>["no delivery day",s=>!A().days(s).length]],
 [/\bno phone\b/,()=>["no phone number",s=>!/\d{6}/.test((s.phone||"").replace(/\s/g,""))]],
 [/\b(?:top|best) rated\b/,()=>["rated 4.5 or more",s=>+s.rating>=4.5&&s.revs>=10]],
 [/\b([1-5](?:\.\d)?)\+? stars?\b/,m=>["rated "+m[1]+" or more",s=>+s.rating>=+m[1]]],
 [/\btoday\b/,()=>{const d=DAY[dayNo()];return["delivery day is today",s=>A().days(s).includes(d)]}],
 [/\b(mon|tues|wednes|thurs|fri|satur)day\b/,m=>{const d=DAY.find(x=>x.toLowerCase()===m[1].slice(0,3));return["delivery on "+A().FULL[d],s=>A().days(s).includes(d)]}]];
const spots=new Map();let last="",lastQ=null,tick=0;
// what was typed -> {tests, words, near, says}
function read(text){const k=text+"|"+tick;if(k===last)return lastQ;let t=" "+text.toLowerCase()+" ",near=null;const tests=[],says=[];
 const m=t.match(/\b(?:within ([\d.]+) ?km of|near) (.{3,})$/);
 if(m){let what=m[2];for(const[re]of RULES)what=what.replace(re," ");what=what.trim().replace(/\s+/g," ");if(what.length>2){const p=spots.get(what);if(p===undefined)find(what);else if(p){const km=Math.min(30,+m[1]||1.5);near={...p,km};says.push("within "+km+" km of "+p.name);tests.push(s=>A().placed(s)&&metres(s,p)<=km*1000);t=t.replace(/\b(?:within [\d.]+ ?km of|near) /," ").replace(what," ")}}}
 for(const[re,make]of RULES){const x=t.match(re);if(x){const[n,f]=make(x);says.unshift(n);tests.push(f);t=t.replace(re," ")}}
 last=k;return lastQ={tests,near,says,words:t.split(/\s+/).filter(Boolean)}}
async function find(what){spots.set(what,what==="me"?undefined:undefined);let p=null;try{const l=await DMap.find(what);p=l[0]?{lat:l[0].lat,lng:l[0].lng,name:l[0].name}:null}catch{}
 if(!p){const a=A().areas().find(a=>a.name.toLowerCase().includes(what)),s=A().shops().find(s=>A().placed(s)&&s.name.toLowerCase().includes(what));p=a?{lat:a.at[1],lng:a.at[0],name:a.name}:s?{lat:s.lat,lng:s.lng,name:s.name}:null}
 spots.set(what,p);tick++;A().refind()}
const match=(s,q)=>q.tests.every(f=>f(s))&&q.words.every(w=>(s.name+" "+(s.address||"")+" "+(s.phone||"")).toLowerCase().includes(w));
const near=(s,n=5)=>A().shops().filter(x=>x!==s&&A().placed(x)).map(x=>({s:x,m:metres(s,x)})).sort((a,b)=>a.m-b.m).slice(0,n);

/* ---- night look ---- */
const mode=()=>{const v=disk.get("dmap-look");if(v)return v==="night";const t=document.documentElement.dataset.theme;return t?t==="dark":matchMedia("(prefers-color-scheme:dark)").matches};
let night=mode(),keepPaint=null;const paper=()=>night?"#0d1a17":"#fff";
const root=()=>document.documentElement.classList.toggle("night",night);root();
const cx=document.createElement("canvas").getContext("2d");
function hsl(c){cx.fillStyle="#000";cx.fillStyle=c;const v=cx.fillStyle;let r,g,b,a=1;if(v[0]==="#")[r,g,b]=[1,3,5].map(i=>parseInt(v.slice(i,i+2),16));else[r,g,b,a]=v.match(/[\d.]+/g).map(Number);r/=255;g/=255;b/=255;const M=Math.max(r,g,b),m=Math.min(r,g,b),l=(M+m)/2,d=M-m,s=d?d/(1-Math.abs(2*l-1)):0;let h=0;if(d)h=M===r?((g-b)/d+6)%6:M===g?(b-r)/d+2:(r-g)/d+4;return[h*60,s,l,a]}
const dim=(c,id,key)=>{const[h,s,l,a]=hsl(c),o=(H,S,L)=>`hsla(${Math.round(H)},${Math.round(S*100)}%,${Math.round(L*100)}%,${a})`;
 if(/halo/.test(key))return"#0d1a17";if(/^text/.test(key))return o(h,Math.min(s,.35),.8);if(id==="background")return"#0f1d1a";
 if(/water/.test(id))return o(200,.5,.2);if(/casing|outline/.test(id+key))return o(165,.2,.1);if(/line/.test(key))return s>.4?o(38,.38,.36):o(165,.12,.27);
 return o(h>60&&h<170?150:165,.25,.12+(1-l)*.12)};
const turn=(v,id,key)=>typeof v==="string"?(/^(#|rgb|hsl)/.test(v)?dim(v,id,key):v):Array.isArray(v)?v.map(x=>turn(x,id,key)):v;
function paintMap(){const map=A().map();if(!map)return;if(!keepPaint){keepPaint=[];for(const l of map.getStyle().layers)if(l.source==="openmaptiles"||l.type==="background"){for(const[k,v]of Object.entries(l.paint||{}))if(/color/.test(k))keepPaint.push([l.id,k,v,turn(v,l.id,k)]);if(l.type==="symbol"&&/^highway-name-m/.test(l.id))keepPaint.push([l.id,"text-halo-color","#fff","#0d1a17"]);if(/^poi/.test(l.id))keepPaint.push([l.id,"icon-opacity",.85,.55]);if(l.paint?.["fill-pattern"])keepPaint.push([l.id,"fill-opacity",l.paint["fill-opacity"]??1,.08])}}
 for(const[id,k,d,n]of keepPaint)map.setPaintProperty(id,k,night?n:d);
 map.setPaintProperty("one","circle-stroke-color",["case",["==",["get","on"],1],night?"#fff":"#10211b",paper()]);map.setPaintProperty("many","circle-color",night?"#0fae80":"#006b54");map.setPaintProperty("many-n","text-color",night?"#04140f":"#fff");map.setPaintProperty("many-n","text-halo-color",night?"#04140f":"#fff");map.setPaintProperty("ways-u","line-color",paper())}
function setNight(v){night=v;disk.set("dmap-look",v?"night":"day");root();paintMap();tools()}

/* ---- 3D towers: how many shops stand in each part of the city, greener where more of them buy ---- */
let tall=false;const HEX=420;
function towers(list){const cell=new Map(),w=HEX*Math.sqrt(3),h=HEX*1.5,x0=75.56,y0=22.5;
 for(const s of list){const x=(s.lng-x0)*102700,y=(s.lat-y0)*111200;let bd=1/0,k,cxy;const r0=Math.round(y/h);for(let r=r0-1;r<=r0+1;r++){const o=r&1?w/2:0,c=Math.round((x-o)/w),X=c*w+o,Y=r*h,d=Math.hypot(x-X,y-Y);if(d<bd){bd=d;k=c+","+r;cxy=[X,Y]}}const e=cell.get(k)||{at:cxy,n:0,b:0};e.n++;if(s.buys==="yes")e.b++;cell.set(k,e)}
 return{type:"FeatureCollection",features:[...cell.values()].map(e=>{const p=[...Array(7)].map((_,i)=>{const a=Math.PI/3*i+Math.PI/6;return[x0+(e.at[0]+Math.cos(a)*HEX*.9)/102700,y0+(e.at[1]+Math.sin(a)*HEX*.9)/111200]});return{type:"Feature",geometry:{type:"Polygon",coordinates:[p]},properties:{n:e.n,b:e.b,v:e.b/e.n,h:120+e.n*130}}})}}
function layers(map){map.addSource("towers",{type:"geojson",data:{type:"FeatureCollection",features:[]}});map.addLayer({id:"towers",type:"fill-extrusion",source:"towers",layout:{visibility:"none"},paint:{"fill-extrusion-color":["interpolate",["linear"],["get","v"],0,"#8fa3ad",.15,"#7cc4ab",.5,"#0fa877",1,"#006b54"],"fill-extrusion-height":["get","h"],"fill-extrusion-opacity":.9}})}
let shows=null;
function drawTowers(map,list,inList){const on=tall&&inList;if(on)map.getSource("towers").setData(towers(list));if(on===shows)return;shows=on;map.setLayoutProperty("towers","visibility",on?"visible":"none");for(const l of["one","one-t","many","many-n"])map.setLayoutProperty(l,"visibility",on?"none":"visible");
 if(on){map.setMaxPitch(60);map.dragRotate.enable();map.touchZoomRotate.enableRotation();map.touchPitch.enable();map.easeTo({pitch:55,bearing:-18,zoom:Math.max(10.6,Math.min(map.getZoom(),12.2)),animate:!A().still})}
 else{map.dragRotate.disable();map.touchZoomRotate.disableRotation();map.touchPitch.disable();map.jumpTo({pitch:0,bearing:0});map.setMaxPitch(0)}legend()}
function tapTower(map,p){if(!shows)return false;const h=map.queryRenderedFeatures(p,{layers:["towers"]})[0];if(h){const{n,b}=h.properties;A().say(n+(n===1?" shop":" shops")+" here, "+(b||"none")+(b===1?" buys":" buy")+" from us.")}return true}

/* ---- draw around shops ---- */
let ink=null;
function stopInk(){ink?.remove();ink=null;tools()}
function draw(){const map=A().map();if(!map)return A().say("The street map is not open yet.");if(ink)return stopInk();tall=false;A().home();A().say("Draw a loop around the shops with your finger or mouse.",{stay:true});
 ink=document.createElementNS(NS,"svg");ink.id="ink";const path=document.createElementNS(NS,"path");ink.append(path);$("#mapbox").append(ink);let pts=null;tools();
 const at=e=>{const b=ink.getBoundingClientRect();return[e.clientX-b.left,e.clientY-b.top]};
 ink.onpointerdown=e=>{e.preventDefault();ink.setPointerCapture(e.pointerId);pts=[at(e)]};
 ink.onpointermove=e=>{if(!pts)return;pts.push(at(e));path.setAttribute("d","M"+pts.map(p=>p.map(Math.round).join(" ")).join("L")+"Z")};
 ink.onpointercancel=()=>{pts=null;path.removeAttribute("d")};
 ink.onpointerup=()=>{const P=pts||[];pts=null;const inside=(x,y)=>{let r=false;for(let i=0,j=P.length-1;i<P.length;j=i++){const[a,b]=P[i],[c,d]=P[j];if((b>y)!==(d>y)&&x<(c-a)*(y-b)/(d-b)+a)r=!r}return r};
  if(P.length<4){path.removeAttribute("d");return}
  const l=A().shown().filter(s=>{if(!A().placed(s))return false;const p=map.project([s.lng,s.lat]);return inside(p.x,p.y)});stopInk();if(!l.length)return A().say("No shops inside that loop. Try again.");A().say("");A().choose(l)}}

/* ---- buttons on the map ---- */
function tools(){const box=$("#tools");if(!box)return;const b=(id,ic,t,on,go)=>{const x=document.createElement("button");x.type="button";x.id=id;x.append(icon(ic),t);if(on!==null)x.setAttribute("aria-pressed",on);x.onclick=go;return x};const f=document.activeElement?.id;
 box.replaceChildren(b("t-draw","loop",ink?"Cancel":"Draw around",!!ink,()=>{if(ink)A().say("");draw()}),b("t-3d","tower","3D",tall,()=>{if(!A().map())return;if(ink)stopInk();tall=!tall;A().home();tools()}),b("t-night",night?"sun":"moon",night?"Day":"Night",null,()=>setNight(!night)));if(f&&/^t-/.test(f))document.getElementById(f)?.focus();only()}
function only(){const v=A()?.view()||"list",ok=["list","shop","over"].includes(v);for(const i of["#t-draw","#t-3d"]){const b=$(i);if(b)b.hidden=!ok}}
function legend(){only();const l=$("#legend");if(!l)return;const v=A()?.view();l.hidden=!A()?.map()||!(v==="list"||v==="shop");l.replaceChildren(...(shows?[["#8fa3ad","None buy"],["#7cc4ab","Some"],["#006b54","Most buy"]]:Object.values(LOOK)).map(([c,t])=>{const s=document.createElement("span"),i=document.createElement("i");i.style.background=c;s.append(i,t);return s}))}
const LOOK={yes:["#00936b","Buys"],maybe:["#d17b00","Maybe"],no:["#6d7f8a","No bill yet"]};
const grab=$("#grab");grab.onclick=()=>{const t=document.body.classList.toggle("tall");grab.textContent=t?"Bigger map":"Bigger list"};

/* ---- spoken stops; only voices kept on the phone itself, so no shop name is sent anywhere ---- */
const canSpeak="speechSynthesis"in window;let voiceOn=disk.get("dmap-voice")==="1";
const voice=()=>{const l=speechSynthesis.getVoices().filter(v=>v.localService);return["en-IN","hi-IN","en-GB","en"].map(k=>l.find(v=>v.lang.replace("_","-").startsWith(k))).find(Boolean)};if(canSpeak)speechSynthesis.getVoices();
function speak(t){if(!canSpeak||!voiceOn)return;const v=voice();speechSynthesis.cancel();if(!v){A().say("This phone has no voice of its own. Add one in the phone's text-to-speech settings.");return}const u=new SpeechSynthesisUtterance(t);u.voice=v;u.lang=v.lang;u.rate=.95;speechSynthesis.speak(u)}
let lock=null,wantLock=false;async function awake(v){wantLock=v;try{if(v&&navigator.wakeLock&&!document.hidden){if(!lock||lock.released)lock=await navigator.wakeLock.request("screen");if(!wantLock){lock.release();lock=null}}else if(!v){lock?.release();lock=null}}catch{}}
document.addEventListener("visibilitychange",()=>{if(!document.hidden&&wantLock)awake(true)});

window.Extra={icon,read,match,near,metres,layers,drawTowers,tapTower,paintMap,tools,legend,LOOK,speak,awake,canSpeak,night:()=>night,drawing:()=>!!ink,stopInk,voiceOn:()=>voiceOn,setVoice(v){voiceOn=v;disk.set("dmap-voice",v?"1":"0");if(!v&&canSpeak)speechSynthesis.cancel()}};
tools();
}

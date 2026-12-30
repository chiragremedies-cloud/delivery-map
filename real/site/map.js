"use strict";
// The street map. Everything it draws comes from this page's own files in map/, so no shop is ever sent to a map company.
{
const here=f=>new URL("map/"+f,document.baseURI).href,packs={};
const bytes=s=>Uint8Array.from(atob(s),c=>c.charCodeAt(0));
const load=n=>packs[n]||=fetch(here(n+".json")).then(r=>{if(r.status===404)return{};if(!r.ok)throw Error("map piece "+r.status);return r.json()}).catch(e=>{delete packs[n];throw e});
const exact=u=>u.buffer.slice(u.byteOffset,u.byteOffset+u.byteLength);
let have=null;
maplibregl.addProtocol("indore",async({url})=>{const [z,x,y]=url.slice(9).split("/").map(Number),name=z<12?"base":"p"+(x>>(z-12))+"-"+(y>>(z-12));
 have||=fetch(here("packs.json")).then(r=>r.json()).catch(e=>{have=null;throw e});
 if(!(await have).includes(name))return{data:new ArrayBuffer(0)};
 const t=(await load(name))[z+"/"+x+"/"+y];return{data:t?exact(fflate.gunzipSync(bytes(t))):new ArrayBuffer(0)}});
maplibregl.addProtocol("indore-font",async({url})=>{const f=(await load("fonts"))[url.split("/").pop()];return{data:f?exact(bytes(f)):new ArrayBuffer(0)}});
let places=null;
const words=s=>s.toLowerCase().replace(/[^a-z0-9]+/g," ").trim();
window.DMap={
 bounds:[[75.56,22.50],[76.06,22.90]],
 async make(box){const style=await fetch(here("style.json")).then(r=>r.json());style.sprite=here("sprite");
  const map=new maplibregl.Map({container:box,style,center:[75.865,22.717],zoom:11.3,minZoom:9.5,maxBounds:[[75.3,22.3],[76.3,23.1]],attributionControl:false,dragRotate:false,pitchWithRotate:false,touchPitch:false,maxPitch:0,fadeDuration:0});
  map.touchZoomRotate.disableRotation();map.addControl(new maplibregl.AttributionControl({compact:false}));map.addControl(new maplibregl.NavigationControl({showCompass:false}),"top-right");return map},
 // roads and places by name; every typed word must be there
 async find(text){places||=fetch(here("places.json")).then(r=>r.json()).then(l=>l.map(p=>({name:p[0],kind:p[1],lng:p[2],lat:p[3],w:" "+words(p[0])}))).catch(e=>{places=null;throw e});
  const l=await places,q=words(text).split(" ").filter(Boolean);if(!q.length||q.join("").length<3)return[];
  return l.filter(p=>q.every(w=>p.w.includes(" "+w))).sort((a,b)=>a.w.length-b.w.length).slice(0,8)},
 // "22.7196, 75.8577", or a full Google Maps link
 read(text){const n="(-?\\d{1,3}\\.\\d{3,})",t=text.trim();let m=t.match(new RegExp("!3d"+n+"!4d"+n))||t.match(new RegExp("[?&](?:q|query|destination|ll)="+n+"(?:,|%2C)\\+?"+n,"i"))||t.match(new RegExp("@"+n+","+n))||t.match(new RegExp("^\\(?"+n+"\\s*,\\s*"+n+"\\)?$"));
  if(!m)return null;return{lat:+m[1],lng:+m[2]}},
 inside:p=>p.lng>75.56&&p.lng<76.06&&p.lat>22.50&&p.lat<22.90
};
}

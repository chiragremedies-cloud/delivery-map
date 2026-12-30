"use strict";
// Runs the map on GitHub without Claude. The shop list is one locked file (AES-256-GCM); the key is the part of the
// staff link after #, which browsers never send to any server. View only: nothing is saved from this page.
{
const KEY="delivery-map-key",FILE="shops.bin",$=s=>document.querySelector(s);
const stored=()=>{try{return localStorage.getItem(KEY)||""}catch{return""}};
const keep=k=>{try{k?localStorage.setItem(KEY,k):localStorage.removeItem(KEY)}catch{}};
const clean=t=>{const m=(t||"").trim().match(/(?:^|#)([A-Za-z0-9_-]{43})$/);return m?m[1]:""};
let key="",bytes=null,docs=null,tag="";
async function fetchList(){const r=await fetch(FILE,{cache:"no-cache"});if(!r.ok)throw Error("list "+r.status);const t=r.headers.get("etag")||"";if(docs&&t&&t===tag)return false;const b=new Uint8Array(await r.arrayBuffer());tag=t;
 if(bytes&&b.length===bytes.length&&b.every((x,i)=>x===bytes[i]))return false;bytes=b;return true}
async function unlock(k){const raw=Uint8Array.from(atob(k.replace(/-/g,"+").replace(/_/g,"/")+"="),c=>c.charCodeAt(0));
 const c=await crypto.subtle.importKey("raw",raw,"AES-GCM",false,["decrypt"]);
 const p=await crypto.subtle.decrypt({name:"AES-GCM",iv:bytes.subarray(0,12)},c,bytes.subarray(12));
 return JSON.parse(new TextDecoder().decode(fflate.gunzipSync(new Uint8Array(p))))}
const snap=()=>({docs:docs.map(d=>({id:d.id,data:()=>d.data})),metadata:{fromCache:false}});
function ask(note){$("#wait").hidden=true;$("#gate")?.remove();
 const f=document.createElement("form");f.id="gate";
 f.innerHTML='<p id="gate-note" role="status"></p><label for="gate-code">Staff link or code</label><input id="gate-code" autocomplete="off" autocapitalize="off" spellcheck="false"><button type="submit" class="main wide" style="margin-top:10px">Open the map</button>';
 f.querySelector("#gate-note").textContent=note;$("#panel").append(f);
 return new Promise(done=>{f.onsubmit=e=>{e.preventDefault();const k=clean(f.querySelector("#gate-code").value);if(k)done(k);else f.querySelector("#gate-note").textContent="That is not the full link or code. Copy all of it and paste it here."}})}
async function open(){
 for(;;){try{await fetchList();break}catch{const w=$("#wait");w.textContent="The shop list can't be reached. Check the internet. Trying again…";await new Promise(r=>setTimeout(r,4000))}}
 let k=clean(location.hash)||clean(stored()),note="This map is for Chirag Remedies staff. Open it with the staff link, or paste that link here.";
 for(;;){if(!k)k=await ask(note);
  try{docs=await unlock(k);key=k;keep(k);break}catch{if(k===clean(stored()))keep("");k="";note="That link or code does not open this list. Ask for the latest staff link."}}
 $("#gate")?.remove();const w=$("#wait");if(w)w.hidden=false}
const opened=open();
const db={collection:()=>({onSnapshot(next){next(snap());
 const again=async()=>{try{if(await fetchList()){docs=await unlock(key);next(snap())}}catch(e){console.warn("refresh",e.message)}};
 setInterval(()=>{if(!document.hidden)again()},120000);document.addEventListener("visibilitychange",()=>{if(!document.hidden)again()})}})};
const user={id:async()=>null,can:async()=>false,profiles:async()=>({})};
window.DMAP_LOCAL=true;
window.claude={use:async n=>{await opened;return n==="db"?db:n==="user"?user:null}};
addEventListener("hashchange",()=>{if(clean(location.hash)&&clean(location.hash)!==key)location.reload()});
}

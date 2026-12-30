// node real/tools/roads.mjs   Makes real/site/map/roads.json, the road network for the route planner, from the street files already in site/map.
// Roads meet where they touch or cross on the same level; bridges and tunnels join only at their ends. Only roads that can reach each other are kept.
import fs from "node:fs";import path from "node:path";import zlib from "node:zlib";import {fileURLToPath} from "node:url";
const dir=path.resolve(path.dirname(fileURLToPath(import.meta.url)),"../site/map");
export const CLASS=["trunk","primary","secondary","tertiary","minor","service","track"];const C=Object.fromEntries(CLASS.map((c,i)=>[c,i]));C.motorway=0;
const zig=n=>n%2?-(n+1)/2:n/2;
class R{constructor(b){this.b=b;this.i=0}get more(){return this.i<this.b.length}v(){let r=0,s=1,x;do{x=this.b[this.i++];r+=(x&127)*s;s*=128}while(x>127);return r}sub(){const n=this.v(),z=this.b.subarray(this.i,this.i+n);this.i+=n;return z}
 skip(w){if(w===0)this.v();else if(w===1)this.i+=8;else if(w===2)this.sub();else if(w===5)this.i+=4;else throw Error("wire "+w)}}
const value=z=>{const r=new R(z);let o;while(r.more){const t=r.v(),f=t>>3;if(f===1)o=Buffer.from(r.sub()).toString();else if(f===4||f===5)o=r.v();else if(f===6)o=zig(r.v());else if(f===7)o=!!r.v();else r.skip(t&7)}return o};
function roads(buf){const p=new R(buf),out=[];while(p.more){const t=p.v();if(t>>3!==3){p.skip(t&7);continue}const l=new R(p.sub()),k=[],v=[],f=[];let name,ext=4096;
  while(l.more){const q=l.v(),id=q>>3;if(id===1)name=Buffer.from(l.sub()).toString();else if(id===2)f.push(l.sub());else if(id===3)k.push(Buffer.from(l.sub()).toString());else if(id===4)v.push(value(l.sub()));else if(id===5)ext=l.v();else l.skip(q&7)}
  if(name!=="transportation")continue;if(ext!==4096)throw Error("extent "+ext);
  for(const z of f){const r=new R(z);let type,tags=[],g=[];while(r.more){const q=r.v(),id=q>>3;if(id===3)type=r.v();else if(id===2||id===4){const s=new R(r.sub()),a=[];while(s.more)a.push(s.v());id===2?tags=a:g=a}else r.skip(q&7)}
   if(type!==2)continue;const o={};for(let i=0;i<tags.length;i+=2)o[k[tags[i]]]=v[tags[i+1]];
   const lines=[];let x=0,y=0;for(let i=0;i<g.length;){const c=g[i++],n=c>>3;for(let j=0;j<n;j++){x+=zig(g[i++]);y+=zig(g[i++]);if((c&7)===1)lines.push([]);lines.at(-1).push([x,y])}}
   out.push({o,lines})}}return out}
function clip([ax,ay],[bx,by]){let t0=0,t1=1;const dx=bx-ax,dy=by-ay;for(const[p,q]of[[-dx,ax],[dx,4096-ax],[-dy,ay],[dy,4096-ay]]){if(p===0){if(q<0)return null}else{const r=q/p;if(p<0){if(r>t1)return null;if(r>t0)t0=r}else{if(r<t0)return null;if(r<t1)t1=r}}}if(t1<=t0)return null;return[[ax+t0*dx,ay+t0*dy],[ax+t1*dx,ay+t1*dy]]}
const segs=[];let ways=0;const seen=new Set();
for(const f of fs.readdirSync(dir).filter(f=>/^p\d+-\d+\.json$/.test(f)))for(const[k,b]of Object.entries(JSON.parse(fs.readFileSync(path.join(dir,f)))))if(k.startsWith("14/")){const[,tx,ty]=k.split("/").map(Number);
 for(const{o,lines}of roads(zlib.gunzipSync(Buffer.from(b,"base64")))){const c=C[o.class];if(c===undefined||o.service==="parking_aisle")continue;ways++;const lv=o.layer||(o.brunnel==="bridge"?1:o.brunnel==="tunnel"?-1:0),ow=o.oneway||0;
  for(const l of lines)for(let i=1;i<l.length;i++){const q=clip(l[i-1],l[i]);if(!q)continue;const[a,z]=q.map(([x,y])=>[tx*4096+x,ty*4096+y]);if(Math.hypot(a[0]-z[0],a[1]-z[1])<.01)continue;
   const id=[...a,...z,lv].join();if(seen.has(id))continue;seen.add(id);segs.push({a:ow<0?z:a,b:ow<0?a:z,c,ow:ow?1:0,lv,cut:[0,1]})}}}
// where segments touch or cross
const G=128,grid=new Map();segs.forEach((s,i)=>{for(let x=Math.floor((Math.min(s.a[0],s.b[0])-2)/G);x<=Math.floor((Math.max(s.a[0],s.b[0])+2)/G);x++)for(let y=Math.floor((Math.min(s.a[1],s.b[1])-2)/G);y<=Math.floor((Math.max(s.a[1],s.b[1])+2)/G);y++){const k=x*1e7+y;grid.has(k)?grid.get(k).push(i):grid.set(k,[i])}});
const T=2;const near=(p,s)=>{const dx=s.b[0]-s.a[0],dy=s.b[1]-s.a[1],L=dx*dx+dy*dy,t=((p[0]-s.a[0])*dx+(p[1]-s.a[1])*dy)/L;if(t<=0||t>=1)return;if(Math.hypot(s.a[0]+t*dx-p[0],s.a[1]+t*dy-p[1])<=T)s.cut.push(t)};
for(const l of grid.values())for(let i=0;i<l.length;i++)for(let j=i+1;j<l.length;j++){const s=segs[l[i]],t=segs[l[j]];if(s.lv!==t.lv)continue;near(s.a,t);near(s.b,t);near(t.a,s);near(t.b,s);
 const dx=s.b[0]-s.a[0],dy=s.b[1]-s.a[1],ex=t.b[0]-t.a[0],ey=t.b[1]-t.a[1],d=dx*ey-dy*ex;if(Math.abs(d)<1e-9)continue;const u=((t.a[0]-s.a[0])*ey-(t.a[1]-s.a[1])*ex)/d,w=((t.a[0]-s.a[0])*dy-(t.a[1]-s.a[1])*dx)/d;if(u>0&&u<1&&w>0&&w<1){s.cut.push(u);t.cut.push(w)}}
const pts=[],ph=new Map();const node=(x,y)=>{const cx=Math.floor(x/T),cy=Math.floor(y/T);let best=-1,bd=T;for(let i=-1;i<2;i++)for(let j=-1;j<2;j++)for(const n of ph.get((cx+i)*1e8+cy+j)||[]){const d=Math.hypot(pts[n][0]-x,pts[n][1]-y);if(d<=bd){bd=d;best=n}}if(best>=0)return best;pts.push([x,y]);const k=cx*1e8+cy;ph.has(k)?ph.get(k).push(pts.length-1):ph.set(k,[pts.length-1]);return pts.length-1};
const E=new Map();for(const s of segs){const c=[...new Set(s.cut)].sort((a,b)=>a-b);let p=node(...s.a);for(const t of c.slice(1)){const q=node(s.a[0]+t*(s.b[0]-s.a[0]),s.a[1]+t*(s.b[1]-s.a[1]));if(q!==p){const k=Math.min(p,q)+"_"+Math.max(p,q),o=E.get(k),dir=s.ow?(p<q?1:2):3;if(o){o.d|=dir;o.c=Math.min(o.c,s.c)}else E.set(k,{a:Math.min(p,q),b:Math.max(p,q),d:dir,c:s.c})}p=q}}
const len=(a,b)=>Math.hypot(pts[a][0]-pts[b][0],pts[a][1]-pts[b][1])*.551;let all=0;for(const e of E.values())all+=len(e.a,e.b);
// largest strongly connected part
const N=pts.length,out=Array.from({length:N},()=>[]),inn=Array.from({length:N},()=>[]),any=Array.from({length:N},()=>[]);for(const e of E.values()){if(e.d&1){out[e.a].push(e.b);inn[e.b].push(e.a)}if(e.d&2){out[e.b].push(e.a);inn[e.a].push(e.b)}any[e.a].push(e.b);any[e.b].push(e.a)}
const reach=(g,s)=>{const m=new Uint8Array(N),q=[s];m[s]=1;while(q.length)for(const n of g[q.pop()])if(!m[n]){m[n]=1;q.push(n)}return m};
const cX=(75.8577+180)/360*2**26,r0=22.7196*Math.PI/180,cY=(1-Math.asinh(Math.tan(r0))/Math.PI)/2*2**26;let keep=null,size=0,weak=null;
const cand=pts.map((p,i)=>[Math.hypot(p[0]-cX,p[1]-cY),i]).sort((a,b)=>a[0]-b[0]);for(let i=0;i<400;i+=40){const s=cand[i][1],f=reach(out,s),b=reach(inn,s);let n=0;for(let j=0;j<N;j++)if(f[j]&=b[j])n++;if(n>size){size=n;keep=f;weak=reach(any,s)}}
let kept=0,wk=0;const edges=[];for(const e of E.values()){const L=len(e.a,e.b);if(weak[e.a])wk+=L;if(keep[e.a]&&keep[e.b]){kept+=L;edges.push(e)}}
// join the pieces between junctions
const at=new Map();const link=(n,e)=>at.has(n)?at.get(n).push(e):at.set(n,[e]);edges.forEach(e=>{link(e.a,e);link(e.b,e)});
const other=(e,n)=>e.a===n?e.b:e.a,dirFrom=(e,n)=>e.a===n?e.d:((e.d&1)<<1)|(e.d>>1);const plain=n=>{const l=at.get(n);return l.length===2&&l[0].c===l[1].c&&dirFrom(l[0],other(l[0],n))===dirFrom(l[1],n)&&other(l[0],n)!==other(l[1],n)};
const used=new Set(),chains=[];const walk=(n,e)=>{const l=[n],d=dirFrom(e,n),c=e.c;for(;;){used.add(e);n=other(e,n);l.push(n);if(!plain(n)||n===l[0])break;const m=at.get(n);e=m[0]===e?m[1]:m[0];if(used.has(e))break}chains.push({l:d===2?l.reverse():l,ow:d===3?0:1,c})};
for(const[n,l]of at)if(!plain(n))for(const e of l)if(!used.has(e))walk(n,e);for(const e of edges)if(!used.has(e))walk(e.a,e);
const thin=l=>{const k=new Set([0,l.length-1]),st=[[0,l.length-1]];while(st.length){const[a,b]=st.pop();let m=1.5,h=-1;const A=pts[l[a]],B=pts[l[b]],dx=B[0]-A[0],dy=B[1]-A[1],L=Math.hypot(dx,dy);for(let i=a+1;i<b;i++){const P=pts[l[i]],d=L?Math.abs((P[0]-A[0])*dy-(P[1]-A[1])*dx)/L:Math.hypot(P[0]-A[0],P[1]-A[1]);if(d>m){m=d;h=i}}if(h>0){k.add(h);st.push([a,h],[h,b])}}return l.filter((_,i)=>k.has(i))};
const id=new Map(),nodes=[];const nid=n=>{if(!id.has(n)){id.set(n,nodes.length);nodes.push(n)}return id.get(n)};chains.sort((a,b)=>pts[a.l[0]][0]-pts[b.l[0]][0]);for(const c of chains){c.l=thin(c.l);nid(c.l[0]);nid(c.l.at(-1))}
const bytes=[],put=n=>{while(n>127){bytes.push(n%128+128);n=Math.floor(n/128)}bytes.push(n)},sp=n=>put(n<0?-2*n-1:2*n);
let X=0,Y=0;put(nodes.length);for(const n of nodes){const x=Math.round(pts[n][0]),y=Math.round(pts[n][1]);sp(x-X);sp(y-Y);X=x;Y=y}
put(chains.length);let P=0;for(const c of chains){const a=nid(c.l[0]),b=nid(c.l.at(-1));sp(a-P);sp(b-a);P=a;put(c.c*2+c.ow);put(c.l.length-2);[X,Y]=pts[c.l[0]].map(Math.round);for(const n of c.l.slice(1,-1)){const[x,y]=pts[n].map(Math.round);sp(x-X);sp(y-Y);X=x;Y=y}}
const z=zlib.gzipSync(Buffer.from(bytes),{level:9});fs.writeFileSync(path.join(dir,"roads.json"),JSON.stringify({v:1,classes:CLASS,data:z.toString("base64")}));
console.log({ways,segs:segs.length,km:Math.round(all/1000),connectedAnyWay:(wk/all*100).toFixed(1)+"%",kept:(kept/all*100).toFixed(1)+"%",junctions:nodes.length,roads:chains.length,oneway:chains.filter(c=>c.ow).length,kB:Math.round(z.length*4/3/1024)});

"use strict";
// Route engine. Works inside the page from map/roads.json (made by tools/roads.mjs), so no shop is ever sent to a route company.
// Times are estimates for a two-wheeler in city traffic; one-way roads are respected.
{
const KMH=[35,28,25,22,16,10,10]; // trunk, primary, secondary, tertiary, minor, service, track
const S=2**26,wx=l=>(l+180)/360*S,wy=a=>{const r=a*Math.PI/180;return(1-Math.asinh(Math.tan(r))/Math.PI)/2*S};
const lng=x=>x/S*360-180,lat=y=>Math.atan(Math.sinh(Math.PI*(1-2*y/S)))*180/Math.PI;
const M=40075016.686/S*Math.cos(22.7*Math.PI/180);
let G=null,loading=null;
function build(b){let i=0;const v=()=>{let r=0,s=1,x;do{x=b[i++];r+=(x&127)*s;s*=128}while(x>127);return r},z=()=>{const n=v();return n%2?-(n+1)/2:n/2};
 const n=v(),X=new Float64Array(n),Y=new Float64Array(n);let x=0,y=0;for(let k=0;k<n;k++){X[k]=x+=z();Y[k]=y+=z()}
 const m=v(),A=new Int32Array(m),B=new Int32Array(m),L=new Float32Array(m),T=new Float32Array(m),one=new Uint8Array(m),geo=[];let p=0;
 for(let e=0;e<m;e++){const a=p+=z();A[e]=a;B[e]=a+z();const c=v();one[e]=c&1;const k=v(),g=[X[a],Y[a]];let gx=X[a],gy=Y[a];for(let j=0;j<k;j++)g.push(gx+=z(),gy+=z());g.push(X[B[e]],Y[B[e]]);let d=0;for(let j=2;j<g.length;j+=2)d+=Math.hypot(g[j]-g[j-2],g[j+1]-g[j-1]);L[e]=d*M;T[e]=d*M/(KMH[c>>1]/3.6);geo.push(Float64Array.from(g))}
 const head=new Int32Array(n+1);for(let e=0;e<m;e++){head[A[e]+1]++;if(!one[e])head[B[e]+1]++}for(let k=0;k<n;k++)head[k+1]+=head[k];const at=head.slice(),arc=new Int32Array(head[n]); // arc = edge*2 + 1 if driven backwards
 for(let e=0;e<m;e++){arc[at[A[e]]++]=e*2;if(!one[e])arc[at[B[e]]++]=e*2+1}
 const C=400,cells=new Map();geo.forEach((g,e)=>{for(let j=2;j<g.length;j+=2)for(let cx=Math.floor(Math.min(g[j-2],g[j])/C);cx<=Math.floor(Math.max(g[j-2],g[j])/C);cx++)for(let cy=Math.floor(Math.min(g[j-1],g[j+1])/C);cy<=Math.floor(Math.max(g[j-1],g[j+1])/C);cy++){const k=cx*1e6+cy,l=cells.get(k);l?l.push(e,j):cells.set(k,[e,j])}});
 return{n,A,B,L,T,one,geo,head,arc,cells,C,snaps:new Map(),legs:new Map()}}
const ready=()=>loading||=fetch(new URL("map/roads.json",document.baseURI)).then(r=>{if(!r.ok)throw Error("roads "+r.status);return r.json()}).then(j=>{G=build(fflate.gunzipSync(Uint8Array.from(atob(j.data),c=>c.charCodeAt(0))))}).catch(e=>{loading=null;throw e});
// nearest road to a spot: which road, how far along it, how far off it
function snap(p){const id=p.lat+","+p.lng;let s=G.snaps.get(id);if(s)return s;const x=wx(p.lng),y=wy(p.lat),cx=Math.floor(x/G.C),cy=Math.floor(y/G.C);let bd=1/0;
 for(let r=0;r<60;r++){if(bd<(r-1)*G.C)break;for(let i=-r;i<=r;i++)for(let j=-r;j<=r;j++){if(Math.max(Math.abs(i),Math.abs(j))!==r)continue;const l=G.cells.get((cx+i)*1e6+cy+j);if(l)for(let k=0;k<l.length;k+=2){const g=G.geo[l[k]],q=l[k+1],ax=g[q-2],ay=g[q-1],dx=g[q]-ax,dy=g[q+1]-ay,t=Math.max(0,Math.min(1,((x-ax)*dx+(y-ay)*dy)/(dx*dx+dy*dy||1))),d=Math.hypot(ax+t*dx-x,ay+t*dy-y);if(d<bd){bd=d;s={e:l[k],q,x:ax+t*dx,y:ay+t*dy}}}}}
 if(!s)throw Error("no road near");const g=G.geo[s.e];let d=0,all=0;for(let j=2;j<g.length;j+=2){const w=Math.hypot(g[j]-g[j-2],g[j+1]-g[j-1]);if(j<s.q)d+=w;all+=w}d+=Math.hypot(s.x-g[s.q-2],s.y-g[s.q-1]);s.f=all?d/all:0;s.off=bd*M;G.snaps.set(id,s);return s}
let D,DM,P,hk,hv,hn;
const push=(k,v)=>{let i=hn++;while(i){const p=(i-1)>>1;if(hk[p]<=k)break;hk[i]=hk[p];hv[i]=hv[p];i=p}hk[i]=k;hv[i]=v};
const pop=()=>{const r=hv[0],k=hk[--hn],v=hv[hn];let i=0;for(;;){let c=2*i+1;if(c>=hn)break;if(c+1<hn&&hk[c+1]<hk[c])c++;if(hk[c]>=k)break;hk[i]=hk[c];hv[i]=hv[c];i=c}hk[i]=k;hv[i]=v;return r};
// quickest way from one spot to others. Returns {s: seconds, m: metres} for each; with one target it stops early and can give the line
function from(a,targets,line){if(!D){D=new Float64Array(G.n);DM=new Float64Array(G.n);P=new Int32Array(G.n);hk=new Float64Array(G.arc.length+9);hv=new Int32Array(G.arc.length+9)}
 D.fill(1/0);P.fill(-1);hn=0;const s=snap(a),{A,B,L,T,one,head,arc}=G,ts=targets.map(snap);const seed=(n,t,m)=>{if(t<D[n]){D[n]=t;DM[n]=m;push(t,n)}};seed(B[s.e],T[s.e]*(1-s.f),L[s.e]*(1-s.f));if(!one[s.e])seed(A[s.e],T[s.e]*s.f,L[s.e]*s.f);
 const best=t=>{const va=D[A[t.e]]+T[t.e]*t.f,vb=one[t.e]?1/0:D[B[t.e]]+T[t.e]*(1-t.f);let o=va<=vb?{s:va,m:DM[A[t.e]]+L[t.e]*t.f,end:A[t.e]}:{s:vb,m:DM[B[t.e]]+L[t.e]*(1-t.f),end:B[t.e]};if(t.e===s.e&&(t.f>=s.f||!one[t.e])){const k=Math.abs(t.f-s.f);if(T[t.e]*k<=o.s)o={s:T[t.e]*k,m:L[t.e]*k,end:-1}}return o};
 const wait=new Set();for(const t of ts)wait.add(A[t.e]).add(B[t.e]);const done=new Uint8Array(G.n);
 while(hn&&wait.size){const u=pop();if(done[u])continue;done[u]=1;wait.delete(u);const du=D[u];for(let i=head[u];i<head[u+1];i++){const c=arc[i],e=c>>1,w=c&1?A[e]:B[e],d=du+T[e];if(d<D[w]){D[w]=d;DM[w]=DM[u]+L[e];P[w]=c;push(d,w)}}}
 const walk=(s.off)/1.4/3; // the last few metres off the road, slowly
 const res=ts.map(t=>{const o=best(t);return{s:o.s+walk+t.off/4.2,m:o.m+s.off+t.off,end:o.end}});
 if(line){const t=ts[0],o=res[0],part=(e,f0,f1)=>{const g=G.geo[e],n=g.length/2,cum=[0];for(let j=1;j<n;j++)cum.push(cum[j-1]+Math.hypot(g[2*j]-g[2*j-2],g[2*j+1]-g[2*j-1]));const W=cum[n-1]||1,lo=Math.min(f0,f1)*W,hi=Math.max(f0,f1)*W,pt=w=>{let j=1;while(j<n-1&&cum[j]<w)j++;const k=(w-cum[j-1])/((cum[j]-cum[j-1])||1);return[g[2*j-2]+k*(g[2*j]-g[2*j-2]),g[2*j-1]+k*(g[2*j+1]-g[2*j-1])]},r=[pt(lo)];for(let j=0;j<n;j++)if(cum[j]>lo&&cum[j]<hi)r.push([g[2*j],g[2*j+1]]);r.push(pt(hi));return f1<f0?r.reverse():r};
  let l;if(o.end<0)l=part(t.e,s.f,t.f);else{const c=[];let n=o.end;while(P[n]>=0){c.push(P[n]);n=P[n]&1?B[P[n]>>1]:A[P[n]>>1]}l=part(s.e,s.f,n===B[s.e]&&!(n===A[s.e]&&s.f<.5)?1:0);for(const k of c.reverse())l.push(...part(k>>1,k&1?1:0,k&1?0:1));l.push(...part(t.e,o.end===A[t.e]?0:1,t.f))}
  o.line=[[a.lng,a.lat],...l.map(([x,y])=>[+lng(x).toFixed(6),+lat(y).toFixed(6)]),[targets[0].lng,targets[0].lat]]}
 return res}
const rest=()=>new Promise(r=>setTimeout(r,0));
async function leg(a,b){await ready();const k=[a.lat,a.lng,b.lat,b.lng].join();let l=G.legs.get(k);if(!l){if(a.lat===b.lat&&a.lng===b.lng)l={s:0,m:0,line:[]};else{l=from(a,[b],true)[0];await rest()}G.legs.set(k,l)}return l}
// seconds between every pair; spots that are the same are worked out once
async function table(pts,tell){await ready();const u=new Map(),ix=pts.map(p=>{const k=p.lat+","+p.lng;if(!u.has(k))u.set(k,{p,i:u.size});return u.get(k).i}),ps=[...u.values()].map(x=>x.p),rows=[];for(const p of ps){rows.push(from(p,ps).map((x,j)=>j===rows.length?0:x.s));tell&&tell(rows.length,ps.length);await rest()}return pts.map((_,i)=>pts.map((_,j)=>rows[ix[i]][ix[j]]))}
// t: seconds between spots, 0 is the start. Shares spots 1..n among k people: little driving in total, and nobody much later than the rest.
// Takes out a few neighbouring stops, puts each back where it costs least, keeps what helps; repeated many times.
async function solve(t,{k=1,back=true,stop=300,ms=2500,rounds=60000}={}){const n=t.length-1;k=Math.max(1,Math.min(k,n));if(!n)return[];let seed=12345;const rnd=()=>{seed=seed*1664525+1013904223>>>0;return seed/4294967296};
 const FAIR=.5*k,drive=r=>{let s=0,p=0;for(const x of r){s+=t[p][x];p=x}return r.length&&back?s+t[p][0]:s},whole=r=>drive(r)+r.length*stop;
 const cost=R=>{let s=0,m=0,empty=0;for(const r of R){const d=drive(r);s+=d;m=Math.max(m,d+r.length*stop);if(!r.length)empty++}return s+(k>1?FAIR*m:0)+empty*36000};
 const add=(R,x,blink)=>{let bc=1/0,bi=0,bj=0;const du=R.map(whole),mx=Math.max(...du);for(let i=0;i<k;i++){const r=R[i];for(let j=0;j<=r.length;j++){if(blink&&rnd()<.02)continue;const a=j?r[j-1]:0,b=j<r.length?r[j]:back?0:-1;let d=t[a][x]+(b<0?0:t[x][b]-(r.length?t[a][b]:0));const c=d+(k>1?FAIR*(Math.max(mx,du[i]+d+stop)-mx):0)-(r.length?0:36000);if(c<bc){bc=c;bi=i;bj=j}}}R[bi].splice(bj,0,x)};
 const nearby=t.map((_,i)=>[...Array(n)].map((_,j)=>j+1).sort((a,b)=>t[i][a]+t[a][i]-t[i][b]-t[b][i]));
 let cur=Array.from({length:k},()=>[]);for(const x of nearby[0].slice().reverse())add(cur,x);let cc=cost(cur),best=cur.map(r=>[...r]),bc=cc;const t0=performance.now();let last=t0;const hot=Math.max(30,cc/n*.15);
 for(let it=0;it<rounds;it++){if(it%64===0){const now=performance.now();if(now-t0>ms)break;if(now-last>40){await rest();last=performance.now()}}const heat=hot*Math.pow(.01,Math.max(it/rounds,(performance.now()-t0)/ms));
  const R=cur.map(r=>[...r]),q=1+Math.floor(rnd()*Math.min(12,n)),s=1+Math.floor(rnd()*n),out=nearby[s].slice(0,Math.max(q*2,3)).filter(()=>rnd()<.6).slice(0,q);if(!out.includes(s))out.push(s);const gone=new Set(out);
  for(let i=0;i<k;i++)R[i]=R[i].filter(x=>!gone.has(x));if(rnd()<.5)out.sort((a,b)=>t[0][b]-t[0][a]);else for(let i=out.length-1;i;i--){const j=Math.floor(rnd()*(i+1));[out[i],out[j]]=[out[j],out[i]]}for(const x of out)add(R,x,true);
  if(k===1||rnd()<.2){const r=R[Math.floor(rnd()*k)];if(r.length>2){const i=Math.floor(rnd()*r.length),j=i+1+Math.floor(rnd()*(r.length-i));const z=r.slice(i,j).reverse(),was=drive(r),o=[...r];r.splice(i,z.length,...z);if(drive(r)>was)r.splice(0,r.length,...o)}}
  const c=cost(R);if(c<cc-heat*Math.log(rnd()||1e-9)){cur=R;cc=c;if(c<bc-1e-6){best=R.map(r=>[...r]);bc=c}}}
 return best}
window.DRoute={ready,leg,table,solve};
}

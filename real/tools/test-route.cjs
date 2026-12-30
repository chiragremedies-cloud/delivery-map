// node real/tools/test-route.cjs   Checks the route engine alone: road distances, one-way roads, and how close its routes are to the true best.
const fs=require('fs'),path=require('path'),vm=require('vm'),site=path.resolve(__dirname,'../site');
global.window=global;global.document={baseURI:'http://x/'};global.fetch=async u=>({ok:true,json:async()=>JSON.parse(fs.readFileSync(path.join(site,new URL(u).pathname),'utf8'))});
const ff=fs.readFileSync(path.join(site,'lib/fflate.js'),'utf8');const m={exports:{}};new Function('module','exports','require',ff)(m,m.exports,require);global.fflate=m.exports.gunzipSync?m.exports:global.fflate;
vm.runInThisContext(fs.readFileSync(path.join(site,'route.js'),'utf8'));
let bad=0;const ok=(n,c)=>{console.log((c?'ok   ':'FAIL ')+n);if(!c)bad++};
const crow=(a,b)=>Math.hypot((a.lng-b.lng)*102.7,(a.lat-b.lat)*111.2);
(async()=>{let t=Date.now();await DRoute.ready();console.log('roads opened in',Date.now()-t,'ms');
 const P={raj:{lat:22.7184,lng:75.8547},vij:{lat:22.7533,lng:75.8937},mhow:{lat:22.5530,lng:75.7600},rau:{lat:22.6370,lng:75.8100},bang:{lat:22.7180,lng:75.9170}};
 for(const[a,b]of[['raj','vij'],['raj','mhow'],['raj','rau'],['bang','raj']]){const l=await DRoute.leg(P[a],P[b]),c=crow(P[a],P[b]);let g=0;for(let i=1;i<l.line.length;i++)g+=crow({lng:l.line[i-1][0],lat:l.line[i-1][1]},{lng:l.line[i][0],lat:l.line[i][1]});
  ok(`${a} to ${b}: ${(l.m/1000).toFixed(1)} km by road, ${c.toFixed(1)} straight, ${Math.round(l.s/60)} min, drawn line ${g.toFixed(1)}`,l.m/1000>=c*.99&&l.m/1000<c*1.7&&Math.abs(g-l.m/1000)<.05*g+.05)}
 let s=7;const r=()=>(s=s*16807%2147483647)/2147483647,pt=()=>({lat:22.66+r()*.12,lng:75.81+r()*.12});
 let worst=0;for(let q=0;q<5;q++)for(const back of[true,false]){const p=Array.from({length:11},pt),T=await DRoute.table(p),n=10,F=1<<n,d=Array.from({length:F},()=>new Float64Array(n).fill(1/0));for(let i=0;i<n;i++)d[1<<i][i]=T[0][i+1];for(let S=1;S<F;S++)for(let i=0;i<n;i++)if(d[S][i]<1/0)for(let j=0;j<n;j++)if(!(S>>j&1))d[S|1<<j][j]=Math.min(d[S|1<<j][j],d[S][i]+T[i+1][j+1]);
  const best=Math.min(...d[F-1].map((v,i)=>v+(back?T[i+1][0]:0))),[o]=await DRoute.solve(T,{back,ms:400});let c=0,l=0;for(const x of o){c+=T[l][x];l=x}if(back)c+=T[l][0];worst=Math.max(worst,c/best-1);if(new Set(o).size!==n)worst=9}
 ok(`10 stops, 10 tries: at most ${(worst*100).toFixed(2)}% longer than the true best`,worst<.005);
 const p=Array.from({length:61},pt);t=Date.now();const T=await DRoute.table(p);console.log('table for 61 spots',Date.now()-t,'ms');let asym=0;for(let i=0;i<61;i++)for(let j=0;j<i;j++)if(Math.abs(T[i][j]-T[j][i])>20)asym++;ok('one-way roads change some trips: '+asym,asym>50);ok('every spot reachable',T.flat().every(Number.isFinite));
 const dr=o=>{let c=0,l=0;for(const x of o){c+=T[l][x];l=x}return c+T[l][0]};const nn=[];{let l=0;const left=new Set(T.keys());left.delete(0);while(left.size){let b=-1;for(const x of left)if(b<0||T[l][x]<T[l][b])b=x;nn.push(b);left.delete(b);l=b}}
 const [one]=await DRoute.solve(T,{});console.log('60 stops: always-nearest',Math.round(dr(nn)/60),'min driving, planned',Math.round(dr(one)/60));ok('better than always going to the nearest',dr(one)<dr(nn));
 for(const k of[2,3,5]){const R=await DRoute.solve(T,{k}),w=R.map(o=>Math.round((dr(o)+o.length*300)/60));ok(`${k} people: ${w.join(', ')} min each, driving ${Math.round(R.reduce((a,o)=>a+dr(o),0)/60)}`,new Set(R.flat()).size===60&&Math.max(...w)<1.35*Math.min(...w))}
 const e=await DRoute.solve(await DRoute.table([p[0],p[1]]),{k:3});ok('1 stop, 3 people',e.flat().length===1);const same=await DRoute.solve(await DRoute.table([p[0],p[1],p[1],p[1],p[2]]),{k:2,ms:200});ok('shops at one spot',same.flat().length===4);
 process.exit(bad?1:0)})();

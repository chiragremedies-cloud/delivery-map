// Trims the free Indore map (OpenFreeMap / OpenStreetMap) to what the page draws, packs it, and lists its roads and places.
// node trim.mjs <folder with node_modules> <indore.pmtiles> <style.json> <output folder>
import fs from 'fs';import zlib from 'zlib';import {createRequire} from 'module';import path from 'path';
const [,,mods,src,styleFile,out]=process.argv,req=createRequire(path.resolve(mods,'x.js'));
const {PMTiles}=req('pmtiles'),VT=req('@mapbox/vector-tile'),PbfM=req('pbf'),Pbf=PbfM.default||PbfM.PbfReader||PbfM,vtpbf=req('vt-pbf');
const fd=fs.openSync(src,'r');
const p=new PMTiles({getKey:()=>src,getBytes:async(o,l)=>{const b=Buffer.alloc(l);const n=fs.readSync(fd,b,0,l,o);return{data:b.buffer.slice(b.byteOffset,b.byteOffset+n)}}});
const LAYERS=new Set(['water','waterway','landcover','landuse','park','transportation','transportation_name','place','building','poi','aeroway','aerodrome_label','water_name','boundary']);
const PROPS=['class','subclass','brunnel','oneway','ramp','layer','rank','admin_level','maritime','disputed','network','ref','ref_length','capital','intermittent','render_height','hide_3d','agg_stop','service','indoor','surface'];
const B=[75.56,22.50,76.06,22.90],lon2x=(l,z)=>Math.floor((l+180)/360*2**z),lat2y=(a,z)=>{const r=a*Math.PI/180;return Math.floor((1-Math.asinh(Math.tan(r))/Math.PI)/2*2**z)};
const packs={},places=new Map();let n=0,raw=0,odd=new Set();
const add=(name,kind,[lng,lat])=>{const k=name.toLowerCase()+'|'+kind;const l=places.get(k)||[];if(!l.some(q=>Math.hypot((q.lng-lng)*103,(q.lat-lat)*111)<1.5))l.push({name,kind,lng,lat});places.set(k,l)};
const mid=g=>{const f=g.type.startsWith('Multi')?g.coordinates[0]:g.coordinates;const c=g.type.endsWith('Point')?(Array.isArray(f[0])?f[0]:f):g.type.endsWith('Polygon')?f[0][0]:f[f.length>>1];return c};
for(let z=0;z<=14;z++)for(let x=lon2x(B[0],z);x<=lon2x(B[2],z);x++)for(let y=lat2y(B[3],z);y<=lat2y(B[1],z);y++){
 const t=await p.getZxy(z,x,y);if(!t)continue;let b=Buffer.from(t.data);if(b[0]===31&&b[1]===139)b=zlib.gunzipSync(b);
 const v=new VT.VectorTile(new Pbf(b)),L={};
 for(const [k,l] of Object.entries(v.layers)){if(!LAYERS.has(k))continue;const fs_=[];
  for(let i=0;i<l.length;i++){const f=l.feature(i),q=f.properties,o={};for(const a of PROPS)if(q[a]!=null)o[a]=q[a];
   const nm=q['name:en']||q['name:latin']||q.name;if(nm&&['transportation_name','place','poi','water_name','aerodrome_label','waterway'].includes(k)){o.name=String(nm);if(/[^\x00-\u024f\u2000-\u20ff]/.test(o.name))odd.add(o.name)}
   if(z===14&&o.name&&['transportation_name','place','poi'].includes(k))add(o.name,k==='place'?'Area':k==='poi'?String(q.subclass||q.class||'Place').replace(/_/g,' '):'Road',mid(f.toGeoJSON(x,y,z).geometry));
   fs_.push({id:f.id,type:f.type,properties:o,loadGeometry:()=>f.loadGeometry()})}
  L[k]={name:k,version:l.version,extent:l.extent,length:fs_.length,feature:i=>fs_[i]}}
 const e=zlib.gzipSync(Buffer.from(vtpbf.fromVectorTileJs({layers:L})),{level:9});raw+=e.length;n++;
 const key=z<12?'base':'p'+(x>>(z-12))+'-'+(y>>(z-12));(packs[key]||={})[`${z}/${x}/${y}`]=e.toString('base64')}
for(const f of fs.readdirSync(out))if(/^(base|p\d+-\d+)\.json$/.test(f))fs.unlinkSync(path.join(out,f));
for(const [k,v] of Object.entries(packs))fs.writeFileSync(path.join(out,k+'.json'),JSON.stringify(v));
const list=[...places.values()].flat().map(q=>[q.name,q.kind,+q.lng.toFixed(5),+q.lat.toFixed(5)]).sort((a,b)=>a[0].localeCompare(b[0]));
fs.writeFileSync(path.join(out,'places.json'),JSON.stringify(list));
const s=JSON.parse(fs.readFileSync(styleFile,'utf8'));
delete s.sources.ne2_shaded;s.sources.openmaptiles={type:'vector',tiles:['indore://{z}/{x}/{y}'],minzoom:0,maxzoom:14,bounds:B,attribution:'<a href="https://openfreemap.org">OpenFreeMap</a> <a href="https://www.openmaptiles.org/">© OpenMapTiles</a> Data from <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'};
s.layers=s.layers.filter(l=>l.type!=='raster'&&l.type!=='fill-extrusion'&&!/shield|disputed|country/.test(l.id));
for(const l of s.layers){if(l.type!=='symbol')continue;if(l.layout['text-field'])l.layout['text-field']=['get','name'];if(l.layout['text-font'])l.layout['text-font']=['Noto Sans Regular']}
s.glyphs='indore-font://{fontstack}/{range}';delete s.sprite;
fs.writeFileSync(path.join(out,'style.json'),JSON.stringify(s));
console.log('tiles',n,'MB',(raw/1e6).toFixed(2),'packs',Object.entries(packs).map(([k,v])=>k+':'+(JSON.stringify(v).length/1e6).toFixed(2)).join(' '));
console.log('places',list.length,'non-latin names',odd.size,[...odd].slice(0,8));
console.log(['khatiwala tank','rajwada','palasia','chhawni','dawa bazar','annapurna','navlakha','rau','mhow'].map(w=>w+': '+list.filter(q=>q[0].toLowerCase().includes(w)).slice(0,3).map(q=>q[0]+'/'+q[1]).join(', ')).join('\n'));

// node real/tools/build-github.mjs   Makes docs/ (the GitHub page) from real/site and private/live-list.txt.
// Keeps the same key in private/, so the staff link stays the same. "--new-key" makes a new one for later lists; old links can still open older copies kept in the GitHub history.
import fs from "node:fs";import path from "node:path";import zlib from "node:zlib";import crypto from "node:crypto";import {fileURLToPath} from "node:url";
const top=path.resolve(path.dirname(fileURLToPath(import.meta.url)),"../.."),at=(...p)=>path.join(top,...p),docs=at("docs");
const URL_="https://chiragremedies-cloud.github.io/delivery-map/";
const kf=at("private","key.txt");
if(!fs.existsSync(kf)||process.argv.includes("--new-key"))fs.writeFileSync(kf,crypto.randomBytes(32).toString("base64url"));
const key=Buffer.from(fs.readFileSync(kf,"utf8").trim(),"base64url");if(key.length!==32)throw Error("bad key file");

const rows=fs.readFileSync(at("private","live-list.txt"),"utf8").split("\n").filter(l=>l.startsWith("{")).map(l=>JSON.parse(l));
let n=0;const KEEP=["name","phone","contact","address","buys","days","note","lat","lng","area","hrs","rating","revs","site","gid","kind","gaddr","maybe","src"];
const list=rows.map(r=>{const{no,name,rep,at,shops}=r.data,o={};
 for(const[id,s]of Object.entries(shops)){if(s.gone||!s.name)continue;o[id]=Object.fromEntries(KEEP.filter(k=>s[k]!==undefined&&s[k]!=="").map(k=>[k,s[k]]));n++}
 return{id:r.id,data:{no,name,rep,at,shops:o}}});
if(list.length!==20||n<900)throw Error(`list looks incomplete: ${list.length} areas, ${n} shops`);

fs.cpSync(at("real","site"),docs,{recursive:true});
fs.copyFileSync(at("real","tools","github.js"),path.join(docs,"github.js"));
let h=fs.readFileSync(at("real","site","index.html"),"utf8");
const swap=(a,b)=>{if(h.split(a).length!==2)throw Error("index.html changed: "+a);h=h.replace(a,b)};
h=h.replace(/<meta name="claude:search"[^>]*>/,'<meta name="robots" content="noindex">\n<meta name="referrer" content="no-referrer">');
swap("<title>Delivery map</title>","<title>Chirag Remedies delivery map</title>");
swap('<script src="app.js"></script>','<script src="github.js"></script>\n<script src="app.js"></script>');
fs.writeFileSync(path.join(docs,"index.html"),h);fs.writeFileSync(path.join(docs,".nojekyll"),"");
const iv=crypto.randomBytes(12),c=crypto.createCipheriv("aes-256-gcm",key,iv),z=zlib.gzipSync(JSON.stringify(list));
fs.writeFileSync(path.join(docs,"shops.bin"),Buffer.concat([iv,c.update(z),c.final(),c.getAuthTag()]));
fs.writeFileSync(at("private","Staff link.txt"),`Chirag Remedies delivery map: staff link\r\n\r\n${URL_}#${key.toString("base64url")}\r\n\r\nAnyone with this full link can see every shop's phone number and address.\r\nSend it only to staff.\r\n`);
console.log(`${n} shops in ${list.length} areas, locked file ${fs.statSync(path.join(docs,"shops.bin")).size} bytes`);

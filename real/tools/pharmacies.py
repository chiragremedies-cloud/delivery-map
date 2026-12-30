# python -I real/tools/pharmacies.py <indorepharmacies.csv>   Plans how the pharmacies file joins the live list (private/live-list.txt). Writes private/import/*.json, saves nothing online.
# Same phone and a similar name: the shop you already have gets its pin and details. Only a similar name: added on its own with "maybe" = the shop it could be, for a person to decide.
import csv,collections,json,re,math,difflib,sys,os
sys.stdout.reconfigure(encoding='utf-8');top=os.path.abspath(os.path.join(os.path.dirname(__file__),'../..'));at=lambda *p:os.path.join(top,*p)
rows=list(csv.DictReader(open(sys.argv[1],encoding='utf-8-sig')));areas={}
for l in open(at('private','live-list.txt'),encoding='utf-8'):
    if l.startswith('{'):d=json.loads(l);areas[d['id']]=d['data']
S={i:dict(s,id=i,home=a) for a,d in areas.items() for i,s in d['shops'].items() if s.get('name') and not s.get('gone')}
have={s.get('gid') for s in S.values() if s.get('gid')}|{s.get('gid') for d in areas.values() for s in d['shops'].values() if s.get('gid')}
ph=lambda t:{x[-10:] for x in re.findall(r'\d{10,}',re.sub(r'[\s\-+()]','',t or ''))}
JUNK=re.compile('|'.join(sorted('medicalstores medicalstore medicals medical wedical medicose medicos medico pharmacy pharma chemists chemist and druggists druggist general stores store shop shree shri shre surgicals surgical medicines medicine'.split(),key=len,reverse=True)))
flat=lambda t:re.sub(r'[^a-z0-9]+','',t.lower())
def core(t):t=re.split(r' - |\||,|\(',t)[0];c=JUNK.sub('',flat(t));return c if len(c)>2 else flat(t)
sim=lambda a,b:difflib.SequenceMatcher(None,a,b).ratio()
km=lambda a,b:math.hypot((a[1]-b[1])*102.7,(a[0]-b[0])*111.2)
def mins(t,ap):
    m=re.match(r'(\d+)(?::(\d+))?\s*([AP]M)?',t);h=int(m[1])%12+(12 if (m[3] or ap)=='PM' else 0);return h*60+int(m[2] or 0)
def hours(t):
    if not t:return ''
    d=json.loads(t);o=[]
    for k in 'Monday Tuesday Wednesday Thursday Friday Saturday Sunday'.split():
        l=[]
        for x in d.get(k) or []:
            x=re.sub(r'[\u202f\u00a0]',' ',x).strip()
            if 'open 24' in x.lower():l.append('0-1440');continue
            if 'closed' in x.lower():continue
            a,b=re.split(r'\s*[–-]\s*',x);ap=b[-2:];s,e=mins(a,ap),mins(b,ap);e=e if e>s else e+1440;l.append(f'{s}-{e}')
        o.append('+'.join(l))
    return o[0] if len(set(o))==1 and o[0] else ','.join(o) if any(o) else ''
NO=re.compile('college|university|faculty|education|academ|coaching|book store|building|laboratory|exporter|manufactur|health spa|consultant|doctor|dermatolog|imaging|pet supply|business related|physician',re.I)
SHOP=re.compile('medic|pharm|chemist|drug|dawa|aushadh|store|surg|health|homo?eo|ayur',re.I);TEACH=re.compile(r'college|institute|university|academy|coaching|classes|association|council|department|school|tutorial|scientific|\bpet\b',re.I);SURE=re.compile(r'medical|pharmacy|chemist|medico',re.I)
byp=collections.defaultdict(list)
for s in S.values():
    for p in ph(s.get('phone')):byp[p].append(s)
C=[(core(s['name']),s) for s in S.values()];up,new,skip,ask=[],[],[],0;took=set();seen={};odd=[]
for r in rows:
    if r['place_id'] in have:continue
    n=re.sub(r'\s+',' ',re.split(r'\s*\|',r['title'])[0]).strip();n=(re.sub(r'^[^\w(]+','',n) or n)[:80].strip();c=(float(r['latitude']),float(r['longitude']))
    if (NO.search(r['category']) and not SURE.search(n)) or TEACH.search(n) or not SHOP.search(n+' '+r['category']):skip.append((n,r['category']));continue
    p=re.sub(r'\D','',r['phone']);phone=p[1:] if len(p)==11 and p[0]=='0' and p[1] in '6789' and p[:4]!='0794' else r['phone'].strip()
    a=re.sub(r'\s+',' ',r['address']).strip();a=a[len(r['title']):].lstrip(', ') if a.startswith(r['title']) else a;a=re.sub(r',\s*Madhya Pradesh','',a)[:200]
    x={'lat':round(c[0],6),'lng':round(c[1],6),'gid':r['place_id'],'kind':r['category'],'hrs':hours(r['open_hours']),'rating':float(r['review_rating'] or 0),'revs':int(r['review_count'] or 0),'site':r['website'] if r['website'].startswith('https://') else ''};x={k:v for k,v in x.items() if v!='' and v!=0}
    k=core(r['title']);m=[s for q in ph(phone) for s in byp.get(q,[])];m.sort(key=lambda s:-sim(k,core(s['name'])));near=lambda s:km(c,areas[s.get('area') or s['home']]['at'][::-1])
    if m and m[0]['id'] not in took and (sim(k,core(m[0]['name']))>=.6 or core(m[0]['name']) in flat(r['title'])):
        s=m[0];took.add(s['id'])
        if s.get('lat'):x.pop('lat');x.pop('lng')
        up.append((s['home'],s['id'],dict(x,gaddr=a),n,s['name'],round(near(s),1)));continue
    dup=seen.get((flat(n),phone)) if phone else None
    if dup and km(c,dup)<.15:skip.append((n,'twice in the file'));continue
    seen[(flat(n),phone)]=c
    maybe=m[0]['id'] if m else None
    if m:odd.append((n,m[0]['name'],round(near(m[0]),1)))
    else:
        b=max(((sim(k,q),-near(s),s['id']) for q,s in C if near(s)<4 and s['id'] not in took),default=(0,0,0))
        if b[0]>=.88 and len(k)>2:maybe=b[2]
    home=min(areas,key=lambda i:km(c,areas[i]['at'][::-1]))
    new.append((home,'g'+r['place_id'],dict({'name':n,'phone':phone,'address':a,'buys':'no','days':[],'src':'file'},**x,**({'maybe':maybe} if maybe else {}))));ask+=bool(maybe)
new=[(h,i,({k:v for k,v in s.items() if k!='maybe'} if s.get('maybe') in took else s)) for h,i,s in new]
patch=collections.defaultdict(lambda:{'shops':{}})
for h,i,x,*_ in up:patch[h]['shops'][i]=x
for h,i,s in new:patch[h]['shops'][i]=s
os.makedirs(at('private','import'),exist_ok=True)
for h,d in patch.items():
    s=json.dumps(d,ensure_ascii=False);full=json.dumps({**areas[h],'shops':{**areas[h]['shops'],**{i:{**areas[h]['shops'].get(i,{}),**v} for i,v in d['shops'].items()}}},ensure_ascii=False)
    assert len(full.encode())<250000,(h,len(full.encode()));open(at('private','import',h+'.json'),'w',encoding='utf-8').write(s)
print('rows',len(rows),'| pin and details for shops you have',len(up),'| new shops',len(new),'of them maybe doubles',sum('maybe' in s for _,_,s in new),'| left out',len(skip))
print('biggest change file',max(os.path.getsize(at('private','import',h+'.json')) for h in patch),'| hours',sum('hrs' in s for *_,s in new)+sum('hrs' in u[2] for u in up))
if '-v' in sys.argv:
    print('LEFT OUT',*skip,sep='\n ');print('SAME PHONE, OTHER NAME',*odd,sep='\n ');print('JOINED FAR',*[u[3:] for u in up if u[5]>4],sep='\n ');print('JOINED LEAST ALIKE',*sorted(((round(sim(core(u[3]),core(u[4])),2),u[3],u[4]) for u in up))[:12],sep='\n ');print(collections.Counter(s['kind'] for *_,s in new if 'kind' in s).most_common(30));print(*[s['hrs'] for *_,s in new if ',' in s.get('hrs','')][:4],sep='\n');print(*[len(n[2]['name']) for n in new if len(n[2]['name'])>60]);print(json.dumps(new[5],ensure_ascii=False))

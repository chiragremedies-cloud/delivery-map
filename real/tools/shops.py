# Turns the 60-day area plan into one file per area for the staff map. python shops.py <folder with openpyxl> <plan.xlsx> <output folder>
import sys,json,re,collections;sys.path.insert(0,sys.argv[1]);sys.stdout.reconfigure(encoding='utf-8')
from pathlib import Path
import openpyxl
AT={1:(22.765,75.918),2:(22.770,75.895),3:(22.748,75.893),4:(22.757,75.868),5:(22.736,75.885),6:(22.737,75.868),7:(22.720,75.890),8:(22.714,75.874),9:(22.700,75.868),10:(22.688,75.856),11:(22.697,75.843),12:(22.707,75.830),13:(22.718,75.850),14:(22.722,75.825),15:(22.670,75.828),16:(22.553,75.760),17:(22.637,75.810),18:(22.695,75.885),19:(22.718,75.917),20:(22.735,75.847)} # where the map opens for an area, never a shop's pin
BUY={1:'yes',2:'yes',3:'yes',5:'yes',7:'yes',6:'maybe',8:'no',9:'no',10:'no',11:'no',12:'no'}
c=lambda v:re.sub(r'\s+',' ',str(v if v is not None else '')).strip()
def phone(v):
    if isinstance(v,float) and v.is_integer(): v=int(v)
    return c(v)
w=openpyxl.load_workbook(sys.argv[2],read_only=True,data_only=True);areas={};seen={};rows=0
for n in w.sheetnames:
    if not n.endswith(' plan'):continue
    rep=c(next(w[n].iter_rows(max_row=1,values_only=True))[0]).split(':')[0]
    for r in w[n].iter_rows(min_row=5,values_only=True):
        if not r[5] or not str(r[2] or '').strip().isdigit():continue
        rows+=1;no,name=re.match(r'(\d+)\.\s*(.+)',c(r[3])).groups();no=int(no)
        a=areas.setdefault(no,dict(no=no,name=name,rep=rep,at=[AT[no][1],AT[no][0]],shops={}));assert a['rep']==rep,(no,rep)
        k=(c(r[5]).upper(),no)
        s=dict(name=c(r[5]),phone=phone(r[7]),contact=c(r[8]),address=c(r[9]) or c(r[6]),buys=BUY[int(re.match(r'\d+',str(r[10])).group())],days=[])
        if k in seen:
            o=seen[k]
            for f in('phone','contact','address'):
                if not o[f]:o[f]=s[f]
            if ['no','maybe','yes'].index(s['buys'])>['no','maybe','yes'].index(o['buys']):o['buys']=s['buys']
            continue
        seen[k]=s;a['shops'][f's{no:02d}{len(a["shops"])+1:03d}']=s
out=Path(sys.argv[3]);
for no,a in sorted(areas.items()):(out/f'{no:02d}.json').write_text(json.dumps(a,ensure_ascii=False),encoding='utf-8')
al=list(seen.values());print('rows',rows,'areas',len(areas),'shops',len(al),collections.Counter(s['buys'] for s in al),'no phone',sum(not s['phone'] for s in al),'no address',sum(not s['address'] for s in al))
print('biggest file KB',max((out/f'{n:02d}.json').stat().st_size for n in areas)//1024,'odd phones',[s['phone'] for s in al if s['phone'] and not re.fullmatch(r'\d{10}',s['phone'])][:12],'longest name',max(len(s['name']) for s in al))

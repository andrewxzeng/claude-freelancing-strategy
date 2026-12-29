# Real 3D shape of every tall Manhattan building in one delivery area.
import zipfile,io,re,json,sys,time
from rz import R
from proj import fwd
CX,CY=fwd(-73.9858,40.7578);da=sys.argv[1];t0=time.time();F=.3048006096
z=zipfile.ZipFile(io.BufferedReader(R('https://s-media.nyc.gov/agencies/oti/DA_WISE_GML.zip'),1<<23));f=z.open(f'DA_WISE_GMLs/DA{da}_3D_Buildings_Merged.gml')
pos=re.compile(rb'<gml:posList[^>]*>([^<]*)<');B=re.compile(rb'name="BIN"[^>]*>\s*<gen:value>(\d+)<');surf=re.compile(rb'<bldg:(Wall|Roof)Surface(.*?)</bldg:\1Surface>',re.S)
buf=b'';out=[];n=m=0
while True:
    d=f.read(1<<24)
    if not d:break
    parts=(buf+d).split(b'</bldg:Building>');buf=parts.pop()
    for p in parts:
        n+=1;b=B.search(p)
        if not b or b.group(1)[:1]!=b'1':
            if n==400 and m==0:pass
            continue
        m+=1;S=[];hi=-9;lo=1e9
        for k,s in surf.findall(p):
            for r in pos.findall(s):
                v=[float(t) for t in r.split()];q=[(round((v[i]-CX)*F,2),round((v[i+1]-CY)*F,2),round(v[i+2]*F,2)) for i in range(0,len(v),3)];hi=max(hi,max(c[2] for c in q));lo=min(lo,min(c[2] for c in q));S.append((k.decode()[0],q))
        if hi-lo>48:out.append((b.group(1).decode(),lo,hi,S))
    if n>1500 and m==0:break
json.dump(out,open(f'man/g{da}.json','w'));print(da,n,m,len(out),round(time.time()-t0))

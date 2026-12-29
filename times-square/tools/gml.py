import zipfile,io,re,json,math,collections
from rz import R
from proj import fwd
CX,CY=fwd(-73.9858,40.7578)
z=zipfile.ZipFile(io.BufferedReader(R('https://s-media.nyc.gov/agencies/oti/DA_WISE_GML.zip'),1<<22))
f=z.open('DA_WISE_GMLs/DA12_3D_Buildings_Merged.gml')
buf=b'';out=[];first=True;nb=0
posre=re.compile(rb'<gml:posList[^>]*>([^<]*)<');attr=re.compile(rb'name="(BIN|DOITT_ID|SOURCE_ID)"[^>]*>\s*<gen:value>([^<]*)<')
surf=re.compile(rb'<bldg:(Wall|Roof|Ground)Surface(.*?)</bldg:\1Surface>',re.S)
while True:
    d=f.read(1<<24)
    if not d:break
    buf+=d
    parts=buf.split(b'</bldg:Building>');buf=parts.pop()
    for p in parts:
        nb+=1
        i=p.find(b'<bldg:Building');p=p[i:]
        if first:open('sample.txt','wb').write(p[:3500]);first=False
        q=posre.search(p)
        if not q:continue
        v=q.group(1).split();x,y=float(v[0])-CX,float(v[1])-CY
        if abs(x)>3200 or abs(y)>3200:continue
        S=[]
        for k,b in surf.findall(p):
            for r in posre.findall(b):
                v=[float(t) for t in r.split()];S.append((k.decode()[0],[round(c,1) for i in range(0,len(v),3) for c in((v[i]-CX)*.3048006,(v[i+1]-CY)*.3048006,v[i+2]*.3048006)]))
        out.append(dict(a={k.decode():w.decode() for k,w in attr.findall(p)},s=S))
print(nb,len(out),sum(len(b['s']) for b in out));json.dump(out,open('gml.json','w'))
print(collections.Counter(k for b in out for k,_ in b['s']),out[0]['a'])

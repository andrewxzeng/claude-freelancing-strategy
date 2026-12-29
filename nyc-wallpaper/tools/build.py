import json,math,collections,struct,base64,sys
sys.setrecursionlimit(100000)
O=(-73.985,40.75);KX,KY=84300,111000
grid=collections.defaultdict(list)
for i in range(4):
    for r in json.load(open(f'e{i}.json')):
        if r['sub_code'] not in('300000','300020'):continue
        lo,la=r['the_geom']['coordinates'][:2];x,y=(lo-O[0])*KX,(la-O[1])*KY
        grid[int(x//60),int(y//60)].append((x,y,float(r['elevation'])*.3048))
def elev(lo,la):
    x,y=(lo-O[0])*KX,(la-O[1])*KY;gx,gy=int(x//60),int(y//60)
    for R in(1,2,4,8):
        c=[((x-a)**2+(y-b)**2,z) for i in range(-R,R+1) for j in range(-R,R+1) for a,b,z in grid.get((gx+i,gy+j),())]
        if len(c)>=3:break
    c=sorted(c)[:6];return sum(z/(d+20) for d,z in c)/sum(1/(d+20) for d,z in c)
raw=[]
for r in json.load(open('m.json')):
    if r.get('trafdir') not in('FT','TF','TW'):continue
    if r.get('from_level_code','13')!='13' or r.get('to_level_code','13')!='13':continue
    ls=r['the_geom']['coordinates']
    p=[tuple(round((c[k]-O[k])*1e6) for k in(0,1)) for c in ls[0]]
    for more in ls[1:]:p+=[tuple(round((c[k]-O[k])*1e6) for k in(0,1)) for c in more]
    q=[p[0]]
    for a in p[1:]:
        if a!=q[-1]:q.append(a)
    if len(q)<2:continue
    if r['trafdir']=='TF':q.reverse()
    raw.append((q,2 if r['trafdir']=='TW' else 1,r.get('stname_label') or '',float(r.get('streetwidth') or 30)))
# Directed arcs. Drop any that lead only to a U-turn, and keep what can be driven forever.
arcs={(i,0):(q[0],q[-1]) for i,(q,d,_,_) in enumerate(raw)}
arcs.update({(i,1):(q[-1],q[0]) for i,(q,d,_,_) in enumerate(raw) if d==2})
def reach(g,s):
    seen={s};st=[s]
    while st:
        for v in g[st.pop()]:
            if v not in seen:seen.add(v);st.append(v)
    return seen
while True:
    n0=len(arcs);out=collections.defaultdict(list);inn=collections.defaultdict(list);ids=collections.defaultdict(set)
    for (i,r),(u,v) in arcs.items():out[u].append(v);inn[v].append(u);ids[u].add(i)
    seed=min(out,key=lambda p:(p[0]-3000)**2+(p[1]-3000)**2);keep=reach(out,seed)&reach(inn,seed)
    arcs={k:(u,v) for k,(u,v) in arcs.items() if u in keep and v in keep and ids[v]-{k[0]}}
    if len(arcs)==n0:break
names={};nodes={};N=[];E=[]
def node(a):
    if a not in nodes:
        nodes[a]=len(nodes);N.extend([a[0],a[1],round(elev(a[0]/1e6+O[0],a[1]/1e6+O[1])*10)])
    return nodes[a]
def title(s):return ' '.join(w if w[:1].isdigit() else w.capitalize() for w in s.split())
for i,(q,d,nm,w) in enumerate(raw):
    f,b=(i,0) in arcs,(i,1) in arcs
    if f or b:
        two=d==2
        if not f:q=q[::-1]
        d=2 if f and b else 3 if two else 1
        mid=[v for a in q[1:-1] for v in(a[0],a[1],round(elev(a[0]/1e6+O[0],a[1]/1e6+O[1])*10))]
        E.append([node(q[0]),node(q[-1]),d,names.setdefault(title(nm),len(names)),round(w)]+mid)
print('raw',len(raw),'kept',len(E),'nodes',len(nodes),'elev m',min(N[2::3])/10,max(N[2::3])/10)
# --- taxi: x right, y up, z forward
mats=[('body',(.98,.62,.02),0),('glass',(.03,.05,.07),0),('dark',(.03,.03,.035),0),('white',(1,.95,.8),1),('red',(.9,.02,.02),1),('sign',(1,.85,.45),1),('chrome',(.35,.36,.38),0)]
geo={m[0]:([],[]) for m in mats}
def quad(m,v):
    P,Nn=geo[m];a,b,c=v[:3];u=[b[i]-a[i] for i in range(3)];w=[c[i]-a[i] for i in range(3)]
    n=(u[1]*w[2]-u[2]*w[1],u[2]*w[0]-u[0]*w[2],u[0]*w[1]-u[1]*w[0]);l=math.hypot(*n) or 1
    for i in range(1,len(v)-1):
        for t in(v[0],v[i],v[i+1]):P.extend(t);Nn.extend(k/l for k in n)
def slab(m,secs,cap=True): # secs: list of (z,y0,y1,halfwidth0,halfwidth1), rear to front
    r=[[(-a,y0,z),(a,y0,z),(b,y1,z),(-b,y1,z)] for z,y0,y1,a,b in secs]
    for A,B in zip(r,r[1:]):
        for i in range(4):
            j=(i+1)%4;quad(m,[A[i],B[i],B[j],A[j]][::-1])
    if cap:quad(m,r[0][::-1]);quad(m,r[-1])
slab('body',[(-2.42,.42,.86,.84,.80),(-2.3,.3,.98,.92,.88),(-1.3,.26,1.02,.94,.88),(.9,.26,1.0,.94,.88),(2.1,.3,.86,.92,.84),(2.42,.42,.72,.82,.76)])
slab('glass',[(-1.95,.98,1.0,.84,.83),(-1.2,.98,1.42,.86,.66),(.15,.98,1.44,.86,.66),(1.05,.96,1.0,.84,.83)])
slab('body',[(-1.25,1.41,1.46,.67,.64),(-.6,1.43,1.52,.67,.62),(.0,1.43,1.51,.67,.62),(.22,1.41,1.46,.67,.64)])
slab('body',[(-.42,.98,1.44,.875,.68),(-.3,.98,1.44,.875,.68)])
slab('sign',[(-.52,1.52,1.72,.36,.3),(-.3,1.52,1.72,.36,.3)])
slab('dark',[(-2.46,.34,.5,.86,.86),(-2.38,.34,.5,.9,.9)]);slab('dark',[(2.36,.34,.5,.86,.86),(2.46,.34,.5,.8,.8)])
def box(m,x,y,z,a,b,c):
    v=lambda i,j,k:(x+a*i,y+b*j,z+c*k)
    for f in([(-1,-1,1),(1,-1,1),(1,1,1),(-1,1,1)],[(1,-1,-1),(-1,-1,-1),(-1,1,-1),(1,1,-1)],[(1,-1,1),(1,-1,-1),(1,1,-1),(1,1,1)],[(-1,-1,-1),(-1,-1,1),(-1,1,1),(-1,1,-1)],[(-1,1,1),(1,1,1),(1,1,-1),(-1,1,-1)]):quad(m,[v(*t) for t in f])
for s in(-1,1):
    box('white',s*.6,.64,2.4,.17,.07,.05);box('red',s*.62,.74,-2.39,.18,.07,.05);box('body',s*.98,1.02,.7,.1,.07,.05)
    for z in(-1.45,1.45):
        for m,R,x0,x1 in(('dark',.34,.70,.96),('chrome',.2,.9,.975)):
            c=[(math.cos(t*math.pi/10)*R,math.sin(t*math.pi/10)*R) for t in range(20)]
            cap=[(s*x1,.34+b,z+a) for a,b in c];quad(m,cap[::-1] if s>0 else cap)
            for i in range(20):
                (a,b),(d,e)=c[i],c[(i+1)%20];f=[(s*x0,.34+b,z+a),(s*x1,.34+b,z+a),(s*x1,.34+e,z+d),(s*x0,.34+e,z+d)];quad(m,f if s<0 else f[::-1])
box('chrome',0,.62,2.43,.36,.06,.02);box('white',0,.6,-2.45,.2,.06,.02)
B=b'';bv=[];ac=[];pr=[];ms=[]
for i,(n,c,em) in enumerate(mats):
    P,Nn=geo[n];k=len(P)//3
    for q,D in enumerate((P,Nn)):
        b=struct.pack(f'<{len(D)}f',*D);bv.append(dict(buffer=0,byteOffset=len(B),byteLength=len(b)));B+=b
        a=dict(bufferView=len(bv)-1,componentType=5126,count=k,type='VEC3')
        if q==0:a.update(min=[min(P[j::3]) for j in range(3)],max=[max(P[j::3]) for j in range(3)])
        ac.append(a)
    pr.append(dict(attributes=dict(POSITION=2*i,NORMAL=2*i+1),material=i))
    m=dict(name=n,doubleSided=True,pbrMetallicRoughness=dict(baseColorFactor=[*c,1],metallicFactor=0,roughnessFactor=.25 if n in('glass','body') else .7))
    if em:m['emissiveFactor']=list(c)
    ms.append(m)
j=json.dumps(dict(asset=dict(version='2.0'),scene=0,scenes=[dict(nodes=[0])],nodes=[dict(mesh=0)],meshes=[dict(primitives=pr)],materials=ms,buffers=[dict(byteLength=len(B))],bufferViews=bv,accessors=ac),separators=(',',':')).encode();j+=b' '*(-len(j)%4)
g=b'glTF'+struct.pack('<II',2,28+len(j)+len(B))+struct.pack('<I',len(j))+b'JSON'+j+struct.pack('<I',len(B))+b'BIN\0'+B
open('../streets.js','w').write('// Manhattan streets and ground heights from NYC Open Data (Centerline inkn-q76z, Elevation Points 9uxf-ng6q).\n// Units: millionths of a degree from ORIGIN, and tenths of a metre.\nwindow.STREETS='+json.dumps(dict(nodes=N,edges=E,names=list(names)),separators=(',',':'))+';\nwindow.TAXI_GLB="'+base64.b64encode(g).decode()+'";\n')

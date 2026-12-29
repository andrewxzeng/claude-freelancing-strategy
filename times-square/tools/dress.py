import pickle,json,math,random,base64,collections,zlib
import numpy as np
from shapely.geometry import Point,LineString,Polygon,box
from shapely.ops import unary_union,substring
from shapely.strtree import STRtree
from proj import fwd
import hashlib
CX,CY=fwd(-73.9858,40.7578);FT=.3048006
def xy(lo,la):
    x,y=fwd(lo,la);return((x-CX)*FT,(y-CY)*FT)
H=lambda s:int(hashlib.md5(str(s).encode()).hexdigest()[:8],16)/2**32

random.seed(7);D=pickle.load(open('mid.pkl','rb'));F=D['fronts'];B=D['B'];R1=lambda v:round(v,1);R2=lambda v:round(v,2)
osm=json.load(open('osm.json'))
for e in osm:e['xy']=[xy(*p) for p in e['p']];e['m']=xy(*e['c'])
T=STRtree([b[2] for b in B]);inside=lambda p:any(B[i][2].contains(p) for i in T.query(p))
FL=[LineString([(f['o'][0],f['o'][1]),(f['o'][0]+f['t'][0]*f['W'],f['o'][1]+f['t'][1]*f['W'])]) for f in F];FT_=STRtree(FL)
used=collections.defaultdict(list);shops=[];seen=set()
OKA={'restaurant','fast_food','cafe','bar','pub','bank','theatre','cinema','pharmacy','ice_cream','nightclub','food_court'}
OKT={'hotel','museum','attraction','gallery'}
def kind(t):
    if t.get('amenity') in('theatre','cinema'):return 'theatre'
    if t.get('tourism')=='hotel':return 'hotel'
    if t.get('amenity') in('restaurant','bar','pub','cafe','nightclub'):return 'food'
    return 'shop'
def okay(t):return t.get('shop') or t.get('amenity') in OKA or t.get('tourism') in OKT
cand=[e for e in osm if e['t'].get('name') and okay(e['t'])]
cand.sort(key=lambda e:(kind(e['t'])!='theatre',kind(e['t'])!='hotel',len(e['t']['name'])))
for e in cand:
    n=e['t']['name'];p=Point(e['m']);k=kind(e['t'])
    if abs(p.x)>470 or abs(p.y)>520:continue
    key=(n,round(p.x/60),round(p.y/60))
    if key in seen:continue
    best=None
    for i in FT_.query(p.buffer(42)):
        f=F[i];d=FL[i].distance(p);u=(p.x-f['o'][0])*f['t'][0]+(p.y-f['o'][1])*f['t'][1]
        need=min(f['W']*.9,(7 if k!='theatre' else 11),2.2+.42*len(n))
        if need<2.4:continue
        free=[a for a in np.arange(need/2+.2,f['W']-need/2-.1,.5) if all(abs(a-c)>(need+w)/2+.4 for c,w in used[i])]
        if not free:continue
        a=min(free,key=lambda a:abs(a-u));s=d+abs(a-u)*.8
        if best is None or s<best[0]:best=(s,i,a,need)
    if best and best[0]<45:
        s,i,a,w=best;used[i].append((a,w));seen.add(key);shops.append([n,k,int(i),R1(a),R1(w)])
print('named signs',len(shops),collections.Counter(s[1] for s in shops))
# LED screens round the square
scr=[];sqb=D['sq'].buffer(38);bow=D['w42'].buffer(24)
for i,f in enumerate(F):
    m=Point(f['o'][0]+f['t'][0]*f['W']/2+f['n'][0]*3,f['o'][1]+f['t'][1]*f['W']/2+f['n'][1]*3);on=sqb.contains(m) and -240<m.y<300;o42=bow.contains(m)
    if not(on or o42) or f['W']<5:continue
    ray=LineString([(m.x,m.y),(m.x+f['n'][0]*42,m.y+f['n'][1]*42)])
    if on and not ray.intersects(D['sq']) and not o42:continue
    if B[f['b']][0]=='One Times Square':continue
    core=on and -170<m.y<230;top=min(f['z']-1,(random.uniform(26,48) if core else random.uniform(12,24)));z=7
    if not core and random.random()<(.35 if on else .45):continue
    while z<top-3:
        r=random.random();n=max(1,round(f['W']/random.uniform(9,20)));h=min(top-z,random.choice([5,7,10,14] if core else [4,6]))
        if h<3:break
        ws=[random.uniform(.7,1.3) for _ in range(n)];tot=sum(ws);u=0
        for w in ws:
            w=w/tot*f['W']
            if w>3 and random.random()<(.93 if core else .7):scr.append([int(i),R1(u+.3),R1(z),R1(w-.6),R1(h-.6),R1(random.choice([.35,.5,.9]))])
            u+=w
        z+=h
print('screens',len(scr))
one=next(j for j,b in enumerate(B) if b[0]=='One Times Square');P=B[one][2]
print('One Times Sq',B[one][1],P.bounds,[ (R1(x),R1(y)) for x,y in P.minimum_rotated_rectangle.exterior.coords])
osig=[]
# kerbs, plazas
A=box(-620,-640,620,680)
def rings(p,t=.25):
    p=p.simplify(t)
    return [[v for c in r.coords[:-1] for v in(R1(c[0]),R1(c[1]))] for r in [p.exterior,*p.interiors]] if p.geom_type=='Polygon' and p.area>4 else None
roads=[]
RU=unary_union([p.buffer(.05) for p in D['road']]).buffer(-.05).intersection(box(-1000,-1000,1000,1000))
for p in getattr(RU,'geoms',[RU]):
    r=rings(p)
    if r:roads.append(r)
pl=[r for p in D['plaza'] if A.intersects(p) and p.centroid.distance(D['sq'])<30 for r in [rings(p)] if r]
import mapbox_earcut as ec
def tris(g):
    V=[];I=[]
    for p in getattr(g,'geoms',[g]):
        if p.geom_type!='Polygon' or p.area<.5:continue
        r=[list(q.coords)[:-1] for q in [p.exterior,*p.interiors]];r=[q for q in r if len(q)>2];f=np.array([c[:2] for q in r for c in q]);t=np.array(ec.triangulate_float64(f,np.cumsum([len(q) for q in r]).astype(np.uint32))).reshape(-1,3);o=len(V)
        V.extend(f.tolist())
        for a,b,c in t:
            e1,e2=f[b]-f[a],f[c]-f[a];I.extend([o+int(a),o+int(b),o+int(c)] if e1[0]*e2[1]-e1[1]*e2[0]>0 else [o+int(a),o+int(c),o+int(b)])
    return [[round(v,2) for c in V for v in c],I]
RS=RU.simplify(.12);BX=box(-800,-800,800,800);RS=RS.intersection(BX);WS=BX.difference(RS)
kerb=[]
for l in getattr(RS.boundary,'geoms',[RS.boundary]):
    c=list(l.coords)
    for a,b in zip(c,c[1:]):
        if max(abs(a[0]),abs(a[1]))<790 and math.dist(a,b)>.05:
            m=((a[0]+b[0])/2,(a[1]+b[1])/2);L=math.dist(a,b);n=(-(b[1]-a[1])/L*.1,(b[0]-a[0])/L*.1)
            kerb.append([R2(v) for v in((*a,*b) if RS.contains(Point(m[0]-n[0],m[1]-n[1])) else (*b,*a))])
ground=dict(road=tris(RS),walk=tris(WS),kerb=kerb);print('ground',[len(ground[k][1])//3 for k in('road','walk')],len(kerb))
# data is hidden by fog
walks=[];cross=[];lamps=[];sig=[]
for e in osm:
    t=e['t']
    if len(e['xy'])>1 and t.get('highway')=='footway':
        l=LineString(e['xy'])
        if t.get('footway')=='crossing' and l.length>5:
            c=l.intersection(RU)
            if c.geom_type=='LineString' and c.length>4:cross.append([R1(v) for v in(*c.coords[0],*c.coords[-1])])
        elif l.length>12 and not l.intersects(RU.buffer(-.5)) and not inside(l.interpolate(.5,True)):walks.append([R1(v) for c in l.simplify(.3).coords for v in c])
    if t.get('highway')=='traffic_signals' and len(e['xy'])==1:sig.append(e['m'])
sw=RU.boundary
for l in getattr(sw,'geoms',[sw]):
    d=random.uniform(0,20)
    while d<l.length:
        a=l.interpolate(d);b=l.interpolate(min(d+.5,l.length));dx,dy=b.x-a.x,b.y-a.y;L=math.hypot(dx,dy) or 1;n=(-dy/L,dx/L)
        if RU.contains(Point(a.x+n[0],a.y+n[1])):n=(-n[0],-n[1])
        q=(a.x+n[0]*.7,a.y+n[1]*.7)
        if abs(a.x)<430 and abs(a.y)<470 and not inside(Point(q)) and not RU.contains(Point(q)):lamps.append([R1(q[0]),R1(q[1]),R2(math.atan2(-n[1],-n[0]))])
        d+=34
# signals: nearest kerb corner
sg=[]
for x,y in sig:
    p=Point(x,y)
    if not A.contains(p):continue
    g=sw.interpolate(sw.project(p));dx,dy=g.x-x,g.y-y;L=math.hypot(dx,dy) or 1;q=(g.x+dx/L*.6,g.y+dy/L*.6)
    if all(math.dist(q,s[:2])>8 for s in sg):sg.append([R1(q[0]),R1(q[1]),R2(math.atan2(-dy,-dx))])
tr=[]
for t in json.load(open('tree.json')):
    if t.get('status')!='Alive':continue
    x,y=xy(float(t['longitude']),float(t['latitude']))
    if not inside(Point(x,y)):tr.append([R1(x),R1(y),R1(min(12,3.5+float(t['tree_dbh'])*.55))])
lanes=[[n,R1(w),d]+[R1(v) for c in l.coords for v in c] for n,w,l,d in D['cl'] if A.intersects(l)]
tow=[]
for j,(n,h,p) in enumerate(B):
    if D['table'][j][3]==0 and 18<h<110 and p.area>150 and H(j)<.5:
        c=p.representative_point();tow.append([R1(c.x),R1(c.y),R1(h)])
print('roads',len(roads),'plazas',len(pl),'walks',len(walks),'cross',len(cross),'lamps',len(lamps),'signals',len(sg),'trees',len(tr),'towers',len(tow))
# drive graph
raw=[]
G=box(-460,-430,470,520)
for n,w,l,d in D['cl']:
    if d not in('FT','TF','TW') or not G.contains(l):continue
    q=[(R1(x),R1(y)) for x,y in l.coords]
    if n=='BROADWAY' and any(-130<y<190 for x,y in q) and min(y for x,y in q)<170 and max(y for x,y in q)>-120:continue # pedestrian plazas
    raw.append((q[::-1] if d=='TF' else q,2 if d=='TW' else 1,n,w))
arcs={(i,0):(q[0],q[-1]) for i,(q,d,_,_) in enumerate(raw)};arcs.update({(i,1):(q[-1],q[0]) for i,(q,d,_,_) in enumerate(raw) if d==2})
def reach(g,s):
    seen={s};st=[s]
    while st:
        for v in g[st.pop()]:
            if v not in seen:seen.add(v);st.append(v)
    return seen
while True:
    n0=len(arcs);out=collections.defaultdict(list);inn=collections.defaultdict(list);ids=collections.defaultdict(set)
    for (i,r),(u,v) in arcs.items():out[u].append(v);inn[v].append(u);ids[u].add(i)
    keep=max((reach(out,s)&reach(inn,s) for s in random.sample(sorted(out),min(25,len(out)))),key=len)
    arcs={k:(u,v) for k,(u,v) in arcs.items() if u in keep and v in keep and ids[v]-{k[0]}}
    if len(arcs)==n0:break
tt=lambda s:' '.join(w if w[:1].isdigit() else w.capitalize() for w in s.split())
gr=[];nid={}
for (i,r),(u,v) in arcs.items():
    q,d,n,w=raw[i];q=q[::-1] if r else q;gr.append([i,nid.setdefault(u,len(nid)),nid.setdefault(v,len(nid)),tt(n),R1(w),d]+[c for p in q for c in p])
print('drive arcs',len(gr),'nodes',len(nid),collections.Counter(g[3] for g in gr).most_common(30))
# pack
def b64(a):return base64.b64encode(a.tobytes()).decode()
S=.04;p=np.round(np.array(D['pos'])/S);assert abs(p).max()<32767;uv=np.round(np.array(D['uvw'])/S);rp=np.round(np.array(D['rp'])/S)
def split(ix):return np.array(ix,dtype=np.uint32)
geo=dict(s=S,p=b64(p.astype('<i2')),uv=b64(np.clip(uv,-32767,32767).astype('<i2')),b=b64(np.array(D['bid'],dtype='<u2')),i=b64(split(D['idx'])),rp=b64(rp.astype('<i2')),rb=b64(np.array(D['rb'],dtype='<u2')),ri=b64(split(D['ri'])),table=D['table'])
fr=[[f['b'],R1(f['o'][0]),R1(f['o'][1]),round(f['t'][0],4),round(f['t'][1],4),R1(f['W']),R1(f['z'])] for f in F]
o=dict(geo=geo,fronts=fr,shops=shops,screens=scr,one=dict(b=one,h=R1(B[one][1]),p=rings(P)[0]),ground=ground,plazas=pl,walks=walks,cross=cross,lamps=lamps,signals=sg,trees=tr,lanes=lanes,towers=tow,graph=gr,names=[[b[0],R1(b[2].centroid.x),R1(b[2].centroid.y),R1(b[1])] for b in B if b[0]])
t='window.CITY='+json.dumps(o,separators=(',',':'))+';';import os;os.makedirs('..',exist_ok=True);open('../city.js','w').write(t);print('MB',len(t)/1e6,'zipped',len(zlib.compress(t.encode()))/1e6)
print([s[0] for s in shops][:80])

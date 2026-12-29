import json,base64,math,random,time,numpy as np,mapbox_earcut as ec
from shapely.geometry import shape,Polygon,MultiPolygon,LineString,Point,box as bx
from shapely.ops import unary_union,linemerge
from shapely.prepared import prep
from shapely import contains_xy
from proj import fwd
CX,CY=fwd(-73.9858,40.7578);F=.3048006096;OX,OY,S=1500,3600,.35;t0=time.time();random.seed(4)
def P(c):
    x,y=fwd(c[0],c[1]);return ((x-CX)*F,(y-CY)*F)
def geom(g):
    if g['type']=='Polygon':g={'type':'MultiPolygon','coordinates':[g['coordinates']]}
    return [Polygon([P(c) for c in p[0]],[[P(c) for c in h] for h in p[1:]]) for p in g['coordinates'] if len(p[0])>3]
q=lambda v,o:max(-32767,min(32767,round((v-o)/S)));XY=lambda p:[q(p[0],OX),q(p[1],OY)]
b64=lambda a,t:base64.b64encode(np.array(a,dtype=t).tobytes()).decode()
def polys(g):return [g] if g.geom_type=='Polygon' else [x for x in getattr(g,'geoms',[]) if x.geom_type=='Polygon']
def tri(ps):
    V=[];I=[]
    for p in ps:
        if p.area<20:continue
        rings=[list(p.exterior.coords)[:-1]]+[list(h.coords)[:-1] for h in p.interiors if Polygon(h).area>60];v=np.array([c[:2] for r in rings for c in r]);e=np.cumsum([len(r) for r in rings]).astype(np.uint32);n=len(V)//2
        for c in v:V+=XY(c)
        I+=[int(i)+n for i in ec.triangulate_float64(v,e)]
    return V,I
clip=bx(OX-11300,OY-11300,OX+11300,OY+11300);J=lambda n:json.load(open('man/'+n+'.json'))
boro=[];man=None
for b in J('boro'):
    g=unary_union([p.buffer(0) for p in geom(b['the_geom'])]).simplify(3).buffer(0);boro.append(g.intersection(clip));man=g if b['borocode']=='1' else man
nj=[(-74.115,40.645),(-74.085,40.655),(-74.062,40.668),(-74.055,40.69),(-74.040,40.703),(-74.0325,40.7125),(-74.0325,40.7185),(-74.0245,40.735),(-74.0235,40.752),(-74.0135,40.768),(-74.004,40.786),(-73.989,40.805),(-73.985,40.817),(-73.973,40.833),(-73.957,40.851),(-73.936,40.876),(-73.915,40.91),(-73.89,40.97),(-74.3,40.97),(-74.3,40.645)]
njp=Polygon([P(c) for c in nj]).intersection(clip);land=unary_union(boro+[njp]);outer=unary_union([g for g in boro if not g.equals(man)]+[njp])
hyd=unary_union([p.buffer(0) for h in J('hydro') for p in geom(h['the_geom'])]).intersection(man).simplify(2);hyd=unary_union([p for p in polys(hyd) if 3000<p.area<600000])
parks=unary_union([p.buffer(0) for h in J('parks') if float(h.get('acres') or 0)>.8 for p in geom(h.get('multipolygon') or h.get('the_geom'))]).simplify(2.5).intersection(man).difference(hyd)
print('land',round(land.area/1e6),'parks',round(parks.area/1e6,1),'water',round(hyd.area/1e6,2),round(time.time()-t0,1))
trees=[]
for p in polys(parks):
    n=int(p.area/170);x0,y0,x1,y1=p.bounds;rs=np.random.RandomState(int(p.area)%9999);k=0
    while n>0 and k<8:
        x=rs.uniform(x0,x1,n*4);y=rs.uniform(y0,y1,n*4);clump=np.sin(x/61+1)*np.cos(y/47)+.6*np.sin((x+y)/23)+rs.uniform(-.5,.9,n*4);m=contains_xy(p,x,y)&(clump>-.25);t=np.stack([x[m],y[m]],1)[:n];trees+=t.tolist();n-=len(t);k+=1
pal=[(.56,.33,.24),(.62,.42,.31),(.70,.62,.50),(.52,.47,.42),(.47,.28,.22),(.74,.70,.62),(.60,.55,.48)];gl=[(.20,.27,.33),(.16,.21,.26),(.27,.33,.38),(.14,.24,.27)]
B=[];walls=[];roofV=[];roofB=[];roofI=[];low=[];done=set()
def info(H,year,area):
    y=int(year or 0) or 1925;st=1 if (y>1995 and H>40) or (y>1960 and H>90 and random.random()<.6) else 2 if y>1955 else 0;c=random.choice(gl if st==1 else pal if st==0 else [(.62,.60,.56),(.55,.50,.45),(.45,.44,.43),(.60,.45,.36)]);k=random.uniform(.85,1.12)
    B.append([min(255,int(c[0]*k*255)),min(255,int(c[1]*k*255)),min(255,int(c[2]*k*255)),st,random.randrange(65536),round(H*10)]);return len(B)-1
year={};foot=[]
for f in ('b0','b1','b2'):
    for r in J(f):
        year[r['bin']]=r.get('construction_year');foot.append(r)
def wall(a,b,z0,z1,i):walls.append((*XY(a),*XY(b),round(z0*10),round(z1*10),i))
def roof(v,z,i):
    a=np.array([c[:2] for c in v]);n=len(roofB)
    for t in ec.triangulate_float64(a,np.array([len(a)],dtype=np.uint32)):roofI.append(int(t)+n)
    for c,h in zip(v,z):roofV.extend([*XY(c),round(h*10)]);roofB.append(i)
for f in ('12','13'):
    for bn,lo,hi,Ss in J('g'+f):
        i=info(hi-lo,year.get(bn),0);done.add(bn)
        for k,v in Ss:
            v=v[:-1] if v[0]==v[-1] else v
            if len(v)<3:continue
            a=np.array(v);d=a[:,:2].max(0)-a[:,:2].min(0)
            if k=='W':
                nx=sum((a[j][1]-a[j-1][1])*(a[j][2]+a[j-1][2]) for j in range(len(a)));ny=sum((a[j][2]-a[j-1][2])*(a[j][0]+a[j-1][0]) for j in range(len(a)))
                ax=0 if d[0]>d[1] else 1;p,r=a[a[:,ax].argmin()],a[a[:,ax].argmax()]
                if math.hypot(*(p-r)[:2])<.7 or a[:,2].max()-a[:,2].min()<.7:continue
                if (r[1]-p[1])*nx-(r[0]-p[0])*ny<0:p,r=r,p
                wall(p,r,max(0,a[:,2].min()-lo),a[:,2].max()-lo,i)
            elif d.min()>1.1:roof([tuple(c) for c in v],[c[2]-lo for c in v],i)
print('towers',len(B),'walls',len(walls),'roof tris',len(roofI)//3,round(time.time()-t0,1))
def add(r,tol,minh,minA):
    H=float(r.get('height_roof') or 0)*F
    if H<minh:return
    for p in geom(r['the_geom'])[:3]:
        p=p.buffer(0)
        for p in polys(p):
            if p.area<minA:continue
            s=p.simplify(tol)
            if s.is_empty or s.geom_type!='Polygon':continue
            c=s.centroid
            if not clip.contains(c):continue
            if H>110: # newer towers with no published 3D shape: simple setbacks
                i=info(H,r.get('construction_year') or 2016,0);z=0;slim=p.area<900
                for g,t in [(s,1)] if slim else [(s,.7),(s.buffer(-2.5),.88),(s.buffer(-6),1)]:
                    for g in polys(g):
                        v=list(g.exterior.coords)[:-1];v=v if g.exterior.is_ccw else v[::-1]
                        for a,b in zip(v,v[1:]+v[:1]):wall(a,b,z,H*t,i)
                        roof(v,[H*t]*len(v),i)
                    z=H*t
                continue
            v=list(s.exterior.coords)[:-1];v=v if s.exterior.is_ccw else v[::-1]
            if 3<=len(v)<200:low.append((info(H,r.get('construction_year'),0),v))
for r in foot:
    if r['bin'] not in done:add(r,1.2,3,25)
m=len(low)
for r in J('o'):add(r,2.5,15,120)
print('low',m,len(low)-m,'verts',sum(len(v) for _,v in low),round(time.time()-t0,1))
wat=prep(land);st=[];br={}
for r in J('st'):
    c=int(r['rw_type']);w=float(r.get('streetwidth') or 30)*F;inM=r['boroughcode']=='1'
    for l in r['the_geom']['coordinates']:
        L=LineString([P(p) for p in l]);
        if c==3:br.setdefault(r['full_street_name'],[]).append(L)
        if c==4 or 'PATH' in r['full_street_name']:continue
        v=[p for p in L.simplify(1.2 if inM else 5).coords]
        for a,b in zip(v,v[1:]):
            if not(clip.contains(Point(a)) and clip.contains(Point(b))):continue
            z=[0 if wat.contains(Point(p)) else 34 for p in (a,b)]
            st+=[*XY(a),*XY(b),round(max(6,min(40,w))*10),{1:0,2:1,3:2,9:3}.get(c,0),z[0],z[1]]
print('street segs',len(st)//8,sorted((round(sum(l.length for l in v)),k) for k,v in br.items())[-28:])
BR=[]
for k,w in (('BROOKLYN BRG',26),('MANHATTAN BRG',37),('WILLIAMSBURG BRG',36),('ED KOCH QUEENSBORO BRG',30),('GEORGE WASHINGTON BRG',36)):
    pts=np.array([l.interpolate(d).coords[0] for l in br[k] for d in np.arange(0,l.length,15)]);wm=np.array([not wat.contains(Point(p)) for p in pts]);A=pts[wm];c=A.mean(0);ax=np.linalg.svd(A-c,full_matrices=False)[2][0];t=(A-c)@ax;a,b=c+ax*t.min(),c+ax*t.max()
    if k[0]=='G':
        a=np.array(P((-73.9592,40.8530)));b=np.array(P((-73.9462,40.8498)))
    BR.append([k,w]+[round(float(v),1) for v in (*a,*b)]);print(BR[-1],round(math.hypot(*(b-a))))
lv,li=tri(polys(land));pv,pi=tri(polys(parks));hv,hi_=tri(polys(hyd))
shore=[]
for p in polys(land.simplify(8)):
    if p.area>4000:shore.append([v for c in p.exterior.coords for v in XY(c)])
D=dict(o=[OX,OY],s=S,b=b64([v for r in B for v in r[:4]],'<u1'),bs=b64([v for r in B for v in r[4:]],'<u2'),w=b64([v for r in walls for v in r[:4]],'<i2'),wz=b64([v for r in walls for v in r[4:]],'<u2'),rv=b64(roofV,'<i2'),rb=b64(roofB,'<u2'),ri=b64(roofI,'<u4'),ln=b64([len(v) for _,v in low],'<u1'),lb=b64([i for i,_ in low],'<u2'),lv=b64([c for _,v in low for p in v for c in XY(p)],'<i2'),st=b64(st,'<i2'),land=[b64(lv,'<i2'),b64(li,'<u4')],park=[b64(pv,'<i2'),b64(pi,'<u4')],lake=[b64(hv,'<i2'),b64(hi_,'<u4')],tree=b64([c for t in trees for c in XY(t)],'<i2'),br=BR,shore=[b64(v,'<i2') for v in shore])
assert len(B)<65536
open('../manhattan.js','w').write('window.MAN='+json.dumps(D,separators=(',',':')))
print('trees',len(trees),'buildings',len(B),{k:len(v) if isinstance(v,str) else sum(map(len,v)) if isinstance(v[0],str) else 0 for k,v in D.items() if not isinstance(v,float)},round(time.time()-t0,1))
json.dump({k:[list(l.coords) for l in v] for k,v in br.items()},open('man/bridges.json','w'))

import json,math,random,collections,hashlib,base64
import numpy as np, mapbox_earcut as ec
from shapely.geometry import Polygon,Point,LineString,MultiPolygon,box
from shapely.ops import unary_union
from shapely.strtree import STRtree
from shapely import make_valid
from proj import fwd
CX,CY=fwd(-73.9858,40.7578);FT=.3048006
def xy(lo,la):
    x,y=fwd(lo,la);return((x-CX)*FT,(y-CY)*FT)
H=lambda s:int(hashlib.md5(str(s).encode()).hexdigest()[:8],16)/2**32
def polys(g):
    for p in g['coordinates'] if g['type']=='MultiPolygon' else [g['coordinates']]:
        r=[[xy(*c[:2]) for c in ring] for ring in p];q=make_valid(Polygon(r[0],r[1:]))
        for h in getattr(q,'geoms',[q]):
            if h.geom_type=='Polygon' and h.area>1:yield h
foot={b['doitt_id']:b for b in json.load(open('bld.json'))}
for b in foot.values():b['P']=list(polys(b['the_geom']))
FA=box(-540,-560,590,660) # where footprints are complete
osm=json.load(open('osm.json'))
for e in osm:e['xy']=[xy(*p) for p in e['p']];e['m']=xy(*e['c'])
named=[(e['t']['name'],Point(e['m'])) for e in osm if e['t'].get('name') and ('building' in e['t'])]
B=[];have=set()
for b in json.load(open('gml.json')):
    d=b['a'].get('DOITT_ID');have.add(d);z0=min(min(s[1][2::3]) for s in b['s'])
    g=[Polygon(list(zip(s[1][0::3],s[1][1::3]))) for s in b['s'] if s[0]=='G' and len(s[1])>=12]
    g=[make_valid(p) for p in g];fp=unary_union(g) if g else None
    if fp is None or fp.is_empty:continue
    if d not in foot and FA.contains(fp.centroid):continue
    S=[(k,[(c[i],c[i+1],c[i+2]-z0) for i in range(0,len(c)-3,3)]) for k,c in b['s'] if k!='G']
    B.append(dict(id=d,fp=fp,S=S,f=foot.get(d,{})))
new=0
for d,b in foot.items():
    h=float(b.get('height_roof') or 0)*FT
    if d in have or h<3:continue
    new+=1
    for p in b['P']:
        p=p.simplify(.2);c=list(p.exterior.coords)[:-1]
        if not p.exterior.is_ccw:c=c[::-1]
        S=[('W',[(*a,0),(*q,0),(*q,h),(*a,h)]) for a,q in zip(c,c[1:]+c[:1])]+[('R',[(*a,h) for a in c])]
        B.append(dict(id=d,fp=p,S=S,f=b))
print('buildings',len(B),'new since 2014',new)
road=[p for r in json.load(open('road.json')) for p in polys(r['the_geom'])];roadU=unary_union(road).buffer(.05)
plaza=[p for r in json.load(open('plaza.json')) for p in polys(r['the_geom'])]
T=STRtree([b['fp'] for b in B]);
def inside(p):return any(B[i]['fp'].contains(p) for i in T.query(p))
raw=json.load(open('../roads/m.json'));cl=[]
for r in raw:
    for l in r['the_geom']['coordinates']:
        q=[xy(*c[:2]) for c in l]
        if any(abs(x)<760 and abs(y)<760 for x,y in q):cl.append((r['stname_label'],float(r.get('streetwidth') or 30)*FT,LineString(q),r['trafdir']))
sq=unary_union([l for n,w,l,_ in cl if n in('BROADWAY','7 AVE')]).intersection(box(-330,-265,330,330))
w42=unary_union([l for n,w,l,_ in cl if n=='W 42 ST']).intersection(box(-330,-400,120,0))
print('square line',sq.length,'42',w42.length)
# --- walls
pos=[];uvw=[];bid=[];idx=[];rp=[];rb=[];ri=[];table=[];fronts=[];outw=[0,0];flips=0
GL=[(.10,.16,.20),(.08,.12,.17),(.14,.20,.22),(.07,.10,.11),(.16,.18,.20)]
MS=[(.42,.20,.14),(.50,.29,.20),(.58,.46,.34),(.66,.58,.46),(.60,.55,.48),(.36,.18,.13),(.48,.40,.33),(.70,.64,.54)]
MD=[(.55,.54,.51),(.42,.40,.38),(.30,.28,.26),(.62,.58,.52),(.24,.25,.27)]
for bi,b in enumerate(B):
    f=b['f'];h=max(z for _,p in b['S'] for *_,z in p);yr=int(float(f.get('construction_year') or 0)) or (1925 if h<70 else 1975);s=H(b['id'])
    nm=next((n for n,p in named if b['fp'].contains(p)),'');b['name']=nm;b['h']=h
    st=0 if yr<1946 else 1 if (yr>=1983 and h>35) or (yr>=1960 and h>120 and s<.6) else 2
    c=(MS if st==0 else GL if st==1 else MD);c=c[int(s*997)%len(c)]
    table.append([round(v,3) for v in(*c,st,s,h)])
    far=math.hypot(b['fp'].centroid.x,b['fp'].centroid.y)>480
    for k,p in b['S']:
        q=[p[0]]
        for a in p[1:]:
            if math.dist(a,q[-1])>.05:q.append(a)
        if len(q)<3:continue
        P=np.array(q);nrm=np.zeros(3)
        for i in range(len(P)):
            a,c2=P[i],P[(i+1)%len(P)];nrm+=np.cross(a,c2)
        A=np.linalg.norm(nrm)/2
        if A<.4 or (far and A<6):continue
        nrm/=np.linalg.norm(nrm)
        if k=='R' or abs(nrm[2])>.5:
            if nrm[2]<0:P=P[::-1]
            try:t=ec.triangulate_float64(P[:,:2],np.array([len(P)],dtype=np.uint32))
            except Exception:continue
            o=len(rp);rp.extend(P.tolist());rb.extend([bi]*len(P));t=np.array(t).reshape(-1,3)
            for a,c2,d in t:
                e1=P[c2]-P[a];e2=P[d]-P[a];cr=e1[0]*e2[1]-e1[1]*e2[0];ri.extend([o+int(a),o+int(c2),o+int(d)] if cr>0 else [o+int(a),o+int(d),o+int(c2)])
            continue
        n=nrm[:2]/(np.linalg.norm(nrm[:2]) or 1);tv=np.array([-n[1],n[0]]);u=P[:,:2]@tv;u0=u.min();W=u.max()-u0;z0,z1=P[:,2].min(),P[:,2].max()
        mid=(P[:,:2].min(0)+P[:,:2].max(0))/2;fr=0
        if z0<2 and W>.8:
            a1,a2=b['fp'].contains(Point(*(mid+n*.4))),b['fp'].contains(Point(*(mid-n*.4)))
            if a1 and not a2:flips+=1;n=-n;tv=-tv;P=P[::-1];u=P[:,:2]@tv;u0=u.min()
        if W>.5 and z0<2 and abs(mid[0])<520 and abs(mid[1])<560:
            q1=Point(*(mid+n*1.2));out=not inside(q1)
            if out:outw[0]+=1
            else:outw[1]+=1
            if W>2.5 and z1>3.5 and out:
                ray=LineString([mid+n*.3,mid+n*17]);
                if ray.intersects(roadU) and not inside(Point(*(mid+n*5))):fr=1
            if fr:fronts.append(dict(b=bi,o=(mid-tv*W/2).tolist(),t=tv.tolist(),n=n.tolist(),W=float(W),z=float(z1)))
        t=ec.triangulate_float64(np.stack([u,P[:,2]],1),np.array([len(P)],dtype=np.uint32));t=np.array(t).reshape(-1,3);o=len(pos)
        pos.extend(P.tolist());uvw.extend([[ui-u0,W*(1 if fr==0 else -1)] for ui in u]);bid.extend([bi]*len(P))
        for a,c2,d in t:
            cr=(u[c2]-u[a])*(P[d,2]-P[a,2])-(u[d]-u[a])*(P[c2,2]-P[a,2]);idx.extend([o+int(a),o+int(c2),o+int(d)] if cr>0 else [o+int(a),o+int(d),o+int(c2)])
print('flips',flips);print('wall verts',len(pos),'tris',len(idx)//3,'roof tris',len(ri)//3,'outward/inward',outw,'fronts',len(fronts))
json.dump(dict(B=[dict(name=b['name'],h=b['h'],c=list(b['fp'].centroid.coords)[0]) for b in B],fronts=fronts),open('mid.json','w'))
import pickle;pickle.dump(dict(pos=pos,uvw=uvw,bid=bid,idx=idx,rp=rp,rb=rb,ri=ri,table=table,fronts=fronts,B=[(b['name'],b['h'],b['fp']) for b in B],road=road,plaza=plaza,cl=cl,sq=sq,w42=w42,roadU=roadU),open('mid.pkl','wb'))

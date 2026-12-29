import json,math,random,struct,collections
random.seed(4);t=open('../streets.js').read();S=json.loads(t[t.index('STREETS=')+8:t.index(';\nwindow.TAXI')])
KX,KY=84300,111000;P=[(S['nodes'][i]/1e6*KX,S['nodes'][i+1]/1e6*KY,S['nodes'][i+2]/10) for i in range(0,len(S['nodes']),3)]
C=(420,220);R=1300;near=[p for p in P if abs(p[0]-C[0])<R+200 and abs(p[1]-C[1])<R+200]
def el(x,y):
    c=sorted(((x-a)**2+(y-b)**2,z) for a,b,z in near)[:4];return sum(z/(d+20) for d,z in c)/sum(1/(d+20) for d,z in c)
pts=collections.defaultdict(list)
for e in S['edges']:
    q=[P[e[0]]]+[(e[i]/1e6*KX,e[i+1]/1e6*KY) for i in range(5,len(e),3)]+[P[e[1]]]
    for a,b in zip(q,q[1:]):
        L=math.hypot(b[0]-a[0],b[1]-a[1]);n=int(L//6)+1
        for k in range(n+1):
            x,y=a[0]+(b[0]-a[0])*k/n,a[1]+(b[1]-a[1])*k/n
            if abs(x-C[0])<R+60 and abs(y-C[1])<R+60:pts[int(x//30),int(y//30)].append((x,y,e[4]*.3048/2+4))
def clear(x,y,r):return all(math.hypot(x-a,y-b)>r+w for i in(-1,0,1) for j in(-1,0,1) for a,b,w in pts.get((int(x//30)+i,int(y//30)+j),()))
V=[];N=[];K=[]
def tri(ps,n,c):
    for p in ps:V.extend((p[0],p[2],-p[1]));N.extend((n[0],n[2],-n[1]));K.extend(c)
g=25;n=int(2*R/g);H=[[el(C[0]-R+i*g,C[1]-R+j*g) for j in range(n+1)] for i in range(n+1)]
for i in range(n):
    for j in range(n):
        x,y=C[0]-R+i*g,C[1]-R+j*g;a,b,c,d=(x,y,H[i][j]),(x+g,y,H[i+1][j]),(x+g,y+g,H[i+1][j+1]),(x,y+g,H[i][j+1]);s=random.uniform(.05,.065);tri((a,b,c,a,c,d),(0,0,1),(s,s,s))
ax,st=(.4848,.8746),(.8746,-.4848)
w=10.5;m=int(R*1.35/(2*w))
for i in range(-m,m):
    for j in range(-m,m):
        x,y=C[0]+(i*ax[0]+j*st[0])*2*w,C[1]+(i*ax[1]+j*st[1])*2*w
        if abs(x-C[0])>R-20 or abs(y-C[1])>R-20 or not clear(x,y,w):continue
        z=el(x,y);h=random.choice([18,22,25,40,60,90,150])*random.uniform(.8,1.3);k=random.choice([(.32,.12,.07),(.4,.3,.2),(.25,.25,.26),(.1,.14,.18),(.5,.45,.38)])
        q=[(x+(a*ax[0]+b*st[0])*w,y+(a*ax[1]+b*st[1])*w) for a,b in((-1,-1),(1,-1),(1,1),(-1,1))]
        for u,v in zip(q,q[1:]+q[:1]):
            nx,ny=(u[0]+v[0])/2-x,(u[1]+v[1])/2-y;l=math.hypot(nx,ny);A,B,D,E=(*u,z-3),(*v,z-3),(*v,z+h),(*u,z+h);tri((A,B,D,A,D,E),(nx/l,ny/l,0),k)
        T=[(*p,z+h) for p in q];tri((T[0],T[1],T[2],T[0],T[2],T[3]),(0,0,1),(.2,.2,.2))
V=[v-32.6 if i%3==1 else v for i,v in enumerate(V)]
c=len(V)//3;B=b''.join(struct.pack(f'<{3*c}f',*a) for a in(V,N,K));L=12*c
j=json.dumps(dict(asset=dict(version='2.0'),scene=0,scenes=[dict(nodes=[0])],nodes=[dict(mesh=0)],meshes=[dict(primitives=[dict(attributes=dict(POSITION=0,NORMAL=1,COLOR_0=2),material=0)])],materials=[dict(doubleSided=True,pbrMetallicRoughness=dict(metallicFactor=0))],buffers=[dict(byteLength=len(B))],bufferViews=[dict(buffer=0,byteOffset=i*L,byteLength=L) for i in range(3)],accessors=[dict(bufferView=i,componentType=5126,count=c,type='VEC3',**(dict(min=[min(V[k::3]) for k in range(3)],max=[max(V[k::3]) for k in range(3)]) if i==0 else {})) for i in range(3)])).encode();j+=b' '*(-len(j)%4)
open('../t/mock.glb','wb').write(b'glTF'+struct.pack('<III',2,28+len(j)+len(B),len(j))+b'JSON'+j+struct.pack('<I',len(B))+b'BIN\0'+B);print(c)

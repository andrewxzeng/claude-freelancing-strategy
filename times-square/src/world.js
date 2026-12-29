// Buildings, streets, sky and light. Map x,y,z becomes three.js x,z,-y.
import * as THREE from "three";
const C = window.CITY;
export const U = {
  time: { value: 0 }, night: { value: 1 }, wet: { value: 1 }, glow: { value: null }, ao: { value: null }, glowOn: { value: 1 },
  mirror: { value: null }, mirrorM: { value: new THREE.Matrix4() }, mirrorOn: { value: 0 }, mat: { value: null }, prevC: { value: null }, prevD: { value: null }, pvp: { value: new THREE.Matrix4() }, cube: { value: null }, ssr: { value: 0 },
  fogC: { value: new THREE.Color() }, fogD: { value: 900 }, sun: { value: new THREE.Vector3(0, 1, 0) },
  low: { value: new THREE.Color() }, high: { value: new THREE.Color() }, head: { value: new THREE.Vector4() }, headDir: { value: new THREE.Vector2(0, 1) },
};
const raw = (s) => { const b = atob(s), a = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) a[i] = b.charCodeAt(i); return a.buffer; };
export const rand = (seed) => { let s = (seed * 2147483647) | 0 || 1; return () => ((s = Math.imul(s, 48271) & 0x7fffffff) / 0x7fffffff); };

export const NOISE = /* glsl */`
float h1(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
vec3 h3(vec2 p){ vec3 q=fract(vec3(p.xyx)*vec3(.1031,.1030,.0973)); q+=dot(q,q.yxz+33.33); return fract((q.xxy+q.yzz)*q.zyx); }
float vn(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h1(i),h1(i+vec2(1,0)),f.x),mix(h1(i+vec2(0,1)),h1(i+vec2(1,1)),f.x),f.y); }
float fbm(vec2 p){ return vn(p)*.5+vn(p*2.03+7.)*.27+vn(p*4.1+19.)*.15+vn(p*8.3+3.)*.08; }
float band(float x,float a,float b,float w){ return smoothstep(a-w,a+w,x)*(1.-smoothstep(b-w,b+w,x)); }`;
const FOG = /* glsl */`
  { float fd=length(vWP-cameraPosition); float k=1.-exp(-pow(fd/uFogD,1.5)); k*=mix(1.,.5,smoothstep(40.,260.,vWP.y)); gl_FragColor.rgb=mix(gl_FragColor.rgb,uFogC,k); if(!(dot(gl_FragColor.rgb,vec3(1.))<1e4)) gl_FragColor.rgb=vec3(0.); }`;

// Patch a standard material: `head` is declarations, `body` sets albedo, rough, metal, emis and tilt.
let serial = 0;
export function patch(mat, attrs, vert, head, body, neutral) {
  const key = "p" + serial++; mat.customProgramCacheKey = () => key; // otherwise three.js reuses one shader for all of these
  mat.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, { uTime: U.time, uNight: U.night, uWet: U.wet, uGlow: U.glow, uAO: U.ao, uGlowOn: U.glowOn, uMirror: U.mirror, uMirrorM: U.mirrorM, uMirrorOn: U.mirrorOn, uMat: U.mat, uPrevC: U.prevC, uPrevD: U.prevD, uPVP: U.pvp, uCube: U.cube, uSSR: U.ssr, uFogC: U.fogC, uFogD: U.fogD, uHead: U.head, uHeadDir: U.headDir }, mat.userData.uniforms || {});
    s.vertexShader = s.vertexShader.replace("#include <common>", `#include <common>\nvarying vec3 vWP; varying vec3 vWN; uniform float uTime;\n${attrs}`)
      .replace("#include <begin_vertex>", `#include <begin_vertex>\n${vert}`)
      .replace("#include <worldpos_vertex>", `#include <worldpos_vertex>
        vec4 wp4=vec4(transformed,1.); vec3 wn3=objectNormal;
        #ifdef USE_INSTANCING
          wp4=instanceMatrix*wp4; wn3=mat3(instanceMatrix)*wn3;
        #endif
        vWP=(modelMatrix*wp4).xyz; vWN=normalize(mat3(modelMatrix)*wn3);`);
    s.fragmentShader = s.fragmentShader.replace("#include <common>", `#include <common>
      varying vec3 vWP; varying vec3 vWN; uniform float uTime,uNight,uWet,uGlowOn,uFogD,uMirrorOn; uniform sampler2D uGlow,uMirror,uAO; uniform mat4 uMirrorM; uniform vec3 uFogC; uniform vec4 uHead; uniform vec2 uHeadDir;
      ${NOISE}
      vec3 cityGlow(vec3 p,vec3 n){ vec2 q=(p.xz+n.xz*7.)/1000.+.5; vec3 g=texture2D(uGlow,q).rgb; return g*exp(-max(p.y-16.,0.)/38.)*uGlowOn; }
      vec3 headlight(vec3 p){ vec2 d=p.xz-uHead.xz; float a=dot(d,uHeadDir),o=abs(dot(d,vec2(-uHeadDir.y,uHeadDir.x)));
        return vec3(1.,.93,.8)*uHead.w*smoothstep(1.5,5.,a)*(1.-smoothstep(.15,.5,o/max(a+2.,1.)))*exp(-max(a,0.)/16.)*exp(-max(p.y,0.)/2.); }
      ${head}`)
      .replace("#include <map_fragment>", `#include <map_fragment>
        vec3 albedo=diffuseColor.rgb; float rough=roughness, metal=metalness; vec3 emis=vec3(0.); vec2 tilt=vec2(0.); vec3 N0=normalize(vWN);
        ${body}
        diffuseColor.rgb=albedo; vec3 cg=cityGlow(vWP,N0); ${neutral ? "cg=mix(vec3(dot(cg,vec3(.4))),cg,.4);" : ""} vec3 bounce=albedo*(1.+(abs(N0.y)<.5?dot(tilt,vec2(.25,-.7)):0.))*(cg+headlight(vWP)*max(.25,dot(N0,vec3(0,1,0))));`)
      .replace("#include <roughnessmap_fragment>", "float roughnessFactor=clamp(rough,.03,1.);")
      .replace("#include <metalnessmap_fragment>", "float metalnessFactor=metal;")
      .replace("#include <normal_fragment_maps>", `#include <normal_fragment_maps>
        if(dot(tilt,tilt)>0.){ vec3 T=abs(N0.y)>.9?vec3(1,0,0):normalize(cross(vec3(0,1,0),N0)); vec3 B=cross(N0,T); normal=normalize(normal+mat3(viewMatrix)*(T*tilt.x+B*tilt.y)); }`)
      .replace("#include <emissivemap_fragment>", "#include <emissivemap_fragment>\n totalEmissiveRadiance+=emis+bounce;")
      .replace("#include <lights_fragment_maps>", THREE.ShaderChunk.lights_fragment_maps.replace("iblIrradiance += getIBLIrradiance( geometryNormal );", "vec3 irr=getIBLIrradiance( geometryNormal ); iblIrradiance += mix(vec3(dot(irr,vec3(.333))),irr,.25)*mix(.7,.34,uNight);"))
      .replace("#include <opaque_fragment>", `#include <opaque_fragment>\n${FOG}`);
  };
  return mat;
}

const FACADE_HEAD = /* glsl */`
precision highp sampler2DArray; uniform sampler2DArray uMat;
flat varying vec2 vW; varying vec2 vF; flat varying vec3 vCol; flat varying vec3 vDat;
// A little furnished room behind each window, ray-traced from the viewing angle.
vec3 room(vec2 f, vec2 size, float depth, vec3 d, vec2 id, float shop, out float lamp){
  vec3 r=h3(id*1.7+3.1), r2=h3(id*2.3+11.7);
  vec3 dd=d+vec3(1e-4); vec3 t=vec3(dd.x>0.?(size.x-f.x)/dd.x:-f.x/dd.x, dd.y>0.?(size.y-f.y)/dd.y:-f.y/dd.y, depth/max(dd.z,.02));
  float m=min(t.x,min(t.y,t.z)); vec3 h=vec3(f,0.)+dd*m; vec2 c=h.xy/size; float z=h.z/depth;
  vec3 wall=mix(vec3(.75,.70,.62),r*.6+.3,.35), col;
  lamp=0.;
  if(m==t.z){ col=wall*.8; // back wall: pictures, doors, or shelves of goods
    if(shop>.5){ float ry=floor(h.y/.62), fy=fract(h.y/.62); float gx=h.x*(2.6+2.*h1(vec2(ry,id.x)))+ry*3.7; vec3 k=h3(vec2(floor(gx),ry)+id*13.); float it=step(.12+k.z*.12,fract(gx))*step(.1,fy)*step(fy,.4+.5*k.y)*step(.25,k.x); k=mix(vec3(dot(k,vec3(.333))),k,.4); col=mix(vec3(.62,.52,.40)*(.55+.45*fy),k*k*.9,it*.85); col=mix(col,vec3(.16,.11,.08),step(fy,.08)); if(h.y>2.6) col=mix(vec3(.55,.46,.36),r,.35); }
    else { col*=1.-.55*band(c.x,.15+r2.x*.4,.35+r2.x*.5,.01)*band(c.y,.35,.75,.01); col=mix(col,vec3(.2,.15,.1),band(c.x,.7,.9,.01)*step(c.y,.7)*step(.5,r2.y)); } }
  else if(m==t.y){ if(dd.y>0.){ col=vec3(.85); vec2 g=vec2(c.x*3.,z*3.); lamp=band(fract(g.x),.25,.75,.03)*band(fract(g.y),.3,.7,.03); }
    else col=mix(vec3(.32,.24,.17),vec3(.3),r.y)*(.8+.2*step(.5,fract(h.z*1.5))); }
  else { col=wall*(.75-.25*z); if(shop>.5){ float fy=fract(h.y/.62), gx=h.z*2.4; vec3 k=h3(vec2(floor(gx),floor(h.y/.62))+id*7.); k=mix(vec3(dot(k,vec3(.333))),k,.35); float it=step(.15,fract(gx))*step(.1,fy)*step(fy,.35+.5*k.y)*step(h.y,2.5)*step(.3,k.x); col=mix(col*vec3(.85,.74,.6),k*.6,it*.8); } }
  float furn=step(h.y,.9+r2.z*.5)*step(.35,z)*step(abs(c.x-.5),.38); if(shop<.5&&furn>.5&&m!=t.y) col*=.35;
  return col*(1.-.45*z);
}`;
const FACADE_BODY = /* glsl */`
  float u=vF.x, W=abs(vW.y), v=vWP.y, front=step(vW.y,0.), st=vDat.x, sd=vDat.y, H=vDat.z;
  vec3 rs=h3(vec2(sd*913.,sd*377.)); float wu=max(fwidth(u),.002), wv=max(fwidth(v),.002);
  bool glassy=st>.5&&st<1.5, modern=st>1.5;
  float g0=5.4, bay=glassy?mix(1.45,1.9,rs.x):modern?mix(2.8,5.,rs.x):mix(2.2,3.1,rs.x), fh=glassy?3.9:mix(3.3,3.8,rs.y);
  float n=max(1.,floor(W/bay)), bw=W/n; vec2 id=vec2(floor(u/bw),floor((v-g0)/fh)), f=vec2(u-id.x*bw,v-g0-id.y*fh);
  vec3 T=normalize(cross(vec3(0,1,0),N0)), vd=normalize(vWP-cameraPosition); vec3 d=vec3(dot(vd,T),vd.y,dot(vd,-N0));
  float grime=fbm(vec2(u*.7+sd*90.,v*.22)), near=1.-smoothstep(.012,.045,max(wu,wv)), far=smoothstep(.12,.5,max(wu,wv));
  vec3 stone=vCol*(.78+.34*grime)*(.92+.16*fbm(vec2(u,v)*6.)); rough=.88; metal=0.;
  bool brick=st<.5&&rs.y<.62; vec2 mu=vec2(u,v)/(brick?2.:2.7)+rs.xz*3.; vec3 mdt=pow(texture(uMat,vec3(mu,brick?4.:6.)).rgb,vec3(2.2))*2., mnr=texture(uMat,vec3(mu,brick?5.:7.)).rgb; float drip=smoothstep(.52,.85,vn(vec2(u*1.9+sd*40.,v*.09)))*smoothstep(.3,.7,fbm(vec2(u*3.,v*.5)));
  float x0,x1,y0,y1;
  if(glassy){ x0=.05;x1=bw-.05;y0=.0;y1=fh-.1; } else if(modern&&rs.z>.45){ x0=.06;x1=bw-.06;y0=1.05;y1=fh-.45; } else { float ww=bw*mix(.44,.62,rs.z); x0=(bw-ww)*.5;x1=x0+ww;y0=.95;y1=fh-.62; }
  float win=band(f.x,x0,x1,wu*.7)*band(f.y,y0,y1,wv*.7)*step(1.15,W)*step(g0,v)*(1.-smoothstep(H-1.3,H-1.2,v)); float shop=0.;
  float rdp=glassy?.07:.26; vec2 fq=f+d.xy/max(d.z,.12)*rdp*(1.-far); float rv=band(fq.x,x0,x1,wu)*band(fq.y,y0,y1,wv);
  if(!glassy){
    // Brick or stone courses, sills, lintels, ledges.
    if(brick){ stone=vCol*mdt*(.70+.45*grime)*1.12; tilt+=(mnr.xy-.5)*1.5; rough=clamp(mnr.b,.6,.98); }
    else { float jy=fract(v/(fh*.25)),jx=fract(u/(bw*.5)+.5*mod(floor(v/(fh*.25)),2.)); float j=max(1.-band(jy,.02,.98,wv),1.-band(jx,.01,.99,wu)); stone*=1.-.34*j*near; stone*=mix(vec3(1.),mdt,.8); tilt+=(mnr.xy-.5)*1.0; rough=clamp(mnr.b,.6,.95); }
    if(st<.5){ float sill=band(f.x,x0-.12,x1+.12,wu)*band(f.y,y0-.17,y0,wv), lin=band(f.x,x0-.14,x1+.14,wu)*band(f.y,y1,y1+.26,wv);
      vec3 trim=mix(vCol*1.35,vec3(.68,.63,.54),.6)*(.85+.25*grime); stone=mix(stone,trim,max(sill,lin)*step(g0,v)*step(1.15,W)); tilt.y+=sill*.5-band(f.y,y0-.4,y0-.17,wv)*.12;
      float every=floor(4.+rs.x*5.), ledge=step(mod(id.y,every),.5)*band(f.y,.0,.3,wv); float cor=band(v,H-1.25,H-.1,wv); stone=mix(stone,trim,max(ledge,cor)); stone*=1.-.45*band(v,H-1.6,H-1.25,wv)-.3*step(mod(id.y,every),.5)*0.; 
      stone*=1.-.35*band(f.x,x0-.1,x1+.1,wu)*band(f.y,y1-.0,y1+.02,wv); }
    else { stone=mix(stone,stone*.7,band(f.y,0.,.12,wv)); }
    stone*=1.-.38*drip;
  } else { stone=mix(vec3(.05,.055,.06),vec3(.45,.46,.48),step(.6,rs.z)); rough=.35; metal=.8; }
  { float shade=fq.y>y1?.22:fq.y<y0?.95:.5; vec3 rc=(glassy?vec3(.07):mix(vCol,vec3(.45,.41,.35),.4))*shade; stone=mix(stone,rc,win*(1.-rv)); rough=mix(rough,.9,win*(1.-rv)); f=mix(f,fq,step(g0,v)); if(v>=g0) win*=rv; }
  vec2 size=vec2(bw,fh); vec2 rf=f; vec2 rid=id+floor(sd*vec2(700.,300.)); float depth=mix(3.5,6.,rs.x);
  if(front>.5&&v<g0){ // shopfronts
    float sn=max(1.,floor(W/3.4)); size=vec2(W/sn,g0-.9); rid=vec2(floor(u/size.x)+sd*500.,-3.); rf=vec2(u-floor(u/size.x)*size.x,v); depth=8.; shop=1.;
    float door=step(.62,h1(rid+5.)); win=band(rf.x,.09,size.x-.09,wu)*band(v,mix(.55,.08,door),3.75,wv)*(1.-door*band(rf.x,size.x*.5-.04,size.x*.5+.04,wu)); 
    vec3 k=h3(vec2(floor(u/size.x/2.)+sd*77.,4.)); stone=mix(vec3(.035),k*k*.25,.35)*(.8+.4*grime); rough=.4; stone=mix(stone,vCol*.8,step(4.95,v)); }
  else if(v<g0){ stone*=.8; }
  if(win>.001){
    float lamp; vec3 rr=h3(rid*.37+sd*51.); vec3 rm=room(rf,size,depth,d,rid,shop,lamp); rm=mix(rm,vec3(.42,.38,.34),far); lamp=mix(lamp,.12,far);
    float occ=glassy?mix(.25,.6,h1(vec2(rid.y,sd*99.))):.42; float on=shop>.5?1.:step(rr.x,occ);
    vec3 tint=rr.y<.6?vec3(1.,.72,.42):rr.y<.85?vec3(1.,.9,.74):vec3(.74,.87,1.); if(shop>.5) tint=mix(vec3(1.,.93,.82),tint,.3);
    float power=(shop>.5?mix(.6,1.5,rr.z):mix(.35,1.1,rr.z))*on;
    if(shop>.5&&far<.9){ // window displays just behind the glass
      float kind_=h1(rid+17.), zt=max(d.z,.1); vec2 q=rf+d.xy/zt*.75; if(q.x>.1&&q.x<size.x-.1){
        if(kind_<.5){ float gi=floor(q.x/.95), gx=q.x-gi*.95-.475+(h1(vec2(gi,rid.x))-.5)*.12, y=q.y-.72; vec3 oc=h3(vec2(gi*3.+7.,rid.x)); oc=mix(vec3(dot(oc,vec3(.33))),oc,.6)*.8; float a=.012+wu;
          float legs=(1.-smoothstep(.055,.055+a,abs(abs(gx)-.075)))*band(y,.02,.88,a), tor=1.-smoothstep(.0,a*4.,length(vec2(gx/(.155+.05*smoothstep(1.1,1.4,y)),(y-1.12)/.33))-1.), arm=(1.-smoothstep(.035,.035+a,abs(abs(gx)-.215-.03*sin(gi))))*band(y,.8,1.4,a), hd=1.-smoothstep(.095,.095+a,length(vec2(gx*1.15,y-1.63)));
          float fg_=max(max(legs,tor),max(arm,hd)); if(gi>=0.&&(gi+1.)*.95<size.x+.2){ vec3 c=hd>.5?vec3(.75,.72,.68):legs>max(tor,arm)?oc.zxy*.35:oc; rm=mix(rm*.8,c*(.65+.5*smoothstep(-.2,.2,gx)),fg_); } rm=mix(rm,vec3(.82,.8,.76),band(q.y,.0,.72,wv)); }
        else if(kind_<.78){ vec2 g=vec2(q.x/1.25,q.y); float gx=(fract(g.x)-.5)*1.25; float cord=(1.-smoothstep(.006,.006+wu,abs(gx)))*step(2.75,q.y), sh=1.-smoothstep(.0,.03+wu*4.,length(vec2(gx/.2,(q.y-2.65)/.13))-1.); rm=mix(rm,vec3(.02),cord); rm=mix(rm,vec3(2.6,1.9,1.),sh); float tb=band(q.y,1.02,1.07,wv)*step(abs(gx),.42)+step(q.y,1.02)*step(abs(gx),.03); rm=mix(rm,vec3(.16,.08,.04),tb); float seat=step(abs(abs(gx)-.5),.09)*step(q.y,1.25); rm=mix(rm,vec3(.28,.04,.03),seat); }
        else { float gi=floor(q.x/.7), gx=fract(q.x/.7)-.5; vec3 oc=h3(vec2(gi,rid.x+5.)); float ped=step(abs(gx),.32)*step(q.y,1.15), it=1.-smoothstep(.0,.05+wu*5.,length(vec2(gx/.2,(q.y-1.4)/.24))-1.); rm=mix(rm,vec3(.85),ped); rm=mix(rm,oc*oc*1.4,it); } } }
    if(shop<.5){ // blinds, curtains and uneven lamplight, so no two windows match
      vec2 q=clamp(rf/size,0.,1.); vec3 k=h3(rid*.91+sd*23.); float drop=1.-k.x*k.x*.95; float blind=k.y<.45?smoothstep(drop-.015,drop+.015,q.y):0.; float slat=mix(1.,.72+.28*sin(q.y*size.y*95.),1.-far);
      float cw=.10+.24*k.z, curt=k.y>.68?1.-smoothstep(cw-.02,cw+.02,min(q.x,1.-q.x)):0.; float fold=.72+.28*sin(q.x*size.x*42.+k.x*9.)*(1.-far);
      vec2 lp=vec2(.2+.6*k.z,mix(.3,.92,k.x)); float pool=.28+1.25*exp(-dot((q-lp)*vec2(1.5,1.9),(q-lp)*vec2(1.5,1.9))*2.4);
      rm*=pool; rm=mix(rm,vec3(.62,.54,.42)*(.4+.5*pool)*slat,blind*.9); rm=mix(rm,mix(vec3(.55,.40,.28),vec3(.52,.5,.46),k.x)*(.3+.5*pool)*fold,curt*.92); lamp*=1.-max(blind,curt); tint*=mix(vec3(1.),vec3(1.,.86,.66),step(.35,k.x)); power*=mix(.4,2.7,k.z*k.z); }
    else rm=mix(vec3(dot(rm,vec3(.3,.59,.11))),rm,.62)*(.55+.6*smoothstep(0.,1.,rf.y/size.y));
    vec3 inside=rm*tint*power+lamp*tint*power*2.2; 
    float bl=step(.45,h1(rid+31.))*(1.-shop)*step(st,.5+1.), bh=mix(y1-.2,y0+.3,h1(rid+47.)*.9); float blind=bl*smoothstep(bh-wv,bh+wv,rf.y); inside=mix(inside,vec3(.8,.75,.66)*tint*power*.42,blind);
    if(st<.5&&shop<.5){ float ac=step(.8,h1(rid+71.))*band(f.x,x0+.12,x1-.12,wu)*band(f.y,y0,y0+.42,wv); vec3 gr=vec3(.42,.42,.40)*(.55+.45*step(.5,fract(f.y*18.))); inside=mix(inside,gr*.12,ac); }
    float fr=.04+.96*pow(1.-clamp(d.z,0.,1.),5.);
    float mull=0.; if(!glassy&&shop<.5){ mull=max(band(f.y,(y0+y1)*.5-.035,(y0+y1)*.5+.035,wv),1.-band(f.x,x0+.05,x1-.05,wu)); if(modern) mull=1.-band(f.x,.1,bw-.1,wu); }
    if(glassy){ float sp=band(f.y,0.,.75,wv); inside*=1.-sp; }
    vec3 ga=glassy?vCol:vec3(.03,.035,.04); float k=win*(1.-mull);
    stone=mix(stone,mix(vec3(.05),vec3(.5),step(.5,rs.x)*(glassy?0.:1.)),win*mull); albedo=mix(stone,ga*.5,k); rough=mix(rough,glassy?.06:.1,k); metal=mix(metal,glassy?.55:0.,k);
    tilt=mix(tilt,(h3(rid+91.).xy-.5)*(glassy?.018:.03)*(1.-far),k);
    emis+=inside*k*(1.-fr)*mix(.1,.62,uNight);
  } else albedo=stone;
  albedo*=mix(.55,1.,smoothstep(0.,2.2,v)*.5+.5*smoothstep(-.1,.6,v));`;

// Kiosks and booths in the plazas that our own models replace.
const hidden = new Set();
{ const g = C.geo, p = new Int16Array(raw(g.p)), b = new Uint16Array(raw(g.b)); for (let i = 0; i < b.length; i++) if (g.table[b[i]][5] < 8 && Math.hypot(p[i * 3] * g.s - 66, p[i * 3 + 1] * g.s - 143) < 30) hidden.add(b[i]); }
function wallGeometry() {
  const g = C.geo, S = g.s, p = new Int16Array(raw(g.p)), uv = new Int16Array(raw(g.uv)), b = new Uint16Array(raw(g.b)), n = b.length;
  const P = new Float32Array(n * 3), F = new Float32Array(n * 2), K = new Float32Array(n * 3), D = new Float32Array(n * 3), idx = new Uint32Array(raw(g.i)), Nn = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    P[i * 3] = p[i * 3] * S; P[i * 3 + 1] = p[i * 3 + 2] * S; P[i * 3 + 2] = -p[i * 3 + 1] * S;
    F[i * 2] = uv[i * 2] * S; F[i * 2 + 1] = uv[i * 2 + 1] * S;
    const t = g.table[b[i]]; K.set([t[0], t[1], t[2]], i * 3); D.set([t[3], t[4], t[5]], i * 3);
  }
  const a = new THREE.Vector3(), c = new THREE.Vector3(), d = new THREE.Vector3();
  for (let i = 0; i < idx.length; i += 3) {
    const [x, y, z] = [idx[i] * 3, idx[i + 1] * 3, idx[i + 2] * 3];
    a.fromArray(P, x); c.fromArray(P, y).sub(a); d.fromArray(P, z).sub(a); c.cross(d);
    for (const q of [x, y, z]) { Nn[q] += c.x; Nn[q + 2] += c.z; }
  }
  for (let i = 0; i < n; i++) { const l = Math.hypot(Nn[i * 3], Nn[i * 3 + 2]) || 1; Nn[i * 3] /= l; Nn[i * 3 + 2] /= l; }
  for (let i = 0; i < n; i++) if (hidden.has(b[i])) P[i * 3 + 1] = -50;
  const o = new THREE.BufferGeometry();
  o.setAttribute("position", new THREE.BufferAttribute(P, 3)); o.setAttribute("normal", new THREE.BufferAttribute(Nn, 3));
  o.setAttribute("aF", new THREE.BufferAttribute(F, 2)); o.setAttribute("aCol", new THREE.BufferAttribute(K, 3)); o.setAttribute("aDat", new THREE.BufferAttribute(D, 3));
  o.setIndex(new THREE.BufferAttribute(idx, 1));
  return o;
}
function flat(tri, y) {
  const n = tri[0].length / 2, P = new Float32Array(n * 3), N = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { P.set([tri[0][i * 2], y, -tri[0][i * 2 + 1]], i * 3); N[i * 3 + 1] = 1; }
  const o = new THREE.BufferGeometry(); o.setAttribute("position", new THREE.BufferAttribute(P, 3)); o.setAttribute("normal", new THREE.BufferAttribute(N, 3)); o.setIndex(tri[1]); return o;
}
export function quads(list) { // each: 4 corners [x,y,z] counter-clockwise from outside, optional uv
  const P = [], N = [], T = [], I = [], a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
  for (const q of list) {
    const o = P.length / 3; q.slice(0, 4).forEach((v) => P.push(...v)); a.fromArray(q[0]); b.fromArray(q[1]).sub(a); c.fromArray(q[3]).sub(a); b.cross(c).normalize();
    for (let i = 0; i < 4; i++) N.push(b.x, b.y, b.z); T.push(0, 0, 1, 0, 1, 1, 0, 1); I.push(o, o + 1, o + 2, o, o + 2, o + 3);
  }
  const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(P, 3)); g.setAttribute("normal", new THREE.Float32BufferAttribute(N, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(T, 2)); g.setIndex(I); return g;
}

export const GROUND_HEAD = `
vec3 mirror(vec3 wp,vec2 off,float r){ vec4 q=uMirrorM*vec4(wp,1.); vec2 t=q.xy/q.w+off; float lod=r*7.; vec3 a=textureLod(uMirror,t,lod).rgb; a+=textureLod(uMirror,t+vec2(0.,.006+r*.03),lod+.5).rgb+textureLod(uMirror,t-vec2(0.,.006+r*.03),lod+.5).rgb; return min(a/3.,vec3(6.)); }`;
const REFLECT = /* glsl */`
precision highp sampler2DArray; uniform sampler2DArray uMat; uniform sampler2D uPrevC,uPrevD; uniform mat4 uPVP; uniform samplerCube uCube; uniform float uSSR;
// Screen-space reflection: walk the reflected ray through last frame's picture; where it leaves the screen, use the cubemap of the square.
vec3 trace(vec3 p,vec3 R,float r){ vec3 c0=vec3(5.,10.,18.), o=p-c0; float b=dot(o,R), rad=max(75.,length(o)+20.), far=-b+sqrt(max(b*b-dot(o,o)+rad*rad,0.)); vec3 fall=textureLod(uCube,(o+R*far)*vec3(-1.,1.,1.),3.2+r*6.).rgb; fall=mix(vec3(dot(fall,vec3(.3,.59,.11))),fall,.6)*mix(.7,.42,uNight); if(uSSR<.5) return min(fall,vec3(6.));
  float t=.25,last=0.,j=fract(52.98*fract(dot(gl_FragCoord.xy,vec2(.0671,.00584))+uTime*7.)); for(int i=0;i<26;i++){ float s=t*(1.+.12*j); vec4 q=uPVP*vec4(p+R*s,1.); if(q.w<.1) break; vec2 u=q.xy/q.w*.5+.5; if(u.x<0.||u.y<0.||u.x>1.||u.y>1.) break; float d=textureLod(uPrevD,u,0.).g;
    if(q.w>d+.03&&q.w-d<.35+s*.22){ float a=last,b2=s; for(int k=0;k<5;k++){ float m=(a+b2)*.5; vec4 w=uPVP*vec4(p+R*m,1.); vec2 v=w.xy/w.w*.5+.5; if(w.w>textureLod(uPrevD,v,0.).g+.02){ b2=m; u=v; } else a=m; } vec2 e=smoothstep(vec2(0.),vec2(.09),u)*smoothstep(vec2(0.),vec2(.09),1.-u); vec2 sp=vec2(.0012,.004)*(1.+r*18.); vec3 c=(textureLod(uPrevC,u,0.).rgb*2.+textureLod(uPrevC,u+vec2(sp.x,sp.y),0.).rgb+textureLod(uPrevC,u-vec2(sp.x,sp.y),0.).rgb)*.25; return min(mix(fall,c,e.x*e.y),vec3(6.)); }
    last=s; t*=1.27; } return min(fall,vec3(6.)); }
vec2 rings(vec2 p){ vec2 o=vec2(0.); for(int i=0;i<3;i++){ float fi=float(i); vec2 q=p*(1.7+fi*.63)+fi*7.3, id=floor(q), f=fract(q)-.5; vec3 h=h3(id+fi*31.); float t=fract(uTime*(.85+.3*h.z)+h.x); f-=(h.xy-.5)*.5; float d=length(f), w=d-t*.42; o+=f/max(d,.01)*sin(w*70.)*exp(-abs(w)*26.)*(1.-t)*smoothstep(.5,.3,d); } return o; }
vec3 scan(float l,vec2 q){ return pow(texture(uMat,vec3(q,l)).rgb,vec3(2.2))*2.; }`;
const wetBody = (kind) => /* glsl */`
  vec2 p=vWP.xz; float fw=max(fwidth(p.x),fwidth(p.y)), nearG=1.-smoothstep(.02,.12,fw), nearR=1.-smoothstep(.01,.045,fw); mat2 M2=mat2(.36,.93,-.93,.36);
  float big=fbm(p*.09), mid=fbm(p*.6), sel=smoothstep(.38,.62,fbm(p*.17+11.));
  ${kind === "road" ? `
  vec2 qa=p/3., qb=M2*p/4.7; vec3 da=scan(0.,qa), db=scan(0.,qb), na=texture(uMat,vec3(qa,1.)).rgb, nb=texture(uMat,vec3(qb,1.)).rgb, nd=texture(uMat,vec3(M2*p/.83,1.)).rgb;
  vec3 dt=mix(da,db,sel); vec2 nn=mix(na.xy,(nb.xy-.5)*M2+.5,sel)-.5; float rr=mix(na.b,nb.b,sel);
  albedo=vec3(.062,.062,.064)*dt*(.74+.5*mid); float patchy=smoothstep(.55,.575,fbm(p*.12+40.)); albedo*=mix(1.,.6,patchy);
  vec2 lane=p*mat2(.8746,.4848,-.4848,.8746); albedo*=.9+.14*sin(lane.x*1.75+1.2*mid); float oil=smoothstep(.62,.74,fbm(p*.8+70.)); albedo*=1.-.35*oil;
  rough=clamp(rr*1.02,.5,.96); tilt=vec2(nn.x,-nn.y)*1.15+vec2(nd.x-.5,.5-nd.y)*.8*nearR;` : `
  vec2 qa=p/2.6, qb=M2*p/3.9; vec3 da=scan(2.,qa), db=scan(6.,qb), na=texture(uMat,vec3(qa,3.)).rgb, nb=texture(uMat,vec3(qb,7.)).rgb;
  vec2 s=p*mat2(.8746,.4848,-.4848,.8746)/1.52, sf=fract(s); float j=1.-band(sf.x,.011,.989,fw)*band(sf.y,.011,.989,fw); float tone=h1(floor(s));
  albedo=vec3(.29,.283,.268)*mix(vec3(1.),da,.8)*mix(vec3(1.),db,.45)*(.74+.38*mid)*(.84+.3*tone); albedo*=1.-.6*j*nearG;
  vec2 gm=p*2.3; float gum=(1.-smoothstep(.05,.075,length(fract(gm)-.5-(h3(floor(gm)).xy-.5)*.6)))*step(.7,h1(floor(gm)+3.)); albedo*=1.-.5*gum*nearG; rough=clamp(na.b,.6,.95); tilt=(vec2(na.x-.5,.5-na.y)+vec2(nb.x-.5,.5-nb.y)*.5)*.9; tilt+=j*nearG*(h3(floor(s)).xy-.5)*.2;`}
  #ifdef MARK
    float wear=smoothstep(.30,.52,fbm(p*2.1)*.75+dt.g*.16+.06); albedo=mix(albedo,diffuse*(.75+.25*dt.g),wear*.85); rough=mix(rough,.6,wear);
  #endif
  float ao=texture2D(uAO,vWP.xz/1000.+.5).r; albedo*=mix(.35,1.,ao);
  // Puddle mask: water collects in the low spots of the scan, then along the kerb
  float low_=(1.-dot(${kind === "road" ? "dt" : "da"},vec3(.333)))*.10; float pud=smoothstep(.55,.63,big+.18*mid-.03+low_)*uWet, damp=uWet*(.55+.45*mid);
  albedo*=mix(1.,.46,damp); rough=mix(rough,.36,damp*.72); rough=mix(rough,.045,pud); tilt*=mix(1.,.55,damp); tilt*=1.-pud*.96;
  vec2 rp=nearR>.01?rings(p)*uWet*(.25+.75*pud)*nearR:vec2(0.); tilt+=vec2(rp.x,-rp.y)*.16;
  { vec3 vd=normalize(cameraPosition-vWP); vec2 wob=(vec2(vn(p*3.+uTime*.6),vn(p*3.-uTime*.5))-.5)*.04*pud; vec3 Nw=normalize(vec3(tilt.x*.38+wob.x,1.,-tilt.y*.38+wob.y)); float c=clamp(dot(vd,Nw),0.,1.), F=.022+.978*pow(1.-c,4.6), str=max(damp*mix(.16,.5,uNight),pud);
    if(str>.01){ vec3 rf_=(uSSR<.5&&uMirrorOn>.5)?mirror(vWP,vec2(Nw.x,-Nw.z)*.11,mix(.5,.045,pud)):trace(vWP+vec3(0.,.02,0.),reflect(-vd,Nw),mix(.5,.05,pud)); emis+=rf_*F*str; } }`;

// Things drop out, or switch to a cheaper material, with distance.
export const lods = [];
export function lodTick(p) { for (const l of lods) { const d = Math.max(0, Math.hypot(l.s.center.x - p.x, l.s.center.z - p.z) - Math.min(l.s.radius, 95)); l.o.visible = d < l.far; if (l.lite) l.o.material = d > 170 ? l.lite : l.near; } }
export function buildWorld(scene) {
  const facade = patch(new THREE.MeshStandardMaterial({ side: THREE.FrontSide }), "attribute vec2 aF; attribute vec3 aCol,aDat; flat varying vec2 vW; varying vec2 vF; flat varying vec3 vCol,vDat;", "vF=aF; vW=aF; vCol=aCol*aCol; vDat=aDat;", FACADE_HEAD, FACADE_BODY);
  const lite = patch(new THREE.MeshStandardMaterial({ side: THREE.FrontSide }), "attribute vec2 aF; attribute vec3 aCol,aDat; flat varying vec2 vW; varying vec2 vF; flat varying vec3 vCol,vDat;", "vF=aF; vW=aF; vCol=aCol*aCol; vDat=aDat;", FACADE_HEAD, FACADE_BODY.replace("vec3 rm=room(rf,size,depth,d,rid,shop,lamp);", "lamp=.12; vec3 rm=vec3(.42,.38,.34);").replace("if(shop>.5&&far<.9){", "if(false){"));
  const full = wallGeometry(), P0 = full.attributes.position.array, ix = full.index.array, cells = new Map(), walls = new THREE.Group(); scene.add(walls);
  for (let i = 0; i < ix.length; i += 3) { const k = Math.floor(P0[ix[i] * 3] / 130) + "," + Math.floor(P0[ix[i] * 3 + 2] / 130); let l = cells.get(k); if (!l) cells.set(k, l = []); l.push(ix[i], ix[i + 1], ix[i + 2]); }
  for (const l of cells.values()) { const q = new THREE.BufferGeometry(); for (const k in full.attributes) q.setAttribute(k, full.attributes[k]); q.setIndex(l); const bb = new THREE.Box3(), v = new THREE.Vector3(); for (const i of l) bb.expandByPoint(v.fromArray(P0, i * 3)); q.boundingSphere = bb.getBoundingSphere(new THREE.Sphere()); q.boundingBox = bb; const o = new THREE.Mesh(q, facade); o.castShadow = o.receiveShadow = true; walls.add(o); lods.push({ o, s: q.boundingSphere, far: 1e9, near: facade, lite }); }

  const g = C.geo, rp = new Int16Array(raw(g.rp)), rb = new Uint16Array(raw(g.rb)), P = new Float32Array(rp.length), K = new Float32Array(rp.length);
  for (let i = 0; i < rb.length; i++) { P.set([rp[i * 3] * g.s, rp[i * 3 + 2] * g.s, -rp[i * 3 + 1] * g.s], i * 3); const k = .1 + .22 * ((g.table[rb[i]][4] * 77) % 1); K.set([k, k * .98, k * .95], i * 3); }
  for (let i = 0; i < rb.length; i++) if (hidden.has(rb[i])) P[i * 3 + 1] = -50;
  const rg = new THREE.BufferGeometry(); rg.setAttribute("position", new THREE.BufferAttribute(P, 3)); rg.setAttribute("aCol", new THREE.BufferAttribute(K, 3)); rg.setIndex(new THREE.BufferAttribute(new Uint32Array(raw(g.ri)), 1)); rg.computeVertexNormals();
  const roof = new THREE.Mesh(rg, patch(new THREE.MeshStandardMaterial({ side: THREE.DoubleSide }), "attribute vec3 aCol; varying vec3 vCol;", "vCol=aCol;", "varying vec3 vCol;", "albedo=vCol*(.7+.6*fbm(vWP.xz*.5)); rough=.95;"));
  roof.castShadow = roof.receiveShadow = true; scene.add(roof);

  const ground = new THREE.Group(); scene.add(ground);
  const roadM = patch(new THREE.MeshStandardMaterial(), "", "", GROUND_HEAD + REFLECT, wetBody("road")), walkM = patch(new THREE.MeshStandardMaterial(), "", "", GROUND_HEAD + REFLECT, wetBody("walk"));
  const add = (geo, m) => { const o = new THREE.Mesh(geo, m); o.receiveShadow = true; ground.add(o); return o; };
  add(flat(C.ground.road, 0), roadM); add(flat(C.ground.walk, .15), walkM);
  const kerb = add(quads(C.ground.kerb.map(([a, b, c, d]) => [[a, 0, -b], [c, 0, -d], [c, .15, -d], [a, .15, -b]])), patch(new THREE.MeshStandardMaterial({ color: 0x77746c, side: THREE.DoubleSide }), "", "", "", "albedo*=.7+.5*fbm(vWP.xz*3.);"));
  // Painted markings: zebra crossings where they really are, then lane lines.
  const marks = [], y = .012, bar = (x, z, dx, dz, l, w) => { const px = dz, pz = -dx; marks.push([[x - dx * l / 2 + px * w / 2, y, z - dz * l / 2 + pz * w / 2], [x + dx * l / 2 + px * w / 2, y, z + dz * l / 2 + pz * w / 2], [x + dx * l / 2 - px * w / 2, y, z + dz * l / 2 - pz * w / 2], [x - dx * l / 2 - px * w / 2, y, z - dz * l / 2 - pz * w / 2]]); };
  for (const [a, b, c, d] of C.cross) { const L = Math.hypot(c - a, d - b), ux = (c - a) / L, uz = -(d - b) / L; for (let s = .6; s < L - .3; s += 1.2) bar(a + ux * s, -b + uz * s, -uz, ux, 3.2, .6); }
  for (const l of C.lanes) {
    const w = l[1], lanes = Math.max(1, Math.round(w / 3.4)); if (l[0] === "BROADWAY") continue;
    for (let i = 3; i + 3 < l.length; i += 2) {
      const [a, b, c, d] = [l[i], -l[i + 1], l[i + 2], -l[i + 3]], L = Math.hypot(c - a, d - b), ux = (c - a) / L, uz = (d - b) / L;
      for (let k = 1; k < lanes; k++) { const o = (k / lanes - .5) * w; for (let s = 14; s < L - 14; s += 9) bar(a + ux * s - uz * o, b + uz * s + ux * o, ux, uz, 3, .12); }
    }
  }
  const markM = patch(new THREE.MeshStandardMaterial({ color: 0xc9c7bd, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, side: THREE.DoubleSide }), "", "", "#define MARK\n" + GROUND_HEAD + REFLECT, wetBody("road"));
  add(quads(marks), markM);

  const sky = new THREE.Mesh(new THREE.SphereGeometry(1800, 32, 20), new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, depthTest: false, fog: false, uniforms: { low: U.low, high: U.high, sun: U.sun, night: U.night, uTime: U.time },
    vertexShader: "varying vec3 d; void main(){ d=normalize(position); gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }",
    fragmentShader: `varying vec3 d; uniform vec3 low,high,sun; uniform float night,uTime; ${NOISE}
      void main(){ vec3 v=normalize(d); float e=max(v.y,0.); vec3 c=mix(low,high,1.-exp(-e*3.6)); vec2 q=v.xz/(e+.18)*1.6; float k=smoothstep(.46,.78,fbm(q+uTime*.004)+.12*fbm(q*3.)); c=mix(c,mix(low*1.15,vec3(1.),.35*(1.-night)),k*.55*smoothstep(.05,.25,e)); c+=night*night*(vec3(.085,.052,.034)*k*exp(-e*1.6)+vec3(.05,.03,.022)*exp(-e*7.))*(.6+.8*fbm(q*2.+3.))*smoothstep(-.02,.12,v.y);
      float s=max(dot(v,sun),0.); c+=(1.-night)*(vec3(1.,.75,.45)*pow(s,24.)*.35+vec3(1.,.9,.75)*pow(s,1800.)*18.); gl_FragColor=vec4(c,1.); }` }));
  sky.frustumCulled = false; sky.renderOrder = -100; scene.add(sky);
  return { walls, roof, ground, sky, materials: [facade, roadM, walkM, markM] };
}

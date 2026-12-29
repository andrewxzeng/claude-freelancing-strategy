// Film pipeline: ambient occlusion and contact shadows, temporal anti-aliasing, motion blur, bloom, ACES grade and grain.
import * as THREE from "three";
import { FullScreenQuad } from "three/addons/postprocessing/Pass.js";
import { UnrealBloomPass } from "three/addons/postprocessing/UnrealBloomPass.js";
import { U, NOISE } from "./world.js";
const V = "varying vec2 t; void main(){ t=uv; gl_Position=vec4(position.xy,0.,1.); }";
const half = (w, h, o = {}) => new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, ...o });
const quad = (uniforms, fragmentShader) => new FullScreenQuad(new THREE.ShaderMaterial({ uniforms, vertexShader: fragmentShader.includes("varying vec2 vT") ? V.replace("varying vec2 t", "varying vec2 vT").replace("t=uv", "vT=uv") : V, fragmentShader, depthTest: false, depthWrite: false, toneMapped: false }));
const u = (value) => ({ value });
const MOTION = /* glsl */`
uniform mat4 iVP,pVP,carInv,carDelta; uniform vec3 carBox;
// Where this point was one frame ago. The taxi moves with the camera, so points on it use its own motion.
vec2 before(vec2 uv,float z,out float onCar){ vec4 w=iVP*vec4(vec3(uv,z)*2.-1.,1.); w/=w.w; vec3 c=(carInv*w).xyz; onCar=step(abs(c.x),carBox.x)*step(abs(c.z),carBox.z)*step(.06,c.y)*step(c.y,carBox.y); if(onCar>.5) w=carDelta*w; vec4 q=pVP*w; return q.xy/q.w*.5+.5; }`;
export class Post {
  constructor(renderer) {
    this.r = renderer; this.frame = 0; this.pVP = new THREE.Matrix4(); this.VP = new THREE.Matrix4(); this.carPrev = new THREE.Matrix4(); this.size = new THREE.Vector2();
    const m = { iVP: u(new THREE.Matrix4()), pVP: u(this.pVP), carInv: u(new THREE.Matrix4()), carDelta: u(new THREE.Matrix4()), carBox: u(new THREE.Vector3(1.15, 1.72, 2.6)) }; this.m = m;
    this.ao = quad({ tD: u(null), iP: u(new THREE.Matrix4()), P: u(new THREE.Matrix4()), px: u(new THREE.Vector2()), fr: u(0), R: u(1.6), L: u(new THREE.Vector3(0, 1, 0)), nf: u(new THREE.Vector2()), contact: u(.5) }, /* glsl */`
      varying vec2 t; uniform sampler2D tD; uniform mat4 iP,P; uniform vec2 px,nf; uniform float fr,R,contact; uniform vec3 L;
      vec3 at(vec2 uv){ uv=(floor(uv/px+.01)+.5)*px; vec4 q=iP*vec4(vec3(uv,texture2D(tD,uv).r)*2.-1.,1.); return q.xyz/q.w; }
      void main(){ float z=texture2D(tD,t).r; vec3 p=at(t); if(z>=1.){ gl_FragColor=vec4(1.,1e4,0.,1.); return; }
        vec3 r=at(t+vec2(px.x,0.))-p,l=p-at(t-vec2(px.x,0.)),a=at(t+vec2(0.,px.y))-p,b=p-at(t-vec2(0.,px.y)); if(t.y<px.y*2.) b=a; if(t.y>1.-px.y*2.) a=b; if(t.x<px.x*2.) l=r; if(t.x>1.-px.x*2.) r=l; vec3 n=normalize(cross(abs(r.z)<abs(l.z)?r:l,abs(a.z)<abs(b.z)?a:b)); p+=n*(.004*-p.z*.12+.004);
        float ig=fract(52.9829189*fract(dot(gl_FragCoord.xy+5.588238*fr,vec2(.06711056,.00583715)))); float sr=clamp(R*P[1][1]*.5/-p.z,px.y*3.,.16), occ=0.; vec2 asp=vec2(P[0][0]/P[1][1],1.);
        for(int i=0;i<14;i++){ float k=(float(i)+ig)/14., an=(float(i)*2.39996+ig*6.283); vec2 su=t+vec2(cos(an),sin(an))*asp*sr*k*k; if(su.x<0.||su.y<0.||su.x>1.||su.y>1.) su=2.*t-su; if(su.x<0.||su.y<0.||su.x>1.||su.y>1.) continue; vec3 s=at(su)-p; float d=length(s); occ+=max(0.,dot(n,s)/(d+1e-4)-.09)*(1.-smoothstep(R*.5,R*1.3,d)); }
        float ao=clamp(1.-occ/14.*2.3,0.,1.); ao=ao*.85+.15;
        // Short march towards the main light: tight, soft contact shadows
        float sh=0.; float len=R*.55; for(int i=1;i<=10;i++){ vec3 s=p+L*len*(float(i)-ig)/10.; vec4 q=P*vec4(s,1.); vec2 uv=q.xy/q.w*.5+.5; if(uv.x<0.||uv.y<0.||uv.x>1.||uv.y>1.) break; float dz=at(uv).z-s.z; if(dz>.012*R&&dz<.4*R){ sh=1.-float(i)/14.; break; } } ao*=1.-sh*contact*max(0.,min(1.,dot(n,L)*3.));
        gl_FragColor=vec4(ao,-p.z,0.,1.); }`);
    this.taa = quad({ ...m, tC: u(null), tD: u(null), tA: u(null), tH: u(null), px: u(new THREE.Vector2()), keep: u(.9), aoK: u(1) }, /* glsl */`
      varying vec2 t; uniform sampler2D tC,tD,tA,tH; uniform vec2 px; uniform float keep,aoK; ${MOTION}
      float lum(vec3 c){ return dot(c,vec3(.25,.5,.25)); } vec3 T(vec3 c){ return c/(1.+lum(c)); } vec3 I(vec3 c){ return c/max(1.-lum(c),.002); }
      float occ(vec2 uv,float d){ float a=0.,w=0.; for(int i=0;i<4;i++){ vec2 o=(vec2(i&1,i>>1)-.5)*2.2*px; vec2 s=texture2D(tA,uv+o).rg; float k=1./(.02+abs(s.g-d)/d); a+=s.r*k; w+=k; } return a/w; }
      vec3 hist(vec2 uv){ vec2 p=uv/px-.5,f=fract(p),i=(floor(p)+.5)*px; vec2 w0=f*(-.5+f*(1.-.5*f)),w1=1.+f*f*(-2.5+1.5*f),w2=f*(.5+f*(2.-1.5*f)),w3=f*f*(-.5+.5*f),w12=w1+w2,o=w2/w12*px; vec2 a=i-px,b=i+o,c=i+2.*px; vec4 s=vec4(texture2D(tH,vec2(b.x,a.y)).rgb,1.)*w12.x*w0.y+vec4(texture2D(tH,vec2(a.x,b.y)).rgb,1.)*w0.x*w12.y+vec4(texture2D(tH,b).rgb,1.)*w12.x*w12.y+vec4(texture2D(tH,vec2(c.x,b.y)).rgb,1.)*w3.x*w12.y+vec4(texture2D(tH,vec2(b.x,c.y)).rgb,1.)*w12.x*w3.y; return max(s.rgb/s.a,0.); }
      void main(){ vec3 c0,m1=vec3(0.),m2=vec3(0.); float zn=1.; vec2 zo=vec2(0.);
        for(int y=-1;y<=1;y++) for(int x=-1;x<=1;x++){ vec2 o=vec2(x,y)*px; vec3 c=T(min(max(texture2D(tC,t+o).rgb,0.),vec3(60.))); if(x==0&&y==0) c0=c; m1+=c; m2+=c*c; float z=texture2D(tD,t+o).r; if(z<zn){ zn=z; zo=o; } }
        m1/=9.; vec3 sd=sqrt(max(m2/9.-m1*m1,0.)); float ld=texture2D(tA,t).g, a=ld>9e3?1.:mix(1.,occ(t,ld),aoK); float glow=smoothstep(.30,.62,lum(c0)); a=mix(a,1.,glow); 
        float car; vec2 pv=before(t+zo,zn,car)-zo; vec3 h=T(hist(pv)); m1*=a; sd*=a; h=clamp(h,m1-sd*1.15,m1+sd*1.15); float k=keep*step(0.,pv.x)*step(pv.x,1.)*step(0.,pv.y)*step(pv.y,1.);
        gl_FragColor=vec4(I(mix(c0*a,h,k)),1.); }`);
    this.blur = quad({ ...m, tC: u(null), tD: u(null), amt: u(0), fr: u(0) }, /* glsl */`
      varying vec2 t; uniform sampler2D tC,tD; uniform float amt,fr; ${MOTION}
      void main(){ vec4 c=texture2D(tC,t); float car; vec2 v=(t-before(t,texture2D(tD,t).r,car))*amt; float l=length(v); if(car>.5||l<.0008){ gl_FragColor=c; return; } v*=min(1.,.035/l); float ig=fract(52.9829189*fract(dot(gl_FragCoord.xy+5.588238*fr,vec2(.06711056,.00583715)))); vec3 s=c.rgb; float w=1.;
        for(int i=0;i<9;i++){ vec2 q=t+v*((float(i)+ig)/9.-.5); float oc; before(q,texture2D(tD,q).r,oc); if(oc<.5){ s+=min(texture2D(tC,q).rgb,vec3(30.)); w+=1.; } } gl_FragColor=vec4(s/w,1.); }`);
    this.fin = quad({ tC: u(null), px: u(new THREE.Vector2()), exposure: u(1), uTime: U.time, uNight: U.night, grade: u(1), tA: u(null), glass: u(0), asp: u(1.6), sharp: u(1) }, /* glsl */`
      varying vec2 vT; uniform sampler2D tC,tA; uniform float glass,asp,sharp; uniform vec2 px; uniform float exposure,uTime,uNight,grade; ${NOISE}
      vec3 aces(vec3 v){ v*=exposure/.6; v=mat3(.59719,.07600,.02840,.35458,.90834,.13383,.04823,.01566,.83777)*v; vec3 a=v*(v+.0245786)-.000090537,b=v*(.983729*v+.4329510)+.238081; return clamp(mat3(1.60475,-.10208,-.00327,-.53108,1.10813,-.07276,-.07367,-.00605,1.07602)*(a/b),0.,1.); }
      // Rain on the windshield: drops bend the view behind them until the wiper passes
      vec4 wind(vec2 p){ vec2 d=p-vec2(asp*.62,-.25); float a=atan(d.y,-d.x)/3.14159, T=2.4, ph=mod(uTime,T)/T; float s=ph<.25?ph*4.:ph<.5?2.-ph*4.:0.; float up_=a*.25, dn=.5-a*.25; float age=min(fract(ph-up_),fract(ph-dn)); vec2 o=vec2(0.); float m=0.; for(int i=0;i<3;i++){ float sc=15.+float(i)*13.; vec2 g=p*sc; g.y+=float(i)*3.7; vec2 id=floor(g); vec3 h=h3(id+float(i)*19.); vec2 f=fract(g)-.5-(h.xy-.5)*.6; f.y*=.85; float r=(.10+.20*h.z)*smoothstep(h.x*.45,h.x*.45+.16,age); float k=1.-smoothstep(r*.7,r+.001,length(f)); o-=f/sc*k*1.7; m=max(m,k); } float bl=(1.-smoothstep(.0,.012,abs(a-s)*length(d)))*step(.35,length(d))*step(length(d),1.25)*step(ph,.5); return vec4(o,m,bl); }
      void main(){ vec2 t=vT; float blade=0.,drop=0.; if(glass>.5&&texture2D(tA,vT).g>1.75){ vec4 w=wind(vT*vec2(asp,1.)); vec2 n_=vT+w.xy/vec2(asp,1.); if(texture2D(tA,n_).g>1.75) t=n_; drop=w.z; blade=w.w; }
      vec2 q=vT-.5, ca=q*dot(q,q)*.0032*step(sharp,1.1); vec3 c=vec3(texture2D(tC,t+ca).r,texture2D(tC,t).g,texture2D(tC,t-ca).b); c*=1.+.12*drop; vec3 n=(texture2D(tC,t+vec2(px.x,0.)).rgb+texture2D(tC,t-vec2(px.x,0.)).rgb+texture2D(tC,t+vec2(0.,px.y)).rgb+texture2D(tC,t-vec2(0.,px.y)).rgb)*.25; vec3 e=c-n; c=max(c+clamp(e,-.12*(c+.02)*sharp,.12*(c+.02)*sharp)*1.4*sharp,0.);
        c*=1.-.93*blade; c+=vec3(.0016,.0022,.0032)*uNight; c=aces(c); c=mix(c*12.92,1.055*pow(max(c,vec3(1e-5)),vec3(1./2.4))-.055,step(.0031308,c));
        float l=dot(c,vec3(.3,.59,.11)); vec3 g=c+(vec3(-.030,.012,.030)*(1.-smoothstep(0.,.5,l))*smoothstep(0.,.12,l)+vec3(.030,.010,-.030)*smoothstep(.35,.9,l))*grade; g=mix(vec3(dot(g,vec3(.3,.59,.11))),g,1.10); g=mix(g,g*g*(3.-2.*g),.14*grade);
        g*=1.-dot(q,q)*.42; float gr=h1(gl_FragCoord.xy+fract(uTime*7.13)*917.)+h1(gl_FragCoord.xy*1.37+fract(uTime*3.7)*531.)-1.; g+=gr*mix(.022,.009,l)*grade; g+=(h1(gl_FragCoord.xy+3.)-.5)/255.; gl_FragColor=vec4(g,1.); }`);
    this.bloom = new UnrealBloomPass(new THREE.Vector2(4, 4), .2, .6, 1.0); this.bloom.renderToScreen = false;
  }
  setSize(w, h, msaa, bloomScale) {
    this.dispose(); this.w = w; this.h = h; const dt = new THREE.DepthTexture(w, h, THREE.UnsignedIntType); this.main = half(w, h, { depthBuffer: true, depthTexture: dt, samples: msaa }); this.aoRT = half(Math.ceil(w / 2), Math.ceil(h / 2), { minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter }); this.a = half(w, h); this.b = half(w, h); this.c = half(w, h); this.bloom.setSize(w * bloomScale, h * bloomScale); this.reset = true;
  }
  dispose() { for (const k of ["main", "aoRT", "a", "b", "c"]) if (this[k]) { this[k].depthTexture && this[k].depthTexture.dispose(); this[k].dispose(); this[k] = null; } }
  cut() { this.reset = true; }
  // Shift the camera by less than a pixel each frame; the temporal pass averages the results.
  begin(cam) { const i = (this.frame % 8) + 1, hal = (b) => { let f = 1, r = 0, n = i; while (n) { f /= b; r += f * (n % b); n = Math.floor(n / b); } return r; }; cam.updateProjectionMatrix(); cam.updateMatrixWorld(); this.P0 = cam.projectionMatrix.clone(); this.VP.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse); if (this.reset) this.pVP.copy(this.VP); cam.projectionMatrix.elements[8] += (hal(2) - .5) * 2 / this.w; cam.projectionMatrix.elements[9] += (hal(3) - .5) * 2 / this.h; cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert(); }
  end(cam, o) {
    const r = this.r, m = this.m, run = (q, rt) => { r.setRenderTarget(rt); q.render(r); }, D = this.main.depthTexture; const iVP = m.iVP.value.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse).invert();
    if (o.car) { m.carInv.value.copy(o.car).invert(); m.carDelta.value.multiplyMatrices(this.reset ? o.car : this.carPrev, m.carInv.value); m.carBox.value.set(1.15, 1.72, 2.6); this.carPrev.copy(o.car); } else m.carBox.value.set(-1, -1, -1);
    let q = this.ao.material.uniforms; q.tD.value = D; q.iP.value.copy(cam.projectionMatrixInverse); q.P.value.copy(cam.projectionMatrix); q.px.value.set(1 / this.w, 1 / this.h); q.fr.value = this.frame % 64; q.R.value = o.radius; q.L.value.copy(o.light).transformDirection(cam.matrixWorldInverse); q.contact.value = o.contact; run(this.ao, this.aoRT);
    q = this.taa.material.uniforms; q.tC.value = this.main.texture; q.tD.value = D; q.tA.value = this.aoRT.texture; q.tH.value = this.a.texture; q.px.value.set(1 / this.w, 1 / this.h); q.keep.value = this.reset ? 0 : o.keep || .9; q.aoK.value = o.ao; run(this.taa, this.b); [this.a, this.b] = [this.b, this.a];
    q = this.blur.material.uniforms; q.tC.value = this.a.texture; q.tD.value = D; q.amt.value = this.reset ? 0 : o.blur; q.fr.value = this.frame % 64; run(this.blur, this.c);
    this.bloom.strength = o.bloom; this.bloom.render(r, null, this.c, 0, false);
    q = this.fin.material.uniforms; q.tC.value = this.c.texture; q.px.value.set(1 / this.w, 1 / this.h); q.exposure.value = o.exposure; q.tA.value = this.aoRT.texture; q.sharp.value = o.sharp || 1; q.glass.value = o.glass ? 1 : 0; q.asp.value = this.w / this.h; run(this.fin, null);
    cam.projectionMatrix.copy(this.P0); cam.projectionMatrixInverse.copy(this.P0).invert(); this.ssrVP = this.ssrVP || new THREE.Matrix4(); this.ssrVP.copy(this.VP); this.pVP.copy(this.VP); this.reset = false; this.frame++;
  }
}
/* ---------- Light on the streets: every lamp and screen, falling off with the square of distance ---------- */
export function bakeLight(renderer, lights) {
  const rt = new THREE.WebGLRenderTarget(2048, 2048, { type: THREE.HalfFloatType, depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter }), g = new THREE.InstancedBufferGeometry(), n = lights.length, A = new Float32Array(n * 4), K = new Float32Array(n * 3), c = new THREE.Color(); g.setAttribute("position", new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
  lights.forEach(([p, k, col], i) => { const lamp = col === "#ffca8a", h = lamp ? 9 : k < 1.6 ? 3.2 + k : 5 + k * 2.6, e = lamp ? .30 : k < 1.6 ? .10 * k : .055 * k ** .8 + .03; A.set([p.x, p.z, h, e], i * 4); c.set(col); K.set([c.r, c.g, c.b], i * 3); }); g.setAttribute("aA", new THREE.InstancedBufferAttribute(A, 4)); g.setAttribute("aC", new THREE.InstancedBufferAttribute(K, 3)); g.instanceCount = n;
  const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ blending: THREE.AdditiveBlending, transparent: true, depthTest: false, depthWrite: false, side: THREE.DoubleSide, toneMapped: false, vertexShader: "attribute vec4 aA; attribute vec3 aC; varying vec2 d; varying vec3 c; varying vec2 k; void main(){ float R=aA.z*7.; d=position.xy*R; c=aC; k=aA.zw; gl_Position=vec4((aA.xy+d)/500.,0.,1.); }",
    fragmentShader: "varying vec2 d; varying vec3 c; varying vec2 k; void main(){ float q=dot(d,d),h=k.x,R=h*7.; float e=h*h*h/pow(q+h*h,1.5); float w=max(0.,1.-q*q/(R*R*R*R)); gl_FragColor=vec4(c*k.y*e*w*w,1.); }" })); m.frustumCulled = false; const s = new THREE.Scene(); s.add(m); const cam = new THREE.Camera(), old = renderer.getClearColor(new THREE.Color()), al = renderer.getClearAlpha(); renderer.setRenderTarget(rt); renderer.setClearColor(new THREE.Color(.012, .010, .011), 1); renderer.clear(); const ac = renderer.autoClear; renderer.autoClear = false; renderer.render(s, cam); renderer.autoClear = ac; renderer.setRenderTarget(null); renderer.setClearColor(old, al); return rt.texture;
}
export async function loadMaterials() { // scanned surfaces, two layers each: colour detail, then normal + roughness
  const S = 1024, d = new Uint8Array(S * S * 4 * 8), c = document.createElement("canvas"); c.width = c.height = S; const x = c.getContext("2d", { willReadFrequently: true }); await Promise.all((window.MATS || []).map((s, i) => new Promise((ok, no) => { const m = new Image(); m.onload = () => { x.drawImage(m, 0, 0); d.set(x.getImageData(0, 0, S, S).data, i * S * S * 4); ok(); }; m.onerror = () => no(new Error("materials.js is damaged")); m.src = s; }))); window.MATS = null;
  const t = new THREE.DataArrayTexture(d, S, S, 8); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.anisotropy = 8; t.needsUpdate = true; return t;
}

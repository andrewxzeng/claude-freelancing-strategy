// Car bodies: one smooth shell per model, with glass, lights, seams and markings drawn on it by the shader.
import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { U, patch } from "./world.js";
export const carU = { brake: { value: 0 }, deco: { value: null } };

// Curves run front to back: [distance from the middle, value].
const SEDAN = { H: 2.4, R: .335, A: .392, wf: 1.42, wb: -1.4, ws: [1.24, .42], rg: [-1.12, -1.86], sg: [-1.42, 1.02], pillar: -.13, tail: [.75, .9], door: [.98, -.13, -1.08],
  top: [[2.4, .69], [2.32, .755], [2.1, .815], [1.7, .885], [1.24, .955], [.84, 1.17], [.42, 1.36], [.05, 1.435], [-.45, 1.45], [-.9, 1.41], [-1.2, 1.335], [-1.55, 1.185], [-1.88, 1.075], [-2.15, 1.06], [-2.32, 1.03], [-2.4, .97]],
  belt: [[2.4, .64], [2.2, .73], [1.8, .8], [1.24, .885], [0, .93], [-1.2, .965], [-1.9, .985], [-2.25, .97], [-2.4, .9]] };
const SUV = { H: 2.32, R: .365, A: .43, wf: 1.38, wb: -1.36, ws: [1.18, .52], rg: [-1.86, -2.2], sg: [-1.9, 1.0], pillar: -.12, tail: [.86, 1.08], door: [.98, -.12, -1.05],
  top: [[2.32, .84], [2.24, .92], [2, .975], [1.6, 1.03], [1.18, 1.075], [.86, 1.32], [.52, 1.55], [.1, 1.655], [-.5, 1.68], [-1.2, 1.66], [-1.7, 1.615], [-1.88, 1.56], [-2.05, 1.38], [-2.2, 1.16], [-2.28, 1.06], [-2.32, .98]],
  belt: [[2.32, .78], [2.1, .89], [1.7, .95], [1.18, 1.0], [0, 1.03], [-1.2, 1.06], [-1.9, 1.08], [-2.2, 1.04], [-2.32, .92]] };
const wide = (H) => [[H, .66], [H - .05, .75], [H - .16, .83], [H - .4, .885], [H - .9, .915], [0, .92], [-H + .7, .918], [-H + .35, .892], [-H + .14, .845], [-H + .04, .78], [-H, .7]];
const low = (H) => [[H, .27], [H - .3, .2], [0, .2], [-H + .4, .22], [-H, .31]];
function curve(p) { // smooth, never overshooting
  p = [...p].sort((a, b) => a[0] - b[0]); const n = p.length, d = [], m = []; for (let i = 0; i < n - 1; i++) d.push((p[i + 1][1] - p[i][1]) / (p[i + 1][0] - p[i][0]));
  for (let i = 0; i < n; i++) m.push(i === 0 ? d[0] : i === n - 1 ? d[n - 2] : d[i - 1] * d[i] <= 0 ? 0 : 2 * d[i - 1] * d[i] / (d[i - 1] + d[i]));
  return (x) => { x = Math.min(p[n - 1][0], Math.max(p[0][0], x)); let i = 0; while (i < n - 2 && x > p[i + 1][0]) i++; const h = p[i + 1][0] - p[i][0], t = (x - p[i][0]) / h, u = 1 - t; return p[i][1] * (1 + 2 * t) * u * u + m[i] * h * t * u * u + p[i + 1][1] * t * t * (3 - 2 * t) - m[i + 1] * h * t * t * u; };
}
function shell(K, NZ, LO, UP, TOP) {
  const top = curve(K.top), belt = curve(K.belt), w = curve(wide(K.H)), lo = curve(low(K.H)), roof = Math.max(...K.top.map((p) => p[1])), half = [];
  const ring = (z) => { const T = top(z), b = Math.min(belt(z), T - .02), W = w(z), y0 = lo(z), k = Math.min(1, (T - b) / (roof - b)), r = [];
    for (let i = 0; i <= LO; i++) { const t = i / LO, y = y0 + (b - y0) * t, bulge = 1 - .075 * Math.pow(Math.abs(t - .55) / .55, 2.4) - .02 * Math.exp(-Math.pow((t - .3) / .13, 2)); r.push([W * bulge - (t < .08 ? .03 * (1 - t / .08) : 0), y, t - 1]); }
    const x0 = r[LO][0], xe = x0 - .045 - .2 * k, ye = b + (T - b) * (.55 + .32 * k); for (let i = 1; i <= UP; i++) { const t = i / UP; r.push([x0 + (xe - x0) * (t * .8 + .2 * t * t) - .03 * Math.sin(Math.min(1, t * 4) * Math.PI) * k * (t < .25 ? 1 : 0), b + (ye - b) * t, t]); }
    for (let i = 1; i <= TOP; i++) { const a = i / TOP * Math.PI / 2; r.push([xe * Math.pow(Math.cos(a), .82), ye + (T - ye) * Math.pow(Math.sin(a), .8), 1 + i / TOP]); } return r; };
  const rows = []; for (let i = 0; i <= NZ; i++) { const z = -K.H * Math.cos(Math.PI * (.12 * (i / NZ) + .88 * i / NZ)) ; const e = i / NZ * 2 - 1, zz = K.H * (e * .62 + .38 * Math.sin(e * Math.PI / 2)); rows.push([zz, ring(zz)]); }
  const cap = (z, dir) => { const r = ring(z), cy = (r[0][1] + top(z)) / 2, o = []; for (const s of [.985, .94, .85, .7, .5, .25, 0]) o.push([z + dir * .055 * Math.pow(1 - Math.pow(s, 6), .5), r.map(([x, y, q]) => [x * s, y, q])]); return o; };
  const all = [...cap(-K.H, -1).reverse(), ...rows, ...cap(K.H, 1)], n = all[0][1].length, P = [], S = [], I = [];
  for (const [z, r] of all) { for (let j = 0; j < n; j++) { P.push(r[j][0], r[j][1], z); S.push(r[j][2]); } for (let j = n - 2; j >= 0; j--) { P.push(-r[j][0], r[j][1], z); S.push(r[j][2]); } }
  const M = 2 * n - 1; for (let i = 0; i < all.length - 1; i++) for (let j = 0; j < M - 1; j++) { const a = i * M + j, b = a + 1, c = a + M, d = c + 1; I.push(a, b, c, b, d, c); }
  const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(P, 3)); g.setAttribute("aSh", new THREE.Float32BufferAttribute(S, 1)); g.setIndex(I); g.computeVertexNormals();
  // Point the surface outwards.
  const N = g.attributes.normal, mid = Math.floor(all.length / 2) * M + 4; if (N.getX(mid) < 0) { for (let i = 0; i < I.length; i += 3) [I[i], I[i + 1]] = [I[i + 1], I[i]]; g.setIndex(I); g.computeVertexNormals(); }
  return g;
}
const f = (x) => (x < 0 ? `(${Number(x).toFixed(4)})` : Number(x).toFixed(4));
function shader(K, mode) { // mode: 0 whole car, 1 body with holes for real glass, 2 the glass itself
  const y = K.tail, up = K === SUV ? .15 : 0;
  return /* glsl */`
  vec3 p=vL; float ax=abs(p.x), s=vSh, e=.0015+fwidth(p.z)*.7+fwidth(p.y)*.35, ex=.0015+fwidth(ax)*.8+fwidth(p.y)*.35; bool back=!gl_FrontFacing;
  float dW=min(length(vec2(p.z-${f(K.wf)},p.y-${f(K.R)})),length(vec2(p.z-${f(K.wb)},p.y-${f(K.R)}))); bool side=s<0.&&abs(p.z)<${f(K.H - .02)};
  if(side&&dW<${f(K.A)}) discard;
  float es=fwidth(s)+.004;
  float sg=band(s,.1,.86,es)*band(p.z,${f(K.sg[0])}+.32*max(s,0.)*${K === SUV ? ".35" : "1."},${f(K.sg[1])}-.5*max(s,0.),e), pil=band(p.z,${f(K.pillar - .045)},${f(K.pillar + .045)},e)${K === SUV ? "+band(p.z,-1.17,-1.08,e)" : "+band(p.z,-1.12,-1.09,e)"};
  float fg=band(s,1.09,3.,es)*band(p.z,${f(K.ws[1])},${f(K.ws[0] - .05)},e), rg=band(s,1.12,3.,es)*band(p.z,${f(K.rg[1])},${f(K.rg[0])},e);
  float frame=max(band(s,.05,.93,es)*band(p.z,${f(K.sg[0] - .05)}+.32*max(s,0.)*${K === SUV ? ".35" : "1."},${f(K.sg[1] + .05)}-.5*max(s,0.),e),max(band(s,1.04,3.,es)*band(p.z,${f(K.ws[1] - .035)},${f(K.ws[0] + .02)},e),band(s,1.06,3.,es)*band(p.z,${f(K.rg[1] - .03)},${f(K.rg[0] + .03)},e)));
  float glass=max(sg*(1.-clamp(pil,0.,1.)),max(fg,rg));
  ${mode === 2 ? `if(glass<.5) discard; albedo=vec3(.012,.016,.018); rough=.03; diffuseColor.a=${"mix(.42,.6,rg)"}; if(rg>.5){ float w=1.-smoothstep(.0,.003+fwidth(p.y),abs(fract(p.y*28.)-.5)/28.); albedo+=w*.05; }` : `
  ${mode === 1 ? "if(glass>.5) discard;" : ""}
  albedo=vI; rough=.3; metal=0.; bool taxi=vI.r>.8&&vI.b<.05;
  if(!taxi){ metal=.45; rough=.32; }
  // Shut lines
  float ln=0.; bool lowS=s<.06; if(lowS&&p.y>.31){ ln=max(ln,1.-smoothstep(.0025,.0025+e,abs(p.z-${f(K.door[0])}-.06*(p.y-.6)))); ln=max(ln,1.-smoothstep(.0025,.0025+e,abs(p.z-${f(K.door[1])}))); ln=max(ln,(1.-smoothstep(.0025,.0025+e,abs(p.z-${f(K.door[2])}+.22*smoothstep(.62,.35,p.y)*-1.)))*step(${f(K.A)}+.03,dW)); }
  if(side&&p.z<${f(K.door[0])}&&p.z>${f(K.door[2])}) ln=max(ln,1.-smoothstep(.0025,.0025+e,abs(p.y-.31)));
  if(s>1.&&p.z>${f(K.ws[0])}) { ln=max(ln,(1.-smoothstep(.02,.02+es,abs(s-1.12)*1.2))*step(p.z,${f(K.H - .2)})*.8); }
  if(s>1.&&p.z<${f(K.rg[1] - .02)}&&p.z>${f(-K.H + .06)}) ln=max(ln,1.-smoothstep(.015,.015+es,abs(s-1.13)));
  bool rear=p.z<${f(-K.H + .03)}, nose=p.z>${f(K.H - .12)};
  if(rear){ ln=max(ln,(1.-smoothstep(.003,.003+ex,abs(p.y-.6)))*step(ax,.66)); ln=max(ln,(1.-smoothstep(.003,.003+ex,abs(ax-.66)))*step(.6,p.y)); ln=max(ln,1.-smoothstep(.003,.003+ex,abs(p.y-.47))*1.); }
  // Pressed crease along the doors
  if(side){ float c=p.y-(.70+${f(up)}+.035*p.z*-1.); tilt.y+=(smoothstep(.03,.0,abs(c-.012))-smoothstep(.05,.0,abs(c+.02)))*.28; float c2=p.y-.42; tilt.y-=smoothstep(.05,0.,abs(c2))*.22; }
  // Livery
  if(taxi&&side&&abs(p.z)<2.3){ vec2 q=vec2(p.x>0.?.5-p.z/4.8:.5+p.z/4.8,(p.y-.2)/.8); vec4 t=texture2D(uDeco,q); albedo=mix(albedo,t.rgb/max(t.a,.01),t.a); }
  albedo*=1.-.93*clamp(ln,0.,1.);
  float lip=side?1.-smoothstep(${f(K.A + .008)},${f(K.A + .01)}+e,dW):0.; ${K === SUV ? `lip=side?1.-smoothstep(${f(K.A + .05)},${f(K.A + .052)}+e,dW):0.;` : ""} albedo=mix(albedo,vec3(.015),lip); rough=mix(rough,.6,lip);
  float sill=1.-smoothstep(.262,.262+e,p.y); if(side){ albedo=mix(albedo,vec3(.014),sill); rough=mix(rough,.6,sill); }
  // Window surrounds and glass
  albedo=mix(albedo,vec3(.012),frame); rough=mix(rough,.35,frame); float chrome=band(s,.035,.065,es*.5)*band(p.z,${f(K.sg[0] - .05)},${f(K.sg[1] + .04)},e); albedo=mix(albedo,vec3(.55),chrome); metal=mix(metal,1.,chrome); rough=mix(rough,.18,chrome);
  ${mode === 0 ? "albedo=mix(albedo,vec3(.012,.016,.02),glass); rough=mix(rough,.04,glass); metal=mix(metal,0.,max(frame,glass)); emis+=glass*vec3(.012,.011,.01)*uNight;" : ""}
  if(uWet>.5){ vec2 bq=(side?p.zy:p.xz)*46.; float bf=1.-smoothstep(.15,.5,max(fwidth(bq.x),fwidth(bq.y))); if(bf>.01){ vec3 bh=h3(floor(bq)+(side?17.:3.)); vec2 bd=fract(bq)-.5-(bh.xy-.5)*.5; float br=.10+.22*bh.z, on_=(1.-smoothstep(br*.75,br,length(bd)))*step(.35,bh.x)*bf; tilt+=bd/br*on_*.55; rough=mix(rough,.03,on_); albedo*=1.-.25*on_; } }
  float on=mix(.45,1.,uNight);
  // Tail lights: smoked red lens, bright C-shaped tube, brake row, reversing lamp
  if(p.z<${f(-K.H + .33)}&&s<1.1){ float yl=${f(y[0])}+.03*smoothstep(.4,.8,ax), yh=${f(y[1])}+.015*ax; float in_=max(smoothstep(.40,.41+ex,ax),0.)*band(p.y,yl,yh,ex)*smoothstep(${f(-K.H + .32)},${f(-K.H + .27)},p.z+.35*abs(p.y-${f((y[0] + y[1]) / 2)}));
    if(in_>.001){ float v=(p.y-yl)/(yh-yl); vec3 lens=vec3(.17,.004,.006)*(.7+.3*sin(ax*260.)*(1.-smoothstep(.002,.01,ex))); float tube=max(max(band(v,.10,.24,.03),band(v,.76,.9,.03))*step(.44,ax),band(ax,.44,.475,ex)*band(v,.1,.9,.03)); float row=band(v,.40,.60,.04)*step(.5,ax)*(.5+.5*smoothstep(.2,.5,abs(fract(ax*38.)-.5)*2.)); float rev=band(ax,.50,.60,ex)*band(v,.38,.62,.04);
      albedo=mix(albedo,lens,in_); rough=mix(rough,.06,in_); metal*=1.-in_; emis+=in_*(vec3(1.,.012,.010)*(tube*1.7*on+row*(uBrake*3.2+.12)+.05*on)+vec3(.03)*rev); } }
  if(rear){ float strip=band(p.y,${f(y[0] + .055)},${f(y[0] + .075)},ex)*step(ax,.405); albedo=mix(albedo,vec3(.6),strip); metal=mix(metal,1.,strip);
    float nook=band(ax,-1.,.30,ex)*band(p.y,.615,.745,ex); albedo=mix(albedo,albedo*.45,nook); 
    float dif=1.-smoothstep(.40,.40+ex,p.y+.05*smoothstep(.3,.7,ax)); albedo=mix(albedo,vec3(.016),dif); rough=mix(rough,.6,dif); metal*=1.-dif;
    float refl=band(ax,.52,.72,ex)*band(p.y,.425,.45,ex); albedo=mix(albedo,vec3(.5,.01,.01),refl); emis+=refl*vec3(.12,.0,.0); }
  // Nose: headlights, grille, lower intake
  if(p.z>${f(K.H - .42)}&&s<1.25){ float yl=${f(.545 + up)}+.05*smoothstep(.45,.85,ax), yh=${f(.655 + up)}+.06*smoothstep(.45,.85,ax); float in_=smoothstep(.43,.44+ex,ax)*band(p.y,yl,yh,ex)*smoothstep(${f(K.H - .4)},${f(K.H - .34)},p.z);
    if(in_>.001){ float v=(p.y-yl)/(yh-yl); float drl=max(band(v,.08,.2,.04),band(ax,.445,.47,ex)*step(v,.8)); float d1=length(vec2(ax-.57,(v-.58)*.1)),d2=length(vec2(ax-.69,(v-.58)*.1)); float lamp=max(1.-smoothstep(.028,.034,d1),1.-smoothstep(.028,.034,d2)); float ringL=max(band(d1,.034,.042,.002),band(d2,.034,.042,.002));
      albedo=mix(albedo,mix(vec3(.03),vec3(.5),ringL),in_); rough=mix(rough,.05,in_); emis+=in_*vec3(1.,.95,.86)*(drl*2.2+lamp*6.*uNight+lamp*.4); } }
  if(nose){ float g=band(p.y,.27,.47+${f(up)},ex)*(1.-smoothstep(.50,.50+ex,ax+.35*abs(p.y-.38))); float sl=band(fract(p.y*26.),.18,.5,.04+ex*26.); albedo=mix(albedo,mix(vec3(.006),vec3(.05),sl),g); rough=mix(rough,.4,g); metal*=1.-g; float bar=band(p.y,${f(.575 + up)},${f(.605 + up)},ex)*step(ax,.43); albedo=mix(albedo,vec3(.02),bar); float cr=band(p.y,${f(.607 + up)},${f(.617 + up)},ex)*step(ax,.43); albedo=mix(albedo,vec3(.6),cr); metal=mix(metal,1.,cr); }
  if(back){ albedo=vec3(.02); rough=.95; metal=0.; emis=vec3(0.); }`}`;
}
const VERT = "vL=position; vSh=aSh; vI=vec3(.96,.55,.0);\n#ifdef USE_INSTANCING_COLOR\n vI=instanceColor;\n#endif", ATTR = "attribute float aSh; varying float vSh; varying vec3 vL,vI;";
export function shellMaterial(K, mode, fancy) {
  const o = { side: THREE.DoubleSide, envMapIntensity: mode === 2 ? 1.5 : 1.25 }, m = mode === 2 ? new THREE.MeshStandardMaterial({ ...o, transparent: true, depthWrite: false, side: THREE.FrontSide }) : fancy ? new THREE.MeshPhysicalMaterial({ ...o, clearcoat: 1, clearcoatRoughness: .04 }) : new THREE.MeshStandardMaterial(o);
  m.userData.uniforms = { uDeco: carU.deco, uBrake: fancy ? carU.brake : { value: .1 } }; return patch(m, ATTR, VERT, "varying float vSh; varying vec3 vL,vI; uniform sampler2D uDeco; uniform float uBrake;", shader(K, mode), true);
}
export function livery() {
  const c = document.createElement("canvas"); c.width = 4096; c.height = 680; const x = c.getContext("2d"), X = (z) => (.5 - z / 4.8) * 4096, Y = (y) => 680 - (y - .2) / .8 * 680; x.fillStyle = "#0c0c0c"; x.textBaseline = "middle"; x.textAlign = "center"; // the front of the car is on the left
  const s = 98; x.font = `900 ${s}px 'Arial Black',Arial,sans-serif`; const cx = X(.31), cy = Y(.58); x.textAlign = "right"; x.fillText("NYC", cx - 96, Y(.585)); x.beginPath(); x.arc(cx, cy, 66, 0, 7); x.fill(); x.fillStyle = "#f7b500"; x.font = "900 96px 'Arial Black',Arial,sans-serif"; x.textAlign = "center"; x.fillText("T", cx, cy + 5); x.fillStyle = "#0c0c0c"; x.textAlign = "left"; x.fillText("AXI", cx + 76, Y(.585)); x.textAlign = "center";
  x.font = "800 78px Arial,sans-serif"; x.fillText("7N42", X(-.62), Y(.6)); x.font = "600 27px Arial,sans-serif"; x.fillText("nyc.gov/taxi  ·  Dial 311", X(-.55), Y(.5));
  for (let i = 0; i < 46; i++) for (let j = 0; j < 2; j++) if ((i + j) % 2) x.fillRect(X(.93) + i * 38, Y(.4) + j * 19, 38, 19);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 16; t.premultiplyAlpha = false; carU.deco.value = t; return t;
}

const paint = (g, r, gg, b, e = 0) => { g = g.index ? g.toNonIndexed() : g; const n = g.attributes.position.count, a = new Float32Array(n * 4); for (let i = 0; i < n; i++) a.set([r, gg, b, e], i * 4); g.setAttribute("aK", new THREE.BufferAttribute(a, 4)); g.deleteAttribute("uv"); return g; };
const soft = (w, h, d, r, x, y, z, ...k) => { const s = new THREE.Shape(), a = w / 2 - r, b = h / 2 - r; s.absarc(a, b, r, 0, Math.PI / 2); s.absarc(-a, b, r, Math.PI / 2, Math.PI); s.absarc(-a, -b, r, Math.PI, Math.PI * 1.5); s.absarc(a, -b, r, Math.PI * 1.5, Math.PI * 2); const v = Math.min(r * .6, d * .3), g = new THREE.ExtrudeGeometry(s, { depth: d - 2 * v, bevelEnabled: true, bevelSize: 0, bevelThickness: v, bevelSegments: 1, curveSegments: 5 }); g.translate(0, 0, -(d - 2 * v) / 2); return paint(g.translate(x, y, z), ...k); };
// Wheel facing +x, centred on its axle.
export function wheel(R, fine) {
  const n = fine ? 56 : 18, w = .105, out = [], prof = [[R * .69, -w], [R * .9, -w * 1.08], [R * .975, -w * .95], [R, -w * .7], [R, w * .7], [R * .975, w * .95], [R * .9, w * 1.08], [R * .69, w]];
  const lathe = (p, seg, ...k) => paint(new THREE.LatheGeometry(p.map(([r, y]) => new THREE.Vector2(r, y)), seg).rotateZ(-Math.PI / 2), ...k);
  out.push(lathe(prof, n, .014, .014, .015)); if (fine) for (const x of [-.05, 0, .05]) out.push(paint(new THREE.TorusGeometry(R + .0005, .0035, 4, n).rotateY(Math.PI / 2).translate(x, 0, 0), .003, .003, .003));
  out.push(lathe([[R * .6, -w * .9], [R * .64, w * .7], [R * .7, w], [R * .715, w * .98]], n, .5, .51, .53)); out.push(paint(new THREE.CylinderGeometry(R * .5, R * .5, .02, n).rotateZ(Math.PI / 2).translate(.0, 0, 0), .16, .16, .17)); out.push(paint(new THREE.CylinderGeometry(R * .66, R * .66, .01, n).rotateZ(Math.PI / 2).translate(-.05, 0, 0), .01, .01, .01));
  for (let i = 0; i < 5; i++) for (const k of fine ? [-1, 1] : [0]) { const s = new THREE.Shape(); const a = fine ? .017 : .035; s.moveTo(-a * 1.3, .03); s.lineTo(a * 1.3, .03); s.lineTo(a, R * .68); s.lineTo(-a, R * .68); const g = new THREE.ExtrudeGeometry(s, { depth: .022, bevelEnabled: fine, bevelSize: .005, bevelThickness: .006, bevelSegments: 2 }); g.translate(k * .012, 0, w * .55); g.rotateZ(i * Math.PI * .4 + k * .13); g.rotateY(Math.PI / 2); out.push(paint(g, .56, .57, .59)); }
  out.push(paint(new THREE.CylinderGeometry(.034, .046, .04, 18).rotateZ(-Math.PI / 2).translate(w * .72, 0, 0), .08, .08, .085)); if (fine) for (let i = 0; i < 5; i++) { const a = (i + .5) * Math.PI * .4; out.push(paint(new THREE.CylinderGeometry(.008, .008, .02, 6).rotateZ(Math.PI / 2).translate(w * .75, Math.cos(a) * .06, Math.sin(a) * .06), .3, .3, .3)); }
  return mergeGeometries(out);
}
function extras(K, fine) { // mirrors, handles, wheel housings, underside, plate, wipers, exhaust. Red below zero means body colour.
  const g = [], by = K === SUV ? 1.0 : .9, well = (z) => { for (const s of [-1, 1]) g.push(paint(new THREE.CylinderGeometry(K.A + .012, K.A + .012, .42, fine ? 32 : 14, 1, true, Math.PI * .0, Math.PI * 2).rotateZ(Math.PI / 2).translate(s * .69, K.R, z), .008, .008, .009)); }; well(K.wf); well(K.wb);
  g.push(soft(1.5, .1, K.H * 2 - .25, .03, 0, .25, 0, .008, .008, .009)); for (const s of [-1, 1]) {
    const m = new THREE.SphereGeometry(1, fine ? 22 : 9, fine ? 14 : 6); m.scale(.105, .07, .06); m.translate(s * 1.0, by + .1, .82); g.push(paint(m, -1, 0, 0)); g.push(paint(new THREE.CylinderGeometry(.012, .02, .12, 6).rotateZ(s * 1.0).translate(s * .9, by + .06, .84), .01, .01, .01)); g.push(soft(.15, .09, .006, .03, s * 1.0, by + .1, .762, .035, .045, .06)); g.push(soft(.05, .012, .01, .004, s * 1.05, by + .085, .878, 1, .4, .02, .5));
    if (fine) for (const z of K.door.slice(1)) { const h = new THREE.CapsuleGeometry(.0135, .13, 4, 10); h.rotateX(Math.PI / 2); h.translate(s * .925, K === SUV ? .9 : .8, z + .14); g.push(paint(h, -1, 0, 0)); }
    g.push(paint(new THREE.CylinderGeometry(.034, .034, .09, 18, 1, true).rotateX(Math.PI / 2).translate(s * .5, .315, -K.H - .035), .5, .5, .52)); }
  g.push(soft(.36, .17, .012, .012, 0, .685, -K.H - .062, .78, .55, .1)); if (fine) { for (const s of [0, 1]) { const w = new THREE.BoxGeometry(.6, .008, .012); w.rotateZ(.05); w.translate(.3 - s * .62, K.ws[0] > 1.2 ? .985 : 1.1, K.ws[0] - .02); g.push(paint(w, .01, .01, .01)); } const fin = new THREE.ConeGeometry(.05, .09, 12); fin.scale(.35, 1, 1.5); fin.translate(0, Math.max(...K.top.map((p) => p[1])) + .035, -.95); g.push(paint(fin, -1, 0, 0)); }
  return mergeGeometries(g);
}
export const models = { sedan: SEDAN, suv: SUV };
export function trafficCar(K) { const w = wheel(K.R, false), parts = [extras(K, false)]; for (const z of [K.wf, K.wb]) for (const s of [-1, 1]) { const q = w.clone(); if (s < 0) q.rotateY(Math.PI); parts.push(q.translate(s * .8, K.R, z)); } return { body: shell(K, 46, 7, 5, 6), dark: mergeGeometries(parts), L: K.H * 2 + .1 }; }
export function heroTaxi(prop) {
  const K = SEDAN, G = new THREE.Group(), geo = shell(K, 190, 26, 16, 20), add = (g, m, to = G) => { const o = new THREE.Mesh(g, m); o.castShadow = true; o.frustumCulled = false; to.add(o); return o; }, trim = prop({ roughness: .32, metalness: .25 });
  const own = (g) => { const a = g.attributes.aK; for (let i = 0; i < a.count; i++) if (a.getX(i) < 0) a.setXYZW(i, .92, .5, .003, 0); return g; };
  add(geo, shellMaterial(K, 1, true)); const glass = add(geo, shellMaterial(K, 2, true)); glass.castShadow = false; glass.renderOrder = 5; add(own(extras(K, true)), trim);
  const cloth = [.035, .036, .04], cabin = [soft(1.5, .06, 2.7, .02, 0, .36, -.35, .012, .012, .013), soft(1.44, .2, .42, .07, 0, .86, 1.02, .02, .02, .022), soft(.34, .22, .5, .05, 0, .55, .55, .02, .02, .022), soft(.24, .15, .02, .02, 0, .93, .79, .012, .016, .02), soft(.3, .1, .02, .02, .37, .93, .8, .012, .014, .016)];
  const seat = (x, z) => { const b = soft(.5, .62, .15, .09, 0, 0, 0, ...cloth); b.rotateX(-.2); b.translate(x, .82, z - .27); cabin.push(b, soft(.5, .16, .5, .06, x, .53, z, ...cloth)); const h = soft(.26, .17, .09, .06, 0, 0, 0, ...cloth); h.translate(x, 1.21, z - .37); cabin.push(h); }; seat(.37, .1); seat(-.37, .1); cabin.push(soft(1.3, .16, .5, .06, 0, .53, -.95, ...cloth)); const bk = soft(1.3, .58, .14, .09, 0, 0, 0, ...cloth); bk.rotateX(-.35); cabin.push(bk.translate(0, .8, -1.25)); for (const x of [-.42, 0, .42]) cabin.push(soft(.24, .13, .08, .05, x, 1.1, -1.36, ...cloth)); cabin.push(soft(.24, .06, .02, .025, 0, 1.27, .5, .01, .01, .01), soft(1.25, .5, .015, .04, 0, .85, -.42, .03, .03, .034));
  add(mergeGeometries(cabin), prop({ roughness: .9 })); const steer = new THREE.Group(); steer.position.set(.37, .94, .66); steer.rotation.x = -.42; G.add(steer); const wheelRing = new THREE.Group(); steer.add(wheelRing); add(mergeGeometries([paint(new THREE.TorusGeometry(.18, .015, 10, 36), .015, .015, .016), soft(.34, .035, .02, .012, 0, 0, 0, .03, .03, .032), soft(.13, .1, .04, .03, 0, 0, 0, .03, .03, .032), soft(.03, .17, .02, .01, 0, -.09, 0, .03, .03, .032)]), prop({ roughness: .6 }), wheelRing);
  const man = [paint(new THREE.CapsuleGeometry(.17, .32, 6, 14).scale(1.2, 1, .75).translate(.37, .86, .0), .05, .075, .14), paint(new THREE.SphereGeometry(.1, 18, 14).scale(.9, 1.15, 1).translate(.37, 1.225, .03), .42, .27, .19), paint(new THREE.SphereGeometry(.108, 18, 10, 0, 7, 0, 1.5).rotateX(-.3).translate(.37, 1.245, .02), .02, .016, .013)]; for (const s of [-1, 1]) man.push(paint(new THREE.CapsuleGeometry(.042, .44, 4, 8).rotateX(1.2).translate(.37 + s * .17, .97, .32), .05, .075, .14)); const driver = add(mergeGeometries(man), prop({ roughness: .9 }));
  const wg = wheel(K.R, true), wm = prop({ roughness: .38, metalness: .55 }), wheels = []; for (const z of [K.wf, K.wb]) for (const s of [-1, 1]) { const hub = new THREE.Group(), spin = new THREE.Group(); hub.position.set(s * .805, K.R, z); if (s < 0) spin.scale.x = 1; hub.add(spin); G.add(hub); const w = add(wg, wm, spin); if (s < 0) w.rotation.y = Math.PI; wheels.push({ hub, spin, front: z > 0 }); }
  // Roof light and plate
  const text = (w, h, draw) => { const c = document.createElement("canvas"); c.width = w; c.height = h; draw(c.getContext("2d"), w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 16; return t; };
  const sign = text(1024, 224, (x, w, h) => { const g = x.createLinearGradient(0, 0, 0, h); g.addColorStop(0, "#fff4cf"); g.addColorStop(1, "#ffd778"); x.fillStyle = g; x.fillRect(0, 0, w, h); x.fillStyle = "#121212"; x.textAlign = "center"; x.textBaseline = "middle"; x.font = "900 180px 'Arial Black',Arial,sans-serif"; x.fillText("7N42", w / 2, h / 2 + 10); x.font = "800 38px Arial,sans-serif"; x.fillText("OFF", 120, 90); x.fillText("DUTY", 120, 134); x.fillText("OFF", w - 120, 90); x.fillText("DUTY", w - 120, 134); });
  add(soft(.78, .175, .2, .05, 0, 1.545, -.2, .95, .74, .3, 1.15), prop({ roughness: .3 })); add(soft(.84, .035, .24, .015, 0, 1.46, -.2, .012, .012, .012), prop()); for (const s of [-1, 1]) { const m = new THREE.Mesh(new THREE.PlaneGeometry(.7, .145), new THREE.MeshBasicMaterial({ map: sign })); m.material.color.setScalar(1.15); m.position.set(0, 1.545, -.2 + s * .103); if (s < 0) m.rotation.y = Math.PI; G.add(m); }
  const panel = (w, h, x0, y, z, map) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map })); m.material.color.setScalar(.5); m.position.set(x0, y, z); m.rotation.y = Math.PI; G.add(m); };
  panel(.22, .13, 0, .93, .778, text(512, 300, (x, w, h) => { x.fillStyle = "#101820"; x.fillRect(0, 0, w, h); x.strokeStyle = "#34475a"; x.lineWidth = 9; for (let i = -4; i < 14; i++) { x.beginPath(); x.moveTo(i * 58, 0); x.lineTo(i * 58 + 90, h); x.stroke(); x.beginPath(); x.moveTo(0, i * 46 + 40); x.lineTo(w, i * 46); x.stroke(); } x.strokeStyle = "#3b9dff"; x.lineWidth = 16; x.beginPath(); x.moveTo(300, h); x.lineTo(232, 60); x.stroke(); x.fillStyle = "#ffc21a"; x.beginPath(); x.arc(272, 200, 18, 0, 7); x.fill(); x.fillStyle = "#dce8f2"; x.font = "700 34px Arial"; x.fillText("7 Ave", 24, 48); }));
  panel(.28, .085, .37, .935, .788, text(560, 170, (x, w, h) => { x.fillStyle = "#07090b"; x.fillRect(0, 0, w, h); x.lineWidth = 8; for (const c of [100, 460]) { x.strokeStyle = "#7c8a96"; x.beginPath(); x.arc(c, 95, 66, 2.5, 6.9); x.stroke(); x.strokeStyle = "#ff5a2a"; x.beginPath(); x.moveTo(c, 95); x.lineTo(c - 40, 70); x.stroke(); } x.fillStyle = "#e8eef2"; x.textAlign = "center"; x.font = "700 60px Arial"; x.fillText("D", 280, 92); x.font = "600 24px Arial"; x.fillText("48°F", 280, 132); }));
  const plate = text(512, 256, (x, w, h) => { x.fillStyle = "#e9a92b"; x.fillRect(0, 0, w, h); x.fillStyle = "#12254a"; x.textAlign = "center"; x.textBaseline = "middle"; x.font = "800 40px Arial,sans-serif"; x.fillText("NEW YORK", w / 2, 34); x.fillText("TAXI", w / 2, 226); x.font = "800 128px 'Arial Narrow',Arial,sans-serif"; x.fillText("7N42C", w / 2, 132, 460); }); for (const s of [-1, 1]) { const m = new THREE.Mesh(new THREE.PlaneGeometry(.33, .15), new THREE.MeshStandardMaterial({ map: plate, roughness: .5, emissiveMap: plate, emissive: 0xffffff, emissiveIntensity: .3 })); m.position.set(0, s > 0 ? .5 : .685, s * (K.H + .0705)); if (s < 0) m.rotation.y = Math.PI; G.add(m); }
  G.userData = { glass, driver, wheels, wheelRing, spin: 0, steer: 0, wrap: 0 }; return G;
}

// Store signs, theatre marquees and the big animated screens.
import * as THREE from "three";
import { U, NOISE, patch, rand, quads } from "./world.js";
const C = window.CITY;
const V = (x, y, z) => new THREE.Vector3(x, y, z);
export function front(i) { const f = C.fronts[i], t = V(f[3], 0, -f[4]); return { b: f[0], o: V(f[1], 0, -f[2]), t, n: V(f[4], 0, f[3]), W: f[5], z: f[6] }; } // outward normal is the wall direction turned clockwise

const SERIF = "Georgia,'Times New Roman',serif", SANS = "'Segoe UI',Arial,sans-serif", HEAVY = "'Arial Black',Impact,sans-serif", SCRIPT = "'Brush Script MT','Segoe Script',cursive", SLAB = "Rockwell,'Courier New',serif";
// [match, background, letters, font, weight, text override, symbol]
const BRANDS = [
  [/^mcdonald/i, "#c8102e", "#ffc72c", SANS, 700, "McDonald's", "arches"], [/starbucks/i, "#0b0b0b", "#ffffff", SANS, 700, "STARBUCKS", "ring"], [/m&m/i, "#ffd400", "#5b2b12", HEAVY, 900, "m&m's WORLD"],
  [/hershey/i, "#4b1f12", "#f4e6d0", HEAVY, 900, "HERSHEY'S"], [/disney/i, "#0b1d51", "#ffffff", SCRIPT, 700, "Disney"], [/^h&m/i, "#ffffff", "#e50010", SCRIPT, 900, "H&M"], [/sephora/i, "#000", "#fff", SANS, 400, "SEPHORA"],
  [/levi/i, "#c41230", "#fff", SANS, 700, "Levi's"], [/old navy/i, "#0b2a5b", "#fff", SANS, 700, "OLD NAVY"], [/american eagle/i, "#101820", "#fff", SERIF, 700, "AMERICAN EAGLE"], [/hard rock/i, "#5a1a12", "#ffd9a0", SLAB, 700, "Hard Rock CAFE", "ring"],
  [/t-mobile/i, "#e20074", "#fff", SANS, 800, "T-Mobile"], [/verizon/i, "#fff", "#e60000", SANS, 800, "verizon"], [/^at&t/i, "#fff", "#009fdb", SANS, 700, "AT&T"], [/chase/i, "#fff", "#117aca", SANS, 800, "CHASE", "octagon"], [/bank of america/i, "#fff", "#c8102e", SANS, 700, "BANK OF AMERICA"], [/citi/i, "#fff", "#0a4b9b", SANS, 700, "citibank"], [/^td /i, "#1a8d3c", "#fff", SANS, 800, "TD Bank"],
  [/wells fargo/i, "#d71e28", "#ffcd41", SERIF, 700, "WELLS FARGO"], [/duane|walgreens/i, "#fff", "#1c3f95", SANS, 800], [/^cvs/i, "#fff", "#cc0000", SANS, 900, "CVS pharmacy"], [/swatch/i, "#fff", "#e2001a", SANS, 700, "swatch"], [/skechers/i, "#0b3a82", "#fff", SANS, 900, "SKECHERS"], [/^gap/i, "#0b2265", "#fff", SERIF, 400, "GAP"], [/aldo/i, "#fff", "#111", SANS, 700, "ALDO"],
  [/olive garden/i, "#f4efe2", "#5d6f1e", SCRIPT, 700, "Olive Garden"], [/applebee/i, "#fff", "#c8102e", SANS, 800, "Applebee's"], [/bubba gump/i, "#14406b", "#ffcf3f", SLAB, 700, "BUBBA GUMP"], [/popeyes/i, "#f26722", "#fff", SCRIPT, 700, "Popeyes"], [/raising cane/i, "#c8102e", "#fff", SCRIPT, 700, "Raising Cane's"], [/taco bell/i, "#4a1f7c", "#fff", SANS, 700, "TACO BELL"], [/dunkin/i, "#fff", "#ff671f", HEAVY, 900, "DUNKIN'"], [/burger king/i, "#f5ebdc", "#d62300", HEAVY, 900, "BURGER KING"], [/chipotle/i, "#451400", "#fff", SANS, 700, "CHIPOTLE"], [/shake shack/i, "#111", "#7fd14b", SANS, 500, "SHAKE SHACK"], [/wendy/i, "#c8102e", "#fff", SCRIPT, 700, "Wendy's"], [/subway/i, "#0b6b34", "#ffd200", HEAVY, 900, "SUBWAY"], [/five guys/i, "#fff", "#d21f2d", HEAVY, 900, "FIVE GUYS"], [/jollibee/i, "#d6001c", "#fff", HEAVY, 900, "Jollibee"], [/junior/i, "#fff", "#e0561d", SCRIPT, 700, "Junior's"], [/krispy/i, "#0a6b3d", "#fff", SCRIPT, 700, "Krispy Kreme"], [/7-eleven/i, "#fff", "#0a7a4b", SANS, 900, "7-ELEVEN"],
  [/nasdaq/i, "#062a4f", "#7fd8ff", SANS, 700, "Nasdaq"], [/champs/i, "#0c2d6b", "#fff", HEAVY, 900, "CHAMPS"], [/foot locker/i, "#fff", "#d8232a", HEAVY, 900, "Foot Locker"], [/sunglass/i, "#111", "#fff", SANS, 500, "sunglass hut"], [/lids/i, "#111", "#fff", HEAVY, 900, "LIDS"], [/express/i, "#111", "#fff", SANS, 700, "EXPRESS"], [/jd sports/i, "#111", "#fff", HEAVY, 900, "JD"], [/marriott/i, "#2b0f14", "#fff", SERIF, 700], [/hilton/i, "#0b2a5b", "#fff", SERIF, 500],
];
const brandOf = (n) => BRANDS.find((b) => b[0].test(n));

export function buildSigns(scene) {
  const names = [...new Set(C.shops.map((s) => s[0]))], SW = 512, SH = 128, PER = 256, pages = Math.ceil(names.length / PER);
  const data = new Uint8Array(4096 * 4096 * pages), cv = document.createElement("canvas"); cv.width = cv.height = 4096;
  const cx = cv.getContext("2d", { willReadFrequently: true }), slot = new Map(), ratio = new Map();
  for (let pg = 0; pg < pages; pg++) {
    cx.fillStyle = "#000"; cx.fillRect(0, 0, 4096, 4096); cx.textBaseline = "middle"; cx.fillStyle = cx.strokeStyle = "#fff";
    names.slice(pg * PER, pg * PER + PER).forEach((n, i) => {
      const b = brandOf(n), r = rand((n.length * 7919 + n.charCodeAt(0) * 104729 + n.charCodeAt(n.length - 1) * 31) % 9973 / 9973), x = (i % 8) * SW, y = Math.floor(i / 8) * SH;
      const font = b ? b[3] : [SERIF, SANS, HEAVY, SCRIPT, SANS, SLAB][Math.floor(r() * 6)], wt = b ? b[4] : 700, sym = b && b[6]; let t = (b && b[5]) || (font === HEAVY || r() < .45 ? n.toUpperCase() : n);
      cx.save(); cx.beginPath(); cx.rect(x, y, SW, SH); cx.clip(); let px = 92; cx.font = `${wt} ${px}px ${font}`; let w = cx.measureText(t).width; const room = SW - 24 - (sym ? 112 : 0); if (w > room) { px = Math.max(34, px * room / w); cx.font = `${wt} ${px}px ${font}`; w = Math.min(room, cx.measureText(t).width); }
      let sx = 12; const cyy = y + SH / 2;
      if (sym === "arches") { cx.lineWidth = 13; for (const k of [0, 1]) { cx.beginPath(); cx.ellipse(x + 38 + k * 38, y + 112, 19, 92, 0, Math.PI, 0); cx.stroke(); } sx = 118; }
      if (sym === "ring") { cx.lineWidth = 9; cx.beginPath(); cx.arc(x + 58, cyy, 44, 0, 7); cx.stroke(); cx.beginPath(); cx.arc(x + 58, cyy, 26, 0, 7); cx.fill(); sx = 116; }
      if (sym === "octagon") { cx.lineWidth = 22; cx.strokeRect(x + 28, cyy - 30, 60, 60); sx = 116; }
      cx.fillText(t, x + sx, cyy + 4, room); cx.restore(); slot.set(n, [pg, (i % 8) / 8, 1 - (Math.floor(i / 8) + 1) / 32, Math.min(1, (sx + w + 12) / SW)]); ratio.set(n, (sx + w + 12) / SH);
    });
    const im = cx.getImageData(0, 0, 4096, 4096).data, o = pg * 4096 * 4096;
    for (let y = 0; y < 4096; y++) for (let x = 0, a = o + (4095 - y) * 4096, b = y * 16384; x < 4096; x++) data[a + x] = im[b + x * 4];
  }
  cv.width = 1;
  const tex = new THREE.DataArrayTexture(data, 4096, 4096, pages); tex.format = THREE.RedFormat; tex.minFilter = THREE.LinearMipmapLinearFilter; tex.magFilter = THREE.LinearFilter; tex.generateMipmaps = true; tex.anisotropy = 8; tex.needsUpdate = true;

  // One mesh for all lettering. aS: atlas rectangle and page; aBg.a: 0 floating letters, 1 light box, 2 marquee.
  const P = [], N = [], T = [], S = [], G = [], L = [], I = [], solid = [], light = [];
  const face = (o, r, up, w, h, s, bg, fg, mode, turn) => { // o: bottom-left corner, r and up: directions
    const k = P.length / 3, n = r.clone().cross(up), c = (a, b) => o.clone().addScaledVector(r, a).addScaledVector(up, b); for (const v of [c(0, 0), c(w, 0), c(w, h), c(0, h)]) { P.push(v.x, v.y, v.z); N.push(n.x, n.y, n.z); }
    T.push(...(turn ? [0, 1, 0, 0, 1, 0, 1, 1] : [0, 0, 1, 0, 1, 1, 0, 1])); const [A, B] = turn ? [h, w] : [w, h];
    for (let i = 0; i < 4; i++) { S.push(s[1], s[2], s[3] / 8, s[0]); G.push(bg.r, bg.g, bg.b, mode); L.push(fg.r, fg.g, fg.b, A / B); } I.push(k, k + 1, k + 2, k, k + 2, k + 3);
  };
  const UP = V(0, 1, 0), col = (c) => new THREE.Color(c);
  const boxq = (o, r, n, w, h, d, list) => { const c = (a, b, e) => { const v = o.clone().addScaledVector(r, a).addScaledVector(UP, b).addScaledVector(n, e); return [v.x, v.y, v.z]; }; list.push([c(0, 0, d), c(w, 0, d), c(w, h, d), c(0, h, d)], [c(w, 0, d), c(w, 0, 0), c(w, h, 0), c(w, h, d)], [c(0, 0, 0), c(0, 0, d), c(0, h, d), c(0, h, 0)], [c(0, h, d), c(w, h, d), c(w, h, 0), c(0, h, 0)], [c(0, 0, 0), c(w, 0, 0), c(w, 0, d), c(0, 0, d)]); };
  const PAL = [["#101010", "#fff4d8"], ["#f6f1e4", "#1b1b1b"], ["#8d1b1b", "#fff"], ["#123b2a", "#f3e2b0"], ["#14284b", "#fff"], ["#111", "#ff4fa0"], ["#111", "#53e0ff"], ["#2a1a10", "#ffb84d"], ["#fff", "#b3121d"], ["#f0b323", "#1b1b1b"], ["#111", "#7dff8a"]];
  const awn = { P: [], K: [] };
  C.shops.forEach(([n, kind, fi, a, w], i) => {
    const f = front(fi), r = rand(((i * 37 + n.length * 11) % 997 + 1) / 998), b = brandOf(n), pal = b ? [b[1], b[2]] : PAL[Math.floor(r() * PAL.length)], bg = col(pal[0]), fg = col(pal[1]), s = slot.get(n), at = (u, y, d) => f.o.clone().addScaledVector(f.t, u).addScaledVector(f.n, d).setY(y), rt = ratio.get(n);
    if (kind === "theatre") {
      const W = Math.min(w, 13), D = 3.2, h = 1.7, y = 4.1, l = a - W / 2, wb = col("#fff3d6"), bk = col("#16100c");
      boxq(at(l + .05, y + .02, .05), f.t, f.n, W - .1, h - .04, D - .04, solid);
      face(at(l, y, D + .06), f.t, UP, W, h, s, wb, bk, 2); face(at(l + W, y, D), f.n.clone().negate(), UP, D, h, s, wb, bk, 2); face(at(l, y, .06), f.n, UP, D, h, s, wb, bk, 2);
      light.push([at(a, 3, 2), 1.5, "#ffd9a0"]);
      if (f.z > 14) { const hh = Math.min(f.z - 7.5, rt * 1.25, 13), nn = col(["#b3121d", "#0d3b8c", "#5a0f7a", "#a8560b"][i % 4]), q = a + (i % 2 ? 1 : -1) * W * .32; boxq(at(q - .16, 7, .1), f.t, f.n, .32, hh, 1.5, solid); face(at(q + .18, 7, 1.62), f.n.clone().negate(), UP, 1.5, hh, s, nn, col("#fff1c4"), 1, true); face(at(q - .18, 7, .12), f.n, UP, 1.5, hh, s, nn, col("#fff1c4"), 1, true); }
      return;
    }
    let h = Math.min(1.25, w / rt * 1.08), W = Math.min(w, rt * h * 1.12); if (b && f.z > 9 && f.W > 9) { h *= 1.35; W = Math.min(w, W * 1.35); }
    const y = 3.95 + (1.1 - Math.min(h, 1.1)) / 2, mode = b || r() < .55 ? 1 : 0;
    if (mode) boxq(at(a - W / 2, y, .02), f.t, f.n, W, h, .2, solid);
    face(at(a - W / 2, y, mode ? .235 : .12), f.t, UP, W, h, s, bg, fg, mode); if (i % 2 === 0) light.push([at(a, 3, 2), .55, mode && bg.getHSL({}).l > .5 ? pal[0] : pal[1]]);
    if (r() < (kind === "hotel" ? .85 : .5) && f.z > 9) { // blade sign
      const tall = kind === "hotel" && f.z > 16, q = Math.min(f.W - .3, Math.max(.3, a + (r() < .5 ? 1 : -1) * W * .45)); if (tall) { const hh = Math.min(rt * 1.15, f.z - 8, 11); boxq(at(q - .12, 6.4, .15), f.t, f.n, .24, hh, 1.2, solid); face(at(q + .14, 6.4, 1.37), f.n.clone().negate(), UP, 1.2, hh, s, bg, fg, 1, true); face(at(q - .14, 6.4, .17), f.n, UP, 1.2, hh, s, bg, fg, 1, true); }
      else { const bw = 1.5, bh = Math.min(1.2, bw / rt * 1.5); boxq(at(q - .06, 5.5, .25), f.t, f.n, .12, bh, bw, solid); face(at(q + .08, 5.5, 1.77), f.n.clone().negate(), UP, bw, bh, s, bg, fg, 1); face(at(q - .08, 5.5, .27), f.n, UP, bw, bh, s, bg, fg, 1); } }
    if (kind === "food" && !b && r() < .5) { const l = a - Math.min(w, 5) / 2, e = a + Math.min(w, 5) / 2, k = col(["#6d1220", "#0f3d2c", "#14284b", "#1a1a1a", "#a3541a"][i % 5]).multiplyScalar(.7), q = (u, yy, d) => at(u, yy, d).toArray(); awn.P.push([q(l, 2.75, 1.5), q(e, 2.75, 1.5), q(e, 3.7, .06), q(l, 3.7, .06)], [q(l, 2.45, 1.5), q(e, 2.45, 1.5), q(e, 2.75, 1.5), q(l, 2.75, 1.5)]); for (let j = 0; j < 8; j++) awn.K.push(k.r, k.g, k.b); }
  });
  const g = new THREE.BufferGeometry(); for (const [k, v, n] of [["position", P, 3], ["normal", N, 3], ["uv", T, 2], ["aS", S, 4], ["aBg", G, 4], ["aFg", L, 4]]) g.setAttribute(k, new THREE.Float32BufferAttribute(v, n)); g.setIndex(I);
  const m = new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, roughness: .35 }); m.userData.uniforms = { uText: { value: tex } }; m.alphaTest = .3;
  patch(m, "attribute vec4 aS,aBg,aFg; varying vec4 vS,vBg,vFg; varying vec2 vT;", "vS=aS; vBg=aBg; vFg=aFg; vT=uv;", "precision highp sampler2DArray; uniform sampler2DArray uText; varying vec4 vS,vBg,vFg; varying vec2 vT;", /* glsl */`
    vec2 t=(vT-.5)*vec2(1.06,1.08)+.5; float ins=step(0.,t.x)*step(t.x,1.)*step(0.,t.y)*step(t.y,1.); float k=texture(uText,vec3(vS.xy+t*vec2(vS.z,1./32.),vS.w)).r*ins; k=smoothstep(.3,.7,k);
    if(vBg.a<.5) diffuseColor.a=k; float lum=dot(vBg.rgb,vec3(.33)); float e=mix(.35,1.,uNight);
    albedo=mix(vBg.rgb*.6,vFg.rgb*.6,k); emis=mix(vBg.rgb*(vBg.a>1.5?1.15:.45+.35*lum),vFg.rgb*(vBg.a>1.5?.05:1.75),k)*e;
    if(vBg.a>1.5){ vec2 b=vec2(vT.x*vFg.a*7.,vT.y*7.); float ed=1.-step(1.,b.y)*step(b.y,6.); vec2 bf=fract(b)-.5; float on=.55+.45*sin(uTime*5.+floor(b.x)*1.2+floor(b.y)*3.); emis=mix(emis,vec3(.05,.03,.02)+vec3(1.,.66,.28)*smoothstep(.36,.2,length(bf))*3.4*on*e,ed); }`);
  const text = new THREE.Mesh(g, m); scene.add(text);
  scene.add(new THREE.Mesh(quads(solid), patch(new THREE.MeshStandardMaterial({ color: 0x17181a, roughness: .5, metalness: .4, side: THREE.DoubleSide }), "", "", "", "")));
  const ag = quads(awn.P); ag.setAttribute("aCol", new THREE.Float32BufferAttribute(awn.K, 3)); scene.add(new THREE.Mesh(ag, patch(new THREE.MeshStandardMaterial({ side: THREE.DoubleSide }), "attribute vec3 aCol; varying vec3 vCol;", "vCol=aCol;", "varying vec3 vCol;", "albedo=vCol; rough=.9;")));
  return light;
}

/* ---------- Big screens ---------- */
const grad = (x, w, h, ...c) => { const g = x.createLinearGradient(0, 0, w * .4, h); c.forEach((k, i) => g.addColorStop(i / (c.length - 1), k)); x.fillStyle = g; x.fillRect(0, 0, w, h); };
const fit = (x, t, cx, cy, mw, mh, font, wt, color) => { let s = mh; x.font = `${wt} ${s}px ${font}`; const w = x.measureText(t).width; if (w > mw) s *= mw / w; x.font = `${wt} ${s}px ${font}`; x.textAlign = "center"; x.textBaseline = "middle"; x.fillStyle = color; x.fillText(t, cx, cy); return s; };
const ADS = [
  ["#ff2020", (x, w, h) => { grad(x, w, h, "#ff1a1a", "#c40010"); x.strokeStyle = "#fff"; x.lineWidth = h * .035; x.beginPath(); x.moveTo(0, h * .8); x.bezierCurveTo(w * .3, h * .62, w * .6, h * .98, w, h * .74); x.stroke(); fit(x, "Coca-Cola", w / 2, h * .42, w * .86, h * .42, SCRIPT, 700, "#fff"); }],
  ["#ffd75a", (x, w, h) => { grad(x, w, h, "#ffe14d", "#ff9d00"); const c = ["#e3171b", "#1b75bb", "#2ba84a", "#6b3a1e", "#ff7a00"], r = Math.min(w, h) * .2; for (let i = 0; i < 9; i++) { const a = (i * .618 % 1) * w, b = h * (.15 + (i * .37 % 1) * .7); x.fillStyle = c[i % 5]; x.beginPath(); x.arc(a, b, r, 0, 7); x.fill(); x.fillStyle = "rgba(255,255,255,.35)"; x.beginPath(); x.ellipse(a - r * .3, b - r * .4, r * .4, r * .2, -.5, 0, 7); x.fill(); fit(x, "m", a, b, r, r * 1.2, HEAVY, 900, "#fff"); } fit(x, "m&m's", w / 2, h / 2, w * .8, h * .34, HEAVY, 900, "#4a2412"); }],
  ["#3a6bff", (x, w, h) => { grad(x, w, h, "#02061c", "#0b2fa8", "#7a3cff"); x.fillStyle = "rgba(255,255,255,.12)"; x.beginPath(); x.roundRect(w * .36, h * .12, Math.min(w, h) * .32, h * .55, 24); x.fill(); fit(x, "SAMSUNG", w / 2, h * .8, w * .8, h * .16, SANS, 800, "#fff"); }],
  ["#40e080", (x, w, h) => { grad(x, w, h, "#02150b", "#0a7a3b", "#8fff6a"); fit(x, "WICKED", w / 2, h * .46, w * .86, h * .4, SERIF, 700, "#06140b"); fit(x, "GERSHWIN THEATRE", w / 2, h * .76, w * .6, h * .08, SANS, 600, "#eaffd8"); }],
  ["#ffc52e", (x, w, h) => { grad(x, w, h, "#ffcf2e", "#f7a600"); x.fillStyle = "#14100a"; x.beginPath(); x.arc(w / 2, h * .36, Math.min(w, h) * .24, 0, 7); x.fill(); x.fillStyle = "#ffcf2e"; for (let i = 0; i < 12; i++) { x.save(); x.translate(w / 2, h * .36); x.rotate(i * Math.PI / 6); x.fillRect(-3, -Math.min(w, h) * .27, 6, Math.min(w, h) * .1); x.restore(); } fit(x, "THE LION KING", w / 2, h * .78, w * .86, h * .2, HEAVY, 900, "#14100a"); }],
  ["#e0a93b", (x, w, h) => { grad(x, w, h, "#f0c564", "#b07b1c"); const s = Math.min(w, h) * .3; x.fillStyle = "#0d0a05"; x.beginPath(); for (let i = 0; i < 10; i++) { const r = i % 2 ? s * .42 : s, a = -Math.PI / 2 + i * Math.PI / 5; x.lineTo(w / 2 + Math.cos(a) * r, h * .4 + Math.sin(a) * r); } x.fill(); fit(x, "HAMILTON", w / 2, h * .82, w * .84, h * .2, SERIF, 700, "#0d0a05"); }],
  ["#ff2d8d", (x, w, h) => { grad(x, w, h, "#ff0080", "#ff5fb0"); fit(x, "T Mobile", w / 2, h * .42, w * .8, h * .36, SANS, 800, "#fff"); fit(x, "5G", w / 2, h * .78, w * .4, h * .2, SANS, 800, "#fff"); }],
  ["#38b6ff", (x, w, h) => { grad(x, w, h, "#001a33", "#003a70"); x.strokeStyle = "#3dffb0"; x.lineWidth = h * .014; x.beginPath(); for (let i = 0; i <= 40; i++) x.lineTo(w * i / 40, h * (.72 - .3 * i / 40 + .08 * Math.sin(i * 1.7) * Math.cos(i * .6))); x.stroke(); fit(x, "Nasdaq", w / 2, h * .26, w * .7, h * .24, SANS, 700, "#fff"); fit(x, "NDX ▲ 1.24%", w / 2, h * .86, w * .6, h * .1, SANS, 600, "#3dffb0"); }],
  ["#9fd0ff", (x, w, h) => { grad(x, w, h, "#0b1450", "#3c5fe0", "#c8a8ff"); x.fillStyle = "rgba(255,255,255,.85)"; for (let i = 0; i < 60; i++) { x.beginPath(); x.arc((i * .618 % 1) * w, (i * .382 % 1) * h, 1 + i % 4, 0, 7); x.fill(); } fit(x, "Disney", w / 2, h * .46, w * .7, h * .4, SCRIPT, 700, "#fff"); fit(x, "ALADDIN", w / 2, h * .8, w * .5, h * .12, SERIF, 700, "#ffe27a"); }],
  ["#ff3b30", (x, w, h) => { grad(x, w, h, "#d6001c", "#8c0012"); x.strokeStyle = "#ffc72c"; const s = Math.min(w, h * 1.1) * .3; x.lineWidth = s * .2; for (const k of [-1, 1]) { x.beginPath(); x.ellipse(w / 2 + k * s * .5, h * .72, s * .42, s * 1.5, 0, Math.PI, 0); x.stroke(); } fit(x, "i'm lovin' it", w / 2, h * .87, w * .7, h * .11, SANS, 600, "#fff"); }],
  ["#f2f2f2", (x, w, h) => { x.fillStyle = "#f6f6f6"; x.fillRect(0, 0, w, h); x.fillStyle = "#0a0a0a"; const s = Math.min(w, h * 1.8) * .42; x.beginPath(); x.moveTo(w / 2 - s, h * .52); x.bezierCurveTo(w / 2 - s * .95, h * .5 + s * .4, w / 2 - s * .4, h * .5 + s * .2, w / 2 + s, h * .5 - s * .42); x.bezierCurveTo(w / 2 - s * .2, h * .5 + s * .02, w / 2 - s * .7, h * .5 + s * .12, w / 2 - s, h * .52); x.fill(); fit(x, "JUST DO IT.", w / 2, h * .84, w * .7, h * .13, HEAVY, 900, "#0a0a0a"); }],
  ["#1ed760", (x, w, h) => { grad(x, w, h, "#06120a", "#0f3d20"); const r = Math.min(w, h) * .24; x.fillStyle = "#1ed760"; x.beginPath(); x.arc(w / 2, h * .38, r, 0, 7); x.fill(); x.strokeStyle = "#06120a"; x.lineCap = "round"; [.55, .4, .27].forEach((k, i) => { x.lineWidth = r * (.15 - i * .02); x.beginPath(); x.arc(w / 2 - r * .02, h * .38 + r * (.62 + i * .1), r * (1.02 - i * .16), -Math.PI * .5 - k * 1.25, -Math.PI * .5 + k * 1.35); x.stroke(); }); fit(x, "Spotify", w / 2, h * .8, w * .6, h * .18, SANS, 800, "#fff"); }],
  ["#ff9a5a", (x, w, h) => { grad(x, w, h, "#1b0636", "#d3245f", "#ffb34d"); fit(x, "NEW YORK", w / 2, h * .36, w * .84, h * .26, HEAVY, 900, "#fff"); fit(x, "HAPPY NEW YEAR", w / 2, h * .66, w * .8, h * .16, SANS, 700, "#ffe9b0"); }],
  ["#d9b8ff", (x, w, h) => { grad(x, w, h, "#f6d2e6", "#b79cff", "#7fc8ff"); fit(x, "SEPHORA", w / 2, h * .5, w * .82, h * .22, SANS, 400, "#0a0a0a"); fit(x, "BEAUTY, TOGETHER", w / 2, h * .72, w * .6, h * .07, SANS, 500, "#0a0a0a"); }],
];
const SHAPES = [[1024, 512], [512, 1024], [512, 512]];
function adTextures() {
  return SHAPES.map(([w, h]) => {
    const d = new Uint8Array(w * h * 4 * ADS.length), c = document.createElement("canvas"); c.width = w; c.height = h; const x = c.getContext("2d", { willReadFrequently: true });
    ADS.forEach((a, i) => { x.setTransform(1, 0, 0, -1, 0, h); a[1](x, w, h); d.set(x.getImageData(0, 0, w, h).data, i * w * h * 4); x.setTransform(1, 0, 0, 1, 0, 0); });
    const t = new THREE.DataArrayTexture(d, w, h, ADS.length); t.colorSpace = THREE.SRGBColorSpace; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.anisotropy = 8; t.needsUpdate = true; return t;
  });
}
export function buildScreens(scene) {
  const T = adTextures(), P = [], UV = [], A = [], I = [], cases = [], light = [];
  const add = (o, r, w, h, seed, ad = -1) => { const k = P.length / 3, up = V(0, 1, 0), n = r.clone().cross(up); for (const [a, b] of [[0, 0], [1, 0], [1, 1], [0, 1]]) { const v = o.clone().addScaledVector(r, a * w).addScaledVector(up, b * h).addScaledVector(n, .03); P.push(v.x, v.y, v.z); UV.push(a, b); A.push(w, h, seed, ad); } I.push(k, k + 1, k + 2, k, k + 2, k + 3);
    const c = (a, b, e) => o.clone().addScaledVector(r, a).addScaledVector(up, b).addScaledVector(n, e).toArray(), D = -.6, m = .16; cases.push([c(-m, -m, 0), c(w + m, -m, 0), c(w + m, h + m, 0), c(-m, h + m, 0)], [c(w + m, -m, 0), c(w + m, -m, D), c(w + m, h + m, D), c(w + m, h + m, 0)], [c(-m, -m, D), c(-m, -m, 0), c(-m, h + m, 0), c(-m, h + m, D)], [c(-m, -m, D), c(w + m, -m, D), c(w + m, -m, 0), c(-m, -m, 0)], [c(-m, h + m, 0), c(w + m, h + m, 0), c(w + m, h + m, D), c(-m, h + m, D)]);
    light.push([o.clone().addScaledVector(r, w / 2).addScaledVector(n, 4), Math.min(7, Math.sqrt(w * h) * .32), ADS[ad >= 0 ? ad : Math.floor(seed * 97) % ADS.length][0]]); };
  C.screens.forEach(([fi, u, z, w, h, d], i) => { const f = front(fi); add(f.o.clone().addScaledVector(f.t, u).addScaledVector(f.n, d).setY(z), f.t, w, h, ((i * .618) % 1), (i * 5) % ADS.length); });
  // One Times Square: the famous stack facing north, panels down both sides, and the ball.
  const q = C.one.p, pts = []; for (let i = 0; i < q.length; i += 2) pts.push(V(q[i], 0, -q[i + 1])); const c0 = pts.reduce((a, b) => a.add(b), V(0, 0, 0)).multiplyScalar(1 / pts.length), ax = V(-.4848, 0, .8746).normalize(), nor = ax.clone().negate(), side = V(.8746, 0, .4848).normalize();
  let nz = -1e9, w0 = 1e9, w1 = -1e9, sz = 1e9; for (const p of pts) { const d = p.clone().sub(c0); nz = Math.max(nz, d.dot(nor)); sz = Math.min(sz, d.dot(nor)); w0 = Math.min(w0, d.dot(side)); w1 = Math.max(w1, d.dot(side)); }
  const W = Math.min(17, w1 - w0), mid = (w0 + w1) / 2, r = nor.clone().cross(V(0, 1, 0)).negate(); // viewer's left to right
  const base = c0.clone().addScaledVector(nor, nz + .9).addScaledVector(side, mid); let y = 9; [[13, 9], [9, 7], [20, 1], [8, 0], [13, 12], [7, 6], [11, 2]].forEach(([h, ad], i) => { add(base.clone().addScaledVector(r, -W / 2).setY(y), r, W, h - .7, .13 * i + .05, ad); y += h; });
  for (const s of [-1, 1]) { const n = side.clone().multiplyScalar(s), rr = V(0, 1, 0).cross(n), len = nz - sz; const e = c0.clone().addScaledVector(n, (s > 0 ? w1 : -w0) + .9).addScaledVector(nor, (nz + sz) / 2); [[8, 14], [25, 22], [50, 17], [70, 18]].forEach(([yy, h], i) => add(e.clone().addScaledVector(rr, -len * .42).setY(yy), rr, len * .84, h, .21 * i + .3 * s + .5)); }
  const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(P, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(UV, 2)); g.setAttribute("aA", new THREE.Float32BufferAttribute(A, 4)); g.setIndex(I);
  const mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: { t0: { value: T[0] }, t1: { value: T[1] }, t2: { value: T[2] }, uTime: U.time, uNight: U.night, uFogC: U.fogC, uFogD: U.fogD },
    vertexShader: "attribute vec4 aA; varying vec4 a; varying vec2 t; varying vec3 wp; void main(){ a=aA; t=uv; wp=(modelMatrix*vec4(position,1.)).xyz; gl_Position=projectionMatrix*viewMatrix*vec4(wp,1.); }",
    fragmentShader: `precision highp sampler2DArray; uniform sampler2DArray t0,t1,t2; uniform float uTime,uNight,uFogD; uniform vec3 uFogC; varying vec4 a; varying vec2 t; varying vec3 wp; ${NOISE}
      vec3 ad(float k,vec2 q,float asp,float ph){ float z=1.06-.05*ph; q=(q-.5)/z+.5; float A=asp>1.35?2.:asp<.74?.5:1.; float tl=1.; vec2 s=asp>A?vec2(1.,A/asp):vec2(asp/A,1.); if(asp>4.){ float n=floor(asp/2.+.5); q.x=fract(q.x*n+ph*.2); s=vec2(1.);} q=(q-.5)*mix(s,vec2(1.),.55)+.5;
        return A>1.5?texture(t0,vec3(q,k)).rgb:A<.9?texture(t1,vec3(q,k)).rgb:texture(t2,vec3(q,k)).rgb; }
      void main(){ float asp=a.x/a.y, T=uTime/9.+a.z*7., i=floor(T), f=fract(T), n=${ADS.length}.; float k0=mod(floor(a.z*97.)+i*5.,n), k1=mod(floor(a.z*97.)+(i+1.)*5.,n); if(a.w>=0.){ k0=mod(a.w+i*3.,n); k1=mod(a.w+(i+1.)*3.,n); }
        vec3 c=ad(k0,t,asp,f); float w=smoothstep(.9,1.,f); float wipe=h1(vec2(floor(t.x*24.),floor(t.y*24./asp))+i); if(w>0.) c=mix(c,ad(k1,t,asp,0.),step(wipe,w));
        c*=1.+.35*exp(-pow((t.x+t.y*.4-fract(uTime*.13+a.z)*2.4+.4)*7.,2.)); // light sweeping across
        vec2 px=t*a.xy/.055; float fw=max(fwidth(px.x),fwidth(px.y)); vec2 g=fract(px)-.5; float dot_=mix(smoothstep(.5,.22,length(g))*1.75,1.,smoothstep(.25,.7,fw)); c*=dot_;
        float l=dot(c,vec3(.3,.59,.11)); c*=mix(1.,.68,smoothstep(.45,1.,l)); c=max(mix(vec3(l),c,1.2),0.)*mix(1.,1.65,uNight)+c*c*.35; float d=length(wp-cameraPosition); c=mix(c,uFogC,.6*(1.-exp(-pow(d/uFogD,1.5)))); gl_FragColor=vec4(c,1.); }` }));
  scene.add(mesh); scene.add(new THREE.Mesh(quads(cases), patch(new THREE.MeshStandardMaterial({ color: 0x0c0d0f, roughness: .6, side: THREE.DoubleSide }), "", "", "", "")));
  const top = Math.max(C.one.h, y), ball = new THREE.Mesh(new THREE.IcosahedronGeometry(2.9, 6), new THREE.ShaderMaterial({ uniforms: { uTime: U.time }, vertexShader: "varying vec3 n,p; void main(){ n=normal; p=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }", fragmentShader: `varying vec3 n,p; uniform float uTime; ${NOISE} void main(){ vec2 q=vec2(atan(n.x,n.z)*6.4,asin(clamp(n.y,-1.,1.))*6.4); q.x+=.5*mod(floor(q.y),2.); float k=h1(floor(q)+floor(uTime*3.)); vec3 c=.5+.5*cos(6.28*(vec3(0.,.33,.67)+q.y*.05+uTime*.08+k*.2)); vec2 f=abs(fract(q)-.5); gl_FragColor=vec4(c*(.6+2.6*k)*step(max(f.x,f.y),.44)+.1,1.); }` }));
  ball.position.copy(c0).setY(top + 17); scene.add(ball); const pole = new THREE.Mesh(new THREE.CylinderGeometry(.22, .35, 26, 10), new THREE.MeshStandardMaterial({ color: 0x9aa0a6, metalness: .8, roughness: .35 })); pole.position.copy(c0).setY(top + 11); scene.add(pole);
  return { light, one: c0, base, nor };
}

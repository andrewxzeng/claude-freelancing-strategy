import * as THREE from "three";
import { Post, bakeLight, loadMaterials } from "./post.js";
import { U, buildWorld, lodTick } from "./world.js";
import { buildManhattan } from "./manhattan.js";
import { buildStreet, groundShade } from "./street.js";
import { buildSigns, buildScreens } from "./signs.js";
import { arcs, follow, lane, onArc, options, turnOf, wrap, buildTraffic, buildPeople, buildFurniture, buildSteps, buildSteam, playerCar, animateCar } from "./life.js";

const $ = (id) => document.getElementById(id), clamp = THREE.MathUtils.clamp, rad = (d) => d * Math.PI / 180;
const opts = { look: 1, quality: 2, wet: true, drive: true, controls: true };
const QUALITY = [{ scale: .75, msaa: 0, mirror: .3, bloom: .5, ssr: 1 }, { scale: 1, msaa: 0, mirror: .35, bloom: .5, ssr: 1 }, { scale: 1.5, msaa: 2, mirror: .5, bloom: .5, ssr: 0 }, { scale: 2, msaa: 4, mirror: .75, bloom: .75, ssr: 0 }];
const LOOKS = {
  Night: { night: 1, low: "#2a1c2b", high: "#04060f", fog: "#1a141e", fogD: 900, hemi: .22, hs: "#5a6a9a", hg: "#2a1a12", sun: 0, sd: [.3, .6, .4], sc: "#9fb4ff", exp: .95, bloom: .2, env: .8 },
  Dusk: { night: .72, low: "#ff8a4a", high: "#1d2a5e", fog: "#5c4152", fogD: 760, hemi: .75, hs: "#6d7fc4", hg: "#5a3a2a", sun: .5, sd: [-.86, .16, .42], sc: "#ff8c4a", exp: .95, bloom: .18, env: .8 },
  Day: { night: .05, low: "#c4dcf2", high: "#2e6fc4", fog: "#a9c1d8", fogD: 1500, hemi: 1.9, hs: "#a9cdf5", hg: "#6f675c", sun: 3.6, sd: [-.42, .72, .5], sc: "#fff0d8", exp: .82, bloom: .1, env: .75 },
};
// The island seen from the air: name, target x, z, heading, pitch, distance
const AERIAL = [["Whole island", -250, 900, .46, -.36, 10500], ["Midtown", 300, 250, .50, -.42, 3600], ["Downtown", -1650, 4900, .42, -.36, 3300], ["Central Park", 1450, -2500, .50, -.50, 4300]], AIR = { Night: 38000, Dusk: 42000, Day: 85000 };
const NAMES = ["Follow New York time", "Night", "Dusk", "Day"];
// name, target x, height, z, heading, pitch, distance
const VIEWS = [["Red steps", 62, 6, -139, 0, -5, 32], ["One Times Square", -48, 48, 160, 0, 6, 105], ["Seventh Avenue", -20, 10, 40, 0, -7, 95], ["Billboards", 2, 16, 12, 0, 10, 66], ["Above the square", -10, 20, 0, 0, -33, 330]];

let renderer, scene, camera, post, spray, glare = .2, bulbs = [], world, traffic, people, car, sun, hemi, mirrorRT, mirrorCam, paused = false, ready = false, t0 = 0, held = new Set(), drag = null, fps = 30;
const cam = { x: 0, y: 20, z: 0, h: 0, p: -.2, r: 100 }, player = { arc: null, s: 0, lane: 0, v: 0, gear: 2, route: [], want: null, inside: false, x: 0, z: 0, hh: 0, ch: 0, ly: 0, lp: 0 }, SPEED = [0, 10, 15, 25, 35];
const status = (t) => { $("status").textContent = t || ""; $("status").hidden = !t; };

function currentLook() {
  if (opts.look) return LOOKS[["", "Night", "Dusk", "Day"][opts.look]] || LOOKS.Night;
  const h = Number(new Intl.DateTimeFormat("en-US", { timeZone: "America/New_York", hour: "numeric", hourCycle: "h23" }).format(new Date())), m = new Date(), mo = m.getMonth(), set = 16.6 + 3.9 * Math.sin((mo - 2.4) / 12 * 2 * Math.PI) * .5 + 1.6, rise = 6.6 - 1.1 * Math.sin((mo - 2.4) / 12 * 2 * Math.PI);
  return h >= Math.floor(set) + 1 || h < Math.floor(rise) ? LOOKS.Night : h >= Math.floor(set) - 1 || h <= Math.floor(rise) ? LOOKS.Dusk : LOOKS.Day;
}
function applyLook() {
  $("lookButton").textContent = "Time: " + (opts.look ? NAMES[opts.look] : "New York now"); $("wetButton").textContent = opts.wet ? "Streets: wet" : "Streets: dry";
  if (!ready) return; const L = currentLook(); U.night.value = L.night; U.wet.value = opts.wet ? 1 : 0; U.low.value.set(L.low); U.high.value.set(L.high); U.fogC.value.set(L.fog); U.fogD.value = L.fogD; U.sun.value.set(...L.sd).normalize(); U.glowOn.value = air ? 0 : .06 + 1.5 * L.night ** 1.5; if (air) { U.fogD.value = AIR[Object.keys(LOOKS).find((k) => LOOKS[k] === L)]; U.head.value.w = 0; } shadowDue = true;
  hemi.color.set(L.hs); hemi.groundColor.set(L.hg); hemi.intensity = L.hemi; sun.color.set(L.sc); sun.intensity = L.sun; sun.castShadow = L.sun > .3; renderer.toneMappingExposure = L.exp; glare = L.bloom; scene.environmentIntensity = L.env; captureEnv();
}
function captureEnv() { // reflections in glass and car paint come from the square itself
  const rt = new THREE.WebGLCubeRenderTarget(256, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter }), cc = new THREE.CubeCamera(air ? 12 : 1, air ? 40000 : 2500, rt), tm = renderer.toneMapping, on = U.mirrorOn.value; cc.position.set(5, air ? 420 : 10, 18); world.sky.position.copy(cc.position); if (air) man.water.visible = false; renderer.toneMapping = THREE.NoToneMapping; U.mirrorOn.value = 0; const ss = U.ssr.value; U.ssr.value = 0; if (car) car.visible = false; const old = scene.environment; scene.environment = null; cc.update(renderer, scene); const pm = new THREE.PMREMGenerator(renderer), n = pm.fromCubemap(rt.texture); scene.environment = n.texture; if (U.cube.value) U.cube.value.renderTarget?.dispose(); U.cube.value = rt.texture; if (air) man.water.visible = true; if (old) old.dispose(); pm.dispose(); if (post) post.cut(); renderer.toneMapping = tm; U.mirrorOn.value = on; U.ssr.value = ss; if (car) car.visible = opts.drive;
}
function applyQuality() {
  if (!renderer) return; const q = QUALITY[opts.quality] || QUALITY[2], qs = air && opts.quality ? Math.max(q.scale, 1.5) : q.scale, w = innerWidth, h = innerHeight, pr = Math.min(qs <= 1 ? devicePixelRatio * qs : Math.max(devicePixelRatio, Math.min(qs, 2560 * qs / 1.5 / w)), 5120 / w) * auto;
  renderer.setPixelRatio(pr); renderer.setSize(w, h); camera.aspect = w / h; camera.updateProjectionMatrix(); post.setSize(Math.floor(w * pr), Math.floor(h * pr), q.msaa, q.bloom); U.ssr.value = q.ssr;
  if (mirrorRT) mirrorRT.dispose(); mirrorRT = null; U.mirrorOn.value = 0; if (q.mirror) { mirrorRT = new THREE.WebGLRenderTarget(Math.round(w * pr * q.mirror), Math.round(h * pr * q.mirror), { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter }); U.mirror.value = mirrorRT.texture; U.mirrorOn.value = 1; }
}

/* ---------- Mirror image of the city, for wet asphalt ---------- */
const plane = new THREE.Plane(), clip = new THREE.Vector4(), qv = new THREE.Vector4(), look = new THREE.Vector3(), rotM = new THREE.Matrix4(), tmp = new THREE.Vector3();
function renderMirror() {
  const still = air ? man.water : world.ground; if (!mirrorRT || (!air && (!opts.wet || U.ssr.value)) || camera.position.y < .2) return; mirrorCam = mirrorCam || new THREE.PerspectiveCamera(); const v = mirrorCam, p = camera.position; v.position.set(p.x, -p.y, p.z); rotM.extractRotation(camera.matrixWorld); look.set(0, 0, -1).applyMatrix4(rotM).add(p); look.y *= -1; v.up.set(0, 1, 0).applyMatrix4(rotM); v.up.y *= -1; v.up.negate(); v.up.set(0, 1, 0); v.lookAt(look); v.far = camera.far; v.updateMatrixWorld(); v.projectionMatrix.copy(camera.projectionMatrix);
  U.mirrorM.value.set(.5, 0, 0, .5, 0, .5, 0, .5, 0, 0, .5, .5, 0, 0, 0, 1).multiply(v.projectionMatrix).multiply(v.matrixWorldInverse);
  plane.set(tmp.set(0, 1, 0), -.02).applyMatrix4(v.matrixWorldInverse); clip.set(plane.normal.x, plane.normal.y, plane.normal.z, plane.constant); const m = v.projectionMatrix.elements; qv.set((Math.sign(clip.x) + m[8]) / m[0], (Math.sign(clip.y) + m[9]) / m[5], -1, (1 + m[10]) / m[14]); clip.multiplyScalar(2 / clip.dot(qv)); m[2] = clip.x; m[6] = clip.y; m[10] = clip.z + 1; m[14] = clip.w;
  still.visible = false; world.sky.position.copy(v.position); const sh = renderer.shadowMap.autoUpdate, tm = renderer.toneMapping; renderer.shadowMap.autoUpdate = false; renderer.toneMapping = THREE.NoToneMapping; renderer.setRenderTarget(mirrorRT); renderer.clear(); renderer.render(scene, v); renderer.setRenderTarget(null); renderer.shadowMap.autoUpdate = sh; renderer.toneMapping = tm; still.visible = true; world.sky.position.copy(camera.position);
}

/* ---------- Driving ---------- */
function plan() { while (player.route.length < 3) { const a = player.route.length ? player.route[player.route.length - 1] : player.arc, o = options(a); let n = [...o].sort((p, q) => Math.abs(turnOf(a, p)) - Math.abs(turnOf(a, q)))[0]; if (player.want) { const s = player.want === "left" ? 1 : -1, c = o.filter((p) => turnOf(a, p) * s > .5)[0]; if (c) { n = c; player.want = null; player.turn = { arc: c, dir: s > 0 ? "left" : "right" }; } } player.route.push(n); } }
function startAt(x, z, name) { let b = null, d = 1e9; for (const a of arcs) if (!name || a.name === name) for (let s = 12; s < a.L - 12; s += 6) { const p = onArc(a, s, lane(a, 0)), e = Math.hypot(p.x - x, p.z - z) + (a.avenue ? 0 : 25); if (e < d) { d = e; b = [a, s]; } } Object.assign(player, { arc: b[0], s: b[1], lane: Math.min(1, b[0].open.length - 1), v: 0, route: [], want: null, turn: null }); const p = onArc(player.arc, player.s, lane(player.arc, player.lane)); Object.assign(player, { x: p.x, z: p.z, hh: p.h, ch: p.h }); plan(); if (post) post.cut(); }
function drive(dt) {
  let goal = SPEED[player.gear] * .447; const fx = Math.sin(player.hh), fz = Math.cos(player.hh); for (const o of traffic.cars) { const dx = o.x - player.x, dz = o.z - player.z, f = dx * fx + dz * fz; if (f > 0 && f < 24 && Math.abs(dx * fz - dz * fx) < 1.7) goal = Math.min(goal, Math.max(0, (f - (o.kind === 2 ? 10 : 6.6)) * .9)); }
  const left = player.arc.L - player.s; if (left < 16 && Math.abs(turnOf(player.arc, player.route[0])) > .5) goal = Math.min(goal, 5); if (player.s < 6 && Math.abs(wrap(onArc(player.arc, player.s, 0).h - player.hh)) > .3) goal = Math.min(goal, 5);
  const before = player.v, h0 = player.hh; player.v += clamp(goal - player.v, -9 * dt, 3 * dt); player.s += player.v * dt; if (player.s >= player.arc.L) { player.s -= player.arc.L; player.arc = player.route.shift(); player.lane = Math.min(player.lane, player.arc.open.length - 1); if (player.turn && player.turn.arc === player.arc) player.turn = null; plan(); }
  const p = onArc(player.arc, player.s, lane(player.arc, player.lane)), k = 1 - Math.exp(-Math.max(player.v, .3) * .5 * dt); follow(player, p, k * 2, player.v * dt); const dh = wrap(p.h - player.hh) * k; player.hh += clamp(dh, -1.5 * dt, 1.5 * dt); player.ch += wrap(player.hh - player.ch) * (1 - Math.exp(-(player.inside ? 9 : 2.6) * dt));
  if (!drag) { player.ly *= Math.exp(-1.6 * dt); player.lp *= Math.exp(-1.6 * dt); }
  animateCar(car, player.v, wrap(player.hh - h0) / dt, player.v < before - .5 * dt || player.v < .3, player.inside, dt); car.position.set(player.x, 0, player.z); car.rotation.y = player.hh; U.head.value.set(player.x, 0, player.z, U.night.value * .9); U.headDir.value.set(Math.sin(player.hh), Math.cos(player.hh));
  const h = player.ch + player.ly, sx = Math.sin(h), cz = Math.cos(h); if (player.inside) { camera.position.set(player.x + fx * -.02 + fz * .37, 1.2, player.z + fz * -.02 - fx * .37); look.set(player.x + fz * .37 + sx * 20, 1.75 + player.lp * 20, player.z + cz * 20); } else { camera.position.set(player.x - sx * 7.4, 2.15 + Math.max(0, -player.lp) * 3, player.z - cz * 7.4); look.set(player.x + sx * 10, 2.9 + player.lp * 16, player.z + cz * 10); }
  { const sp = Math.min(1, player.v / 12), am = player.inside ? .35 : 1, t = time; camera.position.y += am * sp * (.012 * Math.sin(t * 9.1) * Math.sin(t * 2.3) + .008 * Math.sin(t * 13.7)); look.x += am * .035 * (Math.sin(t * .7) + .5 * Math.sin(t * 1.9)); look.y += am * (.03 * Math.sin(t * .9 + 1) + .02 * sp * Math.sin(t * 6.3)); } camera.lookAt(look);
  const w = player.want || (player.turn && player.turn.dir), t = `${player.arc.name}  ·  ${player.gear ? Math.round(player.v / .447) + " mph" : "Parked"}${w ? "  ·  Turning " + w : ""}`; if ($("hud").textContent !== t) $("hud").textContent = t;
}
function command(c) { if (c === "left" || c === "right") { player.want = c; player.turn = null; player.route.length = player.arc.L - player.s < 9 ? 1 : 0; plan(); } if (c === "faster") player.gear = Math.min(4, player.gear + 1); if (c === "slower") player.gear = Math.max(0, player.gear - 1); if (c === "view") { player.inside = !player.inside; } if (c === "exit") setDrive(false); if (c === "lane" && player.arc.open.length > 1) player.lane = (player.lane + 1) % player.arc.open.length; }
function setDrive(on) { opts.drive = on; if (!ready) return; car.visible = on; if (on) startAt(cam.x, cam.z); else { U.head.value.w = 0; goTo(2); } showControls(); }

/* ---------- Free camera ---------- */
const NORTH = Math.atan2(.4848, -.8746); // heading up Seventh Avenue
function goTo(i) { const v = VIEWS[i], ang = [Math.PI, 0, 0, 0, 0][i]; if (opts.drive) { opts.drive = false; car.visible = false; U.head.value.w = 0; showControls(); } Object.assign(cam, { x: v[1], y: v[2], z: v[3], h: NORTH + Math.PI + ang + (i === 1 ? 0 : i === 0 ? 0 : 0), p: rad(v[5]), r: v[6] }); }
function orbit(dt, now) { held.forEach((m) => { const k = dt; if (m === "in") cam.r = Math.max(6, cam.r * Math.exp(-1.1 * k)); if (m === "out") cam.r = Math.min(700, cam.r * Math.exp(1.1 * k)); if (m === "l") cam.h += .7 * k; if (m === "r") cam.h -= .7 * k; if (m === "u") cam.p = clamp(cam.p + .45 * k, -1.5, .5); if (m === "d") cam.p = clamp(cam.p - .45 * k, -1.5, .5); }); if (!held.size && !drag && now - t0 > 12000) cam.h += .012 * dt; const c = Math.cos(cam.p); camera.position.set(cam.x - Math.sin(cam.h) * c * cam.r, Math.max(1.6, cam.y - Math.sin(cam.p) * cam.r), cam.z - Math.cos(cam.h) * c * cam.r); look.set(cam.x, cam.y, cam.z); camera.lookAt(look); }

/* ---------- Frame ---------- */
const lampDir = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
function shoot(dt) {
  post.begin(camera); renderMirror(); U.prevC.value = post.a.texture; U.prevD.value = post.aoRT.texture; if (post.ssrVP) U.pvp.value.copy(post.ssrVP);
  renderer.setRenderTarget(post.main); renderer.clear(); renderer.render(scene, camera);
  if (sun.intensity > .3) lampDir.copy(U.sun.value); else { let b = null, d = 1e9; const f = opts.drive && !air ? car.position : camera.position; for (const l of bulbs) { const e = (l.x - f.x) ** 2 + (l.z - f.z) ** 2; if (e < d) { d = e; b = l; } } lampDir.copy(b || up).sub(f).setY(9).normalize(); }
  const driving = opts.drive && !air; if (driving) car.updateMatrixWorld(true);
  post.end(camera, { car: driving ? car.matrixWorld : null, radius: air ? 48 : 1.7, light: lampDir, contact: sun.intensity > .3 ? .5 : .38, ao: air ? .8 : 1, blur: driving ? clamp(.5 / 24 / Math.max(dt, .008), .2, 1.4) * clamp(player.v / 9, 0, 1) : 0, glass: driving && player.inside && opts.wet, sharp: air ? 1.35 : 1, keep: air ? .84 : .9, bloom: air ? glare * .6 : glare, exposure: renderer.toneMappingExposure * (air ? 1 + .55 * U.night.value : 1) });
}
/* ---------- Manhattan from above ---------- */
let man = null, air = false, square = null, fly = null, glide = 1, loading = false; const ac = { x: 0, z: 0, h: 0, p: 0, r: 0 };
const northward = (h) => Math.PI - h; // compass style heading, clockwise from north
function flyTo(i, secs = 7) { const v = AERIAL[i], to = { x: v[1], z: v[2], h: northward(v[3]), p: v[4], r: v[5] }; to.h = ac.h + wrap(to.h - ac.h); fly = { from: { ...ac }, to, t: 0, secs }; }
async function openAir() {
  if (loading || !ready) return; loading = true;
  if (!man) { status("Loading all of Manhattan…"); try { if (!window.MAN) await new Promise((ok, no) => { const s = document.createElement("script"); s.src = "manhattan.js"; s.onload = ok; s.onerror = () => no(new Error("manhattan.js is missing")); document.body.append(s); }); status("Building 57,000 buildings…"); await new Promise((r) => setTimeout(r, 60)); man = buildManhattan(scene, opts.quality); window.MAN = null; } catch (e) { console.error(e); status("Manhattan couldn't load. (" + e.message + ")"); loading = false; setTimeout(() => status(""), 6000); return; } status(""); }
  air = true; loading = false; const p = camera.position; Object.assign(ac, { x: opts.drive ? player.x : cam.x, z: opts.drive ? player.z : cam.z, h: opts.drive ? player.hh : cam.h, p: -.95, r: 420 }); setScene(); flyTo(0, 9);
}
function closeAir() { air = false; setScene(); }
function setScene() { square.visible = !air; if (man) man.G.visible = man.water.visible = air; camera.near = air ? 12 : .2; camera.far = air ? 60000 : 2600; camera.updateProjectionMatrix(); const c = sun.shadow.camera, big = air ? 9500 : 190; Object.assign(c, { left: -big, right: big, top: big, bottom: -big, near: 10, far: air ? 40000 : 1100 }); c.updateProjectionMatrix(); const px = air ? (opts.quality > 1 ? 8192 : 4096) : 4096, m = Math.min(px, renderer.capabilities.maxTextureSize); if (sun.shadow.mapSize.x !== m) { sun.shadow.mapSize.set(m, m); if (sun.shadow.map) { sun.shadow.map.dispose(); sun.shadow.map = null; } } applyQuality(); sun.shadow.normalBias = air ? 5 : .25; sun.shadow.bias = air ? -.0006 : -.0004; applyLook(); showControls(); }
function aerial(dt, now) {
  if (fly) { fly.t = Math.min(1, fly.t + dt / fly.secs); const k = fly.t, e = k * k * k * (k * (k * 6 - 15) + 10); for (const q of ["x", "z", "h", "p"]) ac[q] = fly.from[q] + (fly.to[q] - fly.from[q]) * e; ac.r = Math.exp(Math.log(fly.from.r) + (Math.log(fly.to.r) - Math.log(fly.from.r)) * e); if (k === 1) fly = null; }
  else if (held.size) held.forEach((m) => { if (m === "in") ac.r = Math.max(350, ac.r * Math.exp(-1.1 * dt)); if (m === "out") ac.r = Math.min(24000, ac.r * Math.exp(1.1 * dt)); if (m === "l") ac.h += .5 * dt; if (m === "r") ac.h -= .5 * dt; if (m === "u") ac.p = clamp(ac.p + .35 * dt, -1.5, -.08); if (m === "d") ac.p = clamp(ac.p - .35 * dt, -1.5, -.08); });
  else if (!drag && now - t0 > 2500) { // slow glide along the island, turning at each end
    ac.h += .011 * dt; const v = clamp(ac.r * .006, 6, 60) * dt * glide; ac.x += .4848 * v; ac.z -= .8746 * v; const along = ac.x * .4848 - ac.z * .8746; if (along > 8800) glide = -1; if (along < -5600) glide = 1; }
  const c = Math.cos(ac.p); camera.position.set(ac.x - Math.sin(ac.h) * c * ac.r, Math.max(60, -Math.sin(ac.p) * ac.r), ac.z - Math.cos(ac.h) * c * ac.r); look.set(ac.x, Math.min(120, ac.r * .03), ac.z); camera.lookAt(look);
}

let last = 0, sf = 0, time = 0, slow = 0, auto = 1;
export function frame(dt, now, skip) {
  time += dt; U.time.value = time;
  if (air) { aerial(dt, now); man.update(time); world.sky.position.copy(camera.position); camera.updateMatrixWorld(); if (skip) return; if (sun.castShadow && shadowDue) { sun.target.position.set(900, 0, -1700); sun.position.copy(sun.target.position).addScaledVector(U.sun.value, 18000); renderer.shadowMap.needsUpdate = true; shadowDue = false; } shoot(dt); return; }
  traffic.update(dt, time, opts.drive ? player : null); people.update(dt); if (opts.drive) drive(dt); else orbit(dt, now); world.sky.position.copy(camera.position); camera.updateMatrixWorld();
  if (sun.castShadow) { const c = opts.drive ? car.position : look; sun.target.position.set(c.x, 0, c.z); sun.position.copy(sun.target.position).addScaledVector(U.sun.value, 500); renderer.shadowMap.needsUpdate = sf++ % 2 === 0; }
  if (skip) return;
  spray(traffic.cars, opts.drive ? player : null, camera.position); lodTick(camera.position); shoot(dt);
}
function loop(now) { requestAnimationFrame(loop); if (paused || !ready || now - last < 1000 / fps - 3) return; const dt = Math.min(.1, (now - last) / 1000); last = now; frame(dt, now);
  slow = slow * .97 + dt * .03; if (now > calm && slow > 1.6 / fps && auto > .5) { auto *= .85; slow = 1 / fps; calm = now + 5000; applyQuality(); } }
let shadowDue = false, calm = 8000; // lower the resolution step by step when the graphics card can't keep up

function showControls() { $("squareUI").hidden = air; $("airUI").hidden = !air; $("wetButton").hidden = air; $("controls").hidden = !opts.controls || !ready; $("hud").hidden = !opts.controls || !opts.drive || !ready || air; $("drivePad").hidden = air || !opts.drive; $("pad").hidden = !air && opts.drive; $("driveButton").hidden = opts.drive; }
function livelyPropertyListener(n, v) { if (n === "look") { opts.look = Number(v); applyLook(); } if (n === "quality") { opts.quality = Number(v); auto = 1; applyQuality(); } if (n === "aerial" && !!v !== air) { if (v) wantAir = true; else closeAir(); if (v && ready) openAir(); } if (n === "wet") { opts.wet = !!v; applyLook(); } if (n === "drive" && !!v !== opts.drive) setDrive(!!v); if (n === "controls") { opts.controls = !!v; showControls(); } if (n === "smooth") fps = v ? 60 : 30; }
function livelyWallpaperPlaybackChanged(d) { paused = !!JSON.parse(d).IsPaused; }
Object.assign(window, { livelyPropertyListener, livelyWallpaperPlaybackChanged });

let wantAir = false;
async function start() {
  status("Building Times Square…"); await new Promise((r) => setTimeout(r, 60));
  renderer = new THREE.WebGLRenderer({ canvas: $("view"), antialias: false, powerPreference: "high-performance" }); renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap; renderer.shadowMap.autoUpdate = false;
  scene = new THREE.Scene(); camera = new THREE.PerspectiveCamera(58, innerWidth / innerHeight, .2, 2600); hemi = new THREE.HemisphereLight(); sun = new THREE.DirectionalLight(); sun.shadow.mapSize.set(4096, 4096); Object.assign(sun.shadow.camera, { left: -190, right: 190, top: 190, bottom: -190, near: 10, far: 1100 }); sun.shadow.bias = -.0004; sun.shadow.normalBias = .25; scene.add(hemi, sun, sun.target);
  U.mat.value = await loadMaterials(); { const t = new THREE.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1); t.needsUpdate = true; U.prevC.value = U.prevD.value = t; const k = new THREE.WebGLCubeRenderTarget(4, { type: THREE.HalfFloatType }); U.cube.value = k.texture; }
  world = buildWorld(scene); await 0; const lights = buildSigns(scene), s = buildScreens(scene); lights.push(...s.light); buildFurniture(scene, lights); buildSteps(scene, lights); spray = buildSteam(scene); buildStreet(scene, world, lights); U.ao.value = groundShade(); U.glow.value = bakeLight(renderer, lights); bulbs = lights.filter((l) => l[2] === "#ffca8a").map((l) => l[0]); traffic = buildTraffic(scene, 85); people = buildPeople(scene, 700); car = playerCar(scene);
  post = new Post(renderer);
  square = new THREE.Group(); for (const o of [...scene.children]) if (o !== world.sky && !o.isLight && o !== sun.target) square.add(o); scene.add(square);
  applyQuality(); addEventListener("resize", applyQuality); ready = true; startAt(75, -150, "7 Ave"); if (!opts.drive) goTo(2); car.visible = opts.drive; applyLook(); showControls(); status(""); if (wantAir) openAir();
  if (!window.TEST) requestAnimationFrame(loop);
}
Object.assign(window, { TS: { frame, ac, openAir, closeAir, flyTo, land() { if (fly) { fly.t = 1; } }, get air() { return air; }, get man() { return man; }, arcs, opts, player, cam, U, VIEWS, goTo, setDrive, command, startAt, applyLook, applyQuality, get traffic() { return traffic; }, get ready() { return ready; }, get renderer() { return renderer; }, get scene() { return scene; }, get camera() { return camera; } } });

/* ---------- Input. Lively forwards the left button and movement only. ---------- */
VIEWS.forEach((v, i) => { const b = document.createElement("button"); b.textContent = v[0]; b.onclick = () => { t0 = performance.now(); goTo(i); }; $("views").append(b); });
AERIAL.forEach((v, i) => { const b = document.createElement("button"); b.textContent = v[0]; b.onclick = () => flyTo(i); $("airViews").append(b); }); $("airButton").onclick = openAir; $("backButton").onclick = closeAir;
$("driveButton").onclick = () => setDrive(true); $("lookButton").onclick = () => { opts.look = (opts.look + 1) % 4; applyLook(); }; $("wetButton").onclick = () => { opts.wet = !opts.wet; applyLook(); };
for (const b of document.querySelectorAll("[data-drive]")) b.onclick = () => command(b.dataset.drive);
for (const b of document.querySelectorAll("[data-hold]")) { b.onmousedown = () => { fly = null; held.add(b.dataset.hold); }; b.onmouseleave = () => held.delete(b.dataset.hold); }
const view = $("view"); view.onmousedown = (e) => { if (!e.button) { drag = { x: e.clientX, y: e.clientY, b: false }; t0 = performance.now(); } };
addEventListener("mousemove", (e) => { if (!drag) return; if (e.buttons & 1) drag.b = true; else if (drag.b) { drag = null; return; } const dx = e.clientX - drag.x, dy = e.clientY - drag.y; drag.x = e.clientX; drag.y = e.clientY; if (air) { fly = null; ac.h -= dx * .004; ac.p = clamp(ac.p - dy * .003, -1.5, -.08); } else if (opts.drive) { player.ly = clamp(player.ly - dx * .004, -3, 3); player.lp = clamp(player.lp + dy * .003, -.5, 1.3); } else { cam.h -= dx * .004; cam.p = clamp(cam.p + dy * -.003, -1.5, .5); } });
const stop = () => { drag = null; held.clear(); t0 = performance.now(); }; addEventListener("mouseup", stop); addEventListener("blur", stop);
view.addEventListener("wheel", (e) => { e.preventDefault(); if (air) { fly = null; t0 = performance.now(); ac.r = clamp(ac.r * Math.exp(e.deltaY * .001), 350, 24000); } else cam.r = clamp(cam.r * Math.exp(e.deltaY * .001), 6, 700); }, { passive: false });
const KEY = { a: "left", arrowleft: "left", d: "right", arrowright: "right", w: "faster", arrowup: "faster", s: "slower", arrowdown: "slower", v: "view", l: "lane", escape: "exit" }; addEventListener("keydown", (e) => { const c = KEY[e.key.toLowerCase()]; if (c && opts.drive && !air && ready && !e.repeat && !e.ctrlKey) command(c); });
start().catch((e) => { console.error(e); status("Times Square couldn't start. Check that your graphics driver is up to date. (" + e.message + ")"); });

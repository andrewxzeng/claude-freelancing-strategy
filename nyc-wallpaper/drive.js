"use strict";
// Street-level driving. The taxi follows real Manhattan streets and one-way
// directions; you choose the turns and the speed.
const ORIGIN = [-73.985, 40.75], MX = 84300, MY = 111000; // degrees to metres
const SPEEDS = [0, 10, 20, 30, 45]; // mph
const drive = {
  on: false, path: [], s: 0, v: 0, gear: 2, want: null, turn: null, inside: false,
  camHeading: 0, lookYaw: 0, lookPitch: 0, base: -32.6, seen: [], lastSample: 0, model: null, pose: null,
};
let graph = null;

function buildGraph() {
  const { nodes, edges, names } = window.STREETS, pt = (a, i) => [a[i] / 1e6 * MX, a[i + 1] / 1e6 * MY, a[i + 2] / 10];
  const node = [], out = [];
  for (let i = 0; i < nodes.length; i += 3) { node.push(pt(nodes, i)); out.push([]); }
  const add = (id, from, to, pts, name, width, two) => out[from].push({ id, from, to, pts, name, side: two ? Math.min(width * 0.3048 / 4, 4.5) : 0 });
  edges.forEach((e, id) => {
    const pts = [node[e[0]]];
    for (let i = 5; i < e.length; i += 3) pts.push(pt(e, i));
    pts.push(node[e[1]]);
    add(id, e[0], e[1], pts, names[e[3]], e[4], e[2] !== 1); // 3: two-way street, but the other way is a dead end
    if (e[2] === 2) add(id, e[1], e[0], [...pts].reverse(), names[e[3]], e[4], true);
  });
  return { node, out };
}
const bearing = (a, b) => Math.atan2(b[0] - a[0], b[1] - a[1]);
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));

/* ---------- Route ---------- */
// path: [{ x, y, z, d (distance from start), edge, end (true at an intersection) }]
function append(edge) {
  const p = drive.path;
  edge.pts.forEach((q, i) => {
    const last = p[p.length - 1];
    if (i === 0 && last) return;
    p.push({ x: q[0], y: q[1], z: q[2], d: last ? last.d + Math.hypot(q[0] - last.x, q[1] - last.y) : 0, edge, end: i === edge.pts.length - 1 });
  });
}
function extend() {
  const p = drive.path;
  while (p[p.length - 1].d < drive.s + 90) {
    const last = p[p.length - 1], inn = last.edge, k = inn.pts.length;
    const heading = bearing(inn.pts[k - 2], inn.pts[k - 1]);
    let options = graph.out[inn.to].filter((e) => e.id !== inn.id);
    if (!options.length) options = graph.out[inn.to];
    options = options.map((e) => ({ e, a: wrap(bearing(e.pts[0], e.pts[1]) - heading) }));
    const pick = (aim) => [...options].sort((m, n) => Math.abs(wrap(m.a - aim)) - Math.abs(wrap(n.a - aim)))[0];
    let choice = pick(0);
    if (drive.want) {
      const sign = drive.want === "right" ? 1 : -1, t = pick(sign * Math.PI / 2);
      // No legal turn here (one-way street): keep the request for the next corner.
      if (t.a * sign > 0.5) { choice = t; drive.turn = { dir: drive.want, d: last.d }; drive.want = null; }
    } else if (Math.random() < 0.06) {
      const easy = options.filter((o) => Math.abs(o.a) < 2);
      if (easy.length) choice = easy[Math.floor(Math.random() * easy.length)];
    }
    append(choice.e);
  }
  // Drop road well behind the car.
  let cut = 0;
  while (cut < p.length - 2 && p[cut + 1].d < drive.s - 40) cut++;
  if (cut) p.splice(0, cut);
}
function askTurn(dir) {
  drive.want = dir;
  drive.turn = null;
  // Re-plan from the first corner the car can still take.
  const i = drive.path.findIndex((q) => q.end && q.d > drive.s + 14);
  if (i >= 0) drive.path.length = i + 1;
  extend();
}
function pointAt(s) {
  const p = drive.path;
  let i = 1;
  while (i < p.length - 1 && p[i].d < s) i++;
  const a = p[i - 1], b = p[i], t = clamp((s - a.d) / Math.max(b.d - a.d, 0.01), 0, 1);
  return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, z: a.z + (b.z - a.z) * t, edge: b.edge };
}
function computePose(dt = 0) {
  // Averaging a stretch of road rounds off the corners.
  let x = 0, y = 0, z = 0, side = 0;
  for (let k = -3; k <= 3; k++) { const q = pointAt(drive.s + k * 2.5); x += q.x / 7; y += q.y / 7; z += q.z / 7; side += q.edge.side / 7; }
  const a = pointAt(drive.s - 7), b = pointAt(drive.s + 7);
  let heading = Math.hypot(b.x - a.x, b.y - a.y) > 0.5 ? bearing([a.x, a.y], [b.x, b.y]) : (drive.pose ? drive.pose.heading : 0);
  // A car can only swing round so fast, even at a hairpin.
  if (drive.pose) heading = drive.pose.heading + clamp(wrap(heading - drive.pose.heading), -1.6 * dt, 1.6 * dt);
  return { x: x + Math.cos(heading) * side, y: y - Math.sin(heading) * side, z, heading, slope: Math.atan2(b.z - a.z, 14), name: pointAt(drive.s).edge.name };
}
const lonOf = (x) => ORIGIN[0] + x / MX, latOf = (y) => ORIGIN[1] + y / MY;

/* ---------- Start and stop ---------- */
async function startDrive() {
  if (!tileset || drive.on) return;
  graph = graph || buildGraph();
  const x = (cam.lon - ORIGIN[0]) * MX, y = (cam.lat - ORIGIN[1]) * MY;
  let best = null, dist = Infinity;
  for (const list of graph.out) for (const e of list) {
    const m = e.pts[0], n = e.pts[e.pts.length - 1], d = Math.hypot((m[0] + n[0]) / 2 - x, (m[1] + n[1]) / 2 - y);
    if (d < dist) { dist = d; best = e; }
  }
  Object.assign(drive, { on: true, path: [], s: 8, v: 0, gear: 2, want: null, turn: null, lookYaw: 0, lookPitch: 0, pose: null });
  append(best);
  extend();
  drive.pose = computePose();
  drive.camHeading = drive.pose.heading;
  flight = null; held.clear();
  lastInput = performance.now();
  applyQuality();
  showControls();
  updateHud();
  render();
  if (!drive.model) {
    drive.model = "loading";
    try {
      const bytes = Uint8Array.from(atob(window.TAXI_GLB), (c) => c.charCodeAt(0));
      drive.model = widget.scene.primitives.add(await Cesium.Model.fromGltfAsync({ url: URL.createObjectURL(new Blob([bytes])), modelMatrix: Cesium.Matrix4.clone(Cesium.Matrix4.IDENTITY) }));
    } catch (e) { console.error(e); drive.model = null; }
    render();
  }
}
function stopDrive() {
  if (!drive.on) return;
  drive.on = false;
  if (drive.model && drive.model !== "loading") drive.model.show = false;
  Object.assign(cam, { lon: lonOf(drive.pose.x), lat: latOf(drive.pose.y), h: 20, heading: drive.pose.heading, pitch: rad(-24), range: 900 });
  lastInput = performance.now();
  $("hud").hidden = true;
  applyQuality();
  showControls();
  render();
}
function driveCommand(c) {
  lastInput = performance.now();
  if (c === "left" || c === "right") askTurn(c);
  else if (c === "faster") drive.gear = Math.min(drive.gear + 1, SPEEDS.length - 1);
  else if (c === "slower") drive.gear = Math.max(drive.gear - 1, 0);
  else if (c === "view") drive.inside = !drive.inside;
  else if (c === "exit") return stopDrive();
  updateHud();
  render();
}
function updateHud() {
  const turn = drive.want || (drive.turn && drive.turn.dir);
  const text = `${drive.pose.name}  ·  ${drive.gear ? SPEEDS[drive.gear] + " mph" : "Parked"}${turn ? `  ·  Turning ${turn}` : ""}`;
  if ($("hud").textContent !== text) $("hud").textContent = text;
  $("hud").hidden = !opts.controls;
}

/* ---------- Every frame ---------- */
function driveTick(dt, now) {
  // Park after ten minutes alone, so an unattended car doesn't keep downloading the city.
  if (now - lastInput > DRIFT_FOR && drive.gear) { drive.gear = 0; updateHud(); }
  let goal = SPEEDS[drive.gear] * 0.447;
  const bend = Math.abs(wrap(bearing([pointAt(drive.s + 8).x, pointAt(drive.s + 8).y], [pointAt(drive.s + 22).x, pointAt(drive.s + 22).y]) - drive.pose.heading));
  if (bend > 0.4) goal = Math.min(goal, 5.5);
  drive.v += clamp(goal - drive.v, -7 * dt, 3.5 * dt);
  const looking = drag || drive.lookYaw || drive.lookPitch;
  if (drive.v < 0.01 && !looking && Math.abs(wrap(drive.pose.heading - drive.camHeading)) < 0.002) return;
  drive.s += drive.v * dt;
  extend();
  if (drive.turn && drive.s > drive.turn.d + 8) drive.turn = null;
  drive.pose = computePose(dt);
  drive.camHeading += wrap(drive.pose.heading - drive.camHeading) * (1 - Math.exp(-(drive.inside ? 7 : 2.8) * dt));
  if (!drag) for (const k of ["lookYaw", "lookPitch"]) { drive[k] *= Math.exp(-2 * dt); if (Math.abs(drive[k]) < 0.002) drive[k] = 0; }
  if (now - drive.lastSample > 300) { drive.lastSample = now; matchGround(); }
  updateHud();
  render();
}
function matchGround() {
  // Surveyed street heights and the 3D model use slightly different zero levels.
  // Compare them where the road is clear; trees and trucks fall outside the range.
  for (const ahead of [4, 13, 22]) {
    const q = pointAt(drive.s + ahead);
    const h = tileset.getHeight(Cesium.Cartographic.fromDegrees(lonOf(q.x), latOf(q.y)), widget.scene);
    const diff = h - q.z;
    if (diff > -35 && diff < -30.5) drive.seen.push(diff);
  }
  if (drive.seen.length > 60) drive.seen.splice(0, drive.seen.length - 60);
  if (drive.seen.length > 5) {
    const mid = [...drive.seen].sort((a, b) => a - b)[Math.floor(drive.seen.length / 2)];
    drive.base += (mid - drive.base) * 0.15;
  }
}
function applyDriveCamera() {
  const { Cartesian3: C3, Matrix4: M4 } = Cesium, p = drive.pose;
  const at = C3.fromDegrees(lonOf(p.x), latOf(p.y), p.z + drive.base);
  const frame = Cesium.Transforms.eastNorthUpToFixedFrame(at);
  const dir = (h, k) => new C3(Math.sin(h) * Math.cos(k), Math.cos(h) * Math.cos(k), Math.sin(k));
  const world = (v) => M4.multiplyByPoint(frame, v, new C3()), axis = (v) => M4.multiplyByPointAsVector(frame, v, new C3());
  const h = drive.camHeading + drive.lookYaw;
  let eye, look;
  if (drive.inside) {
    look = dir(h, p.slope + 0.03 + drive.lookPitch);
    eye = new C3(Math.sin(p.heading) * 0.3, Math.cos(p.heading) * 0.3, 2);
  } else {
    const back = dir(h, 0);
    eye = new C3(-back.x * 11, -back.y * 11, 3.4 - Math.sin(p.slope) * 10);
    look = dir(h, p.slope - 0.1 + drive.lookPitch);
  }
  widget.camera.setView({ destination: world(eye), orientation: { direction: axis(look), up: axis(new C3(0, 0, 1)) } });
  const m = drive.model;
  if (m && m !== "loading") {
    m.show = !drive.inside;
    const f = dir(p.heading, p.slope), left = new C3(-Math.cos(p.heading), Math.sin(p.heading), 0), up = C3.cross(f, left, new C3());
    M4.multiply(frame, new M4(f.x, left.x, up.x, 0, f.y, left.y, up.y, 0, f.z, left.z, up.z, 0.05, 0, 0, 0, 1), m.modelMatrix);
  }
  const local = M4.multiplyByPoint(toCity, at, new C3());
  cityShader.setUniform("u_car", new Cesium.Cartesian4(local.x, local.y, local.z, 1));
  cityShader.setUniform("u_carDir", new Cesium.Cartesian2(Math.sin(p.heading), Math.cos(p.heading)));
}

// Little things that orbit on the 3D room map: satellites, comets and an asteroid belt.
import * as THREE from "../../games/shared/vendor/three.module.js";
import { SUN_GM, makeOrbit, orbitFromCentre, orbitPosition, orbitLine } from "./orbits.js";

const TAU = Math.PI * 2;
const rnd = (a, b) => a + Math.random() * (b - a);
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const DEG = Math.PI / 180;

function canvasTexture(w, h, draw) {
  const c = document.createElement("canvas"); c.width = w; c.height = h;
  draw(c.getContext("2d"), w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
const panelTexture = () => canvasTexture(64, 32, (g, w, h) => {
  g.fillStyle = "#4f6fe8"; g.fillRect(0, 0, w, h);
  g.strokeStyle = "#b9ccff"; g.lineWidth = 2;
  for (let x = 0; x <= w; x += 16) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, h); g.stroke(); }
  for (let y = 0; y <= h; y += 16) { g.beginPath(); g.moveTo(0, y); g.lineTo(w, y); g.stroke(); }
});
const faceTexture = () => canvasTexture(128, 128, (g) => {
  g.fillStyle = "#2a2440";
  for (const x of [40, 88]) { g.beginPath(); g.ellipse(x, 54, 9, 12, 0, 0, TAU); g.fill(); }
  g.fillStyle = "#fff";
  for (const x of [43, 91]) { g.beginPath(); g.arc(x, 49, 3.5, 0, TAU); g.fill(); }
  g.fillStyle = "rgba(255,110,150,.6)";
  for (const x of [22, 106]) { g.beginPath(); g.ellipse(x, 74, 11, 7, 0, 0, TAU); g.fill(); }
  g.strokeStyle = "#2a2440"; g.lineWidth = 6; g.lineCap = "round";
  g.beginPath(); g.arc(64, 68, 13, 0.25, Math.PI - 0.25); g.stroke();
});
// white, so each comet can tint it; the left edge is the comet's head
const tailTexture = () => canvasTexture(256, 64, (g, w, h) => {
  const img = g.createImageData(w, h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const u = x / (w - 1), v = (y / (h - 1)) * 2 - 1, i = (y * w + x) * 4;
    img.data[i] = img.data[i + 1] = img.data[i + 2] = 255;
    img.data[i + 3] = 235 * Math.pow(1 - u, 1.5) * Math.exp(-Math.pow(v / (0.2 + 0.45 * u), 2)) * (1 - v * v);
  }
  g.putImageData(img, 0, 0);
  for (let i = 0; i < 46; i++) {
    const u = Math.pow(Math.random(), 0.8), y = h / 2 + (Math.random() - 0.5) * h * (0.2 + 0.6 * u);
    g.fillStyle = `rgba(255,255,255,${0.85 * (1 - u)})`;
    const k = rnd(0.6, 1.3); g.beginPath(); g.ellipse(8 + u * (w - 16), y, k * 1.8, k, 0, 0, TAU); g.fill();   // wider, because the tail is stretched
  }
});

// soft edges across the dust trail
const softTexture = () => canvasTexture(4, 64, (g, w, h) => {
  const img = g.createImageData(w, h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const v = (y / (h - 1)) * 2 - 1, i = (y * w + x) * 4;
    img.data[i] = img.data[i + 1] = img.data[i + 2] = 255;
    img.data[i + 3] = 255 * Math.exp(-5 * v * v) * (1 - v * v);
  }
  g.putImageData(img, 0, 0);
});

/* ---------- satellites (each about 2 units wide; scaled down on the map) ---------- */
function satelliteKit() {
  const mat = (color, extra = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.55, emissive: color, emissiveIntensity: 0.28, ...extra });
  const M = { gold: mat(0xf6d77a), white: mat(0xf3f0ff), pink: mat(0xff9ec4), mint: mat(0x9be8c8), lilac: mat(0xc3b1ff), grey: mat(0x9aa3c0),
    dish: mat(0xf3f0ff, { side: THREE.DoubleSide }) };
  const panels = panelTexture();
  M.panel = new THREE.MeshStandardMaterial({ map: panels, emissiveMap: panels, emissive: 0xffffff, emissiveIntensity: 0.4, roughness: 0.4 });
  const add = (to, geo, m, p = [0, 0, 0], r = [0, 0, 0]) => { const x = new THREE.Mesh(geo, m); x.position.set(...p); x.rotation.set(...r); to.add(x); return x; };
  const rod = (len, r = 0.025) => new THREE.CylinderGeometry(r, r, len, 8);
  const wing = new THREE.BoxGeometry(0.62, 0.38, 0.04), bulb = new THREE.SphereGeometry(0.06, 12, 8);
  const wings = (g, x) => { add(g, rod(x * 2), M.grey, [0, 0, 0], [0, 0, Math.PI / 2]); add(g, wing, M.panel, [x, 0, 0]); add(g, wing, M.panel, [-x, 0, 0]); };
  return [
    () => {   // round body, wings and a dish
      const g = new THREE.Group();
      add(g, new THREE.CapsuleGeometry(0.3, 0.26, 6, 18), M.gold); wings(g, 0.76);
      add(g, new THREE.SphereGeometry(0.26, 20, 10, 0, TAU, 0, Math.PI * 0.42), M.dish, [0, 0.78, 0], [Math.PI, 0, 0]);
      add(g, rod(0.22), M.grey, [0, 0.6, 0]); add(g, bulb, M.pink, [0, -0.5, 0]);
      return { g, light: [0, -0.5, 0], color: 0xff7aa8 };
    },
    () => {   // pink ball with swept-back antennas
      const g = new THREE.Group();
      add(g, new THREE.SphereGeometry(0.4, 24, 18), M.pink); add(g, new THREE.TorusGeometry(0.405, 0.03, 8, 32), M.white, [0, 0, 0], [0, Math.PI / 2, 0]);
      for (const [y, z] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) {
        const from = new THREE.Vector3(-0.2, y * 0.2, z * 0.2), to = new THREE.Vector3(-1.1, y * 0.5, z * 0.5);
        const a = add(g, rod(from.distanceTo(to), 0.02), M.white);
        a.position.copy(from).add(to).multiplyScalar(0.5); a.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), to.clone().sub(from).normalize());
        add(g, bulb, M.gold, to.toArray());
      }
      return { g, light: [0, 0.44, 0], color: 0xffe08a };
    },
    () => {   // a tiny ring station
      const g = new THREE.Group();
      add(g, new THREE.TorusGeometry(0.72, 0.13, 12, 40), M.mint); add(g, new THREE.SphereGeometry(0.27, 20, 14), M.white);
      for (let i = 0; i < 3; i++) add(g, rod(1.36, 0.035), M.grey, [0, 0, 0], [0, 0, (i * Math.PI) / 3]);
      for (let i = 0; i < 8; i++) add(g, bulb, M.gold, [Math.cos((i * TAU) / 8) * 0.72, Math.sin((i * TAU) / 8) * 0.72, 0.11]);
      return { g, light: [0, 0, 0.32], color: 0x8affd0 };
    },
    () => {   // space telescope with its lid open
      const g = new THREE.Group();
      add(g, new THREE.CylinderGeometry(0.25, 0.3, 0.95, 24), M.lilac); add(g, new THREE.CylinderGeometry(0.31, 0.31, 0.14, 24), M.gold, [0, -0.3, 0]);
      add(g, new THREE.CylinderGeometry(0.26, 0.26, 0.04, 24), M.white, [0.3, 0.64, 0], [0, 0, -1.1]); wings(g, 0.74);
      return { g, light: [0, -0.54, 0], color: 0xb9a2ff };
    },
  ];
}

/* ---------- asteroids ---------- */
function rockGeometry(seed) {
  const g = new THREE.IcosahedronGeometry(1, 2), p = g.attributes.position, v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {   // the bumps depend only on position, so the faces stay joined
    v.fromBufferAttribute(p, i);
    const k = 1 + 0.13 * Math.sin(v.x * 2.7 + seed) + 0.11 * Math.sin(v.y * 3.3 + seed * 2) + 0.08 * Math.sin(v.z * 4.1 + seed * 3);
    p.setXYZ(i, v.x * k * 1.12, v.y * k * 0.9, v.z * k);
  }
  g.computeVertexNormals();
  return g;
}

export function createSpaceDecor(scene, glowTex) {
  const root = new THREE.Group(); scene.add(root);
  const groups = { satellites: new THREE.Group(), comets: new THREE.Group(), asteroids: new THREE.Group() };
  root.add(...Object.values(groups));
  const glow = (color, opacity) => new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color, opacity, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));

  /* ----- satellites: one for each of the first four planets; spares circle the sun ----- */
  const sats = satelliteKit().map((make, i) => {
    const { g, light, color } = make();
    groups.satellites.add(g);
    const lamp = glow(color, 1); lamp.position.set(...light); lamp.scale.setScalar(0.5); g.add(lamp);
    g.rotation.set(rnd(-0.4, 0.4), rnd(0, TAU), rnd(-0.3, 0.3));
    // a path of size 1, scaled to fit whatever it's circling
    const orb = makeOrbit({ a: 1, e: [0.14, 0.1, 0.06, 0.12][i], peri: rnd(0, TAU), incl: [24, 152, 18, 33][i] * DEG, node: i * 1.7 });
    return { g, lamp, orb, M: rnd(0, TAU),
      key: null, off: new THREE.Vector3(), centre: new THREE.Vector3(), blink: rnd(0, TAU) };
  });
  const hosts = [], spot = new THREE.Vector3();
  function moveSatellites(dt, time, planets, zoomed, still) {
    hosts.length = 0;
    for (const [id, p] of planets) { if (hosts.length === sats.length) break; hosts.push(id); }
    sats.forEach((s, i) => {
      const id = hosts[i], p = id === undefined ? null : planets.get(id);
      const grown = p ? clamp(p.body.scale.x / p.size, 0.001, 1) : 1;   // grows along with a planet that's still forming
      const a = p ? p.size * 1.6 + 0.4 : 3.5 + i * 0.22;
      // bigger planets pull harder, and wider paths take longer
      s.M += (p ? 1.25 * Math.sqrt(Math.pow(p.size / a, 3)) : makeOrbit({ a, e: 0 }).n) * dt;
      if (p) s.centre.copy(p.root.position); else s.centre.set(0, 0, 0);
      orbitPosition(s.orb, s.M, spot).multiplyScalar(p ? a * zoomed : a).add(s.centre);
      const key = p ? id : "sun";
      if (s.key !== null && s.key !== key && !still) s.off.copy(s.g.position).sub(spot);   // its planet changed: glide to the new one
      s.key = key;
      if (still) s.off.set(0, 0, 0); else s.off.multiplyScalar(Math.exp(-1.6 * dt));
      s.g.position.copy(spot).add(s.off);
      s.g.rotation.y += dt * 0.35;
      s.g.scale.setScalar(0.3 * zoomed * grown);
      s.lamp.material.opacity = 0.25 + 0.75 * Math.pow(0.5 + 0.5 * Math.sin(time * 2.6 + s.blink), 4);
    });
  }

  /* ----- comets: long, narrow orbits. They race past the sun, then spend most of their time far away.
     Each has a straight gas tail that always points away from the sun, and a dust trail left along the way it came.
     Sunlight pushes the dust outward, so the trail bends away from the sun as it ages. Both are brightest near the sun ----- */
  const tailTex = tailTexture(), softTex = softTexture(), tailGeo = new THREE.PlaneGeometry(1, 1).translate(0.5, 0, 0), headGeo = new THREE.SphereGeometry(1, 20, 14);
  const STEPS = 64, DUST = 190, LASTS = 4.2, PUSH = 0.3;   // trail pieces, specks of dust, seconds the dust lasts, how hard sunlight pushes it
  const white = new THREE.Color(0xffffff), cream = new THREE.Color(0xffe6bd);
  const active = (r) => clamp(13 / r, 0.22, 1);
  // Where dust released "age" seconds ago is now. Worked out from the orbit, so the trail is right from the first frame.
  function dustAt(orb, M, age, to) {
    const r = orbitPosition(orb, M - orb.n * age, to).length();
    const push = (0.5 * PUSH * SUN_GM * age * age) / (r * r);
    to.multiplyScalar(1 + (3 * (1 - Math.exp(-push / 3))) / r);   // eases off by 3 units, so the trail never kinks
    return r;   // how far from the sun it was released
  }
  function trailGeometry() {
    const g = new THREE.BufferGeometry(), n = (STEPS + 1) * 2, uv = new Float32Array(n * 2), index = [];
    for (let i = 0; i <= STEPS; i++) {
      uv.set([i / STEPS, 0, i / STEPS, 1], i * 4);
      if (i < STEPS) index.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
    }
    g.setAttribute("position", new THREE.BufferAttribute(new Float32Array(n * 3), 3));
    g.setAttribute("color", new THREE.BufferAttribute(new Float32Array(n * 3), 3));
    g.setAttribute("uv", new THREE.BufferAttribute(uv, 2)); g.setIndex(index);
    return g;
  }
  const shine = { transparent: true, depthWrite: false, blending: THREE.AdditiveBlending };
  const comets = [
    // near: closest distance to the sun. M: where each one starts (0 is its closest point), so there's usually one nearby
    { color: 0x9fdcff, near: 3.9, e: 0.72, peri: 0.5, incl: 12, node: 1.1, M: rnd(-1.2, 1.2) },    // short trip, nearly level with the planets
    { color: 0xffb3d9, near: 4.2, e: 0.82, peri: 2.5, incl: 42, node: 4.4, M: rnd(-0.6, 0.6) },    // medium trip, steeply tilted
    { color: 0xa9f5cf, near: 4.6, e: 0.9, peri: 4.5, incl: 162, node: 0.4, M: rnd(-0.35, 0.35) },  // long trip, and it goes round backwards
  ].map((c) => {
    const tint = new THREE.Color(c.color);
    const head = new THREE.Mesh(headGeo, new THREE.MeshBasicMaterial({ color: tint.clone().lerp(white, 0.75) }));
    const halo = glow(c.color, 0.4), core = glow(0xffffff, 0.9);
    const tail = new THREE.Mesh(tailGeo, new THREE.MeshBasicMaterial({ map: tailTex, color: c.color, side: THREE.DoubleSide, ...shine }));
    tail.matrixAutoUpdate = false;
    const trail = new THREE.Mesh(trailGeometry(), new THREE.MeshBasicMaterial({ map: softTex, vertexColors: true, side: THREE.DoubleSide, ...shine }));
    const dustGeo = new THREE.BufferGeometry();
    for (const name of ["position", "color"]) dustGeo.setAttribute(name, new THREE.BufferAttribute(new Float32Array(DUST * 3), 3));
    const dust = new THREE.Points(dustGeo, new THREE.PointsMaterial({ map: glowTex, vertexColors: true, ...shine }));
    const specks = Array.from({ length: DUST }, () => ({ born: rnd(0, LASTS), drift: new THREE.Vector3(rnd(-1, 1), rnd(-1, 1), rnd(-1, 1)).multiplyScalar(0.13), bright: rnd(0.35, 1) }));
    const orb = makeOrbit({ a: c.near / (1 - c.e), e: c.e, peri: c.peri, incl: c.incl * DEG, node: c.node });
    const path = new THREE.LineLoop(orbitLine(orb), new THREE.LineBasicMaterial({ color: c.color, transparent: true, opacity: 0.3, depthWrite: false }));
    path.visible = false;
    for (const x of [tail, trail, dust]) x.frustumCulled = false;   // they move every frame
    groups.comets.add(path, trail, dust, tail, halo, core, head);
    return { orb, M: c.M, head, halo, core, tail, trail, dust, specks, path, dustColor: tint.clone().lerp(cream, 0.6) };
  });
  const X = new THREE.Vector3(), Y = new THREE.Vector3(), Z = new THREE.Vector3(), speck = new THREE.Vector3(), along = new THREE.Vector3(), side = new THREE.Vector3();
  const line = Array.from({ length: STEPS + 1 }, () => new THREE.Vector3()), released = new Float32Array(STEPS + 1);
  function drawTrail(c, size, camera) {
    const pos = c.trail.geometry.attributes.position, col = c.trail.geometry.attributes.color;
    for (let i = 0; i <= STEPS; i++) released[i] = dustAt(c.orb, c.M, (i / STEPS) * LASTS, line[i]);
    for (let i = 0; i <= STEPS; i++) {
      const u = i / STEPS, p = line[i], half = size * (0.9 + 3.4 * u);
      along.copy(line[Math.min(STEPS, i + 1)]).sub(line[Math.max(0, i - 1)]);
      side.copy(camera.position).sub(p).cross(along);   // turns the strip towards the camera
      if (side.lengthSq() < 1e-8) side.set(0, 1, 0);
      side.normalize().multiplyScalar(half);
      const k = 0.85 * Math.pow(1 - u, 1.7) * active(released[i]), { r, g, b } = c.dustColor;
      pos.setXYZ(i * 2, p.x + side.x, p.y + side.y, p.z + side.z); pos.setXYZ(i * 2 + 1, p.x - side.x, p.y - side.y, p.z - side.z);
      col.setXYZ(i * 2, r * k, g * k, b * k); col.setXYZ(i * 2 + 1, r * k, g * k, b * k);
    }
    pos.needsUpdate = col.needsUpdate = true;
  }
  function drawDust(c, time, zoomed) {   // each speck stays where it was left, drifts outward, then fades
    const pos = c.dust.geometry.attributes.position, col = c.dust.geometry.attributes.color;
    c.specks.forEach((s, i) => {
      const age = (time + s.born) % LASTS, r0 = dustAt(c.orb, c.M, age, speck), k = s.bright * Math.pow(1 - age / LASTS, 1.3) * Math.min(1, age * 6) * active(r0);
      speck.addScaledVector(s.drift, age * zoomed);
      pos.setXYZ(i, speck.x, speck.y, speck.z);
      col.setXYZ(i, c.dustColor.r * k, c.dustColor.g * k, c.dustColor.b * k);
    });
    c.dust.material.size = 0.13 * zoomed;
    pos.needsUpdate = col.needsUpdate = true;
  }
  function moveComets(dt, time, zoomed, camera) {
    for (const c of comets) {
      c.M += c.orb.n * dt;
      const at = orbitPosition(c.orb, c.M, c.head.position), r = at.length(), k = active(r), size = 0.15 * zoomed;
      c.head.scale.setScalar(size * 0.8);
      c.core.position.copy(at); c.core.scale.setScalar(size * 4);
      c.halo.position.copy(at); c.halo.scale.setScalar(size * (6 + 6 * k)); c.halo.material.opacity = 0.16 + 0.3 * k;
      // the gas tail is a flat strip that turns around its own length to face the camera
      X.copy(at).normalize();
      Z.copy(camera.position).sub(at);
      Y.crossVectors(Z, X);
      if (Y.lengthSq() < 1e-6) Y.set(0, 1, 0);
      Y.normalize(); Z.crossVectors(X, Y).normalize();
      c.tail.material.opacity = 0.75 * clamp(15 / r, 0.1, 1);
      c.tail.matrix.makeBasis(X.multiplyScalar(clamp(34 / r, 0.6, 6.5) * zoomed), Y.multiplyScalar(size * 4.2), Z).setPosition(at);
      c.tail.matrixWorldNeedsUpdate = true;
      drawTrail(c, size, camera);
      drawDust(c, time, zoomed);
    }
  }

  /* ----- asteroids: a light scatter outside the last orbit, plus two bigger ones ----- */
  const rockMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.95, flatShading: true, emissive: 0x3a3550, emissiveIntensity: 0.6 });
  const pastel = [0xb9a9c9, 0xd9b8a8, 0xa6b8d6, 0xa9c9bb, 0xcfc3a5], EACH = 12, rockGeos = [1.3, 4.2, 7.7].map(rockGeometry);
  const loose = () => ({ out: 2.7 + rnd(-0.5, 0.5), dx: rnd(-0.55, 0.55), dz: rnd(-0.55, 0.55), incl: rnd(0, 4) * DEG, node: rnd(0, TAU), orb: null });
  const belts = rockGeos.map((geo) => {
    const mesh = new THREE.InstancedMesh(geo, rockMat, EACH), rocks = [];
    mesh.frustumCulled = false; groups.asteroids.add(mesh);
    for (let i = 0; i < EACH; i++) {
      rocks.push({ M: rnd(0, TAU), ...loose(), size: rnd(0.05, 0.14), rx: rnd(0, TAU), ry: rnd(0, TAU), turn: rnd(-0.6, 0.6) });
      mesh.setColorAt(i, new THREE.Color(pastel[i % pastel.length]));
    }
    return { mesh, rocks };
  });
  const big = Array.from({ length: 2 }, (_, i) => {
    const mesh = new THREE.Mesh(rockGeos[i % 3], new THREE.MeshStandardMaterial({ color: pastel[i], roughness: 0.95, flatShading: true, emissive: pastel[i], emissiveIntensity: 0.18 }));
    groups.asteroids.add(mesh);
    return { mesh, M: (i / 2) * TAU + rnd(-0.3, 0.3), ...loose(), out: 4, size: rnd(0.24, 0.34), turn: rnd(0.12, 0.3) };
  });
  const dummy = new THREE.Object3D();
  const everyRock = [...belts.flatMap((b) => b.rocks), ...big], base = { a: 0, cx: 0, cz: 0 };
  // optional faces, on every asteroid. They always look at the camera, and cost nothing while they're off
  const faces = new THREE.Group(), faceMat = new THREE.SpriteMaterial({ map: faceTexture(), transparent: true, depthWrite: false }), toCam = new THREE.Vector3();
  faces.visible = false; groups.asteroids.add(faces);
  for (const r of everyRock) { r.face = new THREE.Sprite(faceMat); r.face.renderOrder = 2; faces.add(r.face); }
  function placeFace(rock, at, size, camera) {
    if (!faces.visible) return;
    toCam.copy(camera.position).sub(at).normalize();
    rock.face.position.copy(at).addScaledVector(toCam, size * 1.37);
    rock.face.scale.setScalar(size * 1.6);
  }
  function fitAsteroids(edge, k) {   // k: how far to move towards the new last orbit this frame
    if (Math.abs(edge.a - base.a) + Math.abs(edge.cx - base.cx) + Math.abs(edge.cz - base.cz) < 1e-4) return;
    for (const v of ["a", "cx", "cz"]) base[v] += (edge[v] - base[v]) * k;
    for (const r of everyRock) r.orb = orbitFromCentre(base.a + r.out, base.cx + r.dx, base.cz + r.dz, { incl: r.incl, node: r.node });
  }
  function moveAsteroids(dt, zoomed, camera) {
    for (const { mesh, rocks } of belts) {
      rocks.forEach((k, i) => {
        k.M += k.orb.n * dt; k.rx += k.turn * dt; k.ry += k.turn * 0.7 * dt;
        orbitPosition(k.orb, k.M, dummy.position);
        dummy.rotation.set(k.rx, k.ry, 0); dummy.scale.setScalar(k.size * zoomed); dummy.updateMatrix();
        mesh.setMatrixAt(i, dummy.matrix);
        placeFace(k, dummy.position, k.size * zoomed, camera);
      });
      mesh.instanceMatrix.needsUpdate = true;
    }
    for (const b of big) {
      b.M += b.orb.n * dt; b.mesh.rotation.y += b.turn * dt; b.mesh.rotation.x += b.turn * 0.5 * dt;
      orbitPosition(b.orb, b.M, b.mesh.position);
      b.mesh.scale.setScalar(b.size * zoomed);
      placeFace(b, b.mesh.position, b.size * zoomed, camera);
    }
  }

  let time = 0;
  // Call every frame, after the camera has moved. Pass still = true to keep everything in place.
  function update(dt, { planets, edge, zoomed, camera, still }) {
    const step = still ? 0 : dt;
    time += step;
    fitAsteroids(edge, still || !base.a ? 1 : Math.min(1, dt * 2));   // make room smoothly for new orbits
    moveSatellites(step, time, planets, zoomed, still);
    moveComets(step, time, zoomed, camera);
    moveAsteroids(step, zoomed, camera);
  }
  return { update, groups, sats, comets, big, belts, everyRock, faces, dustAt, showFaces(on) { faces.visible = on; }, showPaths(on) { for (const c of comets) c.path.visible = on; } };
}

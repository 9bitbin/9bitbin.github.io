// 3D room map. Draws the sun, planets and sky; app.js keeps owning rooms, permissions and buttons.
// Room names are the existing HTML room buttons, positioned over the canvas (so they stay sharp and keyboard-usable).
import * as THREE from "./games/shared/vendor/three.module.js";

const SUN_R = 1.6, FOV = 55;
const smooth = (k) => k * k * (3 - 2 * k);
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const rnd = (a, b) => a + Math.random() * (b - a);
const backOut = (x) => 1 + 2.70158 * Math.pow(x - 1, 3) + 1.70158 * Math.pow(x - 1, 2);
function randDir() {
  const u = Math.random() * 2 - 1, t = Math.random() * Math.PI * 2, s = Math.sqrt(1 - u * u);
  return new THREE.Vector3(s * Math.cos(t), u, s * Math.sin(t));
}
// same room id = same look every visit
function hashId(id) { let h = 2166136261; for (const c of String(id)) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return h >>> 0; }
function seeded(seed) { let s = seed || 1; return () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

// People counts are public, so they size every planet. Activity is only known for rooms you're in.
export function roomSize(r) {
  const activity = r.member ? Math.min(r.activity || 0, 60) : 0;
  return Math.min(1.2, (0.45 + 0.09 * Math.sqrt(Math.min(r.members || 0, 10))) * (1 + activity / 120));
}

/* ---------- generated textures ---------- */
function hash2(x, y) { const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return s - Math.floor(s); }
function vnoise(x, y, px, py) {   // wraps, so there's no seam round the planet
  const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi;
  const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
  const x0 = xi % px, x1 = (x0 + 1) % px, y0 = yi % py, y1 = (y0 + 1) % py;
  const a = hash2(x0, y0), b = hash2(x1, y0), c = hash2(x0, y1), d = hash2(x1, y1);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
function fbm(u, v, bx, by, oct) {
  let s = 0, amp = 0.5, tot = 0;
  for (let o = 0, f = 1; o < oct; o++, f *= 2) { s += amp * vnoise(u * bx * f, v * by * f, bx * f, by * f); tot += amp; amp *= 0.5; }
  return s / tot;
}
function canvas(w, h) { const c = document.createElement("canvas"); c.width = w; c.height = h; return c; }
function srgb(c) { const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; }
function planetTextures(hex, kind, W) {
  const H = W / 2, cv = canvas(W, H), bv = canvas(W, H), g = cv.getContext("2d"), bg = bv.getContext("2d");
  const img = g.createImageData(W, H), bump = bg.createImageData(W, H);
  const rgb = [(hex >> 16) & 255, (hex >> 8) & 255, hex & 255];
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const u = x / W, v = y / H, n = fbm(u, v, 4, 2, 5);
    let k = n;
    if (kind === "gas") k = 0.65 * (0.5 + 0.5 * Math.sin((v + 0.25 * n) * Math.PI * 16)) + 0.35 * n;
    else if (fbm(u, v, 10, 5, 3) > 0.62) k *= 0.55;
    const i = (y * W + x) * 4;
    for (let c = 0; c < 3; c++) {
      const lo = rgb[c] * 0.4, hi = Math.min(255, rgb[c] * 1.25 + 25);
      img.data[i + c] = lo + (hi - lo) * k; bump.data[i + c] = 255 * k;
    }
    img.data[i + 3] = bump.data[i + 3] = 255;
  }
  g.putImageData(img, 0, 0); bg.putImageData(bump, 0, 0);
  return { map: srgb(cv), bump: new THREE.CanvasTexture(bv) };
}
function lightsTexture(activity, seed) {
  const W = 512, H = 256, c = canvas(W, H), g = c.getContext("2d"), rand = seeded(seed), a = Math.min(activity, 60);
  g.fillStyle = "#000"; g.fillRect(0, 0, W, H);
  for (let k = 0; k < 3 + Math.floor(a / 10); k++) {
    const cx = rand() * W, cy = H * (0.3 + rand() * 0.4);
    for (let i = 0; i < 6 + Math.floor(a / 3); i++) {
      g.fillStyle = `rgba(255,214,130,${0.5 + rand() * 0.5})`;
      g.fillRect(cx + (rand() - 0.5) * 40, cy + (rand() - 0.5) * 28, 2, 2);
    }
  }
  return srgb(c);
}
function galaxyTexture(arms, hue) {
  const c = canvas(256, 256), g = c.getContext("2d");
  g.translate(128, 128); g.globalCompositeOperation = "lighter";
  for (let i = 0; i < 2600; i++) {
    const t = Math.pow(Math.random(), 0.7), r = t * 120;
    const a = t * 6 + ((Math.PI * 2) / arms) * Math.floor(Math.random() * arms) + (Math.random() - 0.5) * 0.6;
    g.fillStyle = `hsla(${hue},80%,${70 - t * 30}%,${0.25 * (1 - t * 0.8)})`;
    g.beginPath(); g.arc(Math.cos(a) * r, Math.sin(a) * r * 0.45, 1 + Math.random() * 1.6, 0, 6.283); g.fill();
  }
  const core = g.createRadialGradient(0, 0, 0, 0, 0, 40);
  core.addColorStop(0, "rgba(255,250,235,.95)"); core.addColorStop(1, "rgba(255,250,235,0)");
  g.fillStyle = core; g.fillRect(-128, -128, 256, 256);
  return srgb(c);
}
function glowTexture() {
  const c = canvas(64, 64), g = c.getContext("2d"), r = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  r.addColorStop(0, "rgba(255,255,255,1)"); r.addColorStop(0.35, "rgba(255,255,255,.75)"); r.addColorStop(1, "rgba(255,255,255,0)");
  g.fillStyle = r; g.fillRect(0, 0, 64, 64);
  return srgb(c);
}
function padlockTexture() {
  const c = canvas(128, 128), g = c.getContext("2d");
  g.font = "96px system-ui, 'Segoe UI Emoji', 'Apple Color Emoji', sans-serif";
  g.textAlign = "center"; g.textBaseline = "middle"; g.fillText("🔒", 64, 70);
  return srgb(c);
}

/* ---------- shaders ---------- */
const SUN_VS = `varying vec3 vPos; void main(){ vPos=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }`;
const SUN_FS = `
  uniform float uTime; varying vec3 vPos;
  float h(vec3 p){ return fract(sin(dot(p,vec3(127.1,311.7,74.7)))*43758.5453); }
  float n(vec3 p){ vec3 i=floor(p),f=fract(p); f=f*f*(3.0-2.0*f);
    float a=mix(mix(h(i),h(i+vec3(1,0,0)),f.x),mix(h(i+vec3(0,1,0)),h(i+vec3(1,1,0)),f.x),f.y);
    float b=mix(mix(h(i+vec3(0,0,1)),h(i+vec3(1,0,1)),f.x),mix(h(i+vec3(0,1,1)),h(i+vec3(1,1,1)),f.x),f.y);
    return mix(a,b,f.z); }
  float fbm(vec3 p){ float s=0.0,a=0.5; for(int i=0;i<5;i++){ s+=a*n(p); p*=2.02; a*=0.5; } return s; }
  void main(){
    vec3 p=normalize(vPos)*2.2; float t=uTime;
    float q=fbm(p*1.6+vec3(0.0,t*0.35,t*0.2));
    float r=fbm(p*3.2-vec3(t*0.5,0.0,t*0.3)+q*2.0);
    float cells=smoothstep(0.35,0.8,r+0.35*q);
    vec3 col=mix(vec3(0.6,0.15,0.02),vec3(1.0,0.55,0.12),cells);
    col=mix(col,vec3(1.0,0.95,0.65),smoothstep(0.6,1.0,cells)*0.9);
    col*=0.85+0.35*(0.5+0.25*sin(t*2.3)+0.12*sin(t*5.1+1.3));
    gl_FragColor=vec4(col,1.0);
  }`;
const CORONA_VS = `varying vec3 vN,vV; void main(){ vec4 mv=modelViewMatrix*vec4(position,1.0); vN=normalize(normalMatrix*normal); vV=normalize(-mv.xyz); gl_Position=projectionMatrix*mv; }`;
const CORONA_FS = `
  uniform float uTime; varying vec3 vN,vV;
  void main(){
    float f=pow(1.0-abs(dot(normalize(vN),normalize(vV))),2.2);
    float flick=0.85+0.15*sin(uTime*3.1)+0.05*sin(uTime*7.7);
    gl_FragColor=vec4(mix(vec3(1.0,0.45,0.1),vec3(1.0,0.85,0.5),f),f*0.55*flick);
  }`;
const NIGHT_VS = `varying vec2 vUv; varying vec3 vN,vW; void main(){ vUv=uv; vec4 w=modelMatrix*vec4(position,1.0); vW=w.xyz; vN=normalize(mat3(modelMatrix)*normal); gl_Position=projectionMatrix*viewMatrix*w; }`;
const NIGHT_FS = `
  uniform sampler2D uLights; uniform float uStrength; varying vec2 vUv; varying vec3 vN,vW;
  void main(){ float night=1.0-smoothstep(-0.05,0.12,dot(normalize(vN),normalize(-vW)));
    gl_FragColor=vec4(texture2D(uLights,vUv).rgb*night*uStrength,1.0); }`;

/* ---------- the view ---------- */
// Throws if WebGL isn't available; app.js then keeps the 2D map.
export function createPlanetView({ canvas: el, isVisible, isStill, labelFor, onTap, onFocus, onSlow, onLost }) {
  const renderer = new THREE.WebGLRenderer({ canvas: el, antialias: true, powerPreference: "low-power" });
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2));
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x07070d);
  const camera = new THREE.PerspectiveCamera(FOV, 1, 0.1, 1500);
  scene.add(new THREE.PointLight(0xffe3a0, 2.2, 0, 0), new THREE.AmbientLight(0x404060, 1.0));

  const ball = new THREE.SphereGeometry(1, 48, 32);          // shared by every planet
  const ringGeo = new THREE.TorusGeometry(1.35, 0.035, 8, 64);
  const lockTex = padlockTexture(), glowTex = glowTexture();
  const texCache = new Map();                                // a few colours x 2 kinds, however many rooms
  const texturesFor = (hex, kind, width) => {
    const k = `${hex}-${kind}-${width}`;
    if (!texCache.has(k)) texCache.set(k, planetTextures(hex, kind, width));
    return texCache.get(k);
  };

  // sky (follows the camera, so zooming out never leaves it)
  const sky = new THREE.Group(); scene.add(sky);
  {
    const N = 3500, pos = new Float32Array(N * 3), col = new Float32Array(N * 3);
    for (let i = 0; i < N; i++) {
      const d = randDir().multiplyScalar(rnd(150, 530)), kind = Math.random(), b = rnd(0.55, 1);
      pos.set([d.x, d.y, d.z], i * 3);
      col.set(kind > 0.85 ? [b, b * 0.95, b * 0.8] : kind > 0.7 ? [b * 0.8, b * 0.9, b] : [b, b, b * 0.85], i * 3);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    g.setAttribute("color", new THREE.BufferAttribute(col, 3));
    sky.add(new THREE.Points(g, new THREE.PointsMaterial({ size: 2.2, vertexColors: true, transparent: true, opacity: 0.95, depthWrite: false })));
  }
  const galaxies = [[2, 210, 0.85, [-0.7, 0.15, -1]], [3, 260, 0.6, [0.8, -0.2, -0.9]], [2, 30, 0.5, [0.9, 0.3, 0.8]], [4, 290, 0.45, [-0.8, -0.3, 0.9]]].map(([arms, hue, opacity, dir]) => {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: galaxyTexture(arms, hue), transparent: true, opacity, depthWrite: false, blending: THREE.AdditiveBlending, rotation: rnd(0, 6) }));
    s.scale.setScalar(rnd(90, 180)); s.position.set(...dir).normalize().multiplyScalar(450); sky.add(s);
    return s;
  });

  // sun
  const time = { value: 0 };
  const sun = new THREE.Mesh(ball, new THREE.ShaderMaterial({ uniforms: { uTime: time }, vertexShader: SUN_VS, fragmentShader: SUN_FS }));
  sun.scale.setScalar(SUN_R);
  const corona = new THREE.Mesh(ball, new THREE.ShaderMaterial({ uniforms: { uTime: time }, vertexShader: CORONA_VS, fragmentShader: CORONA_FS, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
  scene.add(sun, corona);
  const FL = 160, flPos = new Float32Array(FL * 3), flVel = [], flLife = new Float32Array(FL), flGeo = new THREE.BufferGeometry();
  const flare = (i) => { const d = randDir(); flPos.set([d.x * SUN_R, d.y * SUN_R, d.z * SUN_R], i * 3); flVel[i] = d.multiplyScalar(rnd(0.3, 0.9)); flLife[i] = rnd(0.2, 1.6); };
  for (let i = 0; i < FL; i++) flare(i);
  flGeo.setAttribute("position", new THREE.BufferAttribute(flPos, 3));
  const flares = new THREE.Points(flGeo, new THREE.PointsMaterial({ color: 0xffb347, size: 0.26, map: glowTex, transparent: true, opacity: 0.8, blending: THREE.AdditiveBlending, depthWrite: false }));
  flares.frustumCulled = false; scene.add(flares);

  /* ----- planets ----- */
  const planets = new Map();   // room id -> planet
  const gone = new Set();      // exploded; ignore them if an old list is drawn again
  const effects = [];
  let outer = 8, zoomed = 1;
  const portrait = () => innerWidth < innerHeight;
  const homePitch = () => (portrait() ? 0.85 : Math.atan2(9, 26));

  function build(r) {
    const seed = hashId(r.id), size = roomSize(r), tex = texturesFor(r.color, size > 0.85 ? "gas" : "rocky", r.member ? 512 : 256);
    const root = new THREE.Group(), body = new THREE.Group();
    root.add(body); body.scale.setScalar(size);
    const own = [];            // things only this planet uses
    const mat = (m) => { own.push(m); return m; };
    const globe = new THREE.Mesh(ball, mat(new THREE.MeshStandardMaterial({ map: tex.map, bumpMap: tex.bump, bumpScale: 0.6, roughness: 0.85, metalness: 0.02, color: r.member ? 0xffffff : 0x8a8fa0 })));
    globe.rotation.y = seed % 6;
    const air = new THREE.Mesh(ball, mat(new THREE.MeshBasicMaterial({ color: r.color, transparent: true, opacity: 0.12, side: THREE.BackSide, depthWrite: false })));
    air.scale.setScalar(1.1);
    body.add(globe, air);
    if (r.member && r.activity > 0) {
      const lt = lightsTexture(r.activity, seed); own.push(lt);
      const night = new THREE.Mesh(ball, mat(new THREE.ShaderMaterial({
        uniforms: { uLights: { value: lt }, uStrength: { value: Math.min(1.4, 0.5 + r.activity / 40) } },
        vertexShader: NIGHT_VS, fragmentShader: NIGHT_FS, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false })));
      night.scale.setScalar(1.004); globe.add(night);
    }
    if (r.locked) {
      const ring = new THREE.Mesh(ringGeo, mat(new THREE.MeshBasicMaterial({ color: 0xf6d77a })));
      ring.rotation.x = Math.PI / 2.4;
      const lock = new THREE.Sprite(mat(new THREE.SpriteMaterial({ map: lockTex, transparent: true, depthWrite: false })));
      lock.position.y = 1.9; lock.scale.setScalar(0.9 / size);
      body.add(ring, lock);
    }
    scene.add(root);
    return { r, root, body, globe, own, size, key: lookKey(r), dist: 0, angle: 0, speed: 0, orbit: null };
  }
  const lookKey = (r) => [r.color, r.locked, r.member, r.members, r.activity].join("|");
  function destroy(p) {
    scene.remove(p.root); p.own.forEach((x) => x.dispose());
    if (p.orbit) { scene.remove(p.orbit); p.orbit.geometry.dispose(); p.orbit.material.dispose(); p.orbit = null; }
  }
  // Up to 10 rooms: one orbit each. More than that: outer orbits are shared, so the map stays a usable size.
  function layout(list) {
    let i = 0, ring = 0;
    const gap = portrait() ? 2.4 : 3;
    outer = 6;
    while (i < list.length) {
      const room = list.length <= 10 ? 1 : 3 + 2 * ring, count = Math.min(room, list.length - i);
      outer = 6 + ring * gap;
      for (let k = 0; k < count; k++, i++) {
        const p = planets.get(list[i].id);
        const slot = `${ring}/${k}/${count}`;
        if (p.slot !== slot) {
          const fresh = !p.slot; p.slot = slot;
          if (fresh) p.dist = outer;
          if (fresh || room > 1) p.angle = ring * 2.39996 + (k / count) * Math.PI * 2;   // a planet alone on its orbit keeps its place
          if (p.orbit) { scene.remove(p.orbit); p.orbit.geometry.dispose(); p.orbit.material.dispose(); p.orbit = null; }
          if (k === 0) {
            p.orbit = new THREE.Mesh(new THREE.RingGeometry(outer - 0.02, outer + 0.02, 128), new THREE.MeshBasicMaterial({ color: 0x3a3a52, side: THREE.DoubleSide, transparent: true, opacity: 0.6, depthWrite: false }));
            p.orbit.rotation.x = Math.PI / 2; scene.add(p.orbit);
          }
        }
        p.toDist = outer; p.speed = 3 / Math.pow(outer, 1.2);
        if (isStill()) p.dist = outer;
        place(p);
      }
      ring++;
    }
  }
  const place = (p) => p.root.position.set(Math.cos(p.angle) * p.dist, 0, Math.sin(p.angle) * p.dist);

  function setRooms(rooms, arriving = new Set()) {
    const list = rooms.filter((r) => !gone.has(r.id)), keep = new Set(list.map((r) => r.id)), before = outer;
    for (const [id, p] of planets) if (!keep.has(id)) { if (focused === id) home(); destroy(p); planets.delete(id); }
    for (const r of list) {
      const old = planets.get(r.id);
      if (old && old.key === lookKey(r)) { old.r = r; continue; }
      const p = build(r);
      if (old) { p.angle = old.angle; p.dist = old.dist; p.slot = old.slot; p.orbit = old.orbit; old.orbit = null; destroy(old); }
      planets.set(r.id, p);
    }
    layout(list);
    for (const id of arriving) if (planets.has(id) && !isStill()) form(id);
    if (outer !== before && !focused && !panned && !effects.length) home(true);
  }

  /* ----- create and delete effects ----- */
  function points(pos, color, size) {
    const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    const m = new THREE.Points(g, new THREE.PointsMaterial({ color, size, map: glowTex, transparent: true, depthWrite: false }));
    m.frustumCulled = false; scene.add(m);
    return m;
  }
  const drop = (m) => { scene.remove(m); if (m.geometry !== ball) m.geometry.dispose(); m.material.dispose(); };
  function form(id) {
    const N = 320, pos = new Float32Array(N * 3), bits = [];
    for (let i = 0; i < N; i++) bits.push({ from: randDir().multiplyScalar(rnd(10, 16)), shell: randDir().multiplyScalar(rnd(0.95, 1.5)), off: rnd(0, 6.28) });
    const first = planets.get(id), dust = points(pos, first.r.color, 0.16);
    first.body.scale.setScalar(0.001);
    let t = 0;
    effects.push({ type: "form", id, update(dt) {
      const p = planets.get(id); t += dt;
      const k = Math.min(t / 3, 1), e = smooth(k);
      if (!p || k >= 1) { if (p) p.body.scale.setScalar(p.size); drop(dust); return false; }
      const c = p.root.position;
      bits.forEach((b, i) => {
        const sw = Math.sin(t * 3 + b.off) * (1 - e) * 1.6, s = b.shell, R = p.size;
        pos[i * 3] = b.from.x + (c.x + s.x * R - b.from.x) * e + sw * s.z;
        pos[i * 3 + 1] = b.from.y * 0.6 * (1 - e) + (c.y + s.y * R) * e;
        pos[i * 3 + 2] = b.from.z + (c.z + s.z * R - b.from.z) * e - sw * s.x;
      });
      dust.geometry.attributes.position.needsUpdate = true;
      p.body.scale.setScalar(Math.max(0.001, p.size * backOut(clamp((k - 0.55) / 0.45, 0, 1))));
      dust.material.opacity = Math.min(1, (1 - k) / 0.1);
      return true;
    } });
  }
  function explode(id) {
    const p = planets.get(id); gone.add(id);
    if (!p) return;
    const c = p.root.position.clone(), { size } = p, color = p.r.color;
    planets.delete(id);
    // keep a shared orbit line if other planets still use it; the next setRooms tidies it up
    destroy(p);
    if (focused === id) { fly = null; focused = null; following = false; view.target.copy(c); }
    if (isStill()) { home(true); return; }
    const flash = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: 0xffffff, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false }));
    flash.position.copy(c); scene.add(flash);
    const shards = Array.from({ length: 36 }, () => {
      const m = new THREE.Mesh(new THREE.IcosahedronGeometry(size * rnd(0.08, 0.22), 0), new THREE.MeshStandardMaterial({ color, roughness: 0.9, flatShading: true, transparent: true }));
      const d = randDir(); m.position.copy(c).addScaledVector(d, size * rnd(0.1, 0.6)); scene.add(m);
      return { m, v: d.multiplyScalar(rnd(1.5, 4)), sx: rnd(-2, 2), sy: rnd(-2, 2) };
    });
    const N = 260, pos = new Float32Array(N * 3), vel = [];
    for (let i = 0; i < N; i++) { pos.set([c.x, c.y, c.z], i * 3); vel.push(randDir().multiplyScalar(rnd(0.8, 3.2))); }
    const dust = points(pos, 0xffffff, 0.12);
    let t = 0;
    effects.push({ type: "explode", id, update(dt) {
      const s = dt * 0.4; t += s;                  // slow motion: 40% speed
      const k = Math.min(t / 3.6, 1);
      if (k >= 1) { shards.forEach((x) => drop(x.m)); scene.remove(flash); flash.material.dispose(); drop(dust); if (!focused) home(); return false; }
      flash.scale.setScalar(size * 4 * (1 + k * 4)); flash.material.opacity = Math.max(0, 0.9 * (1 - k * 2.5));
      for (const x of shards) {
        x.m.position.addScaledVector(x.v, s); x.v.multiplyScalar(Math.exp(-0.7 * s));
        x.m.rotation.x += x.sx * s; x.m.rotation.y += x.sy * s; x.m.material.opacity = 1 - k;
      }
      vel.forEach((v, i) => { pos[i * 3] += v.x * s; pos[i * 3 + 1] += v.y * s; pos[i * 3 + 2] += v.z * s; });
      dust.geometry.attributes.position.needsUpdate = true; dust.material.opacity = 1 - k;
      return true;
    } });
  }

  /* ----- shooting stars ----- */
  let shot = null, nextShot = 2;
  function shootingStars(dt) {
    if (!shot && (nextShot -= dt) <= 0) {
      const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.BufferAttribute(new Float32Array(6), 3));
      const line = new THREE.Line(g, new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
      line.frustumCulled = false; sky.add(line);
      shot = { line, head: randDir().multiplyScalar(rnd(90, 130)), dir: new THREE.Vector3(rnd(-0.5, 0.5), rnd(-0.6, -0.3), rnd(-0.5, 0.5)).normalize(), life: 1.2 };
      nextShot = rnd(4, 13);
    }
    if (!shot) return;
    shot.life -= dt; shot.head.addScaledVector(shot.dir, 60 * dt);
    const a = shot.line.geometry.attributes.position, h = shot.head, d = shot.dir;
    a.setXYZ(0, h.x, h.y, h.z); a.setXYZ(1, h.x - d.x * 14, h.y - d.y * 14, h.z - d.z * 14); a.needsUpdate = true;
    shot.line.material.opacity = clamp(shot.life / 0.4, 0, 1) * 0.9;
    if (shot.life <= 0) { sky.remove(shot.line); shot.line.geometry.dispose(); shot.line.material.dispose(); shot = null; }
  }

  /* ----- camera: drag turns, two fingers or right-drag pans, pinch or wheel zooms; it never rolls ----- */
  const TILT = Math.PI / 2 - 0.001;   // straight up or down, minus a hair so the view can't flip over
  const view = { target: new THREE.Vector3(), yaw: 0, pitch: homePitch(), dist: 27.5 };
  const spin = { yaw: 0, pitch: 0, x: 0, y: 0 };
  const stopGlide = () => { spin.yaw = spin.pitch = spin.x = spin.y = 0; };   // drags glide to a stop
  let fly = null, focused = null, following = false, panned = false;
  const followAt = new THREE.Vector3(), axis = new THREE.Vector3();
  const homeDist = () => Math.max(27.5, outer * 1.72, (outer + 2.2) / (Math.tan((FOV * Math.PI) / 360) * camera.aspect));
  const maxDist = () => Math.max(70, homeDist() * 1.5);
  const tell = () => onFocus(!!focused || panned);   // shows the Unfocus button
  function startFly(to, done, level = false) {   // level: also turn back to the starting angle. `to` returns where to look and how far away, so moving planets are tracked
    stopGlide();
    if (isStill()) { const d = to(); view.target.copy(d.at); view.dist = d.dist; if (level) { view.yaw = 0; view.pitch = homePitch(); } fly = null; if (done) done(); return; }
    fly = { t: 0, from: view.target.clone(), dist: view.dist, to, done, level, yaw: Math.atan2(Math.sin(view.yaw), Math.cos(view.yaw)), pitch: view.pitch };
  }
  function focus(id, done) {
    const p = planets.get(id); if (!p) return false;
    focused = id; following = false; panned = false; tell();
    startFly(() => ({ at: (planets.get(id) || p).root.position, dist: Math.max(7, p.size * 6) * (portrait() ? 1.4 : 1) }), () => { following = true; followAt.copy((planets.get(id) || p).root.position); if (done) done(); });
    return true;
  }
  function home(now = false) {
    focused = null; following = false; panned = false; tell();
    const to = () => ({ at: new THREE.Vector3(), dist: homeDist() });
    if (now) { const d = to(); view.target.copy(d.at); view.dist = d.dist; view.yaw = 0; view.pitch = homePitch(); stopGlide(); fly = null; }
    else startFly(to, null, true);
  }
  function release() { following = false; }   // stop following, but stay where we are

  const fingers = new Map(); let moved = 0, pinch = 0, multi = false, panDrag = false;
  const spread = () => { const [a, b] = [...fingers.values()]; return Math.hypot(a.x - b.x, a.y - b.y); };
  el.addEventListener("pointerdown", (e) => {
    if (!fingers.size) {
      moved = 0; panDrag = e.button === 2 || (e.button === 0 && (e.shiftKey || e.ctrlKey || e.metaKey));
      multi = panDrag || e.button !== 0;   // only a plain tap or left click can select a planet
    }
    stopGlide();
    fingers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (fingers.size === 2) { multi = true; pinch = spread(); }
    try { el.setPointerCapture(e.pointerId); } catch { /* ignore */ }
  });
  el.addEventListener("pointermove", (e) => {
    const f = fingers.get(e.pointerId); if (!f) return;
    const dx = e.clientX - f.x, dy = e.clientY - f.y; f.x = e.clientX; f.y = e.clientY;
    moved += Math.hypot(dx, dy);
    if (fingers.size === 1 && panDrag) { if (moved > 6) { pan(dx, dy); spin.x = dx * 0.5; spin.y = dy * 0.5; } }
    else if (fingers.size === 1 && moved > 6) { const k = (Math.PI * 2) / innerHeight; spin.yaw = -dx * k * 0.5; spin.pitch = dy * k * 0.5; turn(-dx * k, dy * k); }
    else if (fingers.size === 2) { const s = spread(); if (pinch && s) zoom(pinch / s); pinch = s; pan(dx / 2, dy / 2); }
  });
  function turn(yaw, pitch) { view.yaw += yaw; view.pitch = clamp(view.pitch + pitch, -TILT, TILT); }
  // slides the view with your finger or mouse; stays within reach of the map
  function pan(dx, dy) {
    if (fly || (!dx && !dy)) return;
    const k = (2 * view.dist * Math.tan((FOV * Math.PI) / 360)) / innerHeight;
    view.target.addScaledVector(axis.setFromMatrixColumn(camera.matrixWorld, 0), -dx * k);
    view.target.addScaledVector(axis.setFromMatrixColumn(camera.matrixWorld, 1), dy * k);
    view.target.clampLength(0, outer * 2);
    if (!panned) { panned = true; tell(); }
  }
  el.addEventListener("contextmenu", (e) => e.preventDefault());   // right-drag pans instead of opening a menu
  const lift = (e, tap) => {
    if (!fingers.delete(e.pointerId)) return;
    if (tap && !fingers.size && !multi && moved <= 6) pick(e.clientX, e.clientY);
  };
  el.addEventListener("pointerup", (e) => lift(e, true));
  el.addEventListener("pointercancel", (e) => lift(e, false));
  function zoom(k) { if (!fly) view.dist = clamp(view.dist * k, 6, maxDist()); }
  el.addEventListener("wheel", (e) => { e.preventDefault(); zoom(Math.exp(clamp(e.deltaY, -120, 120) * 0.0015)); }, { passive: false });

  // Tap test in screen space, so small planets still get a finger-sized target (at least 24px radius)
  const v3 = new THREE.Vector3();
  function project(p) {
    v3.copy(p.root.position).project(camera);
    const depth = camera.position.distanceTo(p.root.position);
    return { x: (v3.x + 1) / 2 * innerWidth, y: (1 - v3.y) / 2 * innerHeight, front: v3.z < 1, depth, r: p.size * zoomed * innerHeight / (2 * Math.tan((FOV * Math.PI) / 360) * depth) };
  }
  function pick(x, y) {
    let best = null;
    for (const p of planets.values()) {
      const s = project(p), d = Math.hypot(s.x - x, s.y - y);
      if (s.front && d <= Math.max(24, s.r) && (!best || d / Math.max(24, s.r) < best.score)) best = { id: p.r.id, score: d / Math.max(24, s.r) };
    }
    if (best) onTap(best.id);
  }

  /* ----- loop: runs only while the map is on screen ----- */
  let raf = 0, last = 0, lost = false, wasSlow = false;
  function resize() {
    const wasHome = !focused && !fly && !panned, wasPortrait = camera.aspect < 1;
    renderer.setSize(innerWidth, innerHeight, false);
    camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix();
    if (wasPortrait !== portrait() && planets.size) layout([...planets.values()].map((p) => p.r));
    if (wasHome) view.dist = homeDist();
  }
  addEventListener("resize", resize);
  function frame(now) {
    if (lost || !isVisible()) { raf = 0; return; }
    raf = requestAnimationFrame(frame);
    const dt = Math.min((now - last) / 1000, 0.05); last = now;
    if (!isStill()) {
      time.value += dt; sun.rotation.y += dt * 0.1;
      for (let i = 0; i < FL; i++) {
        if ((flLife[i] -= dt) <= 0) flare(i);
        else { flPos[i * 3] += flVel[i].x * dt; flPos[i * 3 + 1] += flVel[i].y * dt; flPos[i * 3 + 2] += flVel[i].z * dt; }
      }
      flGeo.attributes.position.needsUpdate = true;
      for (const g of galaxies) g.material.rotation += dt * 0.01;
      for (const p of planets.values()) { p.angle += dt * p.speed; p.dist += (p.toDist - p.dist) * Math.min(1, dt * 2); place(p); p.globe.rotation.y += dt * 0.5; }
      shootingStars(dt);
    }
    corona.scale.setScalar(2.4 * (1 + 0.03 * Math.sin(time.value * 2.3) + 0.02 * Math.sin(time.value * 4.7)));
    for (let i = effects.length - 1; i >= 0; i--) if (!effects[i].update(dt)) effects.splice(i, 1);
    const slowNow = effects.some((x) => x.type === "explode");
    if (slowNow !== wasSlow) onSlow(wasSlow = slowNow);

    if (fly) {
      const f = fly, d = f.to(), k = Math.min((f.t += dt) / 1.2, 1), e = smooth(k);
      view.target.lerpVectors(f.from, d.at, e); view.dist = f.dist + (d.dist - f.dist) * e;
      if (f.level) { view.yaw = f.yaw * (1 - e); view.pitch = f.pitch + (homePitch() - f.pitch) * e; }
      if (k >= 1) { fly = null; if (f.done) f.done(); }
    } else if (following && planets.has(focused)) {   // move with the planet, keeping any pan
      const at = planets.get(focused).root.position;
      view.target.add(at).sub(followAt); followAt.copy(at);
    }

    if (!fingers.size && !isStill() && Math.abs(spin.yaw) + Math.abs(spin.pitch) + (Math.abs(spin.x) + Math.abs(spin.y)) * 0.01 > 0.0001) {
      turn(spin.yaw * dt * 60, spin.pitch * dt * 60); pan(spin.x * dt * 60, spin.y * dt * 60);
      const slow = Math.pow(0.9, dt * 60); spin.yaw *= slow; spin.pitch *= slow; spin.x *= slow; spin.y *= slow;
    }
    const cp = Math.cos(view.pitch);
    camera.position.set(Math.sin(view.yaw) * cp, Math.sin(view.pitch), Math.cos(view.yaw) * cp).multiplyScalar(view.dist).add(view.target);
    camera.lookAt(view.target); camera.updateMatrixWorld();
    sky.position.copy(camera.position);
    // from far away, planets are drawn up to 1.8x bigger so they stay visible (true size up close)
    zoomed = clamp(view.dist / 27.5, 1, 1.8);
    for (const p of planets.values()) p.root.scale.setScalar(zoomed);
    renderer.render(scene, camera);
    labels();
  }
  // With lots of rooms, names of rooms you're not in only appear up close
  function labels() {
    const crowded = planets.size > 12;
    for (const [id, p] of planets) {
      const card = labelFor(id); if (!card) continue;
      const s = project(p), show = s.front && (!crowded || p.r.member || focused === id || s.depth < 22);
      card.style.visibility = show ? "visible" : "hidden";
      if (show) card.style.transform = `translate3d(${s.x.toFixed(1)}px, ${(s.y + s.r * 1.45 + 4).toFixed(1)}px, 0) translateX(-50%)`;
    }
  }
  function start() { if (!raf && !lost) { last = performance.now(); raf = requestAnimationFrame(frame); } }
  el.addEventListener("webglcontextlost", (e) => { e.preventDefault(); lost = true; cancelAnimationFrame(raf); raf = 0; removeEventListener("resize", resize); onLost(); });

  resize(); home(true);
  return {
    setRooms, start, focus, home, release, explode,
  };
}

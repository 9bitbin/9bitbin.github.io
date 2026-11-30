// Real orbits for the 3D room map. Every path is an ellipse with the sun at one focus (Kepler's first law).
// Things move faster when they're closer to it (second law), and bigger orbits take longer (third law).
import * as THREE from "../../games/shared/vendor/three.module.js";

const TAU = Math.PI * 2;
export const SUN_GM = 26.5;   // the sun's pull, shared by everything that circles it. The first planet takes about 18 seconds

// a: half the long axis. e: how stretched it is (0 = a circle). peri: direction of the closest point.
// incl and node: how far the path tilts, and the line it tilts around. More than 90 degrees of tilt goes round backwards.
export function makeOrbit({ a, e, peri = 0, incl = 0, node = 0, gm = SUN_GM }) {
  const q = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(Math.cos(node), 0, Math.sin(node)), incl);
  return { a, e, peri, b: a * Math.sqrt(1 - e * e), n: Math.sqrt(gm / (a * a * a)), near: a * (1 - e), far: a * (1 + e),
    P: new THREE.Vector3(Math.cos(peri), 0, Math.sin(peri)).applyQuaternion(q),       // towards the closest point
    Q: new THREE.Vector3(-Math.sin(peri), 0, Math.cos(peri)).applyQuaternion(q) };    // a quarter turn further on
}
// The same, from where the middle of the ellipse sits (cx, cz) compared with the sun
export function orbitFromCentre(a, cx, cz, rest = {}) {
  return { ...makeOrbit({ a, e: Math.hypot(cx, cz) / a, peri: Math.atan2(-cz, -cx), ...rest }), cx, cz };
}
// Kepler's equation: turns steady time (M) into an angle on the ellipse (E)
export function solveKepler(M, e) {
  M = ((((M + Math.PI) % TAU) + TAU) % TAU) - Math.PI;
  let E = M + 0.85 * e * Math.sign(M);
  for (let i = 0; i < 12; i++) {
    const step = (E - e * Math.sin(E) - M) / (1 - e * Math.cos(E));
    E -= step;
    if (Math.abs(step) < 1e-9) break;
  }
  return E;
}
const onEllipse = (o, E, out) => out.copy(o.P).multiplyScalar(o.a * (Math.cos(E) - o.e)).addScaledVector(o.Q, o.b * Math.sin(E));
export const orbitPosition = (o, M, out) => onEllipse(o, solveKepler(M, o.e), out);
// The M that puts something in this direction from the sun
export function meanAt(o, angle) {
  const v = angle - o.peri, E = Math.atan2(o.b * Math.sin(v), o.a * (Math.cos(v) + o.e));
  return E - o.e * Math.sin(E);
}

// Planet orbits. Each one's middle moves only a little from the last, always by much less than the gap between
// orbits, so they're clearly oval and off-centre but never cross. On tall screens the long way runs up the screen.
export function ringOrbit(ring, gap, tall) {
  const way = tall ? -Math.PI / 2 : Math.PI + 0.3, a = 6 + ring * gap;
  let cx = Math.cos(way) * 0.75, cz = Math.sin(way) * 0.75;
  for (let i = 1; i <= ring; i++) {
    const turn = way + Math.sin(i * 2.1) * 0.7, step = gap * 0.28;
    cx += Math.cos(turn) * step; cz += Math.sin(turn) * step;
  }
  const o = orbitFromCentre(a, cx, cz, { incl: ((1 + ((ring * 37) % 40) / 10) * Math.PI) / 180, node: ring * 2.4 });
  // how far it reaches from the sun, sideways and front to back
  o.wide = Math.abs(cx) + Math.hypot(o.a * Math.cos(o.peri), o.b * Math.sin(o.peri));
  o.deep = Math.abs(cz) + Math.hypot(o.a * Math.sin(o.peri), o.b * Math.cos(o.peri));
  return o;
}
// A thin, flat band along the path (the planets' orbit lines)
export function orbitBand(o, half = 0.02, N = 256) {
  const pos = new Float32Array((N + 1) * 6), index = [], p = new THREE.Vector3(), out = new THREE.Vector3();
  for (let i = 0; i <= N; i++) {
    const E = (i / N) * TAU;
    onEllipse(o, E, p);
    out.copy(o.P).multiplyScalar(o.b * Math.cos(E)).addScaledVector(o.Q, o.a * Math.sin(E)).normalize();   // straight out from the path
    pos.set([p.x - out.x * half, p.y - out.y * half, p.z - out.z * half, p.x + out.x * half, p.y + out.y * half, p.z + out.z * half], i * 6);
    if (i < N) index.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.BufferAttribute(pos, 3)); g.setIndex(index);
  return g;
}
// A one-pixel line along the path (comets)
export function orbitLine(o, N = 360) {
  return new THREE.BufferGeometry().setFromPoints(Array.from({ length: N }, (_, i) => onEllipse(o, (i / N) * TAU, new THREE.Vector3())));
}

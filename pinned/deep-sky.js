// Deep sky for the 3D room map: stars, four spiral galaxies and shooting stars.
import * as THREE from "./games/shared/vendor/three.module.js";

const rnd = (a, b) => a + Math.random() * (b - a);
function randDir() {
  const u = Math.random() * 2 - 1, t = Math.random() * Math.PI * 2, s = Math.sqrt(1 - u * u);
  return new THREE.Vector3(s * Math.cos(t), u, s * Math.sin(t));
}

const GALAXIES = [[2, 210, 0.85], [3, 260, 0.6], [2, 30, 0.5], [4, 290, 0.45]];   // arms, hue, opacity

function galaxyTexture(arms, hue) {
  const c = document.createElement("canvas"); c.width = c.height = 256;
  const g = c.getContext("2d");
  g.translate(128, 128); g.globalCompositeOperation = "lighter";
  for (let i = 0; i < 2600; i++) {
    const t = Math.pow(Math.random(), 0.7), r = t * 120, falloff = 1 - t * 0.8;
    const a = t * 6 + ((Math.PI * 2) / arms) * Math.floor(Math.random() * arms) + (Math.random() - 0.5) * 0.6 * falloff;
    g.fillStyle = `hsla(${hue},80%,${70 - t * 30}%,${0.25 * falloff})`;
    g.beginPath(); g.arc(Math.cos(a) * r, Math.sin(a) * r * 0.45, rnd(1, 2.6), 0, Math.PI * 2); g.fill();
  }
  const core = g.createRadialGradient(0, 0, 0, 0, 0, 40);
  core.addColorStop(0, "rgba(255,250,235,.95)"); core.addColorStop(1, "rgba(255,250,235,0)");
  g.fillStyle = core; g.fillRect(-128, -128, 256, 256);
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// Everything is added to `parent`, which the map keeps centred on the camera.
export function createDeepSky(parent) {
  /* ----- stars ----- */
  const N = 1500, pos = new Float32Array(N * 3);
  for (let i = 0; i < N; i++) randDir().multiplyScalar(rnd(150, 530)).toArray(pos, i * 3);
  const starGeo = new THREE.BufferGeometry();
  starGeo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  parent.add(new THREE.Points(starGeo, new THREE.PointsMaterial({ color: 0xffffff, size: 0.25, transparent: true, opacity: 1, depthWrite: false })));

  /* ----- galaxies ----- */
  const galaxies = GALAXIES.map(([arms, hue, opacity]) => {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({
      map: galaxyTexture(arms, hue), opacity, transparent: true, depthWrite: false,
      blending: THREE.AdditiveBlending, rotation: rnd(0, Math.PI * 2),
    }));
    s.scale.setScalar(rnd(90, 180));
    s.position.copy(randDir()).multiplyScalar(rnd(420, 480));
    parent.add(s);
    return s;
  });
  function updateGalaxies(dt) { for (const g of galaxies) g.material.rotation += dt * 0.01; }

  /* ----- shooting stars ----- */
  const shooters = [];
  let nextShot = 2;
  function spawnShooter() {
    const head = randDir().multiplyScalar(rnd(70, 130)); head.y *= 0.6;
    const dir = new THREE.Vector3(rnd(-0.5, 0.5), rnd(-0.6, -0.3), rnd(-0.5, 0.5)).normalize();
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(new Float32Array(6), 3));
    const line = new THREE.Line(geo, new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
    line.frustumCulled = false;   // the points move every frame, so cached bounds would be wrong
    parent.add(line);
    shooters.push({ line, head, dir, speed: rnd(50, 80), length: rnd(10, 18), life: 1.2 });
  }
  function updateShooters(dt) {
    if ((nextShot -= dt) <= 0) { spawnShooter(); nextShot = rnd(4, 13); }
    for (let i = shooters.length - 1; i >= 0; i--) {
      const { line, head, dir, speed, length } = shooters[i];
      const life = (shooters[i].life -= dt);
      if (life <= 0) {
        parent.remove(line); line.geometry.dispose(); line.material.dispose();
        shooters.splice(i, 1);
        continue;
      }
      head.addScaledVector(dir, speed * dt);
      const p = line.geometry.attributes.position;
      p.setXYZ(0, head.x, head.y, head.z);
      p.setXYZ(1, head.x - dir.x * length, head.y - dir.y * length, head.z - dir.z * length);
      p.needsUpdate = true;
      line.material.opacity = Math.min(1, life / 0.4) * 0.9;
    }
  }

  return { updateGalaxies, updateShooters };
}

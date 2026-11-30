import * as THREE from '../vendor/three.module.js';

const W = 960, H = 544, FPS = 24, FRAMES = 124;
const T_END = (FRAMES - 1) / FPS; // 5.125 s

// ---------- deterministic RNG (no Math.random anywhere) ----------
function lcg(seed) {
  let s = seed >>> 0;
  return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
}

// ---------- procedural wood grain texture (in-code canvas, no external input) ----------
function woodTexture(seed, base, dark, light) {
  const c = document.createElement('canvas');
  c.width = 256; c.height = 256;
  const ctx = c.getContext('2d');
  const rnd = lcg(seed);
  ctx.fillStyle = base; ctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 110; i++) {
    const y0 = rnd() * 256;
    const a = 0.05 + rnd() * 0.12;
    ctx.strokeStyle = `rgba(${dark},${a})`;
    ctx.lineWidth = 0.5 + rnd() * 2;
    ctx.beginPath();
    let x = -12, y = y0;
    ctx.moveTo(x, y);
    while (x < 268) {
      const dx = 10 + rnd() * 22;
      const dy = (rnd() - 0.5) * 4;
      x += dx;
      ctx.quadraticCurveTo(x - dx / 2, y + dy * 2, x, y + dy);
      y += dy;
    }
    ctx.stroke();
  }
  for (let i = 0; i < 4; i++) {
    const x = rnd() * 256, y = rnd() * 256, r = 2 + rnd() * 5;
    ctx.strokeStyle = `rgba(${dark},0.2)`;
    ctx.lineWidth = 1;
    for (let k = 1; k <= 3; k++) {
      ctx.beginPath();
      ctx.ellipse(x, y, r * k * 0.9, r * k * 0.4, (rnd() - 0.5) * 0.4, 0, Math.PI * 2);
      ctx.stroke();
    }
  }
  for (let i = 0; i < 30; i++) {
    ctx.fillStyle = `rgba(${light},${0.03 + rnd() * 0.05})`;
    ctx.fillRect(0, rnd() * 256, 256, 1 + rnd() * 2);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

// ---------- renderer / scene / camera ----------
const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setSize(W, H);
renderer.setPixelRatio(1);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.15;
document.body.appendChild(renderer.domElement);

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x1e1a16);

const camera = new THREE.PerspectiveCamera(50, W / H, 0.05, 30);
const TARGET = new THREE.Vector3(0, 0.99, 0);

// procedural environment map for the brass reflections (fully in-code scene)
{
  const env = new THREE.Scene();
  env.add(new THREE.Mesh(new THREE.SphereGeometry(10, 16, 12),
    new THREE.MeshBasicMaterial({ color: 0x2a2521, side: THREE.BackSide })));
  const win = new THREE.Mesh(new THREE.PlaneGeometry(8, 5),
    new THREE.MeshBasicMaterial({ color: 0xfff1dc }));
  win.position.set(0, 1.5, -6); env.add(win);
  const ceil = new THREE.Mesh(new THREE.PlaneGeometry(10, 10),
    new THREE.MeshBasicMaterial({ color: 0x8a7a66 }));
  ceil.rotation.x = Math.PI / 2; ceil.position.y = 5; env.add(ceil);
  const flr = new THREE.Mesh(new THREE.PlaneGeometry(10, 10),
    new THREE.MeshBasicMaterial({ color: 0x3a2f26 }));
  flr.rotation.x = -Math.PI / 2; flr.position.y = -2; env.add(flr);
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(env, 0.05).texture;
  pmrem.dispose();
}

// ---------- room: floor, walls, baseboards ----------
const floorTex = woodTexture(101, '#4a3524', '20,12,6', '90,60,40');
floorTex.repeat.set(5, 5);
const floor = new THREE.Mesh(
  new THREE.PlaneGeometry(6, 6),
  new THREE.MeshStandardMaterial({ map: floorTex, roughness: 0.9 }));
floor.rotation.x = -Math.PI / 2;
floor.receiveShadow = true;
scene.add(floor);

const wallMat = new THREE.MeshStandardMaterial({ color: 0xa89b8a, roughness: 0.95 });
const walls = [
  [0, 1.4, -3.9, 6, 2.8, 2.8],
  [0, 1.4, 2.55, 6, 2.8, 0.1],
  [-3.05, 1.4, 0, 0.1, 2.8, 6],
  [3.05, 1.4, 0, 0.1, 2.8, 6],
];
for (const [x, y, z, sx, sy, sz] of walls) {
  const wall = new THREE.Mesh(new THREE.BoxGeometry(sx, sy, sz), wallMat);
  wall.position.set(x, y, z);
  wall.receiveShadow = true;
  scene.add(wall);
}
const ceiling = new THREE.Mesh(new THREE.PlaneGeometry(6.2, 7.6),
  new THREE.MeshStandardMaterial({ color: 0xb5aa9a, roughness: 0.95 }));
ceiling.rotation.x = Math.PI / 2;
ceiling.position.set(0, 2.8, -1.15);
scene.add(ceiling);
const baseMat = new THREE.MeshStandardMaterial({ color: 0x6e5d4c, roughness: 0.9 });
for (const [x, z, sx, sz] of [[0, -2.44, 6, 0.03], [0, 2.44, 6, 0.03], [-2.94, 0, 0.03, 6], [2.94, 0, 0.03, 6]]) {
  const b = new THREE.Mesh(new THREE.BoxGeometry(sx, 0.09, sz), baseMat);
  b.position.set(x, 0.045, z);
  scene.add(b);
}

// ---------- window on back wall (soft light source) ----------
{
  const wood = new THREE.MeshStandardMaterial({ color: 0x6b543c, roughness: 0.7 });
  const glass = new THREE.Mesh(
    new THREE.PlaneGeometry(1.3, 1.5),
    new THREE.MeshStandardMaterial({ color: 0x223344, emissive: 0xdfeaf5, emissiveIntensity: 0.85, roughness: 1 }));
  glass.position.set(0, 1.5, -2.44);
  scene.add(glass);
  const parts = [
    [0, 1.5 + 0.79, -2.44, 1.46, 0.08, 0.07],
    [0, 1.5 - 0.79, -2.44, 1.46, 0.08, 0.07],
    [-0.69, 1.5, -2.44, 0.08, 1.66, 0.07],
    [0.69, 1.5, -2.44, 0.08, 1.66, 0.07],
    [0, 1.5, -2.44, 0.035, 1.5, 0.05],
    [0, 1.5, -2.44, 1.3, 0.035, 0.05],
    [0, 0.72, -2.41, 1.5, 0.05, 0.12],
  ];
  for (const [x, y, z, sx, sy, sz] of parts) {
    const p = new THREE.Mesh(new THREE.BoxGeometry(sx, sy, sz), wood);
    p.position.set(x, y, z);
    p.castShadow = true; p.receiveShadow = true;
    scene.add(p);
  }
}

// ---------- wooden study desk ----------
const deskTex = woodTexture(7, '#8a5a33', '52,30,14', '190,140,90');
deskTex.repeat.set(2, 1.2);
const deskMat = new THREE.MeshStandardMaterial({ map: deskTex, roughness: 0.65 });
{
  const top = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.05, 0.9), deskMat);
  top.position.set(0, 0.725, 0);
  top.castShadow = true; top.receiveShadow = true;
  scene.add(top);
  for (const [x, z] of [[-0.72, -0.36], [0.72, -0.36], [-0.72, 0.36], [0.72, 0.36]]) {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.7, 0.07), deskMat);
    leg.position.set(x, 0.35, z);
    leg.castShadow = true; leg.receiveShadow = true;
    scene.add(leg);
  }
  for (const [x, z, sx, sz] of [[0, -0.405, 1.38, 0.045], [0, 0.405, 1.38, 0.045],
                                [-0.735, 0, 0.045, 0.78], [0.735, 0, 0.045, 0.78]]) {
    const apron = new THREE.Mesh(new THREE.BoxGeometry(sx, 0.06, sz), deskMat);
    apron.position.set(x, 0.67, z);
    apron.castShadow = true; apron.receiveShadow = true;
    scene.add(apron);
  }
}

// study book (context)
{
  const cover = new THREE.Mesh(new THREE.BoxGeometry(0.21, 0.035, 0.15),
    new THREE.MeshStandardMaterial({ color: 0x5a2f24, roughness: 0.7 }));
  cover.position.set(0.52, 0.7675, -0.22);
  cover.rotation.y = 0.12;
  cover.castShadow = true; cover.receiveShadow = true;
  const pages = new THREE.Mesh(new THREE.BoxGeometry(0.195, 0.026, 0.135),
    new THREE.MeshStandardMaterial({ color: 0xe8ddc4, roughness: 0.9 }));
  pages.position.set(0.525, 0.7715, -0.22);
  pages.rotation.y = 0.12;
  scene.add(cover, pages);
}

// ---------- polished brass orrery ----------
const brass = new THREE.MeshStandardMaterial({ color: 0xb5892f, metalness: 1.0, roughness: 0.22 });
const brassBright = new THREE.MeshStandardMaterial({ color: 0xc9a227, metalness: 1.0, roughness: 0.18 });
const orrery = new THREE.Group();
orrery.position.set(0, 0.75, 0);
scene.add(orrery);

function addBrass(geo, x, y, z, mat) {
  const m = new THREE.Mesh(geo, mat || brass);
  m.position.set(x, y, z);
  m.castShadow = true; m.receiveShadow = true;
  orrery.add(m);
  return m;
}

// base + column + top hub
addBrass(new THREE.CylinderGeometry(0.11, 0.125, 0.02, 48), 0, 0.01, 0);
addBrass(new THREE.CylinderGeometry(0.085, 0.1, 0.015, 48), 0, 0.0275, 0);
addBrass(new THREE.CylinderGeometry(0.008, 0.008, 0.276, 20), 0, 0.163, 0);
addBrass(new THREE.CylinderGeometry(0.016, 0.016, 0.012, 24), 0, 0.30, 0);

// central sun
const sunMat = new THREE.MeshStandardMaterial({
  color: 0xffc23e, emissive: 0xff9d2e, emissiveIntensity: 1.25,
  metalness: 0.3, roughness: 0.35 });
const sun = new THREE.Mesh(new THREE.SphereGeometry(0.045, 32, 24), sunMat);
sun.position.set(0, 0.22, 0);
sun.castShadow = true;
orrery.add(sun);
const sunLight = new THREE.PointLight(0xffb45e, 0.7, 1.4, 2);
sunLight.position.set(0, 0.97, 0);
scene.add(sunLight);

// planets on thin arms: inner faster than outer
const PLANETS = [
  { orbit: 0.090, plane: 0.270, r: 0.014, color: 0x9d948c, rough: 0.85, metal: 0.1,  omega: 1.60, phase: 15 },
  { orbit: 0.140, plane: 0.276, r: 0.017, color: 0xd8b46a, rough: 0.55, metal: 0.1,  omega: 1.15, phase: 95 },
  { orbit: 0.190, plane: 0.282, r: 0.017, color: 0x3a6fb0, rough: 0.45, metal: 0.15, omega: 0.80, phase: 180 },
  { orbit: 0.240, plane: 0.288, r: 0.015, color: 0xb04a2a, rough: 0.8,  metal: 0.05, omega: 0.55, phase: 258 },
  { name: "saturn", orbit: 0.290, plane: 0.294, r: 0.019, color: 0xcdb287, rough: 0.55, metal: 0.1,  omega: 0.38, phase: 330 },
];
const planetGroups = [];
for (const p of PLANETS) {
  const g = new THREE.Group();
  const ring = new THREE.Mesh(new THREE.TorusGeometry(p.orbit, 0.0028, 8, 72), brassBright);
  ring.rotation.x = Math.PI / 2;
  ring.position.set(0, p.plane, 0);
  ring.castShadow = true; ring.receiveShadow = true;
  g.add(ring);
  const arm = new THREE.Mesh(new THREE.BoxGeometry(p.orbit - 0.014, 0.005, 0.007), brass);
  arm.position.set((0.014 + p.orbit) / 2, p.plane, 0);
  arm.castShadow = true; arm.receiveShadow = true;
  g.add(arm);
  const post = new THREE.Mesh(new THREE.CylinderGeometry(0.0018, 0.0018, 0.02, 8), brass);
  post.position.set(p.orbit, p.plane + 0.01, 0);
  post.castShadow = true;
  g.add(post);
  const planet = new THREE.Mesh(
    new THREE.SphereGeometry(p.r, 24, 18),
    new THREE.MeshStandardMaterial({ color: p.color, roughness: p.rough, metalness: p.metal }));
  planet.position.set(p.orbit, p.plane + 0.02 + p.r, 0);
  planet.castShadow = true;
  g.add(planet);
  if (p.name === "saturn") {
    const sring = new THREE.Mesh(new THREE.TorusGeometry(0.030, 0.0055, 8, 48),
      new THREE.MeshStandardMaterial({ color: 0xd6c294, roughness: 0.5, metalness: 0.2, side: THREE.DoubleSide }));
    sring.position.copy(planet.position);
    sring.rotation.x = Math.PI / 2 - 0.55;
    sring.castShadow = true;
    g.add(sring);
  }
  orrery.add(g);
  planetGroups.push(g);
}

// ---------- lighting: soft window light ----------
const key = new THREE.DirectionalLight(0xfff0dd, 2.6);
key.position.set(0.2, 1.9, -2.3);
key.target.position.set(0, 0.85, 0.4);
key.castShadow = true;
key.shadow.mapSize.set(2048, 2048);
key.shadow.camera.left = -1.4; key.shadow.camera.right = 1.4;
key.shadow.camera.top = 1.4; key.shadow.camera.bottom = -1.4;
key.shadow.camera.near = 0.5; key.shadow.camera.far = 6;
key.shadow.bias = -0.0004;
key.shadow.normalBias = 0.02;
key.shadow.radius = 4;
scene.add(key, key.target);

scene.add(new THREE.HemisphereLight(0xcfe0ee, 0x54453a, 0.75));
const fill = new THREE.DirectionalLight(0x9db4cc, 0.5);
fill.position.set(1.2, 1.3, 1.6);
scene.add(fill);
const spill = new THREE.PointLight(0xffe9c9, 0.5, 4, 2);
spill.position.set(0, 1.6, -2.0);
scene.add(spill);

// ---------- camera orbit (slow, at desk height) ----------
const CAM_R = 0.75, CAM_Y = 0.78;
const AZ0 = THREE.MathUtils.degToRad(-50), AZ_SWEEP = THREE.MathUtils.degToRad(100);

function applyState(t) {
  for (let i = 0; i < planetGroups.length; i++) {
    const p = PLANETS[i];
    planetGroups[i].rotation.y = THREE.MathUtils.degToRad(p.phase) + p.omega * t;
  }
  const az = AZ0 + AZ_SWEEP * (t / T_END);
  camera.position.set(CAM_R * Math.sin(az), CAM_Y, CAM_R * Math.cos(az));
  camera.lookAt(TARGET);
  camera.updateMatrixWorld();
}

let currentT = 0;
let paused = false;
let lastNow = performance.now();

function seek(t) {
  currentT = t;
  applyState(t);
  renderer.render(scene, camera);
}

function pause() { paused = true; }

function getCameraState() {
  return {
    position: [camera.position.x, camera.position.y, camera.position.z],
    quaternion: [camera.quaternion.x, camera.quaternion.y, camera.quaternion.z, camera.quaternion.w],
    fov: camera.fov,
  };
}

window.reconstruction = { pause, seek, getCameraState };

function loop() {
  if (paused) return;
  const now = performance.now();
  let t = currentT + (now - lastNow) / 1000;
  lastNow = now;
  if (t > T_END) t -= T_END;
  seek(t);
  requestAnimationFrame(loop);
}
seek(0);
requestAnimationFrame(loop);

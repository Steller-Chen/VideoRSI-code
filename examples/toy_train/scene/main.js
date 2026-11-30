import * as THREE from "../vendor/three.module.js";

// ---------------------------------------------------------------- constants
const W = 960, H = 544, FPS = 24, FRAMES = 124;
const T_LAST = (FRAMES - 1) / FPS;          // 5.125 s
const RUG_TOP = 0.05;
const BLOCK = 0.18;
const TOWER_X = 2.4;
const T_IMPACT = 2.3;

// ---------------------------------------------------------------- helpers
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const lerp = (a, b, s) => a + (b - a) * s;
const smooth = (s) => s * s * (3 - 2 * s);

function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const rnd = mulberry32(0xC0FFEE);

// ---------------------------------------------------------------- renderer
const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
renderer.setPixelRatio(1);
renderer.setSize(W, H);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.15;
renderer.outputColorSpace = THREE.SRGBColorSpace;
document.body.appendChild(renderer.domElement);

const scene = new THREE.Scene();
scene.background = new THREE.Color(0xf6e7cf);

const camera = new THREE.PerspectiveCamera(60, W / H, 0.05, 60);

// ---------------------------------------------------------------- lights
const hemi = new THREE.HemisphereLight(0xfff3e0, 0x9a7452, 0.6);
scene.add(hemi);

const sun = new THREE.DirectionalLight(0xffd9a0, 2.0);
sun.position.set(1.2, 3.0, -5.5);
sun.target.position.set(0.5, 0, 1.5);
sun.castShadow = true;
sun.shadow.mapSize.set(1024, 1024);
sun.shadow.camera.left = -6; sun.shadow.camera.right = 6;
sun.shadow.camera.top = 4;  sun.shadow.camera.bottom = -4;
sun.shadow.camera.near = 1; sun.shadow.camera.far = 14;
sun.shadow.bias = -0.0005;
scene.add(sun, sun.target);

const fill = new THREE.DirectionalLight(0xfff1dd, 0.3);
fill.position.set(-3, 2.5, 4.5);
scene.add(fill);

// ---------------------------------------------------------------- materials
const mat = {
  floor:    new THREE.MeshStandardMaterial({ color: 0xd9b28a, roughness: 0.9 }),
  plank:    new THREE.MeshStandardMaterial({ color: 0xc49a6e, roughness: 0.95 }),
  wall:     new THREE.MeshStandardMaterial({ color: 0xe8d5b5, roughness: 0.95 }),
  wallL:    new THREE.MeshStandardMaterial({ color: 0xe6d3b3, roughness: 0.95 }),
  ceiling:  new THREE.MeshStandardMaterial({ color: 0xf7ecd9, roughness: 1 }),
  base:     new THREE.MeshStandardMaterial({ color: 0xe8d9bd, roughness: 0.9 }),
  window:   new THREE.MeshStandardMaterial({ color: 0xfaf3e6, roughness: 0.6 }),
  pane:     new THREE.MeshStandardMaterial({ color: 0xffe3a8, emissive: 0xffb84d, emissiveIntensity: 3.2, roughness: 0.4 }),
  beam:     new THREE.MeshBasicMaterial({ color: 0xffe2ae, transparent: true, opacity: 0.07, depthWrite: false }),
  beam2:    new THREE.MeshBasicMaterial({ color: 0xffe2ae, transparent: true, opacity: 0.07, depthWrite: false }),
  rug:      new THREE.MeshStandardMaterial({ color: 0xe9d8bd, roughness: 1 }),
  rugBorder:new THREE.MeshStandardMaterial({ color: 0xc25b4e, roughness: 1 }),
  bandBlue: new THREE.MeshStandardMaterial({ color: 0x8fa8c8, roughness: 1 }),
  bandGold: new THREE.MeshStandardMaterial({ color: 0xd9a441, roughness: 1 }),
  tie:      new THREE.MeshStandardMaterial({ color: 0x9c6b3f, roughness: 0.85 }),
  rail:     new THREE.MeshStandardMaterial({ color: 0x7a4a26, roughness: 0.7 }),
  red:      new THREE.MeshStandardMaterial({ color: 0xd63b2f, roughness: 0.5 }),
  redDark:  new THREE.MeshStandardMaterial({ color: 0xa5281f, roughness: 0.55 }),
  wheel:    new THREE.MeshStandardMaterial({ color: 0x3a2a22, roughness: 0.6 }),
  yellow:   new THREE.MeshStandardMaterial({ color: 0xffe08a, emissive: 0xffc94d, emissiveIntensity: 0.7, roughness: 0.4 }),
  cargo:    new THREE.MeshStandardMaterial({ color: 0x3f6fd8, roughness: 0.5 }),
  teddy:    new THREE.MeshStandardMaterial({ color: 0x9c6b43, roughness: 0.95 }),
  teddyL:   new THREE.MeshStandardMaterial({ color: 0xc9a27a, roughness: 0.95 }),
  teddyD:   new THREE.MeshStandardMaterial({ color: 0x4a3325, roughness: 0.9 }),
  shelf:    new THREE.MeshStandardMaterial({ color: 0xb08050, roughness: 0.85 }),
  toybox:   new THREE.MeshStandardMaterial({ color: 0x5a9a94, roughness: 0.8 }),
  toyboxRim:new THREE.MeshStandardMaterial({ color: 0x4d8781, roughness: 0.8 }),
  ballY:    new THREE.MeshStandardMaterial({ color: 0xf2c14e, roughness: 0.4 }),
  ballR:    new THREE.MeshStandardMaterial({ color: 0xd64541, roughness: 0.4 }),
};
const bookMats = [0xd64541, 0x4a7fd6, 0xf2c14e, 0x5aa557, 0x8a5fc9, 0xe8842c].map(
  c => new THREE.MeshStandardMaterial({ color: c, roughness: 0.85 }));

function box(w, h, d, material, x, y, z, cast = true, receive = true) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material);
  m.position.set(x, y, z);
  m.castShadow = cast; m.receiveShadow = receive;
  scene.add(m);
  return m;
}

// ---------------------------------------------------------------- room
const floor = new THREE.Mesh(new THREE.PlaneGeometry(16, 14), mat.floor);
floor.rotation.x = -Math.PI / 2;
floor.position.set(0, 0, 1.5);
floor.receiveShadow = true;
scene.add(floor);
for (let i = -8; i <= 8; i++) {
  box(0.015, 0.003, 14, mat.plank, i * 0.9, 0.0015, 1.5, false, true);
}
box(16, 3.2, 0.15, mat.wall, 0, 1.6, -2.5, false, true);      // back wall
box(0.15, 3.2, 14, mat.wallL, -4.9, 1.6, 1.5, false, true);   // left wall
const ceiling = new THREE.Mesh(new THREE.PlaneGeometry(16, 14), mat.ceiling);
ceiling.rotation.x = Math.PI / 2;
ceiling.position.set(0, 3.2, 1.5);
scene.add(ceiling);
box(16, 0.12, 0.05, mat.base, 0, 0.06, -2.41, false, true);   // baseboards
box(0.05, 0.12, 14, mat.base, -4.81, 0.06, 1.5, false, true);

// small picture frames on the back wall
box(0.34, 0.34, 0.02, mat.window, -0.9, 1.75, -2.41);
box(0.28, 0.28, 0.02, new THREE.MeshStandardMaterial({ color: 0x6b8fc9, roughness: 0.8 }), -0.9, 1.75, -2.405, false, false);
box(0.34, 0.34, 0.02, mat.window, 2.35, 1.65, -2.41);
box(0.28, 0.28, 0.02, new THREE.MeshStandardMaterial({ color: 0xd98a5f, roughness: 0.8 }), 2.35, 1.65, -2.405, false, false);

// window (back wall) with warm morning pane
box(1.7, 1.3, 0.08, mat.window, 0.9, 1.4, -2.42);
const pane = box(1.5, 1.1, 0.02, mat.pane, 0.9, 1.4, -2.395, false, false);
box(1.5, 0.04, 0.03, mat.window, 0.9, 1.4, -2.385);
box(0.04, 1.1, 0.03, mat.window, 0.9, 1.4, -2.385);
box(1.9, 0.06, 0.14, mat.window, 0.9, 0.8, -2.37);

// sunbeams falling from the window across the rug
function sunbeam(width, matB, xShift) {
  const geo = new THREE.PlaneGeometry(width, 4.17);
  geo.rotateX(-Math.PI / 2);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const z = pos.getY(i);                       // -2.085..2.085 (local, = world z offset)
    pos.setX(i, pos.getX(i) + ((z + 2.085) / 4.17) * xShift);
  }
  geo.computeVertexNormals();
  const m = new THREE.Mesh(geo, matB);
  m.position.set(0.9, 0.004, -0.35);
  m.receiveShadow = false;
  scene.add(m);
  return m;
}
sunbeam(2.2, mat.beam, 0.25);
sunbeam(1.3, mat.beam2, 0.20);

// ---------------------------------------------------------------- rug
box(7.0, RUG_TOP, 4.4, mat.rug, 0.3, RUG_TOP / 2, 0.2);
box(7.0, 0.006, 0.18, mat.rugBorder, 0.3, 0.053, 2.31, false, true);
box(7.0, 0.006, 0.18, mat.rugBorder, 0.3, 0.053, -1.91, false, true);
box(0.18, 0.006, 4.04, mat.rugBorder, -3.11, 0.053, 0.2, false, true);
box(0.18, 0.006, 4.04, mat.rugBorder, 3.71, 0.053, 0.2, false, true);
box(0.22, 0.006, 4.04, mat.bandBlue, -1.9, 0.053, 0.2, false, true);
box(0.22, 0.006, 4.04, mat.bandGold, 0.35, 0.053, 0.2, false, true);
box(0.22, 0.006, 4.04, mat.bandBlue, 2.3, 0.053, 0.2, false, true);
box(7.0, 0.004, 0.05, mat.rugBorder, 0.3, 0.052, 0.2, false, true); // faint warp line
box(7.0, 0.004, 0.05, mat.rugBorder, 0.3, 0.052, 1.1, false, true);
box(7.0, 0.004, 0.05, mat.rugBorder, 0.3, 0.052, -0.7, false, true);

// ---------------------------------------------------------------- wooden track
for (let x = -2.9; x <= 3.01; x += 0.28) {
  box(0.1, 0.03, 0.36, mat.tie, x, 0.065, 0);
}
box(6.1, 0.03, 0.05, mat.rail, 0.05, 0.095, 0.115);
box(6.1, 0.03, 0.05, mat.rail, 0.05, 0.095, -0.115);

// ---------------------------------------------------------------- train
const train = new THREE.Group();
scene.add(train);

function mesh(geo, material, x, y, z, cast = true) {
  const m = new THREE.Mesh(geo, material);
  m.position.set(x, y, z);
  m.castShadow = cast; m.receiveShadow = true;
  train.add(m);
  return m;
}

// locomotive (origin = body center)
mesh(new THREE.BoxGeometry(0.62, 0.22, 0.22), mat.red, 0, 0.225, 0);         // body
mesh(new THREE.BoxGeometry(0.30, 0.36, 0.24), mat.redDark, -0.19, 0.295, 0); // cab
mesh(new THREE.BoxGeometry(0.32, 0.03, 0.28), mat.redDark, -0.19, 0.49, 0);  // roof
mesh(new THREE.CylinderGeometry(0.055, 0.075, 0.18, 16), mat.red, 0.18, 0.43, 0);    // chimney
const cow = mesh(new THREE.BoxGeometry(0.18, 0.12, 0.22), mat.redDark, 0.39, 0.165, 0);
cow.rotation.z = -0.55;
const lamp = mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.03, 12), mat.yellow, 0.32, 0.27, 0, false);
lamp.rotation.z = Math.PI / 2;

const locoWheels = [], carWheels = [];
const wheelGeoL = new THREE.CylinderGeometry(0.075, 0.075, 0.05, 16);
wheelGeoL.rotateX(Math.PI / 2);
for (const wx of [-0.19, 0.19]) for (const wz of [-0.145, 0.145]) {
  locoWheels.push(mesh(wheelGeoL, mat.wheel, wx, 0.185, wz));
}
// car
mesh(new THREE.BoxGeometry(0.5, 0.05, 0.22), mat.red, -0.66, 0.14, 0);      // platform
mesh(new THREE.BoxGeometry(0.38, 0.23, 0.22), mat.cargo, -0.66, 0.28, 0);    // cargo
const wheelGeoC = new THREE.CylinderGeometry(0.07, 0.07, 0.05, 14);
wheelGeoC.rotateX(Math.PI / 2);
for (const wx of [-0.83, -0.49]) for (const wz of [-0.14, 0.14]) {
  carWheels.push(mesh(wheelGeoC, mat.wheel, wx, 0.18, wz));
}

// ---------------------------------------------------------------- block tower
const blockColors = [0xd64541, 0xe8842c, 0xf2c14e, 0x5aa557, 0x4a7fd6, 0x8a5fc9, 0xd770a8];
const blockDx = [0, 0.012, -0.008, 0.015, -0.010, 0.006, -0.012];
const blockDz = [0, -0.010, 0.012, -0.006, 0.010, -0.012, 0.008];
// per-block toss targets across the rug (x, z), flight time, arc height
const blockF = [
  { xf: 2.95, zf: -0.60, T: 0.55, jump: 0.14 },
  { xf: 3.30, zf:  0.35, T: 0.60, jump: 0.18 },
  { xf: 2.75, zf:  0.95, T: 0.65, jump: 0.22 },
  { xf: 3.55, zf: -0.20, T: 0.70, jump: 0.30 },
  { xf: 2.50, zf:  1.50, T: 0.75, jump: 0.34 },
  { xf: 1.40, zf:  0.80, T: 0.80, jump: 0.42 },
  { xf: 1.85, zf: -0.90, T: 0.85, jump: 0.48 },
];
const blocks = [];
const blockGeo = new THREE.BoxGeometry(BLOCK, BLOCK, BLOCK);
for (let i = 0; i < 7; i++) {
  const m = new THREE.Mesh(blockGeo, new THREE.MeshStandardMaterial({ color: blockColors[i], roughness: 0.55 }));
  m.castShadow = true; m.receiveShadow = true;
  scene.add(m);
  const yaw = (rnd() - 0.5) * 0.16;
  const theta = rnd() * Math.PI * 2;
  const omega = (i < 3 ? 1.5 : 2.5) + rnd() * ((i < 3 ? 1.0 : 1.5));
  const q0 = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, yaw, 0));
  const axis = new THREE.Vector3(Math.cos(theta), 0, Math.sin(theta)).normalize();
  blocks.push({
    mesh: m,
    x0: TOWER_X + blockDx[i], y0: RUG_TOP + BLOCK / 2 + i * BLOCK, z0: blockDz[i],
    xf: blockF[i].xf, zf: blockF[i].zf, T: blockF[i].T, jump: blockF[i].jump,
    t0: T_IMPACT + 0.03 * i, omega, axis, q0,
  });
  m.position.set(blocks[i].x0, blocks[i].y0, blocks[i].z0);
  m.quaternion.copy(q0);
}

// ---------------------------------------------------------------- bedroom props
function sphere(r, material, x, y, z, sx = 1, sy = 1, sz = 1) {
  const m = new THREE.Mesh(new THREE.SphereGeometry(r, 20, 14), material);
  m.position.set(x, y, z);
  m.scale.set(sx, sy, sz);
  m.castShadow = true; m.receiveShadow = true;
  scene.add(m);
  return m;
}
// teddy bear
sphere(0.22, mat.teddy, -3.3, 0.26, -1.9, 1, 1.15, 0.9);
sphere(0.155, mat.teddy, -3.3, 0.60, -1.9);
sphere(0.055, mat.teddy, -3.40, 0.72, -1.92);
sphere(0.055, mat.teddy, -3.20, 0.72, -1.92);
sphere(0.06, mat.teddyL, -3.3, 0.56, -1.77, 1, 0.8, 1.1);
sphere(0.025, mat.teddyD, -3.3, 0.585, -1.705);
sphere(0.015, mat.teddyD, -3.35, 0.63, -1.765);
sphere(0.015, mat.teddyD, -3.25, 0.63, -1.765);
sphere(0.075, mat.teddy, -3.49, 0.34, -1.88);
sphere(0.075, mat.teddy, -3.11, 0.34, -1.88);
sphere(0.085, mat.teddy, -3.40, 0.10, -1.81, 0.9, 1.1, 1.2);
sphere(0.085, mat.teddy, -3.20, 0.10, -1.81, 0.9, 1.1, 1.2);
// bookshelf with coloured books
box(0.06, 1.5, 0.28, mat.shelf, -2.92, 0.75, -2.25);
box(0.06, 1.5, 0.28, mat.shelf, -1.68, 0.75, -2.25);
box(1.3, 0.06, 0.28, mat.shelf, -2.3, 1.5, -2.25);
box(1.3, 0.06, 0.28, mat.shelf, -2.3, 0.03, -2.25);
box(1.24, 1.44, 0.03, mat.shelf, -2.3, 0.78, -2.36);
box(1.24, 0.04, 0.26, mat.shelf, -2.3, 0.52, -2.25);
box(1.24, 0.04, 0.26, mat.shelf, -2.3, 1.02, -2.25);
const bookX = [-2.72, -2.58, -2.44, -2.30, -2.16, -2.02, -1.88, -1.74];
const bookH = [0.36, 0.42, 0.38, 0.34, 0.40, 0.37, 0.33, 0.41];
for (let i = 0; i < 8; i++) {
  box(0.11, bookH[i], 0.2, bookMats[i % 6], bookX[i], 0.06 + bookH[i] / 2, -2.25);
}
for (let i = 0; i < 5; i++) {
  box(0.11, bookH[(i + 3) % 8] * 0.85, 0.2, bookMats[(i + 2) % 6], -2.62 + i * 0.22, 0.54 + bookH[(i + 3) % 8] * 0.425, -2.25);
}
// toy box + ball
box(0.7, 0.45, 0.45, mat.toybox, 3.95, 0.225, -2.05);
box(0.76, 0.07, 0.51, mat.toyboxRim, 3.95, 0.46, -2.05);
sphere(0.09, mat.ballR, 3.8, 0.545, -1.92);
// small yellow ball on the rug
sphere(0.11, mat.ballY, -1.4, 0.16, 1.1);

// ---------------------------------------------------------------- motion (pure functions of t)
const V = 1.631; // steady speed (u/s)
function trainX(t) {
  if (t <= 0.4) return -1.6 + 0.5 * (V / 0.4) * t * t;
  if (t <= T_IMPACT) return -1.2738 + V * (t - 0.4);
  if (t <= 2.75) return 1.825 + 0.05 * smooth((t - T_IMPACT) / 0.45);
  return 1.875;
}

const _q = new THREE.Quaternion();
function blockPose(b, t) {
  const dt = t - b.t0;
  if (dt <= 0) {
    b.mesh.position.set(b.x0, b.y0, b.z0);
    b.mesh.quaternion.copy(b.q0);
    return;
  }
  const s = clamp(dt / b.T, 0, 1);
  const se = 1 - (1 - s) * (1 - s);
  b.mesh.position.set(
    b.x0 + (b.xf - b.x0) * se,
    b.y0 + (RUG_TOP + BLOCK / 2 - b.y0) * s + b.jump * 4 * s * (1 - s),
    b.z0 + (b.zf - b.z0) * se
  );
  b.mesh.quaternion.copy(_q.setFromAxisAngle(b.axis, b.omega * Math.min(dt, b.T))).multiply(b.q0);
}

function setTime(t) {
  const tc = trainX(t);
  train.position.x = tc;
  for (const b of blocks) blockPose(b, t);

  let px, py, pz, lx, ly;
  if (t <= T_IMPACT) {
    const u = (t / T_IMPACT) * (t / T_IMPACT);
    lx = 1.925 * u; ly = 0.32;
    px = lx - 0.35; py = 0.55; pz = 3.0;
  } else {
    const k = smooth(clamp((t - T_IMPACT) / 1.1, 0, 1));
    px = 1.575 + 0.325 * k; py = 0.55 + 0.07 * k; pz = 3.0 - 0.75 * k;
    lx = 1.925 + 0.075 * k; ly = 0.32 + 0.02 * k;
  }
  camera.position.set(px, py, pz);
  camera.lookAt(lx, ly, 0);
}

// ---------------------------------------------------------------- public API
function seek(t) {
  t = clamp(Number(t) || 0, 0, T_LAST);
  setTime(t);
  renderer.render(scene, camera);
}
function pause() { /* rendering is seek-driven; nothing accumulates */ }
function getCameraState() {
  return {
    position: [camera.position.x, camera.position.y, camera.position.z],
    quaternion: [camera.quaternion.x, camera.quaternion.y, camera.quaternion.z, camera.quaternion.w],
    fov: camera.fov,
  };
}
window.reconstruction = { pause, seek, getCameraState };

seek(0);

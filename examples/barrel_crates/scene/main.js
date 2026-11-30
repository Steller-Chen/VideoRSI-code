import * as THREE from "../vendor/three.module.js";

// ============================================================
// Deterministic prompt scene:
// "In the sunny cobblestone courtyard of an old stone winery, a wooden
//  barrel rolls down a short wooden ramp and crashes into a stack of empty
//  wooden crates; the crates tumble and slide across the cobblestones.
//  The camera is low at the foot of the ramp and turns to follow the
//  barrel. Realistic, warm afternoon light."
// ============================================================

// ---------- deterministic RNG (seeded LCG) ----------
function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ---------- color helpers ----------
function hexToRgb(hex) {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
function shade(hex, f) {
  const [r, g, b] = hexToRgb(hex);
  const c = (v) => Math.max(0, Math.min(255, Math.round(v * f)));
  return `rgb(${c(r)},${c(g)},${c(b)})`;
}

// ---------- procedural canvas textures ----------
function makeTexture(w, h, draw, rx = 1, ry = 1) {
  const canvas = document.createElement("canvas");
  canvas.width = w; canvas.height = h;
  const ctx = canvas.getContext("2d");
  draw(ctx, w, h);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(rx, ry);
  tex.anisotropy = 4;
  return tex;
}

function drawBarrelWood(ctx, w, h) {
  const rnd = mulberry32(41);
  ctx.fillStyle = shade("#8a5a2b", 0.9); ctx.fillRect(0, 0, w, h);
  const staves = 10;
  for (let i = 0; i < staves; i++) {
    const x = (i / staves) * w;
    ctx.fillStyle = shade("#8a5a2b", 0.8 + rnd() * 0.4);
    ctx.fillRect(x + 1, 0, w / staves - 2, h);
    ctx.strokeStyle = "rgba(58,34,14,0.28)";
    ctx.lineWidth = 1;
    for (let g = 0; g < 4; g++) {
      const gx = x + 2 + rnd() * (w / staves - 5);
      ctx.beginPath(); ctx.moveTo(gx, 0);
      ctx.bezierCurveTo(gx + 3, h * 0.3, gx - 3, h * 0.7, gx + 2, h);
      ctx.stroke();
    }
  }
  ctx.fillStyle = "rgba(38,21,8,0.95)";
  for (let i = 0; i <= staves; i++) ctx.fillRect((i / staves) * w - 1, 0, 2, h);
}

function drawCrateWood(ctx, w, h) {
  const rnd = mulberry32(77);
  ctx.fillStyle = "#a9743c"; ctx.fillRect(0, 0, w, h);
  const planks = 4;
  for (let i = 0; i < planks; i++) {
    const y = (i / planks) * h;
    ctx.fillStyle = shade("#a9743c", 0.86 + rnd() * 0.3);
    ctx.fillRect(0, y + 1, w, h / planks - 2);
    ctx.strokeStyle = "rgba(70,42,16,0.3)";
    ctx.lineWidth = 1;
    for (let g = 0; g < 5; g++) {
      const gy = y + 2 + rnd() * (h / planks - 4);
      ctx.beginPath(); ctx.moveTo(0, gy);
      ctx.bezierCurveTo(w * 0.3, gy + 2, w * 0.7, gy - 2, w, gy + 1);
      ctx.stroke();
    }
  }
  ctx.fillStyle = "rgba(52,30,12,0.9)";
  for (let i = 0; i <= planks; i++) ctx.fillRect(0, (i / planks) * h - 1, w, 2);
  ctx.fillStyle = "rgba(40,24,10,0.5)";
  for (let k = 0; k < 26; k++) ctx.fillRect(rnd() * w, rnd() * h, 2, 2);
}

function drawRampWood(ctx, w, h) {
  const rnd = mulberry32(9);
  ctx.fillStyle = "#7d5a33"; ctx.fillRect(0, 0, w, h);
  const planks = 6;
  for (let i = 0; i < planks; i++) {
    const x = (i / planks) * w;
    ctx.fillStyle = shade("#7d5a33", 0.85 + rnd() * 0.3);
    ctx.fillRect(x + 1, 0, w / planks - 2, h);
    ctx.strokeStyle = "rgba(50,30,12,0.3)";
    for (let g = 0; g < 4; g++) {
      const gy = 3 + rnd() * (h - 6);
      ctx.beginPath(); ctx.moveTo(x + 2, gy);
      ctx.bezierCurveTo(x + w / planks * 0.4, gy + 2, x + w / planks * 0.7, gy - 2, x + w / planks - 2, gy);
      ctx.stroke();
    }
  }
  ctx.fillStyle = "rgba(35,20,8,0.9)";
  for (let i = 0; i <= planks; i++) ctx.fillRect((i / planks) * w - 1, 0, 2, h);
}

function drawStoneBlocks(ctx, w, h) {
  const rnd = mulberry32(5);
  ctx.fillStyle = "#65584a"; ctx.fillRect(0, 0, w, h); // mortar
  const bw = 64, bh = 34;
  for (let row = 0; row * bh < h + bh; row++) {
    const off = (row % 2) * (bw / 2);
    for (let col = -1; col * bw < w + bw; col++) {
      const x = col * bw + off, y = row * bh;
      ctx.fillStyle = shade("#8f8069", 0.72 + rnd() * 0.5);
      ctx.fillRect(x + 1.5, y + 1.5, bw - 3, bh - 3);
      ctx.fillStyle = "rgba(52,42,32,0.18)";
      for (let s = 0; s < 7; s++) ctx.fillRect(x + 3 + rnd() * (bw - 10), y + 3 + rnd() * (bh - 8), 4 + rnd() * 5, 2);
      if (rnd() < 0.3) {
        ctx.fillStyle = "rgba(45,38,30,0.25)";
        ctx.fillRect(x + 1.5, y + bh - 8, bw - 3, 6);
      }
    }
  }
  // weathering streaks
  for (let k = 0; k < 14; k++) {
    const x = rnd() * w;
    const g = ctx.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, "rgba(50,44,36,0)");
    g.addColorStop(1, "rgba(50,44,36,0.35)");
    ctx.fillStyle = g;
    ctx.fillRect(x, 0, 4 + rnd() * 8, h);
  }
}

function drawSky(ctx, w, h) {
  const g = ctx.createLinearGradient(0, 0, 0, h);
  g.addColorStop(0.0, "#6f9cc4");
  g.addColorStop(0.45, "#c4b28c");
  g.addColorStop(0.72, "#e9bf85");
  g.addColorStop(1.0, "#f0b269");
  ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
  const rg = ctx.createRadialGradient(w * 0.7, h * 0.8, 8, w * 0.7, h * 0.8, w * 0.42);
  rg.addColorStop(0, "rgba(255,240,205,0.95)");
  rg.addColorStop(0.35, "rgba(255,216,150,0.45)");
  rg.addColorStop(1, "rgba(255,216,150,0)");
  ctx.fillStyle = rg; ctx.fillRect(0, 0, w, h);
}

function drawCobbleBase(ctx, w, h) {
  const rnd = mulberry32(3);
  ctx.fillStyle = "#453d34"; ctx.fillRect(0, 0, w, h);
  for (let i = 0; i < 900; i++) {
    ctx.fillStyle = shade("#453d34", 0.7 + rnd() * 0.6);
    ctx.fillRect(rnd() * w, rnd() * h, 2 + rnd() * 4, 2 + rnd() * 4);
  }
}

// ============================================================
// Renderer / scene
// ============================================================
const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setSize(960, 544, false);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.12;
document.body.appendChild(renderer.domElement);

const scene = new THREE.Scene();
scene.background = new THREE.Color(0xf0c48c);
scene.fog = new THREE.Fog(0xf0c48c, 26, 60);

const camera = new THREE.PerspectiveCamera(55, 960 / 544, 0.05, 120);
scene.add(camera);

// ---------- lights: warm afternoon ----------
const sun = new THREE.DirectionalLight(0xffc98a, 2.6);
sun.position.set(7.5, 5.5, 4.5);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
sun.shadow.camera.left = -14; sun.shadow.camera.right = 16;
sun.shadow.camera.top = 12; sun.shadow.camera.bottom = -10;
sun.shadow.camera.near = 1; sun.shadow.camera.far = 40;
sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.02;
scene.add(sun);
scene.add(new THREE.HemisphereLight(0xffd9a8, 0x6b5643, 0.55));
scene.add(new THREE.AmbientLight(0xffd0a0, 0.18));

// ---------- sky dome ----------
const skyTex = makeTexture(512, 256, drawSky);
const sky = new THREE.Mesh(
  new THREE.SphereGeometry(70, 32, 16),
  new THREE.MeshBasicMaterial({ map: skyTex, side: THREE.BackSide, fog: false })
);
scene.add(sky);

// ---------- materials ----------
const matBarrel = new THREE.MeshStandardMaterial({ map: makeTexture(256, 256, drawBarrelWood, 2, 1), roughness: 0.85 });
const matBarrelEnd = new THREE.MeshStandardMaterial({ color: 0x6d4522, roughness: 0.9 });
const matHoop = new THREE.MeshStandardMaterial({ color: 0x2e2a26, metalness: 0.75, roughness: 0.45 });
const matCrate = new THREE.MeshStandardMaterial({ map: makeTexture(256, 256, drawCrateWood, 1, 1), roughness: 0.88 });
const matCrateDark = new THREE.MeshStandardMaterial({ color: 0x3a2715, roughness: 0.95 });
const matRamp = new THREE.MeshStandardMaterial({ map: makeTexture(512, 128, drawRampWood, 1, 1), roughness: 0.9 });
const matRampDark = new THREE.MeshStandardMaterial({ color: 0x5f4126, roughness: 0.92 });
const matStone = new THREE.MeshStandardMaterial({ map: makeTexture(256, 256, drawStoneBlocks, 10, 1.8), roughness: 0.95 });
const matStoneLow = new THREE.MeshStandardMaterial({ map: makeTexture(256, 256, drawStoneBlocks, 4, 0.9), roughness: 0.95 });
const matDoor = new THREE.MeshStandardMaterial({ color: 0x4a2f18, roughness: 0.85 });
const matGround = new THREE.MeshStandardMaterial({ map: makeTexture(256, 256, drawCobbleBase, 6, 4), roughness: 1.0 });

// ---------- courtyard ground + cobblestones ----------
const ground = new THREE.Mesh(new THREE.PlaneGeometry(30, 20), matGround);
ground.rotation.x = -Math.PI / 2;
ground.position.set(1, -0.02, 0.5);
ground.receiveShadow = true;
ground.name = "static_ground";
scene.add(ground);

{
  const rnd = mulberry32(2024);
  const stoneGeo = new THREE.DodecahedronGeometry(0.5, 0);
  const stoneMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.97 });
  const count = 720;
  const stones = new THREE.InstancedMesh(stoneGeo, stoneMat, count);
  stones.name = "static_cobbles";
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), s = new THREE.Vector3();
  const c = new THREE.Color();
  let i = 0;
  outer:
  for (let x = -10.2; x <= 12.2; x += 0.42) {
    for (let z = -5.8; z <= 6.8; z += 0.42) {
      if (rnd() < 0.04) continue;
      const px = x + (rnd() - 0.5) * 0.22, pz = z + (rnd() - 0.5) * 0.22;
      const sx = 0.16 + rnd() * 0.13, sz = 0.16 + rnd() * 0.13, sy = 0.045 + rnd() * 0.035;
      e.set(0, rnd() * Math.PI, 0);
      q.setFromEuler(e);
      s.set(sx, sy, sz);
      m.compose(new THREE.Vector3(px, 0.02, pz), q, s);
      stones.setMatrixAt(i, m);
      const tone = 0.65 + rnd() * 0.3;
      c.setHSL(0.08 + rnd() * 0.04, 0.1 + rnd() * 0.08, 0.17 + rnd() * 0.11);
      c.multiplyScalar(tone);
      stones.setColorAt(i, c);
      if (++i >= count) break outer;
    }
  }
  stones.castShadow = false;
  stones.receiveShadow = true;
  scene.add(stones);
}

// ---------- old stone winery ----------
{
  const back = new THREE.Mesh(new THREE.BoxGeometry(23, 4.2, 0.6), matStone);
  back.position.set(1, 2.1, -6.3);
  back.castShadow = true; back.receiveShadow = true;
  back.name = "static_winery_back";
  scene.add(back);

  const left = new THREE.Mesh(new THREE.BoxGeometry(0.6, 4.2, 13.4), matStone);
  left.position.set(-10.3, 2.1, 0.4);
  left.castShadow = true; left.receiveShadow = true;
  left.name = "static_winery_left";
  scene.add(left);

  const right = new THREE.Mesh(new THREE.BoxGeometry(0.5, 1.4, 13.4), matStoneLow);
  right.position.set(12.2, 0.7, 0.4);
  right.castShadow = true; right.receiveShadow = true;
  right.name = "static_winery_right";
  scene.add(right);

  const eave = new THREE.Mesh(new THREE.BoxGeometry(23.6, 0.28, 1.3), matRampDark);
  eave.position.set(1, 3.35, -5.85);
  eave.castShadow = true; eave.receiveShadow = true;
  eave.name = "static_eave";
  scene.add(eave);

  // timber double door with stone arch
  const door = new THREE.Group();
  door.name = "static_door";
  const panelL = new THREE.Mesh(new THREE.BoxGeometry(0.9, 2.5, 0.1), matDoor);
  panelL.position.set(-0.46, 1.25, 0);
  const panelR = panelL.clone(); panelR.position.x = 0.46;
  const arch = new THREE.Mesh(
    new THREE.CylinderGeometry(0.92, 0.92, 0.1, 20, 1, false, 0, Math.PI), matDoor);
  arch.rotation.z = Math.PI / 2; arch.rotation.y = Math.PI / 2;
  arch.position.y = 2.5;
  door.add(panelL, panelR, arch);
  const frameL = new THREE.Mesh(new THREE.BoxGeometry(0.18, 2.7, 0.16), matStone);
  frameL.position.set(-1.0, 1.35, 0);
  const frameR = frameL.clone(); frameR.position.x = 1.0;
  door.add(frameL, frameR);
  door.position.set(2.2, 0, -5.95);
  door.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  scene.add(door);

  // two arched windows
  for (const wx of [-4.2, 8.2]) {
    const win = new THREE.Group();
    win.name = "static_window";
    const inset = new THREE.Mesh(new THREE.BoxGeometry(1.0, 1.5, 0.12),
      new THREE.MeshStandardMaterial({ color: 0x33261a, roughness: 0.9 }));
    inset.position.y = 2.3;
    const warch = new THREE.Mesh(
      new THREE.CylinderGeometry(0.5, 0.5, 0.12, 16, 1, false, 0, Math.PI),
      new THREE.MeshStandardMaterial({ color: 0x33261a, roughness: 0.9 }));
    warch.rotation.z = Math.PI / 2; warch.rotation.y = Math.PI / 2;
    warch.position.y = 3.05;
    win.add(inset, warch);
    win.position.set(wx, 0, -5.95);
    scene.add(win);
  }

  // grape trellis along the back wall
  const trellis = new THREE.Group();
  trellis.name = "static_trellis";
  const poleMat = new THREE.MeshStandardMaterial({ color: 0x4a3320, roughness: 0.9 });
  for (const px of [-8.5, -7, -5.5, 5.5, 7, 8.5]) {
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.055, 2.6, 8), poleMat);
    pole.position.set(px, 1.3, -5.75);
    pole.castShadow = true;
    trellis.add(pole);
  }
  const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 14.4, 8), poleMat);
  beam.rotation.z = Math.PI / 2;
  beam.position.set(0, 2.55, -5.75);
  beam.castShadow = true;
  trellis.add(beam);
  const leafRnd = mulberry32(31);
  const leaves = new THREE.InstancedMesh(
    new THREE.SphereGeometry(0.16, 7, 6),
    new THREE.MeshStandardMaterial({ color: 0x4d7a35, roughness: 0.9 }), 64);
  const lm = new THREE.Matrix4(), lq = new THREE.Quaternion(), ls = new THREE.Vector3(), lp = new THREE.Vector3();
  for (let i = 0; i < 64; i++) {
    lp.set(-8.5 + leafRnd() * 17, 2.45 + leafRnd() * 0.35, -5.85 + leafRnd() * 0.2);
    ls.set(0.7 + leafRnd() * 0.8, 0.5 + leafRnd() * 0.5, 0.7 + leafRnd() * 0.8);
    lm.compose(lp, lq, ls);
    leaves.setMatrixAt(i, lm);
  }
  leaves.castShadow = true;
  trellis.add(leaves);
  const grapes = new THREE.InstancedMesh(
    new THREE.SphereGeometry(0.05, 6, 5),
    new THREE.MeshStandardMaterial({ color: 0x5a2a52, roughness: 0.55 }), 72);
  const gr = mulberry32(32);
  for (let i = 0; i < 72; i++) {
    const bx = -8 + gr() * 16, by = 2.25 - gr() * 0.3, bz = -5.7 + gr() * 0.15;
    lp.set(bx + (gr() - 0.5) * 0.16, by - (i % 5) * 0.045, bz);
    ls.set(1, 1, 1);
    lm.compose(lp, lq, ls);
    grapes.setMatrixAt(i, lm);
  }
  grapes.castShadow = true;
  trellis.add(grapes);
  scene.add(trellis);
}

// ---------- static decorative barrels by the wall ----------
function buildBarrelMesh(scale = 1) {
  const g = new THREE.Group();
  const pts = [];
  const profile = [[0.30, -0.475], [0.345, -0.42], [0.38, -0.22], [0.40, 0], [0.38, 0.22], [0.345, 0.42], [0.30, 0.475]];
  for (const [r, y] of profile) pts.push(new THREE.Vector2(r, y));
  const body = new THREE.Mesh(new THREE.LatheGeometry(pts, 24), matBarrel);
  body.castShadow = true; body.receiveShadow = true;
  g.add(body);
  for (const capY of [-0.475, 0.475]) {
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.30, 0.30, 0.02, 24), matBarrelEnd);
    cap.position.y = capY;
    cap.castShadow = true;
    g.add(cap);
  }
  for (const [r, y] of [[0.352, -0.42], [0.392, -0.12], [0.392, 0.12], [0.352, 0.42]]) {
    const hoop = new THREE.Mesh(new THREE.TorusGeometry(r, 0.018, 8, 32), matHoop);
    hoop.rotation.x = Math.PI / 2;
    hoop.position.y = y;
    hoop.castShadow = true;
    g.add(hoop);
  }
  g.scale.setScalar(scale);
  return g;
}
{
  const b1 = buildBarrelMesh();
  b1.rotation.x = Math.PI / 2; b1.rotation.z = 0;
  b1.position.set(9.6, 0.36, -5.75);
  b1.name = "static_barrel_a";
  scene.add(b1);
  const b2 = buildBarrelMesh();
  b2.rotation.x = Math.PI / 2 - 0.16;
  b2.position.set(10.6, 0.5, -5.7);
  b2.name = "static_barrel_b";
  scene.add(b2);
}

// ---------- short wooden ramp (top -> foot, along +X) ----------
const RAMP = { top: new THREE.Vector3(-6.4, 2.2, -1.2), foot: new THREE.Vector3(-1.6, 0, -1.2), width: 1.15 };
const rampVec = new THREE.Vector3().subVectors(RAMP.foot, RAMP.top);
const RAMP_LEN = rampVec.length();
const RAMP_DIR = rampVec.clone().normalize();
const RAMP_THETA = Math.asin(-rampVec.y / RAMP_LEN); // slope magnitude (ramp descends toward +X)
{
  const ramp = new THREE.Group();
  ramp.name = "static_ramp";
  const slab = new THREE.Mesh(new THREE.BoxGeometry(RAMP_LEN + 0.25, 0.12, RAMP.width), matRamp);
  slab.position.copy(RAMP.top).add(RAMP.foot).multiplyScalar(0.5);
  slab.rotation.z = -RAMP_THETA;
  slab.castShadow = true; slab.receiveShadow = true;
  ramp.add(slab);
  for (const side of [-1, 1]) {
    const rail = new THREE.Mesh(new THREE.BoxGeometry(RAMP_LEN + 0.2, 0.14, 0.07), matRampDark);
    rail.position.copy(slab.position);
    rail.position.z += side * (RAMP.width / 2 - 0.02);
    rail.position.y += 0.12;
    rail.rotation.z = -RAMP_THETA;
    rail.castShadow = true;
    ramp.add(rail);
  }
  // support tower at the top
  const towerTop = RAMP.top.clone();
  for (const [dx, dz] of [[-0.45, -0.45], [0.45, 0.45], [-0.45, 0.45], [0.45, -0.45]]) {
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.14, towerTop.y, 0.14), matRampDark);
    post.position.set(towerTop.x + dx - 0.3, towerTop.y / 2, towerTop.z + dz);
    post.castShadow = true; post.receiveShadow = true;
    ramp.add(post);
  }
  const deck = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.12, 1.7), matRamp);
  deck.position.set(towerTop.x - 0.55, towerTop.y + 0.02, towerTop.z);
  deck.castShadow = true; deck.receiveShadow = true;
  ramp.add(deck);
  const brace = new THREE.Mesh(new THREE.BoxGeometry(0.1, RAMP_LEN * 0.55, 0.1), matRampDark);
  const bm = new THREE.Vector3().lerpVectors(RAMP.top, RAMP.foot, 0.28);
  brace.position.set(bm.x - 0.4, bm.y / 2 + 0.35, RAMP.top.z);
  brace.rotation.z = -RAMP_THETA + 0.5;
  brace.castShadow = true;
  ramp.add(brace);
  scene.add(ramp);
}

// ---------- hero barrel ----------
const BARREL_R = 0.36;           // contact radius (end hoop)
const BARREL_HALF_LEN = 0.475;
const barrelGroup = new THREE.Group();
barrelGroup.name = "barrel";
{
  const inner = new THREE.Group();
  inner.rotation.x = Math.PI / 2; // barrel axis (local Y) -> world Z
  const b = buildBarrelMesh();
  b.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  inner.add(b);
  barrelGroup.add(inner);
}
scene.add(barrelGroup);

// ---------- empty wooden crates ----------
function buildCrate(tint) {
  const g = new THREE.Group();
  const mat = new THREE.MeshStandardMaterial({
    map: makeTexture(256, 256, drawCrateWood, 1, 1),
    color: new THREE.Color(tint), roughness: 0.88 });
  const a = 0.4, t = 0.05;
  const parts = [
    [a * 2, a * 2, t, 0, 0, -(a - t / 2)],
    [a * 2, a * 2, t, 0, 0, a - t / 2],
    [t, a * 2, a * 2 - t, -(a - t / 2), 0, 0],
    [t, a * 2, a * 2 - t, a - t / 2, 0, 0],
    [a * 2 - t * 2, t, a * 2 - t * 2, 0, -(a - t / 2), 0],
  ];
  for (const [w, h, d, x, y, z] of parts) {
    const p = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    p.position.set(x, y, z);
    p.castShadow = true; p.receiveShadow = true;
    g.add(p);
  }
  // edge beams
  const beamMat = new THREE.MeshStandardMaterial({ color: new THREE.Color(shade("#6d4a26", tint / 0xd8a06a)), roughness: 0.9 });
  for (const [w, h, d, x, y, z] of [
    [0.07, a * 2, 0.07, -(a - 0.035), 0, -(a - 0.035)],
    [0.07, a * 2, 0.07, a - 0.035, 0, -(a - 0.035)],
    [0.07, a * 2, 0.07, -(a - 0.035), 0, a - 0.035],
    [0.07, a * 2, 0.035, a - 0.035, 0, a - 0.035],
    [a * 2 + 0.02, 0.07, 0.07, 0, a - 0.035, -(a - 0.035)],
    [a * 2 + 0.02, 0.07, 0.07, 0, -(a - 0.035), -(a - 0.035)],
    [a * 2 + 0.02, 0.07, 0.07, 0, a - 0.035, a - 0.035],
    [a * 2 + 0.02, 0.07, 0.07, 0, -(a - 0.035), a - 0.035],
    [0.07, 0.07, a * 2 + 0.02, -(a - 0.035), a - 0.035, 0],
    [0.07, 0.07, a * 2 + 0.02, a - 0.035, a - 0.035, 0],
    [0.07, 0.07, a * 2 + 0.02, -(a - 0.035), -(a - 0.035), 0],
    [0.07, 0.07, a * 2 + 0.02, a - 0.035, -(a - 0.035), 0],
  ]) {
    const p = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), beamMat);
    p.position.set(x, y, z);
    p.castShadow = true;
    g.add(p);
  }
  const inner = new THREE.Mesh(new THREE.BoxGeometry(a * 2 - 0.12, 0.03, a * 2 - 0.12), matCrateDark);
  inner.position.y = 0.18;
  g.add(inner);
  return g;
}

const CRATE_A = 0.4;
const crates = [
  { name: "crateA", tint: 0xe8c496, start: new THREE.Vector3(3.7, 0.4, -1.0), rotY: 0.0 },
  { name: "crateB", tint: 0xdfb88a, start: new THREE.Vector3(4.6, 0.4, -1.05), rotY: 0.14 },
  { name: "crateC", tint: 0xf0cfa0, start: new THREE.Vector3(4.05, 1.2, -1.1), rotY: 0.4 },
  { name: "crateD", tint: 0xd4ad7c, start: new THREE.Vector3(4.65, 1.2, -0.9), rotY: -0.22 },
];
const crateGroups = crates.map((c) => {
  const g = buildCrate(c.tint);
  g.name = c.name;
  g.position.copy(c.start);
  g.rotation.y = c.rotY;
  scene.add(g);
  return g;
});

// smoothstep easing (deterministic)
const smooth = (x) => x * x * (3 - 2 * x);

// ============================================================
// Precomputed deterministic timeline (fixed step, no runtime state)
// ============================================================
const FPS = 24, N_FRAMES = 124, T_END = (N_FRAMES - 1) / FPS + 0.125;
const T_ROLL_START = 0.4, T_RAMP_END = 2.04, T_IMPACT = 3.0;

// barrel closed form
const s0 = 0.6;
const aRamp = 3.2;
function barrelRampS(t) {
  const tau = Math.max(0, Math.min(t, T_RAMP_END) - T_ROLL_START);
  return s0 + 0.5 * aRamp * tau * tau;
}
function barrelRampExitS() { return barrelRampS(T_RAMP_END); }
function barrelRampPos(t) {
  const s = barrelRampS(t);
  return new THREE.Vector3(
    RAMP.top.x + RAMP_DIR.x * s + Math.sin(RAMP_THETA) * BARREL_R,
    RAMP.top.y + RAMP_DIR.y * s + Math.cos(RAMP_THETA) * BARREL_R,
    RAMP.top.z);
}
const rampExitPos = barrelRampPos(T_RAMP_END);
const X_GROUND_START = rampExitPos.x;
const vFoot = aRamp * (T_RAMP_END - T_ROLL_START);
const aGround = 1.2;
const X_IMPACT = 2.825; // barrel front end face reaches crate A left face (3.3) -> centre 2.825
const tImpactTau = (vFoot - Math.sqrt(vFoot * vFoot - 2 * aGround * (X_IMPACT - X_GROUND_START))) / aGround;
const T_IMPACT_ACTUAL = T_RAMP_END + tImpactTau;
const vImpact = vFoot - aGround * tImpactTau;
const aPost = 5.0;
const tStopPost = vImpact / aPost;
const T_STOP = T_IMPACT_ACTUAL + tStopPost;

function barrelState(t) {
  const p = new THREE.Vector3();
  let phi;
  if (t <= T_ROLL_START) {
    p.copy(barrelRampPos(0));
    phi = 0;
  } else if (t <= T_RAMP_END) {
    p.copy(barrelRampPos(t));
    phi = (barrelRampS(t) - s0) / BARREL_R;
  } else {
    const tau = Math.min(t, T_IMPACT_ACTUAL + tStopPost) - T_RAMP_END;
    const x = X_GROUND_START + vFoot * tau - 0.5 * aGround * tau * tau;
    let x2 = x, v2 = vFoot - aGround * tau;
    if (t > T_IMPACT_ACTUAL) {
      const tau2 = Math.min(t, T_STOP) - T_IMPACT_ACTUAL;
      x2 = X_IMPACT + vImpact * tau2 - 0.5 * aPost * tau2 * tau2;
      v2 = Math.max(0, vImpact - aPost * tau2);
    }
    // ease the small drop over the ramp lip in the first 0.12 s
    const lipDrop = Math.min(1, Math.max(0, (t - T_RAMP_END) / 0.12));
    p.set(x2, rampExitPos.y + (BARREL_R - rampExitPos.y) * smooth(lipDrop), RAMP.top.z);
    phi = (barrelRampS(T_RAMP_END) - s0) / BARREL_R
      + (Math.min(t, T_IMPACT_ACTUAL) - T_RAMP_END > 0
        ? (Math.min(X_IMPACT, X_GROUND_START + vFoot * (Math.min(t, T_IMPACT_ACTUAL) - T_RAMP_END)
          - 0.5 * aGround * (Math.min(t, T_IMPACT_ACTUAL) - T_RAMP_END) ** 2) - X_GROUND_START) / BARREL_R
        : 0)
      + (t > T_IMPACT_ACTUAL
        ? (X_IMPACT + vImpact * (Math.min(t, T_STOP) - T_IMPACT_ACTUAL)
          - 0.5 * aPost * (Math.min(t, T_STOP) - T_IMPACT_ACTUAL) ** 2 - X_IMPACT) / BARREL_R
        : 0);
    void v2;
  }
  return { p, phi };
}

const crateKicks = {
  crateA: { v: new THREE.Vector3(4.6, 1.1, 0.35), w: new THREE.Vector3(0.4, 0.2, -5.2) },
  crateB: { v: new THREE.Vector3(3.5, 0.7, 0.85), w: new THREE.Vector3(-0.6, 0.3, -4.3) },
  crateC: { v: new THREE.Vector3(3.5, 0.7, 0.6), w: new THREE.Vector3(0.5, -0.4, -4.9) },
  crateD: { v: new THREE.Vector3(2.4, 1.0, -0.7), w: new THREE.Vector3(-0.7, 0.5, -4.5) },
};

// oriented-box minimum translation vector (null when apart)
// A/B: { p: Vector3, axes: [v1,v2,v3] (unit), e: [ex,ey,ez] }
function obbMTV(A, B) {
  const d = new THREE.Vector3().subVectors(B.p, A.p);
  const axes = [A.axes[0], A.axes[1], A.axes[2], B.axes[0], B.axes[1], B.axes[2],
    new THREE.Vector3().crossVectors(A.axes[0], B.axes[0]), new THREE.Vector3().crossVectors(A.axes[0], B.axes[1]),
    new THREE.Vector3().crossVectors(A.axes[0], B.axes[2]), new THREE.Vector3().crossVectors(A.axes[1], B.axes[0]),
    new THREE.Vector3().crossVectors(A.axes[1], B.axes[1]), new THREE.Vector3().crossVectors(A.axes[1], B.axes[2]),
    new THREE.Vector3().crossVectors(A.axes[2], B.axes[0]), new THREE.Vector3().crossVectors(A.axes[2], B.axes[1]),
    new THREE.Vector3().crossVectors(A.axes[2], B.axes[2])];
  let minOverlap = Infinity;
  let minAxis = null;
  for (const raw of axes) {
    if (raw.lengthSq() < 1e-8) continue;
    const axis = raw.clone().normalize();
    const ra = A.e[0] * Math.abs(axis.dot(A.axes[0])) + A.e[1] * Math.abs(axis.dot(A.axes[1])) + A.e[2] * Math.abs(axis.dot(A.axes[2]));
    const rb = B.e[0] * Math.abs(axis.dot(B.axes[0])) + B.e[1] * Math.abs(axis.dot(B.axes[1])) + B.e[2] * Math.abs(axis.dot(B.axes[2]));
    const overlap = ra + rb - Math.abs(d.dot(axis));
    if (overlap <= 0) return null; // separating axis found
    if (overlap < minOverlap) {
      minOverlap = overlap;
      minAxis = axis;
      if (d.dot(axis) < 0) axis.negate();
    }
  }
  return { axis: minAxis, depth: minOverlap };
}
const CRATE_OBB_E = [CRATE_A + 0.045, CRATE_A + 0.045, CRATE_A + 0.045];
function crateOBB(b) {
  return {
    p: b.p,
    axes: [new THREE.Vector3(1, 0, 0).applyQuaternion(b.q), new THREE.Vector3(0, 1, 0).applyQuaternion(b.q), new THREE.Vector3(0, 0, 1).applyQuaternion(b.q)],
    e: CRATE_OBB_E,
  };
}

// shared fixed-step simulation of all crates with pairwise separation
function simulateAllCrates(kickT) {
  const dt = 1 / 240;
  const bodies = crates.map((c) => ({
    p: c.start.clone(),
    q: new THREE.Quaternion().setFromEuler(new THREE.Euler(0, c.rotY, 0)),
    v: crateKicks[c.name].v.clone(),
    w: crateKicks[c.name].w.clone(),
  }));
  const results = bodies.map(() => []);
  const xAxis = new THREE.Vector3(), yAxis = new THREE.Vector3(), zAxis = new THREE.Vector3();
  const up = new THREE.Vector3(0, 1, 0);
  const tmpQ = new THREE.Quaternion();
  const sep = new THREE.Vector3();

  const step = (dtStep) => {
    for (const b of bodies) {
      b.v.y -= 9.81 * dtStep;
      b.p.addScaledVector(b.v, dtStep);
      const wLen = b.w.length();
      if (wLen > 1e-6) {
        tmpQ.setFromAxisAngle(new THREE.Vector3().copy(b.w).normalize(), wLen * dtStep);
        b.q.premultiply(tmpQ);
      }
      xAxis.set(1, 0, 0).applyQuaternion(b.q);
      yAxis.set(0, 1, 0).applyQuaternion(b.q);
      zAxis.set(0, 0, 1).applyQuaternion(b.q);
      const h = CRATE_A * Math.max(Math.abs(yAxis.y), Math.abs(xAxis.y), Math.abs(zAxis.y));
      if (b.p.y < h) {
        b.p.y = h;
        if (b.v.y < -0.5) {
          b.v.y = -b.v.y * 0.34;
          b.v.x *= 0.82; b.v.z *= 0.82;
          b.w.x *= 0.6; b.w.y *= 0.6; b.w.z *= 0.6;
        } else {
          b.v.y = 0;
          const speed = Math.hypot(b.v.x, b.v.z);
          const flat = Math.max(Math.abs(yAxis.y), Math.abs(xAxis.y), Math.abs(zAxis.y));
          if (flat > 0.985) {
            // rolling on a face
            if (speed > 1e-4) {
              const decel = Math.min(speed, 2.2 * dtStep);
              const f = (speed - decel) / speed;
              b.v.x *= f; b.v.z *= f;
            }
            const wScale = Math.max(0, 1 - 1.6 * dtStep);
            b.w.x *= wScale; b.w.y *= wScale; b.w.z *= wScale;
            if (b.w.length() < 1.4 && speed > 0.05) {
              const dom = Math.abs(yAxis.y) >= flat ? yAxis : (Math.abs(xAxis.y) >= flat ? xAxis : zAxis);
              const d = dom.dot(up);
              if (d < 0.9999) {
                const axis = new THREE.Vector3().crossVectors(dom, up);
                if (axis.lengthSq() > 1e-8) {
                  const ang = Math.min(0.12, Math.acos(Math.max(-1, Math.min(1, d))));
                  tmpQ.setFromAxisAngle(axis.normalize(), ang);
                  b.q.premultiply(tmpQ);
                  b.q.normalize();
                }
              }
              b.w.set(b.v.z / CRATE_A, 0, -b.v.x / CRATE_A);
            }
          } else {
            // tipped onto an edge: tip over toward the nearest face
            const dom = Math.abs(yAxis.y) >= flat ? yAxis : (Math.abs(xAxis.y) >= flat ? xAxis : zAxis);
            const d = dom.dot(up);
            const targetUp = new THREE.Vector3().copy(up).multiplyScalar(d >= 0 ? 1 : -1);
            const axis = new THREE.Vector3().crossVectors(dom, targetUp);
            if (axis.lengthSq() > 1e-8) {
              const ang = Math.min(7 * dtStep, Math.acos(Math.max(-1, Math.min(1, d))));
              tmpQ.setFromAxisAngle(axis.normalize(), ang);
              b.q.premultiply(tmpQ);
              b.q.normalize();
              xAxis.set(1, 0, 0).applyQuaternion(b.q);
              yAxis.set(0, 1, 0).applyQuaternion(b.q);
              zAxis.set(0, 0, 1).applyQuaternion(b.q);
            }
            if (speed > 1e-4) {
              const decel = Math.min(speed, 3.0 * dtStep);
              const f = (speed - decel) / speed;
              b.v.x *= f; b.v.z *= f;
            }
            const wScale = Math.max(0, 1 - 2.5 * dtStep);
            b.w.x *= wScale; b.w.y *= wScale; b.w.z *= wScale;
          }
          // heavy damping once nearly still
          if (Math.hypot(b.v.x, b.v.z) < 0.15) {
            b.v.multiplyScalar(Math.max(0, 1 - 5 * dtStep));
            b.w.multiplyScalar(Math.max(0, 1 - 8 * dtStep));
          }
        }
      }
    }
    // pairwise crate OBB separation
    for (let i = 0; i < bodies.length; i++) {
      for (let j = i + 1; j < bodies.length; j++) {
        const res = obbMTV(crateOBB(bodies[i]), crateOBB(bodies[j]));
        if (res) {
          const a = bodies[i], b = bodies[j];
          a.p.addScaledVector(res.axis, -res.depth / 2 - 0.002);
          b.p.addScaledVector(res.axis, res.depth / 2 + 0.002);
          const rv = new THREE.Vector3().subVectors(b.v, a.v).dot(res.axis);
          if (rv < 0) {
            const imp = -rv * 0.45;
            a.v.addScaledVector(res.axis, -imp);
            b.v.addScaledVector(res.axis, imp);
            a.w.multiplyScalar(0.92); b.w.multiplyScalar(0.92);
          }
        }
      }
    }
    // barrel (kinematic OBB) vs crates: push the crate fully clear
    {
      const barrelNow = barrelState(tNow);
      const c = Math.cos(barrelNow.phi), s = Math.sin(barrelNow.phi);
      const barrelOBB = {
        p: barrelNow.p,
        axes: [new THREE.Vector3(c, -s, 0), new THREE.Vector3(s, c, 0), new THREE.Vector3(0, 0, 1)],
        e: [0.415, 0.415, 0.48],
      };
      for (const b of bodies) {
        const res = obbMTV(barrelOBB, crateOBB(b));
        if (res) {
          b.p.addScaledVector(res.axis, res.depth + 0.004);
          const rv = b.v.dot(res.axis);
          if (rv < 0) b.v.addScaledVector(res.axis, -rv * 0.7);
        }
      }
    }
    // re-clamp to the ground after pushes
    for (const b of bodies) {
      yAxis.set(0, 1, 0).applyQuaternion(b.q);
      xAxis.set(1, 0, 0).applyQuaternion(b.q);
      zAxis.set(0, 0, 1).applyQuaternion(b.q);
      const h = CRATE_A * Math.max(Math.abs(yAxis.y), Math.abs(xAxis.y), Math.abs(zAxis.y));
      if (b.p.y < h) { b.p.y = h; if (b.v.y < 0) b.v.y = 0; }
    }
  };

  let t = 0;
  tNow = 0;
  for (let i = 0; i < N_FRAMES; i++) {
    const ft = i / FPS;
    while (t < ft - 1e-9) {
      const dtStep = Math.min(dt, ft - t);
      tNow = t;
      if (t >= kickT) step(dtStep);
      t += dtStep;
    }
    for (let k = 0; k < bodies.length; k++) {
      results[k].push({ t: ft, p: bodies[k].p.clone(), q: bodies[k].q.clone() });
    }
  }
  return results;
}
let tNow = 0;

const crateStates = simulateAllCrates(T_IMPACT_ACTUAL);

// ============================================================
// Camera path (smooth keyframes)
// ============================================================
function sampleKeys(keys, t) {
  if (t <= keys[0][0]) return keys[0][1].clone();
  for (let i = 0; i < keys.length - 1; i++) {
    const [t0, v0] = keys[i], [t1, v1] = keys[i + 1];
    if (t <= t1) {
      return v0.clone().lerp(v1, smooth((t - t0) / (t1 - t0)));
    }
  }
  return keys[keys.length - 1][1].clone();
}
const camPosKeys = [
  [0.0, new THREE.Vector3(-1.9, 0.5, 1.7)],
  [1.2, new THREE.Vector3(-1.5, 0.5, 1.8)],
  [2.2, new THREE.Vector3(-0.5, 0.52, 1.95)],
  [3.0, new THREE.Vector3(0.3, 0.52, 2.2)],
  [3.6, new THREE.Vector3(0.85, 0.5, 2.5)],
  [5.2, new THREE.Vector3(1.2, 0.5, 2.35)],
];
const scatterKeys = [
  [T_IMPACT_ACTUAL, new THREE.Vector3(2.825, 0.36, -1.2)],
  [3.4, new THREE.Vector3(3.9, 0.75, -0.9)],
  [5.2, new THREE.Vector3(4.9, 0.5, -0.9)],
];
const camTarget = (t) => {
  if (t <= T_IMPACT_ACTUAL) return barrelState(t).p;
  return sampleKeys(scatterKeys, t);
};

// ============================================================
// State application
// ============================================================
function applyBarrel(t) {
  const { p, phi } = barrelState(t);
  barrelGroup.position.copy(p);
  barrelGroup.rotation.set(0, 0, phi);
}
function applyCrate(group, frames, t) {
  const fi = Math.max(0, Math.min(N_FRAMES - 2, Math.floor(t * FPS)));
  const frac = Math.max(0, Math.min(1, t * FPS - fi));
  const a = frames[fi], b = frames[Math.min(fi + 1, N_FRAMES - 1)];
  group.position.lerpVectors(a.p, b.p, frac);
  group.quaternion.slerpQuaternions(a.q, b.q, frac);
}

let cameraQuat = new THREE.Quaternion();
const tmpM = new THREE.Matrix4();
function applyCamera(t) {
  const pos = sampleKeys(camPosKeys, t);
  const tgt = camTarget(t);
  camera.position.copy(pos);
  tmpM.lookAt(pos, tgt, new THREE.Vector3(0, 1, 0));
  camera.quaternion.setFromRotationMatrix(tmpM);
  cameraQuat.copy(camera.quaternion);
}

function seek(t) {
  t = Math.max(0, Math.min(T_END, t));
  applyBarrel(t);
  for (let i = 0; i < crates.length; i++) applyCrate(crateGroups[i], crateStates[i], t);
  applyCamera(t);
  renderer.render(scene, camera);
}

window.reconstruction = {
  pause() {},
  seek,
  getCameraState() {
    return {
      position: [camera.position.x, camera.position.y, camera.position.z],
      quaternion: [cameraQuat.x, cameraQuat.y, cameraQuat.z, cameraQuat.w],
      fov: camera.fov,
    };
  },
};

seek(0);

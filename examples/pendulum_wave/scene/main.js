import * as THREE from '../vendor/three.module.js';

// ---- Contract -------------------------------------------------------------
const W = 960, H = 544, FPS = 24, FRAMES = 124;
const T_MAX = (FRAMES - 1) / FPS; // 5.125 s

// ---- Pendulum wave tuning (pure functions of t) ---------------------------
const N = 12;            // twelve brass balls
const T = 55;            // realignment period (s); pattern timing derived from it
const N0 = 30;           // base cycle count
const AMP = 0.7;         // release angle (rad, ~40 deg), all balls pulled back together
const PITCH = 0.07;      // 7 cm between ball centres
const BALL_R = 0.035;    // 7 cm diameter brass balls
const PIVOT_Y = 1.185;   // height of the frame top bar (thread pivots)
const C_LEN = 945;       // L_k = C_LEN / n_k^2  -> 0.562 m .. 1.050 m
const TWO_PI = Math.PI * 2;

const xk = [], nk = [], Lk = [];
for (let k = 0; k < N; k++) {
  xk.push((k - (N - 1) / 2) * PITCH);
  nk.push(N0 + (N - 1 - k));          // 41 (left, fast) .. 30 (right, slow)
  Lk.push(C_LEN / (nk[k] * nk[k]));   // slowly increasing length, left -> right
}

// ---- Renderer -------------------------------------------------------------
const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setSize(W, H, false);
renderer.setPixelRatio(1);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.2;
document.body.appendChild(renderer.domElement);

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x100d0a);

// Procedural environment (softboxes) for the brass reflections - no images.
{
  const env = new THREE.Scene();
  env.background = new THREE.Color(0x14110d);
  const panel = (c, x, y, z, sx, sy) => {
    const m = new THREE.Mesh(
      new THREE.PlaneGeometry(sx, sy),
      new THREE.MeshBasicMaterial({ color: new THREE.Color(...c) })
    );
    m.position.set(x, y, z);
    m.lookAt(0, 0, 0);
    env.add(m);
  };
  panel([3.2, 2.7, 2.1], 2.6, 3.0, 1.6, 3.0, 3.0);   // warm key softbox
  panel([1.3, 1.5, 1.9], -3.0, 2.0, -1.2, 2.6, 2.6); // cool fill softbox
  panel([1.0, 0.95, 0.85], 0, 4.5, 0.3, 4.5, 4.5);   // soft top light
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(env, 0.08).texture;
  pmrem.dispose();
}

// ---- Camera -----------------------------------------------------------------
const camera = new THREE.PerspectiveCamera(46, W / H, 0.05, 60);
const CAM_R = 1.35, CAM_Y = 0.52;                 // orbit radius, ball height
const ORBIT_START = THREE.MathUtils.degToRad(-15);
const ORBIT_SPAN = THREE.MathUtils.degToRad(60); // 60 deg over the clip (-15 deg -> +45 deg)
const lookTarget = new THREE.Vector3(0, 0.48, 0);

// ---- World: dark table, floor, room ---------------------------------------
const table = new THREE.Mesh(
  new THREE.BoxGeometry(1.35, 0.75, 0.8),
  new THREE.MeshPhysicalMaterial({ color: 0x241509, roughness: 0.55, metalness: 0,
    clearcoat: 0.2, clearcoatRoughness: 0.4 })
);
table.position.set(0, -0.375, 0);
table.receiveShadow = true;
scene.add(table);

const floor = new THREE.Mesh(
  new THREE.PlaneGeometry(30, 30),
  new THREE.MeshStandardMaterial({ color: 0x1a130c, roughness: 0.95 })
);
floor.rotation.x = -Math.PI / 2;
floor.position.y = -0.75;
floor.receiveShadow = true;
scene.add(floor);


// ---- Polished wooden frame (portal) ----------------------------------------
const woodMat = new THREE.MeshPhysicalMaterial({ color: 0x9a6432, roughness: 0.28,
  metalness: 0, clearcoat: 0.7, clearcoatRoughness: 0.25 });
const frame = new THREE.Group();
const postGeo = new THREE.BoxGeometry(0.07, 1.15, 0.07);
for (const s of [-1, 1]) {
  const post = new THREE.Mesh(postGeo, woodMat);
  post.position.set(0.50 * s, 0.575, 0);
  post.castShadow = post.receiveShadow = true;
  frame.add(post);
  const foot = new THREE.Mesh(new THREE.BoxGeometry(0.20, 0.04, 0.28), woodMat);
  foot.position.set(0.50 * s, 0.02, 0);
  foot.castShadow = foot.receiveShadow = true;
  frame.add(foot);
}
const bar = new THREE.Mesh(new THREE.BoxGeometry(1.02, 0.07, 0.07), woodMat);
bar.position.set(0, 1.185, 0);
bar.castShadow = bar.receiveShadow = true;
frame.add(bar);
scene.add(frame);

// ---- Twelve brass balls + twelve cords -------------------------------------
const brassMat = new THREE.MeshStandardMaterial({ color: 0xd8a838, metalness: 0.92,
  roughness: 0.22, envMapIntensity: 1.25 });
const cordMat = new THREE.MeshStandardMaterial({ color: 0xd9d2c4, roughness: 0.7, metalness: 0 });
const ballGeo = new THREE.SphereGeometry(BALL_R, 32, 24);
const cordGeo = new THREE.CylinderGeometry(0.004, 0.004, 1, 8); // unit height, +Y axis
const UP_Y = new THREE.Vector3(0, 1, 0);
const balls = [], cords = [];
for (let k = 0; k < N; k++) {
  const b = new THREE.Mesh(ballGeo, brassMat);
  b.castShadow = b.receiveShadow = true;
  scene.add(b);
  balls.push(b);
  const c = new THREE.Mesh(cordGeo, cordMat);
  c.castShadow = true;
  scene.add(c);
  cords.push(c);
}

// ---- Deterministic state -----------------------------------------------------
const _dir = new THREE.Vector3();
function applyState(t) {
  for (let k = 0; k < N; k++) {
    const th = AMP * Math.cos(TWO_PI * nk[k] * t / T);
    const sx = Math.sin(th), cx = Math.cos(th);
    const y = PIVOT_Y - Lk[k] * cx;
    const z = Lk[k] * sx;
    balls[k].position.set(xk[k], y, z);
    const len = Lk[k] - BALL_R + 0.006; // cord ends at the ball surface
    _dir.set(0, y - PIVOT_Y, z).normalize();
    cords[k].position.set(xk[k], PIVOT_Y + _dir.y * len * 0.5, _dir.z * len * 0.5);
    cords[k].quaternion.setFromUnitVectors(UP_Y, _dir);
    cords[k].scale.set(1, len, 1);
  }
  const phi = ORBIT_START + ORBIT_SPAN * (t / T_MAX);
  camera.position.set(CAM_R * Math.sin(phi), CAM_Y, CAM_R * Math.cos(phi));
  camera.lookAt(lookTarget);
  renderer.render(scene, camera);
}

window.reconstruction = {
  pause() {},
  seek(t) { applyState(t); },
  getCameraState() {
    return {
      position: [camera.position.x, camera.position.y, camera.position.z],
      quaternion: [camera.quaternion.x, camera.quaternion.y, camera.quaternion.z, camera.quaternion.w],
      fov: camera.fov,
    };
  },
};
applyState(0);

// Scene probe for the 4D self-check (skills/verify4d.py). A hook at the top of WebGLRenderer.render calls globalThis.__cvmProbe(scene,
// camera, renderer); it remembers the last scene and camera drawn to the canvas. After each seek, the probe
// runner calls globalThis.__cvmProbeFrame(), which returns the world-space bounding box of tracked units
// plus the camera pose. A unit is a mesh, or one instance of an InstancedMesh with at most INSTANCES
// instances (scenes often draw rows of dominoes or crowds that way), keyed "meshId:index" with the
// InstancedMesh as its parent. The tracked units are fixed on the first call: the LIMIT largest by box
// volume, so keys stay consistent across frames. Each unit also gets its screen-space box (normalized
// device coordinates, clipped to the frame), so checks can tell whether motion is visible and how large it
// is on screen. Each unit also carries its oriented box (local geometry box centre and half size plus the world
// matrix), so interpenetration can be measured without the axis-aligned overestimate for tilted parts.
(() => {
  const LIMIT = 600;
  const INSTANCES = 400;
  let lastScene = null;
  let lastCamera = null;
  let tracked = null;
  globalThis.__cvmProbe = (scene, camera, renderer) => {
    if (renderer.getRenderTarget() !== null || !scene.isScene) return;
    lastScene = scene;
    lastCamera = camera;
  };

  globalThis.__cvmProbeFrame = () => {
    const T = globalThis.__PROBE_THREE;
    if (!lastScene || !T) return null;
    lastScene.updateMatrixWorld(true);
    const unitObb = (mesh, i) => {
      if (!mesh.geometry.boundingBox) mesh.geometry.computeBoundingBox();
      const m = mesh.matrixWorld.clone();
      if (i >= 0) { const im = new T.Matrix4(); mesh.getMatrixAt(i, im); m.multiply(im); }
      const bb = mesh.geometry.boundingBox;
      return { c: bb.getCenter(new T.Vector3()).toArray(), h: bb.getSize(new T.Vector3()).multiplyScalar(0.5).toArray(),
               m: Array.from(m.elements) };
    };
    const unitBox = (mesh, i) => {
      if (i < 0) return new T.Box3().setFromObject(mesh);
      if (!mesh.geometry.boundingBox) mesh.geometry.computeBoundingBox();
      const m = new T.Matrix4();
      mesh.getMatrixAt(i, m);
      return mesh.geometry.boundingBox.clone().applyMatrix4(m.premultiply(mesh.matrixWorld));
    };
    if (!tracked) {
      const all = [];
      lastScene.traverse((o) => {
        if (!o.isMesh) return;
        const units = o.isInstancedMesh && o.count <= INSTANCES ? [...Array(o.count).keys()] : [-1];
        for (const i of units) {
          const b = unitBox(o, i);
          if (b.isEmpty()) continue;
          const s = b.getSize(new T.Vector3());
          all.push([o, i, s.x * s.y * s.z]);
        }
      });
      all.sort((a, b) => b[2] - a[2]);
      tracked = all.slice(0, LIMIT);
    }
    if (lastCamera) lastCamera.updateMatrixWorld(true);
    // Screen-space box of a world box in normalized device coordinates, clipped to the frame; null when the
    // box is entirely behind the camera or off screen.
    const screen = (b) => {
      if (!lastCamera) return null;
      let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity, front = false;
      for (let c = 0; c < 8; c++) {
        const v = new T.Vector3(c & 1 ? b.max.x : b.min.x, c & 2 ? b.max.y : b.min.y, c & 4 ? b.max.z : b.min.z);
        const view = v.clone().applyMatrix4(lastCamera.matrixWorldInverse);
        if (view.z >= 0) continue;   // behind the camera
        front = true;
        v.project(lastCamera);
        x0 = Math.min(x0, v.x); y0 = Math.min(y0, v.y); x1 = Math.max(x1, v.x); y1 = Math.max(y1, v.y);
      }
      if (!front) return null;
      x0 = Math.max(x0, -1); y0 = Math.max(y0, -1); x1 = Math.min(x1, 1); y1 = Math.min(y1, 1);
      return x1 > x0 && y1 > y0 ? [x0, y0, x1, y1] : null;
    };
    const objects = [];
    for (const [mesh, i] of tracked) {
      const b = unitBox(mesh, i);
      if (b.isEmpty()) continue;
      objects.push({ key: i < 0 ? mesh.id : `${mesh.id}:${i}`,
                     parent: i < 0 ? (mesh.parent ? mesh.parent.id : -1) : mesh.id,
                     visible: mesh.visible, min: b.min.toArray(), max: b.max.toArray(), screen: screen(b),
                     obb: unitObb(mesh, i) });
    }
    let camera = null;
    if (lastCamera) {
      const p = lastCamera.getWorldPosition(new T.Vector3());
      const d = lastCamera.getWorldDirection(new T.Vector3());
      const up = new T.Vector3(0, 1, 0).applyQuaternion(lastCamera.getWorldQuaternion(new T.Quaternion()));
      camera = { position: p.toArray(), direction: d.toArray(), up: up.toArray(), fov: lastCamera.fov || null,
                 aspect: lastCamera.aspect || null };
    }
    return { objects, camera };
  };
})();

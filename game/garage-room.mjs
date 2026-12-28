// A small workshop scene, drawn instead of the city while the garage is open.
import * as THREE from "three";

export function createGarageRoom(environment) {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x161b22);
  scene.environment = environment;
  scene.environmentIntensity = 0.7;
  const camera = new THREE.PerspectiveCamera(42, 1, 0.1, 60);
  const mat = (color, roughness = 0.8, metalness = 0.1) => new THREE.MeshStandardMaterial({ color, roughness, metalness });
  const add = (geo, material, x, y, z, ry = 0) => {
    const m = new THREE.Mesh(geo, material);
    m.position.set(x, y, z); m.rotation.y = ry; scene.add(m);
    return m;
  };
  const box = (w, h, d, material, x, y, z, ry) => add(new THREE.BoxGeometry(w, h, d), material, x, y, z, ry);
  const floor = add(new THREE.CircleGeometry(14, 48), mat(0x4a4f57, 0.55, 0.25), 0, 0, 0);
  floor.rotation.x = -Math.PI / 2;
  box(22, 6, 0.3, mat(0x9aa4ae), 0, 3, -5);
  box(0.3, 6, 16, mat(0x8b96a1), -7, 3, 2);
  for (let i = 0; i < 14; i++) box(5.2, 0.24, 0.12, mat(0x5b6673, 0.45, 0.6), 1.2, 0.2 + i * 0.27, -4.78);
  const teal = mat(0x0f766e, 0.4, 0.4), dark = mat(0x1f2937, 0.5, 0.5);
  box(2.4, 1.1, 0.8, teal, -3.9, 0.55, -4.3);
  for (let i = 0; i < 3; i++) box(2.2, 0.04, 0.03, dark, -3.9, 0.3 + i * 0.3, -3.88);
  box(2.6, 0.08, 0.6, dark, -3.9, 2.2, -4.5);
  for (let i = 0; i < 4; i++) box(0.35, 0.45, 0.35, mat([0xf59e0b, 0x0ea5e9, 0xe5e7eb, 0x14b8a6][i]), -4.8 + i * 0.6, 2.47, -4.5);
  for (let i = 0; i < 3; i++) add(new THREE.TorusGeometry(0.48, 0.17, 10, 24), mat(0x111317, 0.95), 5, 0.18 + i * 0.34, -3.6).rotation.x = Math.PI / 2;
  const platform = add(new THREE.CylinderGeometry(2.1, 2.25, 0.18, 48), dark, 0, 0.09, 0);
  const ring = add(new THREE.TorusGeometry(2.12, 0.025, 8, 64), new THREE.MeshBasicMaterial({ color: 0x2dd4bf }), 0, 0.19, 0);
  ring.rotation.x = Math.PI / 2;
  for (const x of [-2.5, 2.5]) box(0.18, 0.06, 5, new THREE.MeshBasicMaterial({ color: 0xf8fafc }), x, 4.6, -0.5);
  scene.add(new THREE.HemisphereLight(0xdbeafe, 0x1f2937, 1.1));
  const key = new THREE.DirectionalLight(0xfff4e0, 1.6);
  key.position.set(3, 5, 4); scene.add(key);

  const stand = new THREE.Group();
  stand.position.y = platform.position.y + 0.09;
  scene.add(stand);
  let source = null, wheels = [], angle = -1.1;

  return {
    render(renderer, holder, plate, dt, { spin = 0 } = {}) {
      const current = holder.children[0];
      const stamp = holder.userData.lookVersion || 0;
      if (current !== source?.node || stamp !== source?.stamp) {
        source = { node: current, stamp };
        stand.clear();
        // the rider is left out: skinned meshes cannot be copied this way
        const copy = holder.clone(true);
        stand.add(copy, plate.clone());
        wheels = [];
        copy.traverse((o) => { if (/^Wheel_Rear$/.test(o.name) || (o.userData.spin && !/front/i.test(o.name))) wheels.push(o); });
      }
      angle += dt * (spin ? 0 : 0.12);
      stand.rotation.y = spin ? Math.PI / 2 : angle;
      for (const wheel of wheels) wheel.rotation.x -= spin * dt;
      const w = renderer.domElement.clientWidth, h = renderer.domElement.clientHeight;
      camera.aspect = w / h;
      camera.position.set(0, 1.9, w > h ? 6.2 : 9);
      camera.lookAt(0, 0.8, 0);
      // keep the bike clear of the menu panel
      if (w > h) camera.setViewOffset(w, h, w * 0.23, 0, w, h);
      else camera.setViewOffset(w, h, 0, h * 0.27, w, h);
      camera.updateProjectionMatrix();
      renderer.render(scene, camera);
    }
  };
}

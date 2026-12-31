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
  // Painted-on detail keeps the workshop cheap to draw.
  const paint = (w, h, draw, repeat) => {
    const canvas = document.createElement("canvas");
    canvas.width = w; canvas.height = h;
    draw(canvas.getContext("2d"));
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace; texture.anisotropy = 4;
    if (repeat) { texture.wrapS = texture.wrapT = THREE.RepeatWrapping; texture.repeat.set(...repeat); }
    return texture;
  };
  const textured = (map, roughness = 0.9, metalness = 0.05) => new THREE.MeshStandardMaterial({ map, roughness, metalness });
  const bricks = paint(256, 128, (g) => {
    g.fillStyle = "#4b403c"; g.fillRect(0, 0, 256, 128);
    for (let row = 0; row < 8; row++) for (let col = -1; col < 4; col++) {
      g.fillStyle = ["#8a4b3b", "#7c4033", "#96564a", "#743a30"][(row * 3 + col + 5) % 4];
      g.fillRect(col * 64 + (row % 2) * 32 + 2, row * 16 + 2, 60, 12);
    }
  }, [6, 3]);
  const concrete = paint(256, 256, (g) => {
    g.fillStyle = "#575b61"; g.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 2600; i++) { g.fillStyle = i % 2 ? "rgba(255,255,255,.05)" : "rgba(0,0,0,.09)"; g.fillRect((i * 97) % 256, (i * 57 + (i >> 4) * 13) % 256, 2, 2); }
    g.strokeStyle = "#3f4247"; g.lineWidth = 2; g.strokeRect(0, 0, 256, 256);
  }, [9, 9]);
  const floor = add(new THREE.PlaneGeometry(28, 24), textured(concrete, 0.6, 0.15), 0, 0, 4);
  floor.rotation.x = -Math.PI / 2;
  box(22, 6, 0.3, textured(bricks), 0, 3, -5);
  box(0.3, 6, 16, textured(bricks), -7.4, 3, 2);
  const steel = mat(0xb6bec9, 0.3, 0.85), dark = mat(0x1d2229, 0.55, 0.5), red = mat(0xb91c1c, 0.35, 0.45), rubber = mat(0x111317, 0.95), wood = mat(0x9a6b3f, 0.75);
  // Roller door
  for (let i = 0; i < 15; i++) box(4.6, 0.22, 0.1, mat(0x8d96a3, 0.4, 0.7), 1.4, 0.16 + i * 0.245, -4.78);
  for (const x of [-0.95, 3.75]) box(0.12, 3.8, 0.16, dark, x, 1.9, -4.74);
  // Pegboard hung with tools
  box(2.7, 1.5, 0.06, mat(0xc79a63, 0.85), -3.9, 2.15, -4.82);
  for (let i = 0; i < 6; i++) {
    const x = -5.0 + i * 0.44, long = 0.5 + (i % 3) * 0.16;
    box(0.06, long, 0.04, steel, x, 2.5 - long / 2, -4.74);
    if (i % 2) add(new THREE.TorusGeometry(0.09, 0.028, 8, 16, Math.PI * 1.5), steel, x, 2.54, -4.74);
    else box(0.22, 0.11, 0.08, dark, x, 2.53, -4.73);
  }
  // Workbench with a vice
  box(2.9, 0.12, 0.85, wood, -3.9, 1.0, -4.35);
  for (const x of [-5.2, -2.6]) for (const z of [-4.65, -4.05]) box(0.1, 0.95, 0.1, dark, x, 0.48, z);
  box(0.34, 0.16, 0.22, mat(0x2563eb, 0.4, 0.6), -2.9, 1.14, -4.25);
  box(0.08, 0.14, 0.26, steel, -2.68, 1.17, -4.25);
  // Rolling tool chest
  box(1.25, 1.15, 0.65, red, -6.1, 0.68, -3.6, 0.5);
  for (let i = 0; i < 4; i++) box(1.05, 0.035, 0.05, steel, -5.93, 0.34 + i * 0.25, -3.29, 0.5);
  // Shelf of helmets and oil cans
  box(2.4, 0.07, 0.45, dark, 5.2, 2.7, -4.6);
  for (let i = 0; i < 3; i++) add(new THREE.SphereGeometry(0.22, 18, 14), mat([0xf59e0b, 0x0ea5e9, 0xe5e7eb][i], 0.2, 0.4), 4.5 + i * 0.7, 2.96, -4.55);
  for (let i = 0; i < 5; i++) add(new THREE.CylinderGeometry(0.11, 0.11, 0.3, 14), i % 2 ? red : steel, -5.1 + i * 0.3, 3.2, -4.72);
  // Tyre rack and oil drums
  for (let i = 0; i < 3; i++) for (let j = 0; j < 2; j++) add(new THREE.TorusGeometry(0.4, 0.14, 10, 24), rubber, 4.5 + j * 1.1, 0.54 + i * 0.0 + j * 0.0, -4.1 + i * 0.3).rotation.y = 0.25;
  for (const [x, z, material] of [[6.3, -2.9, mat(0x1d4ed8, 0.45, 0.5)], [5.8, -3.5, red]]) {
    add(new THREE.CylinderGeometry(0.36, 0.36, 1.0, 24), material, x, 0.5, z);
    for (const y of [0.28, 0.72]) add(new THREE.TorusGeometry(0.365, 0.018, 8, 32), dark, x, y, z).rotation.x = Math.PI / 2;
  }
  // Workshop sign
  const sign = paint(512, 128, (g) => {
    g.fillStyle = "#0b0f16"; g.fillRect(0, 0, 512, 128);
    g.strokeStyle = "#f97316"; g.lineWidth = 8; g.strokeRect(8, 8, 496, 112);
    g.fillStyle = "#fff"; g.font = "italic 900 60px system-ui"; g.textAlign = "center"; g.textBaseline = "middle"; g.fillText("APEX GARAGE", 256, 68);
  });
  add(new THREE.PlaneGeometry(3.4, 0.85), new THREE.MeshBasicMaterial({ map: sign }), -1.5, 3.75, -4.8);
  // Hydraulic bike lift with hazard stripes
  const hazard = paint(128, 32, (g) => {
    g.fillStyle = "#facc15"; g.fillRect(0, 0, 128, 32); g.fillStyle = "#111317";
    for (let x = -32; x < 128; x += 32) { g.beginPath(); g.moveTo(x, 32); g.lineTo(x + 16, 32); g.lineTo(x + 48, 0); g.lineTo(x + 32, 0); g.fill(); }
  }, [5, 1]);
  const platform = add(new THREE.CylinderGeometry(2.1, 2.25, 0.18, 48), [textured(hazard, 0.6), textured(concrete, 0.4, 0.6), dark], 0, 0.09, 0);
  // Rider gear on a stand: the chosen jacket and helmet
  const jacketPaint = mat(0xd0141f, 0.55, 0.15), helmetPaint = mat(0xc1121f, 0.18, 0.4);
  const gearX = -2.45, gearZ = -1.7;
  box(0.07, 1.25, 0.07, steel, gearX, 0.62, gearZ);
  add(new THREE.CylinderGeometry(0.32, 0.36, 0.05, 24), dark, gearX, 0.03, gearZ);
  add(new THREE.CylinderGeometry(0.3, 0.23, 0.72, 20), jacketPaint, gearX, 1.38, gearZ).scale.z = 0.62;
  for (const side of [-1, 1]) add(new THREE.CylinderGeometry(0.085, 0.065, 0.68, 12), jacketPaint, gearX + side * 0.38, 1.36, gearZ).rotation.z = side * 0.24;
  add(new THREE.SphereGeometry(0.24, 24, 18), helmetPaint, gearX, 1.98, gearZ);
  add(new THREE.SphereGeometry(0.245, 24, 10, Math.PI * 0.17, Math.PI * 0.66, Math.PI * 0.34, Math.PI * 0.27), mat(0x0b1220, 0.05, 0.9), gearX, 1.98, gearZ);
  // Hanging lamps
  for (const x of [-2.4, 2.4]) {
    box(0.03, 1.2, 0.03, dark, x, 4.9, -1.2);
    add(new THREE.ConeGeometry(0.45, 0.35, 24, 1, true), dark, x, 4.2, -1.2);
    add(new THREE.SphereGeometry(0.12, 12, 10), new THREE.MeshBasicMaterial({ color: 0xfff3d6 }), x, 4.1, -1.2);
    const lamp = new THREE.PointLight(0xffe2b0, 9, 9, 1.8); lamp.position.set(x, 3.9, -1.2); scene.add(lamp);
  }
  scene.add(new THREE.HemisphereLight(0xdbeafe, 0x2b2118, 0.9));
  const key = new THREE.DirectionalLight(0xfff4e0, 1.5);
  key.position.set(3, 5, 4); scene.add(key);

  const stand = new THREE.Group();
  stand.position.y = platform.position.y + 0.09;
  scene.add(stand);
  let source = null, wheels = [], angle = -1.1;

  return {
    render(renderer, holder, plate, dt, { spin = 0, gear } = {}) {
      if (gear) { jacketPaint.color.setHex(gear.jacket); helmetPaint.color.setHex(gear.helmet); }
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

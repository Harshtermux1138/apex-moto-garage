// The contact shadow and underglow lie flat on the road surface: they follow the
// bike's heading and the road's pitch and banking, but not the bike's lean.
export function createGroundMarks(THREE, scene, glow) {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 64;
  const g = canvas.getContext("2d"), fade = g.createRadialGradient(32, 32, 4, 32, 32, 32);
  fade.addColorStop(0, "rgba(0,0,0,.6)"); fade.addColorStop(1, "rgba(0,0,0,0)");
  g.fillStyle = fade; g.fillRect(0, 0, 64, 64);
  const shadow = new THREE.Mesh(new THREE.PlaneGeometry(0.9, 2.5),
    new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(canvas), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }));
  shadow.geometry.rotateX(-Math.PI / 2);
  shadow.position.y = 0.025;
  glow.rotation.set(-Math.PI / 2, 0, 0);
  glow.position.set(0, 0.04, 0);
  const holder = new THREE.Group();
  holder.rotation.order = "YXZ";
  holder.add(shadow, glow);
  scene.add(holder);
  return {
    update(bike, yaw, pitch, roll) {
      holder.visible = bike.visible;
      holder.position.copy(bike.position);
      holder.rotation.set(pitch, yaw, roll);
    },
  };
}

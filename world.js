import * as THREE from "three";

function makeRoadTexture() {
  const c = document.createElement("canvas");
  c.width = 512;
  c.height = 512;
  const g = c.getContext("2d");
  g.fillStyle = "#171c24";
  g.fillRect(0, 0, 512, 512);

  // Subtle aggregate grain
  for (let i = 0; i < 9000; i++) {
    const v = 20 + ((i * 37) % 22);
    g.fillStyle = `rgb(${v},${v + 2},${v + 5})`;
    g.fillRect((i * 73) % 512, (i * 139) % 512, 2, 2);
  }

  // Lane markings
  g.fillStyle = "rgba(226,232,240,0.45)";
  g.fillRect(16, 0, 6, 512);
  g.fillRect(490, 0, 6, 512);
  g.fillStyle = "rgba(250,204,21,0.75)";
  g.fillRect(252, 0, 8, 512);
  return new THREE.CanvasTexture(c);
}

export function createApexWorld(scene, dirLight) {
  const track = { cx: 185, cz: -340, r: 95 };
  const traffic = [];

  // Base city ground (single clean layer at y = 0)
  const cityFloor = new THREE.Mesh(
    new THREE.PlaneGeometry(1600, 1600),
    new THREE.MeshStandardMaterial({ color: 0x101620, roughness: 0.92, metalness: 0.08 })
  );
  cityFloor.rotation.x = -Math.PI / 2;
  cityFloor.receiveShadow = true;
  scene.add(cityFloor);

  // Downtown grid + Highway strip
  const roadTex = makeRoadTexture();
  roadTex.wrapS = roadTex.wrapT = THREE.RepeatWrapping;
  roadTex.repeat.set(1, 28);
  const roadMat = new THREE.MeshStandardMaterial({ map: roadTex, roughness: 0.72, metalness: 0.14 });

  const highway = new THREE.Mesh(new THREE.PlaneGeometry(30, 620), roadMat);
  highway.rotation.x = -Math.PI / 2;
  highway.position.set(0, 0.02, -390);
  highway.receiveShadow = true;
  scene.add(highway);

  // Circuit ring
  const ring = new THREE.Mesh(
    new THREE.RingGeometry(track.r - 13, track.r + 13, 72),
    new THREE.MeshStandardMaterial({ color: 0x1e2530, roughness: 0.7, metalness: 0.18, side: THREE.DoubleSide })
  );
  ring.rotation.x = -Math.PI / 2;
  ring.position.set(track.cx, 0.03, track.cz);
  ring.receiveShadow = true;
  scene.add(ring);

  // Buildings & highway streetlights
  const bldgGeo = new THREE.BoxGeometry(24, 1, 24);
  const glassMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.35, metalness: 0.65 });
  for (let gx = -2; gx <= 2; gx++) {
    for (let gz = -2; gz <= 2; gz++) {
      if (gx === 0 && gz === 0) continue;
      const h = 18 + ((Math.abs(gx * 17 + gz * 31) % 6) * 9);
      const b = new THREE.Mesh(bldgGeo, glassMat);
      b.scale.set(1, h, 1);
      b.position.set(gx * 82, h / 2, gz * 82);
      b.castShadow = true;
      b.receiveShadow = true;
      scene.add(b);
    }
  }

  // Traffic cars along highway
  const carGeo = new THREE.BoxGeometry(2.1, 1.45, 4.4);
  const colors = [0x334155, 0x991b1b, 0x1d4ed8, 0x475569, 0x0f766e];
  for (let i = 0; i < 10; i++) {
    const car = new THREE.Mesh(
      carGeo,
      new THREE.MeshStandardMaterial({ color: colors[i % colors.length], roughness: 0.3, metalness: 0.7 })
    );
    const lane = i % 2 === 0 ? -6.5 : 6.5;
    car.position.set(lane, 0.75, -230 - i * 44);
    car.castShadow = true;
    car.userData = { spd: 14 + (i % 4) * 3.5, passed: false };
    scene.add(car);
    traffic.push(car);
  }

  return {
    track,
    traffic,
    update(pos) {
      if (!dirLight) return;
      dirLight.position.set(pos.x + 85, 145, pos.z + 65);
      dirLight.target.position.copy(pos);
      dirLight.target.updateMatrixWorld();
    }
  };
}

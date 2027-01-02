// Soft smoke puffs from the rear tyre: a small pool of sprites that swell and fade.
export function createTyreSmoke(THREE, scene, count = 28) {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 64;
  const g = canvas.getContext("2d");
  const soft = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  soft.addColorStop(0, "rgba(255,255,255,1)");
  soft.addColorStop(0.5, "rgba(255,255,255,0.5)");
  soft.addColorStop(1, "rgba(255,255,255,0)");
  g.fillStyle = soft; g.fillRect(0, 0, 64, 64);
  const map = new THREE.CanvasTexture(canvas);
  const puffs = Array.from({ length: count }, () => {
    const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map, color: 0xd6d3cd, transparent: true, opacity: 0, depthWrite: false }));
    sprite.visible = false;
    sprite.userData.keepInTrack = true;
    scene.add(sprite);
    return { sprite, age: 0, life: 0, vx: 0, vy: 0, vz: 0 };
  });
  let next = 0;
  return {
    puffs,
    // heading is the bike's yaw; smoke drifts out behind it.
    emit(x, y, z, heading) {
      const p = puffs[next];
      next = (next + 1) % count;
      p.age = 0; p.life = 0.7 + Math.random() * 0.4;
      p.vx = Math.sin(heading) * 1.5 + (Math.random() - 0.5) * 0.7;
      p.vy = 0.4 + Math.random() * 0.6;
      p.vz = Math.cos(heading) * 1.5 + (Math.random() - 0.5) * 0.7;
      p.sprite.position.set(x, y, z);
      p.sprite.scale.setScalar(0.25);
      p.sprite.material.opacity = 0;
      p.sprite.visible = true;
    },
    update(dt) {
      for (const p of puffs) {
        if (!p.sprite.visible) continue;
        p.age += dt;
        if (p.age >= p.life) { p.sprite.visible = false; continue; }
        const t = p.age / p.life;
        p.sprite.position.x += p.vx * dt;
        p.sprite.position.y += p.vy * dt;
        p.sprite.position.z += p.vz * dt;
        p.vx *= Math.exp(-1.2 * dt); p.vz *= Math.exp(-1.2 * dt);
        p.sprite.scale.setScalar(0.25 + t * 1.5);
        p.sprite.material.opacity = Math.min(1, t * 8) * (1 - t) * 0.5;
      }
    }
  };
}

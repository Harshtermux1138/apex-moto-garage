// High and Ultra graphics extras: real shadows, one combined screen pass (motion
// blur, far blur, ambient occlusion, ground haze), surface textures and the sound
// of nearby vehicles. Balanced draws the scene directly and pays for none of it.
const FRAGMENT = `
uniform sampler2D tColor, tDepth;
uniform vec2 texel;
uniform float near, far, blur, ao, camY;
uniform mat4 inverseViewProjection;
uniform vec3 haze;
varying vec2 vUv;
float dist(vec2 uv) {
  float d = texture2D(tDepth, uv).x;
  return near * far / (far - d * (far - near));
}
void main() {
  float depth = dist(vUv);
  vec3 colour = texture2D(tColor, vUv).rgb;

  // Depth of field: only the far distance softens.
  float soft = smoothstep(60.0, 300.0, depth) * step(depth, far * 0.98) * 2.5;
  if (soft > 0.05) {
    vec2 o = texel * soft;
    colour = (colour + texture2D(tColor, vUv + vec2(o.x, o.y)).rgb + texture2D(tColor, vUv - vec2(o.x, o.y)).rgb
      + texture2D(tColor, vUv + vec2(-o.x, o.y)).rgb + texture2D(tColor, vUv + vec2(o.x, -o.y)).rgb) / 5.0;
  }

  // Motion blur: streaks towards the screen edges at speed, never over the bike.
  vec2 away = vUv - vec2(0.5, 0.55);
  float smear = blur * smoothstep(0.22, 0.6, length(away)) * step(6.0, depth);
  if (smear > 0.001) {
    vec3 sum = colour;
    for (int i = 1; i <= 5; i++) sum += texture2D(tColor, vUv - away * smear * float(i) / 5.0).rgb;
    colour = sum / 6.0;
  }

  // Ambient occlusion (Ultra): darken creases where neighbours are nearer.
  if (ao > 0.0 && depth < 70.0) {
    float hidden = 0.0;
    float radius = clamp(60.0 / depth, 3.0, 22.0);
    for (int i = 0; i < 8; i++) {
      float a = float(i) * 0.785398 + 0.4;
      vec2 o = vec2(cos(a), sin(a)) * texel * radius * (i < 4 ? 1.0 : 0.5);
      float gap = depth - dist(vUv + o);
      hidden += step(0.06 + depth * 0.004, gap) * step(gap, 1.4);
    }
    colour *= 1.0 - ao * hidden / 8.0;
  }

  // Volumetric-style haze that lies low over the ground.
  if (depth < far * 0.98) {
    vec4 world = inverseViewProjection * vec4(vUv * 2.0 - 1.0, texture2D(tDepth, vUv).x * 2.0 - 1.0, 1.0);
    float height = max(world.y / world.w - (camY - 3.0), 0.0);
    float amount = (1.0 - exp(-max(depth - 30.0, 0.0) * 0.003)) * exp(-height * 0.045);
    colour = mix(colour, haze, amount * 0.6);
  }

  // Camera look: richer colour, warm sunlight and darker corners.
  float luma = dot(colour, vec3(0.2126, 0.7152, 0.0722));
  colour = max(mix(vec3(luma), colour, 1.18), 0.0) * vec3(1.06, 1.0, 0.94);
  colour *= 1.0 - 0.35 * smoothstep(0.35, 0.8, length(vUv - 0.5));

  gl_FragColor = vec4(colour, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

// Breaks up flat colour on the city: patches of weathering and rougher or
// glossier areas, worked out from world position so no new textures are needed.
function weather(material) {
  if (!material.isMeshStandardMaterial || material.transparent || material.userData.weathered) return;
  material.userData.weathered = true;
  const before = material.onBeforeCompile;
  material.onBeforeCompile = (shader, renderer) => {
    before.call(material, shader, renderer);
    shader.vertexShader = "varying vec3 vWear;\n" + shader.vertexShader.replace("#include <project_vertex>",
      "#include <project_vertex>\n  vWear = (modelMatrix * vec4(transformed, 1.0)).xyz;");
    shader.fragmentShader = `varying vec3 vWear;
float wearHash(vec3 p) { return fract(sin(dot(p, vec3(12.9898, 78.233, 37.719))) * 43758.5453); }
float wearNoise(vec3 p) {
  vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(wearHash(i), wearHash(i + vec3(1,0,0)), f.x), mix(wearHash(i + vec3(0,1,0)), wearHash(i + vec3(1,1,0)), f.x), f.y),
             mix(mix(wearHash(i + vec3(0,0,1)), wearHash(i + vec3(1,0,1)), f.x), mix(wearHash(i + vec3(0,1,1)), wearHash(i + vec3(1,1,1)), f.x), f.y), f.z);
}
` + shader.fragmentShader
      .replace("#include <color_fragment>", "#include <color_fragment>\n  float wear = wearNoise(vWear * 0.18) * 0.6 + wearNoise(vWear * 2.3) * 0.4;\n  diffuseColor.rgb *= 0.82 + wear * 0.34;")
      .replace("#include <roughnessmap_fragment>", "#include <roughnessmap_fragment>\n  roughnessFactor = clamp(roughnessFactor + (wearNoise(vWear * 0.7) - 0.5) * 0.35, 0.05, 1.0);");
  };
  material.customProgramCacheKey = () => "weathered";
  material.needsUpdate = true;
}

const fancy = (quality) => quality === "high" || quality === "ultra";

function patternTexture(THREE, kind) {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 64;
  const g = canvas.getContext("2d");
  g.fillStyle = "#fff"; g.fillRect(0, 0, 64, 64);
  g.fillStyle = "#777";
  if (kind === "tread") {
    g.strokeStyle = "#555"; g.lineWidth = 6;
    for (let y = -32; y < 96; y += 16) { g.beginPath(); g.moveTo(0, y); g.lineTo(32, y + 14); g.lineTo(64, y); g.stroke(); }
  } else {
    for (let x = 0; x < 64; x += 8) for (let y = 0; y < 64; y += 8) if ((x + y) % 16 === 0) g.fillRect(x, y, 8, 8);
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(8, 8);
  return texture;
}

export function createEffects(THREE, renderer, scene, light) {
  let target = null, on = false, sinceMark = Infinity;
  const size = new THREE.Vector2();
  const material = new THREE.ShaderMaterial({
    uniforms: {
      tColor: { value: null }, tDepth: { value: null }, texel: { value: new THREE.Vector2() },
      near: { value: 0.1 }, far: { value: 1600 }, blur: { value: 0 }, ao: { value: 0 }, camY: { value: 0 },
      inverseViewProjection: { value: new THREE.Matrix4() }, haze: { value: new THREE.Color(0xb6c8da) },
    },
    vertexShader: "varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }",
    fragmentShader: FRAGMENT, depthTest: false, depthWrite: false,
  });
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), material);
  quad.frustumCulled = false;
  const screen = new THREE.Scene(); screen.add(quad);
  const flat = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const textures = {};

  // The shadow map only covers the ground around the rider, so it stays sharp.
  const box = light.shadow.camera;
  box.left = box.bottom = -40; box.right = box.top = 40;
  box.updateProjectionMatrix();

  function markShadows() {
    scene.traverse((mesh) => {
      if (!mesh.isMesh || mesh.userData.shadowMarked) return;
      mesh.userData.shadowMarked = true;
      const ground = /^(Ground|RoadBlock)|road|terrain/i.test(mesh.name);
      mesh.receiveShadow = true;
      mesh.castShadow = !ground && !mesh.material?.transparent;
      for (let up = mesh.parent; up; up = up.parent) if (up.name === "apex-real-city-world") { [].concat(mesh.material).forEach(weather); break; }
    });
  }

  const ambient = scene.environmentIntensity;

  function setShadows(enabled) {
    // Less fill light, so sunlit and shaded sides are clearly different.
    scene.environmentIntensity = enabled ? ambient * 0.6 : ambient;
    renderer.shadowMap.enabled = enabled;
    renderer.shadowMap.type = THREE.PCFShadowMap;
    // Materials must be rebuilt when shadows are switched on or off.
    scene.traverse((mesh) => { for (const m of [].concat(mesh.material || [])) m.needsUpdate = true; });
  }

  return {
    // Tyre tread and carbon weave on parts a bike model names separately.
    texture(model) {
      model.traverse((mesh) => {
        if (!mesh.isMesh) return;
        for (const m of [].concat(mesh.material)) {
          const kind = /tyre|tire|rubber/i.test(m.name) ? "tread" : /carbon/i.test(m.name) ? "carbon" : "";
          if (!kind || !mesh.geometry.attributes.uv || m.bumpMap || m.normalMap) continue;
          m.bumpMap = textures[kind] ||= patternTexture(THREE, kind);
          m.bumpScale = 2;
          m.needsUpdate = true;
        }
      });
    },
    render(camera, dt, quality, speed) {
      if (fancy(quality) !== on) { on = fancy(quality); sinceMark = Infinity; setShadows(on); }
      if (!on) { renderer.render(scene, camera); return; }
      sinceMark += dt;
      if (sinceMark > 2) { sinceMark = 0; markShadows(); }
      renderer.getDrawingBufferSize(size);
      if (!target || target.width !== size.x || target.height !== size.y) {
        target?.dispose();
        target = new THREE.WebGLRenderTarget(size.x, size.y, { type: THREE.HalfFloatType, samples: 4, depthTexture: new THREE.DepthTexture(size.x, size.y) });
      }
      renderer.setRenderTarget(target);
      renderer.render(scene, camera);
      renderer.setRenderTarget(null);
      const u = material.uniforms;
      u.tColor.value = target.texture; u.tDepth.value = target.depthTexture;
      u.texel.value.set(1 / size.x, 1 / size.y);
      u.near.value = camera.near; u.far.value = camera.far; u.camY.value = camera.position.y;
      u.blur.value = Math.min(0.075, Math.max(0, Math.abs(speed) - 10) * 0.0025);
      u.ao.value = quality === "ultra" ? 0.5 : 0;
      u.inverseViewProjection.value.multiplyMatrices(camera.matrixWorld, camera.projectionMatrixInverse);
      if (scene.fog) u.haze.value.copy(scene.fog.color);
      renderer.render(screen, flat);
    },
  };
}

// Engine hum of nearby traffic and riders, placed left or right of the listener.
export function createPassingSounds(count = 3) {
  let voices = null;
  return {
    update(ctx, listener, heading, sources, muted) {
      if (!ctx || !ctx.createStereoPanner) return;
      if (!voices) voices = Array.from({ length: count }, (_, i) => {
        const osc = ctx.createOscillator(), filter = ctx.createBiquadFilter(), gain = ctx.createGain(), pan = ctx.createStereoPanner();
        osc.type = "sawtooth"; osc.frequency.value = 55 + i * 13;
        filter.type = "lowpass"; filter.frequency.value = 420;
        gain.gain.value = 0;
        osc.connect(filter); filter.connect(gain); gain.connect(pan); pan.connect(ctx.destination);
        osc.start();
        return { gain, pan };
      });
      const near = sources
        .map((p) => ({ dx: p.x - listener.x, dz: p.z - listener.z }))
        .map((p) => ({ ...p, d: Math.hypot(p.dx, p.dz) }))
        .filter((p) => p.d < 45)
        .sort((a, b) => a.d - b.d);
      voices.forEach((voice, i) => {
        const p = near[i];
        const level = p && !muted ? 0.07 * (1 - p.d / 45) ** 2 : 0;
        voice.gain.gain.setTargetAtTime(level, ctx.currentTime, 0.12);
        if (p) voice.pan.pan.setTargetAtTime(panFor(p.dx, p.dz, heading), ctx.currentTime, 0.12);
      });
    },
  };
}

// -1 is fully left, 1 fully right, for a rider facing (sin heading, cos heading).
export function panFor(dx, dz, heading) {
  const d = Math.hypot(dx, dz);
  return d > 0.01 ? (-dx * Math.cos(heading) + dz * Math.sin(heading)) / d : 0;
}

import { MultiplayerClient } from "./multiplayer-client.mjs";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";

const BIKE_MODELS = new Set([
  "race-sport-bike", "street-motorcycle", "grand-touring-bike",
  "cafe-racer", "classic-cafe-racer"
]);
const bikeLoader = new GLTFLoader();
const bikeTemplates = new Map();
const bikeLoading = new Map();

function makeRemoteBike(THREE, scene) {
  const root = new THREE.Group();
  const placeholderBike = new THREE.Group();
  const modelHolder = new THREE.Group();
  const dark = new THREE.MeshStandardMaterial({ color: 0x111827, metalness: 0.55, roughness: 0.38 });
  const accent = new THREE.MeshStandardMaterial({ color: 0x38bdf8, metalness: 0.45, roughness: 0.3 });
  const rubber = new THREE.MeshStandardMaterial({ color: 0x090b10, roughness: 0.92 });
  const wheelGeo = new THREE.TorusGeometry(0.34, 0.085, 8, 18);
  const wheels = [];
  for (const z of [-0.72, 0.72]) {
    const wheel = new THREE.Mesh(wheelGeo, rubber);
    wheel.rotation.y = Math.PI / 2;
    wheel.position.set(0, 0.35, z);
    placeholderBike.add(wheel);
    wheels.push(wheel);
  }
  const frame = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.32, 1.08), accent);
  frame.position.set(0, 0.64, 0);
  placeholderBike.add(frame);
  const tank = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.28, 0.48), dark);
  tank.position.set(0, 0.86, -0.18);
  placeholderBike.add(tank);
  const seat = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.12, 0.42), dark);
  seat.position.set(0, 0.93, 0.35);
  placeholderBike.add(seat);

  const rider = new THREE.Group();
  const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.16, 0.48, 4, 8), dark);
  torso.position.set(0, 1.34, 0.12);
  torso.rotation.x = -0.32;
  const helmet = new THREE.Mesh(new THREE.SphereGeometry(0.17, 12, 10), accent);
  helmet.position.set(0, 1.68, -0.18);
  rider.add(torso, helmet);
  root.add(placeholderBike, rider, modelHolder);
  root.visible = false;
  scene.add(root);

  let modelKey = "";
  function setBike(model) {
    const safeModel = BIKE_MODELS.has(model) ? model : "race-sport-bike";
    if (modelKey === safeModel) return;
    modelKey = safeModel;
    const applyTemplate = (template) => {
      if (modelKey !== safeModel) return;
      const clone = template.clone(true);
      clone.scale.setScalar(1.1);
      clone.rotation.y = Math.PI;
      const remove = [];
      const modelWheels = [];
      clone.traverse((object) => {
        if (/_LOD[1-9]|^Puff|^Side_Stand/.test(object.name)) remove.push(object);
        if (object.isMesh && /^Wheel_(Front|Rear)$/.test(object.name)) modelWheels.push(object);
        if (object.isMesh) { object.castShadow = false; object.receiveShadow = false; }
      });
      remove.forEach((object) => object.removeFromParent());
      wheels.splice(0, wheels.length, ...modelWheels);
      modelHolder.clear();
      modelHolder.add(clone);
      placeholderBike.visible = false;
    };
    modelHolder.clear();
    placeholderBike.visible = true;
    const cached = bikeTemplates.get(safeModel);
    if (cached) { applyTemplate(cached); return; }
    if (bikeLoading.has(safeModel)) {
      bikeLoading.get(safeModel).push((template) => template ? applyTemplate(template) : (modelKey === safeModel && (placeholderBike.visible = true)));
      return;
    }
    const waiters = [(template) => template ? applyTemplate(template) : (modelKey === safeModel && (placeholderBike.visible = true))];
    bikeLoading.set(safeModel, waiters);
    bikeLoader.load(`./glbs/${safeModel}.glb`, (gltf) => {
      bikeTemplates.set(safeModel, gltf.scene);
      bikeLoading.delete(safeModel);
      for (const apply of waiters) apply(gltf.scene);
    }, undefined, (error) => {
      bikeLoading.delete(safeModel);
      console.warn(`Remote bike model failed to load: ${safeModel}`, error);
      for (const apply of waiters) apply(null);
    });
  }

  return { root, target: new THREE.Vector3(), targetYaw: 0, targetLean: 0, targetPitch: 0, targetSpeed: 0, hasSnapshot: false, groundY: null, lastGroundSampleAt: 0, lastGroundX: 0, lastGroundZ: 0, wheels, name: "", setBike };
}

export function createOnlineSystem({ THREE, scene, supabaseUrl, publishableKey, serverUrl, getLocalState, getGroundHeight = () => null, onLocalSnapshot = () => {}, riderAccount, riderAccountError }) {
  const root = document.createElement("section");
  root.id = "onlinePanel";
  root.innerHTML = `
    <div class="online-card">
      <header class="online-header"><div><small>APEX MOTO GARAGE</small><h2>ONLINE RIDERS</h2></div><button type="button" data-close aria-label="Close">×</button></header>
      <div class="online-status" id="onlineStatus">Checking services…</div>
      <div class="online-note">GUEST MODE · No email or password needed.</div>
      <div id="roomView">
        <div class="online-account"><span id="onlineAccountName">Guest Rider</span><span class="online-note">Anonymous player</span></div>
        <div class="online-actions"><button id="onlineCreate" type="button">Create private room</button><button id="onlineQuick" type="button" class="secondary">Quick match</button></div>
        <label>Invite code<input id="onlineCode" maxlength="6" autocapitalize="characters" placeholder="6-character code"></label>
        <button id="onlineJoin" type="button" class="secondary full">Join with code</button>
        <div id="onlineRoom" class="online-room" hidden>
          <div class="online-room-title"><span>YOUR ROOM</span><strong id="onlineRoomCode">------</strong></div>
          <button id="onlineCopy" type="button" class="secondary full">Copy invite code</button>
          <p id="onlineRoomCount">Waiting for riders…</p>
          <ul id="onlinePlayers"></ul>
          <button id="onlineLeave" type="button" class="danger full">Leave room</button>
        </div>
      </div>
      <p class="online-foot">Private rooms and quick match use the same live server. Remote riders are shown in the 3D world.</p>
    </div>`;
  document.body.append(root);
  const $ = (id) => root.querySelector("#" + id);
  const status = $("onlineStatus");
  const roomView = $("roomView"), roomBox = $("onlineRoom");
  let client = null, room = null, lastInputAt = 0, spawnSent = false;
  let reconnectTimer = null, reconnectAttempt = 0, reconnectEnabled = true;
  const remotes = new Map();
  const roomWaiters = [];
  const canConnect = /^wss:\/\//i.test(serverUrl || "");

  function setStatus(message, kind = "") {
    status.textContent = message;
    status.dataset.kind = kind;
  }
  function renderRoom() {
    roomBox.hidden = !room;
    if (!room) return;
    $("onlineRoomCode").textContent = room.worldId ? "GLOBAL WORLD" : room.code || "QUICK MATCH";
    $("onlineRoomCount").textContent = `${room.players?.length || 1} / ${room.maxPlayers || 20} RIDERS`;
    $("onlinePlayers").replaceChildren(...(room.players || []).map((player) => {
      const li = document.createElement("li");
      li.textContent = `${player.name || "Rider"}${player.connected ? "" : " · reconnecting"}`;
      return li;
    }));
  }
  function showAccount(user) {
    roomView.hidden = false;
    const label = user?.name || user?.user_metadata?.display_name || "Guest Rider";
    const suffix = user?.id ? String(user.id).slice(0, 8).toUpperCase() : "CONNECTING";
    $("onlineAccountName").textContent = `${label} · ${suffix}`;
  }
  function clearRemotes() {
    for (const item of remotes.values()) scene.remove(item.root);
    remotes.clear();
    onLocalSnapshot(null);
  }
  function updateSnapshot(message) {
    const seen = new Set();
    let localFound = false;
    for (const player of message.players || []) {
      if (player.id === client?.userId) {
        localFound = true;
        onLocalSnapshot({ ...player, receivedAt: performance.now() });
        continue;
      }
      seen.add(player.id);
      let item = remotes.get(player.id);
      if (!item) { item = makeRemoteBike(THREE, scene); remotes.set(player.id, item); }
      item.name = player.name || "Rider";
      item.setBike(player.bike);
      const remoteX = Number(player.x) || 0;
      const remoteZ = Number(player.z) || 0;
      const now = performance.now();
      const needsGroundSample = item.groundY === null || now - item.lastGroundSampleAt > 250
        || Math.hypot(remoteX - item.lastGroundX, remoteZ - item.lastGroundZ) > 2;
      if (needsGroundSample) {
        item.lastGroundSampleAt = now;
        item.lastGroundX = remoteX;
        item.lastGroundZ = remoteZ;
        try {
          const sampledHeight = getGroundHeight(remoteX, remoteZ);
          item.groundY = Number.isFinite(sampledHeight) ? sampledHeight : null;
        } catch { item.groundY = null; }
      }
      // Each client resolves remote riders against its own active map. Never
      // render them at a guessed global Y: Frostbay's expressways are elevated.
      item.root.visible = player.connected !== false && item.groundY !== null;
      if (item.groundY !== null) item.target.set(remoteX, item.groundY + THREE.MathUtils.clamp(Number(player.yOffset) || 0, -0.5, 8) + 0.12, remoteZ);
      const nextYaw = Number(player.yaw) || 0;
      const nextSpeed = Number(player.speed) || 0;
      const yawDelta = Math.atan2(Math.sin(nextYaw - item.targetYaw), Math.cos(nextYaw - item.targetYaw));
      item.targetLean = item.hasSnapshot ? THREE.MathUtils.clamp(nextSpeed * yawDelta * 20 / 9.81, -0.82, 0.82) : 0;
      item.targetSpeed = nextSpeed;
      item.targetPitch = THREE.MathUtils.clamp(Number(player.pitch) || 0, -1.1, 1.1);
      item.targetYaw = nextYaw;
      item.hasSnapshot = true;
    }
    if (!localFound) onLocalSnapshot(null);
    for (const [id, item] of remotes) {
      if (!seen.has(id)) { scene.remove(item.root); remotes.delete(id); }
    }
  }
  function handleMessage(message) {
    if (message.type === "room_joined") {
      room = message;
      for (const waiter of roomWaiters.splice(0)) { clearTimeout(waiter.timer); waiter.resolve(message); }
      spawnSent = false;
      renderRoom();
      const local = getLocalState();
      client?.setSpawn({ x: local.x, z: local.z, yaw: local.yaw });
      spawnSent = true;
      setStatus(room.worldId === "global" ? `Shared world connected · ${room.players?.length || 1} riders` : "Room joined · waiting for riders", "good");
    } else if (message.type === "snapshot") {
      updateSnapshot(message);
    } else if (message.type === "left_room") {
      room = null; renderRoom(); clearRemotes(); setStatus("You left the room");
    } else if (message.type === "error") {
      setStatus(message.message || "Online service error", "error");
    }
  }
  function getGuestToken() {
    let token = "";
    try { token = localStorage.getItem("apex_guest_token") || ""; } catch {}
    if (!/^[A-Za-z0-9_-]{43}$/.test(token)) {
      const bytes = new Uint8Array(32);
      crypto.getRandomValues(bytes);
      token = btoa(String.fromCharCode(...bytes)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
      try { localStorage.setItem("apex_guest_token", token); } catch {}
    }
    return token;
  }
  function ensureClient() {
    if (!canConnect) throw new Error("Render multiplayer server URL is not configured.");
    if (!client) {
      const guestToken = getGuestToken();
      let guestName = `Rider-${guestToken.slice(0, 5).toUpperCase()}`;
      try {
        guestName = localStorage.getItem("apex_guest_name") || guestName;
        localStorage.setItem("apex_guest_name", guestName);
      } catch {}
      client = new MultiplayerClient({
        url: serverUrl,
        guestToken,
        displayName: guestName,
        onAuthenticated: (message) => {
          reconnectAttempt = 0;
          showAccount({ id: message.userId, name: message.displayName || guestName });
        },
        onMessage: handleMessage,
        onStatus: (value) => {
          if (value === "disconnected") {
            room = null; renderRoom(); clearRemotes(); setStatus("Disconnected · reconnecting…", "warning");
            scheduleReconnect();
            for (const waiter of roomWaiters.splice(0)) { clearTimeout(waiter.timer); waiter.reject(new Error("Multiplayer connection closed")); }
          }
        }
      });
    }
    return client;
  }
  function scheduleReconnect() {
    if (!reconnectEnabled || !canConnect || reconnectTimer !== null) return;
    const delay = Math.min(5000, 1000 * (2 ** Math.min(reconnectAttempt, 3)));
    reconnectAttempt += 1;
    setStatus(`Connection lost · retrying in ${Math.ceil(delay / 1000)}s`, "warning");
    reconnectTimer = setTimeout(async () => {
      reconnectTimer = null;
      if (!reconnectEnabled) return;
      try {
        const connection = ensureClient();
        await connection.connect();
        // Allow the server's automatic seat-restoration message to arrive.
        await new Promise((resolve) => setTimeout(resolve, 250));
        if (!room && reconnectEnabled) await enterGame();
      } catch {
        scheduleReconnect();
      }
    }, delay);
  }
  async function connect() {
    const connection = ensureClient();
    if (!connection.authenticated) {
      setStatus("Connecting to Render…");
      await connection.connect();
    }
    return connection;
  }
  let enteringWorld = null;
  async function enterGame() {
    if (enteringWorld) return enteringWorld;
    enteringWorld = (async () => {
    const connection = await connect();
    if (room && !room.privateRoom && room.worldId === "global") return room;
    setStatus("Joining the shared world…");
    const joined = new Promise((resolve, reject) => {
      const waiter = { resolve, reject, timer: setTimeout(() => {
        const index = roomWaiters.indexOf(waiter);
        if (index >= 0) roomWaiters.splice(index, 1);
        reject(new Error("The server did not confirm your shared-world entry. Tap Play to retry."));
      }, 12000) };
      roomWaiters.push(waiter);
    });
    if (!connection.joinWorld("global")) {
      const waiter = roomWaiters.pop();
      if (waiter) { clearTimeout(waiter.timer); waiter.reject(new Error("Could not send the shared-world join request")); }
    }
    return joined;
    })();
    try { return await enteringWorld; }
    finally { enteringWorld = null; }
  }

  async function runAction(action) {
    try { await action(); }
    catch (error) { setStatus(error?.message || "Could not complete online action", "error"); }
  }

  showAccount(null);
  if (canConnect) {
    setStatus("Guest identity ready · joining shared world…", "good");
    // A background auto-join failure must never cover the game at launch.
    // The rider can open Online Riders manually when they want multiplayer.
    enterGame().catch((joinError) => { setStatus(joinError?.message || "Multiplayer unavailable", "error"); });
  } else {
    setStatus("Multiplayer server URL is not configured", "warning");
  }

  $("onlineCreate").onclick = () => runAction(async () => { const c = await connect(); c.createRoom(); setStatus("Creating private room…"); });
  $("onlineQuick").onclick = () => runAction(async () => { const c = await connect(); c.quickMatch(); setStatus("Finding riders…"); });
  $("onlineJoin").onclick = () => runAction(async () => {
    const code = $("onlineCode").value.trim().toUpperCase();
    if (code.length !== 6) throw new Error("Enter the 6-character room code");
    const c = await connect(); c.joinRoom(code); setStatus("Joining room…");
  });
  $("onlineLeave").onclick = () => client?.leaveRoom();
  $("onlineCopy").onclick = async () => {
    if (!room?.code) return;
    try { await navigator.clipboard.writeText(room.code); setStatus("Invite code copied", "good"); }
    catch { $("onlineCode").value = room.code; $("onlineCode").select(); setStatus("Select and copy the invite code"); }
  };
  const closePanel = () => root.classList.remove("open");
  root.querySelector("[data-close]").onclick = closePanel;
  root.addEventListener("click", (event) => { if (event.target === root) closePanel(); });
  $("onlineCreate").disabled = $("onlineQuick").disabled = $("onlineJoin").disabled = !canConnect;
  if (!canConnect) setStatus("Set the Render WSS URL to enable online rooms.", "warning");

  return {
    open() { root.classList.add("open"); },
    positions: () => [...remotes.values()].map((item) => item.root.position),
    // Tell the server where the bike is after a jump or a hit it cannot simulate.
    reportCollision(position) {
      if (!room || !spawnSent) return false;
      return client?.reportCollision(position) || false;
    },
    resync() {
      if (!room || !spawnSent) return;
      const local = getLocalState();
      client?.setSpawn({ x: local.x, z: local.z, yaw: local.yaw });
      onLocalSnapshot(null);
    },
    enterGame,
    update(now, dt) {
      for (const item of remotes.values()) {
        item.root.position.lerp(item.target, 1 - Math.exp(-8 * dt));
        item.root.rotation.y += Math.atan2(Math.sin(item.targetYaw - item.root.rotation.y), Math.cos(item.targetYaw - item.root.rotation.y)) * (1 - Math.exp(-8 * dt));
        item.root.rotation.z += (item.targetLean - item.root.rotation.z) * (1 - Math.exp(-7 * dt));
        item.root.rotation.x += (item.targetPitch - item.root.rotation.x) * (1 - Math.exp(-9 * dt));
        for (const wheel of item.wheels) wheel.rotateX((item.targetSpeed * dt) / 0.35);
      }
      if (!client?.authenticated || !room || now - lastInputAt < 50) return;
      lastInputAt = now;
      const local = getLocalState();
      client.sendInput({
        throttle: local.throttle, brake: local.brake, boost: local.boost, steer: local.steer,
        bike: local.bike, yOffset: local.yOffset, pitch: local.pitch, acceleration: local.acceleration, brakePower: local.brakePower,
        traction: local.traction, speedLimit: local.speedLimit, idleDrag: local.idleDrag,
        engineBrake: local.engineBrake, aeroDrag: local.aeroDrag, turnRate: local.turnRate
      });
    },
    destroy() {
      reconnectEnabled = false;
      if (reconnectTimer !== null) clearTimeout(reconnectTimer);
      reconnectTimer = null;
      client?.disconnect();
      clearRemotes();
      root.remove();
    }
  };
}

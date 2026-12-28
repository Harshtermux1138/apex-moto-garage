import { MultiplayerClient } from "./multiplayer-client.mjs";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";

function makeRemoteBike(THREE, scene) {
  const root = new THREE.Group();
  const bikeVisual = new THREE.Group();
  const dark = new THREE.MeshStandardMaterial({ color: 0x111827, metalness: 0.55, roughness: 0.38 });
  const accent = new THREE.MeshStandardMaterial({ color: 0x38bdf8, metalness: 0.45, roughness: 0.3 });
  const rubber = new THREE.MeshStandardMaterial({ color: 0x090b10, roughness: 0.92 });
  const wheelGeo = new THREE.TorusGeometry(0.34, 0.085, 8, 18);
  const wheels = [];
  for (const z of [-0.72, 0.72]) {
    const wheel = new THREE.Mesh(wheelGeo, rubber); wheel.rotation.y = Math.PI / 2;
    wheel.position.set(0, 0.35, z); bikeVisual.add(wheel); wheels.push(wheel);
  }
  const frame = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.32, 1.08), accent);
  frame.position.set(0, 0.64, 0); bikeVisual.add(frame);
  const tank = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.28, 0.48), dark);
  tank.position.set(0, 0.86, -0.18); bikeVisual.add(tank);
  const seat = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.12, 0.42), dark);
  seat.position.set(0, 0.93, 0.35); bikeVisual.add(seat);
  root.add(bikeVisual);
  const rider = new THREE.Group();
  const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.16, 0.48, 4, 8), dark);
  torso.position.set(0, 1.34, 0.12); torso.rotation.x = -0.32;
  const helmet = new THREE.Mesh(new THREE.SphereGeometry(0.17, 12, 10), accent);
  helmet.position.set(0, 1.68, -0.18); rider.add(torso, helmet); root.add(rider);
  root.visible = false; scene.add(root);
  return { root, bikeVisual, wheels, target: new THREE.Vector3(), targetYaw: 0, targetLean: 0, targetSpeed: 0, hasSnapshot: false, name: "", bikeName: "" };
}
export function createOnlineSystem({ THREE, scene, supabaseUrl, publishableKey, serverUrl, getLocalState, riderAccount, riderAccountError }) {
  const root = document.createElement("section");
  root.id = "onlinePanel";
  root.innerHTML = `
    <div class="online-card">
      <header class="online-header"><div><small>APEX MOTO GARAGE</small><h2>ONLINE RIDERS</h2></div><button type="button" data-close aria-label="Close">×</button></header>
      <div class="online-status" id="onlineStatus">Checking services…</div>
      <div class="online-note">GUEST MODE · No email, password, or Supabase sign-in required.</div>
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
  const remoteBikeCache = new Map();
  const remoteBikeLoading = new Set();
  const remoteBikeLoader = new GLTFLoader();
  const validBikeModels = new Set(["race-sport-bike", "street-motorcycle", "grand-touring-bike", "cafe-racer", "classic-cafe-racer"]);
  let lastBikeSent = null;

  function installRemoteBike(item, template) {
    item.bikeVisual.clear();
    const clone = template.clone(true);
    item.wheels = [];
    clone.traverse((node) => { if (node.isMesh && /^Wheel_(Front|Rear)$/.test(node.name)) item.wheels.push(node); });
    item.bikeVisual.add(clone);
  }

  function selectRemoteBike(item, bikeName) {
    const selected = validBikeModels.has(bikeName) ? bikeName : "race-sport-bike";
    if (item.bikeName === selected) return;
    item.bikeName = selected;
    const cached = remoteBikeCache.get(selected);
    if (cached) { installRemoteBike(item, cached); return; }
    if (remoteBikeLoading.has(selected)) return;
    remoteBikeLoading.add(selected);
    remoteBikeLoader.load(`./glbs/${selected}.glb`, (gltf) => {
      const template = gltf.scene;
      const remove = [];
      template.traverse((node) => {
        if (/_LOD[1-9]|^Puff|^Side_Stand/.test(node.name)) remove.push(node);
        if (node.isMesh) { node.castShadow = false; node.receiveShadow = false; }
      });
      remove.forEach((node) => node.removeFromParent());
      template.scale.setScalar(1.1); template.rotation.y = Math.PI;
      remoteBikeCache.set(selected, template); remoteBikeLoading.delete(selected);
      for (const remote of remotes.values()) if (remote.bikeName === selected) installRemoteBike(remote, template);
    }, undefined, () => remoteBikeLoading.delete(selected));
  }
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
  }
  function updateSnapshot(message) {
    const seen = new Set();
    for (const player of message.players || []) {
      if (player.id === client?.userId) continue;
      seen.add(player.id);
      let item = remotes.get(player.id);
      if (!item) { item = makeRemoteBike(THREE, scene); remotes.set(player.id, item); }
      item.root.visible = player.connected !== false;
      item.name = player.name || "Rider";
      selectRemoteBike(item, String(player.bike || "race-sport-bike"));
      item.target.set(Number(player.x) || 0, 0.08, Number(player.z) || 0);
      const nextYaw = Number(player.yaw) || 0;
      const nextSpeed = Number(player.speed) || 0;
      const yawDelta = Math.atan2(Math.sin(nextYaw - item.targetYaw), Math.cos(nextYaw - item.targetYaw));
      item.targetLean = item.hasSnapshot ? Math.max(-0.82, Math.min(0.82, nextSpeed * yawDelta * 20 / 9.81)) : 0;
      item.targetSpeed = nextSpeed;
      item.targetYaw = nextYaw;
      item.hasSnapshot = true;
    }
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
      if (local.bike) client?.setBike(local.bike);
      lastBikeSent = local.bike || null;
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
    let token = localStorage.getItem("apex_guest_token") || "";
    if (!/^[A-Za-z0-9_-]{43}$/.test(token)) {
      const bytes = new Uint8Array(32);
      crypto.getRandomValues(bytes);
      token = btoa(String.fromCharCode(...bytes)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
      localStorage.setItem("apex_guest_token", token);
    }
    return token;
  }
  function ensureClient() {
    if (!canConnect) throw new Error("Render multiplayer server URL is not configured.");
    if (!client) {
      const guestToken = getGuestToken();
      const guestName = localStorage.getItem("apex_guest_name") || `Rider-${guestToken.slice(0, 5).toUpperCase()}`;
      localStorage.setItem("apex_guest_name", guestName);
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
    enterGame().catch((joinError) => { setStatus(joinError?.message || "Multiplayer unavailable", "error"); root.classList.add("open"); });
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
    enterGame,
    update(now, dt) {
      for (const item of remotes.values()) {
        item.root.position.lerp(item.target, 1 - Math.exp(-8 * dt));
        item.root.rotation.y += Math.atan2(Math.sin(item.targetYaw - item.root.rotation.y), Math.cos(item.targetYaw - item.root.rotation.y)) * (1 - Math.exp(-8 * dt));
        item.root.rotation.z += (item.targetLean - item.root.rotation.z) * (1 - Math.exp(-7 * dt));
        for (const wheel of item.wheels) wheel.rotateX((item.targetSpeed * dt) / 0.35);
      }
      if (!client?.authenticated || !room) return;
      const local = getLocalState();
      if (local.bike && local.bike !== lastBikeSent) { client.setBike(local.bike); lastBikeSent = local.bike; }
      if (now - lastInputAt < 50) return;
      lastInputAt = now;
      client.sendInput({ throttle: local.throttle, brake: local.brake, boost: local.boost, steer: local.steer });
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

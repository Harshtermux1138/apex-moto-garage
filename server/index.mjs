import { createServer } from "node:http";
import { WebSocketServer, WebSocket } from "ws";
import { RoomManager } from "./room-manager.mjs";

const PORT = Number(process.env.PORT || 8080);
const SUPABASE_URL = process.env.SUPABASE_URL?.replace(/\/$/, "");
const SUPABASE_PUBLISHABLE_KEY = process.env.SUPABASE_PUBLISHABLE_KEY;
const ALLOWED_ORIGINS = new Set((process.env.ALLOWED_ORIGINS || "").split(",").map((v) => v.trim()).filter(Boolean));
const MAX_PAYLOAD = 16 * 1024;
const AUTH_TIMEOUT_MS = 7000;
const MAX_MESSAGES_PER_SECOND = 35;

if (!SUPABASE_URL || !SUPABASE_PUBLISHABLE_KEY) {
  throw new Error("SUPABASE_URL and SUPABASE_PUBLISHABLE_KEY are required");
}

const manager = new RoomManager({ maxPlayers: Number(process.env.ROOM_MAX_PLAYERS || 8) });
const peers = new Map();
const peersBySocket = new WeakMap();
const http = createServer((req, res) => {
  if (req.url?.split("?")[0] === "/healthz") {
    res.writeHead(200, { "content-type": "application/json", "cache-control": "no-store" });
    res.end(JSON.stringify({ ok: true, service: "apex-moto-realtime", rooms: manager.roomCount, players: manager.playerCount }));
    return;
  }
  res.writeHead(404); res.end("Not found");
});
const wss = new WebSocketServer({ noServer: true, maxPayload: MAX_PAYLOAD, perMessageDeflate: false });

function send(ws, type, payload = {}) {
  if (ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify({ type, ...payload }));
}

function broadcastRoom(room) {
  const snapshot = manager.snapshot(room);
  for (const player of room.players.values()) {
    const peer = peers.get(player.id);
    if (peer?.ws?.readyState === WebSocket.OPEN) send(peer.ws, "snapshot", snapshot);
  }
}

async function verifyAccessToken(token) {
  if (typeof token !== "string" || token.length < 20 || token.length > 4096) throw new Error("Invalid access token");
  const response = await fetch(`${SUPABASE_URL}/auth/v1/user`, {
    headers: { apikey: SUPABASE_PUBLISHABLE_KEY, Authorization: `Bearer ${token}` },
    signal: AbortSignal.timeout(5000)
  });
  if (!response.ok) throw new Error("Sign in to Supabase before joining multiplayer");
  const user = await response.json();
  if (!user?.id) throw new Error("Authentication failed");
  return user;
}

function safeName(user, preferred) {
  const value = String(preferred || user.user_metadata?.display_name || user.email?.split("@")[0] || "Rider");
  return value.replace(/[^a-zA-Z0-9 _-]/g, "").trim().slice(0, 18) || "Rider";
}

function joinPeerRoom(peer, summary) {
  peer.roomId = summary.roomId;
  send(peer.ws, "room_joined", summary);
  const room = manager.roomForUser(peer.user.id);
  if (room) broadcastRoom(room);
}

async function handleMessage(peer, raw) {
  let message;
  try { message = JSON.parse(raw.toString()); } catch { send(peer.ws, "error", { message: "Invalid JSON" }); return; }

  if (!peer.user) {
    if (message.type !== "auth") { send(peer.ws, "error", { message: "Authenticate first" }); return; }
    try {
      peer.authenticating = true;
      const user = await verifyAccessToken(message.accessToken);
      if (peer.ws.readyState !== WebSocket.OPEN) return;
      const previousPeer = peers.get(user.id);
      if (previousPeer && previousPeer !== peer) {
        manager.disconnect(user.id);
        previousPeer.ws.close(4001, "Session moved to another connection");
      }
      peer.user = { id: user.id, name: safeName(user, message.displayName) };
      const restored = manager.reconnect(user.id);
      peers.set(user.id, peer);
      clearTimeout(peer.authTimer);
      send(peer.ws, "authenticated", { userId: user.id });
      if (restored) joinPeerRoom(peer, restored);
    } catch (error) {
      send(peer.ws, "error", { message: error.message || "Authentication failed" });
      peer.ws.close(4401, "Authentication failed");
    } finally {
      peer.authenticating = false;
    }
    return;
  }

  if (message.type === "create_room") {
    const summary = manager.createRoom(peer.user, { privateRoom: true });
    joinPeerRoom(peer, summary);
  } else if (message.type === "join_room") {
    try { joinPeerRoom(peer, manager.joinRoom(message.code, peer.user)); }
    catch (error) { send(peer.ws, "error", { message: error.message }); }
  } else if (message.type === "quick_match") {
    joinPeerRoom(peer, manager.quickMatch(peer.user));
  } else if (message.type === "join_world") {
    try { joinPeerRoom(peer, manager.joinWorld(peer.user, { worldId: message.worldId || "global" })); }
    catch (error) { send(peer.ws, "error", { message: error.message || "Could not enter open world" }); }
  } else if (message.type === "spawn") {
    if (!manager.setSpawn(peer.user.id, message.spawn)) send(peer.ws, "error", { message: "Invalid spawn position" });
  } else if (message.type === "input") {
    manager.setInput(peer.user.id, message.input);
  } else if (message.type === "leave_room") {
    manager.leave(peer.user.id);
    peer.roomId = null;
    send(peer.ws, "left_room");
  } else if (message.type === "ping") {
    send(peer.ws, "pong", { at: Date.now() });
  } else {
    send(peer.ws, "error", { message: "Unsupported message type" });
  }
}

http.on("upgrade", (req, socket, head) => {
  const origin = req.headers.origin;
  if (origin && (!ALLOWED_ORIGINS.size || !ALLOWED_ORIGINS.has(origin))) {
    socket.write("HTTP/1.1 403 Forbidden\r\n\r\n");
    socket.destroy();
    return;
  }
  wss.handleUpgrade(req, socket, head, (ws) => wss.emit("connection", ws, req));
});

wss.on("connection", (ws) => {
  const peer = { ws, user: null, roomId: null, messageWindow: Date.now(), messageCount: 0, alive: true };
  peer.authTimer = setTimeout(() => { if (!peer.user) ws.close(4401, "Authentication timeout"); }, AUTH_TIMEOUT_MS);
  peersBySocket.set(ws, peer);
  ws.on("pong", () => { peer.alive = true; });
  ws.on("message", (raw) => {
    const now = Date.now();
    if (now - peer.messageWindow >= 1000) { peer.messageWindow = now; peer.messageCount = 0; }
    if (++peer.messageCount > MAX_MESSAGES_PER_SECOND) { ws.close(4408, "Rate limit exceeded"); return; }
    handleMessage(peer, raw).catch(() => send(ws, "error", { message: "Server error" }));
  });
  ws.on("close", () => {
    clearTimeout(peer.authTimer);
    if (peer.user && peers.get(peer.user.id) === peer) {
      peers.delete(peer.user.id);
      manager.disconnect(peer.user.id);
      const room = manager.roomForUser(peer.user.id);
      if (room) broadcastRoom(room);
    }
  });
  ws.on("error", () => {});
});

const simulationTimer = setInterval(() => {
  manager.step(0.05);
  manager.removeExpired();
  for (const room of manager.rooms.values()) broadcastRoom(room);
}, 50);

const heartbeatTimer = setInterval(() => {
  for (const ws of wss.clients) {
    const peer = peersBySocket.get(ws);
    if (peer && !peer.alive) { ws.terminate(); continue; }
    if (peer) { peer.alive = false; ws.ping(); }
  }
}, 15000);

function shutdown() {
  clearInterval(simulationTimer);
  clearInterval(heartbeatTimer);
  for (const ws of wss.clients) ws.close(1001, "Server shutting down");
  http.close(() => process.exit(0));
  setTimeout(() => process.exit(1), 5000).unref();
}
process.on("SIGTERM", shutdown);
process.on("SIGINT", shutdown);

http.listen(PORT, "0.0.0.0", () => {
  console.log(`Apex Moto realtime server listening on :${PORT}`);
});

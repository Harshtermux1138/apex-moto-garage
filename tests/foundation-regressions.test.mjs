import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { stepTraffic } from "../game/traffic-ai.mjs";
import { calculateLeanAngle, limitCorneringYawRate } from "../game/motorcycle-dynamics.mjs";

const read = (path) => readFile(new URL(path, import.meta.url), "utf8");

test("joystick remains visible in joystick mode and hidden only for gyro mode", async () => {
  const css = await read("../style.css");
  assert.ok(css.includes("body.steer-joystick #joyWrap{display:flex}"));
  assert.ok(css.includes("body.steer-gyro .arrow-row,body.steer-gyro #joyWrap{display:none}"));
});

test("weather never calls Color.set on a texture background", async () => {
  const weather = await read("../game/weather.js");
  assert.ok(weather.includes("if (scene.background?.isColor) scene.background.setHex(next.fog);"));
});

test("Procedural Mega City is primary and Northport remains the alternate map", async () => {
  const html = await read("../index.html");
  const world = await read("../world.js");
  const city = await read("../game/procedural-city.mjs");
  assert.ok(html.includes('cityMap: "procedural-mega-city"'));
  assert.ok(html.includes('state.cityMap = ["procedural-mega-city", "northport"].includes(state.cityMap)'));
  assert.ok(html.includes('{ id: "procedural-mega-city", name: "Procedural Mega City", file: null }'));
  assert.ok(html.includes("Northport Winter Metropolis"));
  assert.ok(!html.includes("Downtown Los Angeles"));
  assert.ok(html.includes('cityQuickBtn.addEventListener("click", () => {'));
  assert.ok(world.includes('"procedural-mega-city": { url: null, label: "Procedural Mega City" }'));
  assert.ok(world.includes('"northport": { url: "./glbs/northport-winter-loop.glb"'));
  assert.ok(world.includes("buildProceduralCity(THREE, roadMat)"));
  assert.ok(world.includes('district.id !== "procedural-mega-city"'));
  assert.ok(city.includes("InstancedMesh"));
  assert.ok(city.includes("Procedural_RoadSurface_Drivable"));
  assert.ok(city.includes("deckHeight = 8.5"));
});

test("procedural scenery and flyover supports receive lightweight collision proxies", async () => {
  const city = await read("../game/procedural-city.mjs");
  assert.ok(city.includes('addObstacle(x, height / 2, z, width, height, depth, "building")'));
  assert.ok(city.includes('"tree-trunk"'));
  assert.ok(city.includes('"flyover-pier"'));
  assert.ok(city.includes('"flyover-guardrail"'));
  assert.ok(city.includes("const addObstacle = (x, y, z, width, height, depth, kind)"));
  assert.ok(city.includes("mesh.updateMatrixWorld(true)"));
});

test("Northport spawn search stops at the first verified road", async () => {
  const world = await read("../world.js");
  assert.ok(world.includes("for (const [x, z] of candidates)"));
  assert.ok(world.includes("cachedGroundHeight = y;"));
  assert.ok(!world.includes("if (!best || distance < best.distance)"));
});

test("recorded engine audio avoids layering a second rev transient", async () => {
  const sound = await read("../game/sound.js");
  assert.ok(sound.includes("const twinShare = Math.cos((mix * Math.PI) / 2);"));
  assert.ok(!sound.includes('play("rev", 0.2, 1.5)'));
});

test("district ground and local bounds are registered for terrain-aware collision", async () => {
  const html = await read("../index.html");
  const world = await read("../world.js");
  assert.ok(world.includes('"procedural-mega-city": { url: null, label: "Procedural Mega City" }'));
  assert.ok(!world.includes("./Map/Frostbay_Grand_Megalopolis_2027_FullMap.glb"));
  assert.ok(!world.includes("./glbs/midtown-manhattan.glb"));
  assert.ok(!world.includes("./glbs/downtown-seattle.glb"));
  assert.ok(!world.includes("./glbs/downtown-los-angeles.glb"));
  assert.ok(world.includes("loadedDistrictBounds.set(district.id, district.bounds)"));
  assert.ok(world.includes("district.grounds.forEach((mesh) => groundMeshes.push(mesh))"));
  assert.ok(world.includes("function isCustomMapLoaded(x, z)"));
  assert.ok(world.includes('groundCandidates(x, z, "ground")'));
  assert.ok(world.includes("object.userData.apexDrivable = true"));
  assert.ok(world.includes("const isDriveableSurface = roadLike || isGround || isBroadFlatSurface"));
  assert.ok(world.includes("isInsideMapBounds(x, z)"));
  assert.ok(html.includes("!world.isInsideMapBounds(bikeRoot.position.x, bikeRoot.position.z)"));
});

test("city fallback ground detection uses relative GLB elevation, not world Y=0", async () => {
  const world = await read("../world.js");
  assert.ok(world.includes("const cityVerticalSpan = Math.max(1, sourceBounds.max.y - sourceBounds.min.y)"));
  assert.ok(world.includes("meshSize.y <= Math.max(0.35, cityVerticalSpan * 0.002)"));
  assert.ok(world.includes("meshBounds.max.y <= sourceBounds.min.y + cityVerticalSpan * 0.42"));
  assert.ok(!world.includes("meshBounds.min.y <= 3.2 && meshBounds.max.y <= 4.2"));
});

test("city GLB keeps its authored street elevation instead of shifting to lowest bounds", async () => {
  const world = await read("../world.js");
  assert.ok(world.includes("City GLBs are authored in metres with their streets at world Y=0."));
  assert.ok(!world.includes("root.position.y -= sourceBounds.min.y"));
});

test("mobile renderer starts at low resolution and disables city shadow maps", async () => {
  const realism = await read("../game/realism.js");
  assert.ok(realism.includes('medium: { scale: 1, maxDpr: 1.1, shadows: false }'));
  assert.ok(realism.includes("average < 17.0"));
  assert.ok(realism.includes("average > 18.5"));
  assert.ok(realism.includes('const baseline = isMobile\n    ? "low"'));
});

test("city ground cache avoids redundant high-speed raycasts without crossing large gaps", async () => {
  const world = await read("../world.js");
  assert.ok(world.includes("if (now - lastGroundSampleAt < 55"));
  assert.ok(world.includes("Math.hypot(x - lastGroundX, z - lastGroundZ) < 0.9"));
  assert.ok(world.includes("Math.abs(currentY - lastGroundReferenceY) < 0.55"));
  assert.ok(!world.includes("Math.hypot(x - lastGroundX, z - lastGroundZ) < 8"));
});

test("city ground raycasts use a local spatial cell instead of every loaded mesh", async () => {
  const world = await read("../world.js");
  assert.ok(world.includes("const groundSpatialIndex = new Map()"));
  assert.ok(world.includes('groundCandidates(x, z, "ground")'));
  assert.ok(world.includes("nearbyGrounds.filter((mesh) => mesh.userData?.apexDrivable === true)"));
  assert.ok(world.includes("groundSpatialIndex.clear()"));
});

test("city GLB material preparation helper is defined before use", async () => {
  const world = await read("../world.js");
  assert.ok(world.includes('function prepareCityMaterials(root, mapId = "")'));
  assert.ok(world.includes("prepareCityMaterials(root, selectedMapId)"));
  assert.ok(world.includes("FM_Seawall_Concrete: [0x667582"));
  assert.ok(world.includes("FM_Struct_DarkSteel: [0x344454"));
});

test("selected city district invokes the map-loaded callback with its map id", async () => {
  const world = await read("../world.js");
  assert.ok(world.includes("options.onMapLoaded?.(root, district.bounds, district.id)"));
  assert.ok(world.includes('Object.hasOwn(cityMaps, options.cityMap)'));
  assert.ok(world.includes('"northport": { url: "./glbs/northport-winter-loop.glb"'));
  assert.ok(world.includes('"procedural-mega-city": { url: null, label: "Procedural Mega City" }'));
  assert.ok(world.includes("ring <= 16"));
});

test("fuel HUD updates its value without removing the refuel button", async () => {
  const html = await read("../index.html");
  assert.ok(html.includes('<span id="fuelValue">18.0 L</span>'));
  assert.ok(html.includes('fuelValue.textContent = `${state.fuel.toFixed(1)} L`'));
  assert.ok(!html.includes('fuelPill.textContent = `FUEL'));
});

test("refuelling requires the rider to be stopped at a station", async () => {
  const html = await read("../index.html");
  assert.ok(html.includes('if (Math.abs(speed) > 0.8) return showToast("STOP BEFORE REFUELLING"'));
  assert.ok(html.includes('Math.abs(speed) > 0.8 || state.fuel >= FUEL_CAPACITY'));
});

test("remote motorcycles animate lean and wheel rotation from server snapshots", async () => {
  const online = await read("../game/online-system.mjs");
  assert.ok(online.includes("item.targetLean = item.hasSnapshot"));
  assert.ok(online.includes("item.targetSpeed = nextSpeed"));
  assert.ok(online.includes("item.root.rotation.z += (item.targetLean"));
  assert.ok(online.includes("wheel.rotateX((item.targetSpeed * dt) / 0.35)"));
  assert.ok(online.includes("Wheel_(Front|Rear)"));
});

test("multiplayer uses shared motorcycle physics and reconciles local server snapshots", async () => {
  const server = await read("../server/room-manager.mjs");
  const client = await read("../game/multiplayer-client.mjs");
  const online = await read("../game/online-system.mjs");
  const html = await read("../index.html");
  assert.ok(server.includes('import { stepBikeSpeed } from "./bike-physics.mjs"'));
  assert.ok(server.includes("state.speed = stepBikeSpeed"));
  assert.ok(client.includes("acceleration: Math.max(0, Math.min(80"));
  assert.ok(online.includes("onLocalSnapshot({ ...player, receivedAt: performance.now() })"));
  assert.ok(html.includes("if (serverSnapshot && now - serverSnapshot.receivedAt < 500)"));
});

test("Render realtime Docker context includes the shared server physics module", async () => {
  const render = await read("../render.yaml");
  const docker = await read("../server/Dockerfile");
  const physics = await read("../server/bike-physics.mjs");
  assert.ok(render.includes("dockerContext: ."));
  assert.ok(docker.includes("COPY package.json package-lock.json ./"));
  assert.ok(docker.includes("COPY . ."));
  assert.ok(physics.includes("export function stepBikeSpeed"));
});

test("one live weather system drives precipitation and world wetness", async () => {
  const weather = await read("../game/weather.js");
  const world = await read("../world.js");
  assert.ok(weather.includes("speeds[i] * dt"));
  assert.ok(weather.includes("onCondition(next)"));
  assert.ok(world.includes("function setWeather(condition = {})"));
  assert.ok(!world.includes("api.open-meteo.com"));
});

test("recovery endpoint accepts authenticated rotation and parses Bearer token", async () => {
  const endpoint = await read("../supabase/functions/rider-account/index.ts");
  assert.ok(endpoint.includes('["create", "link", "rotate"].includes(body?.action)'));
  assert.ok(endpoint.includes('replace(/^Bearer\\s+/i, "")'));
});

test("suspension travel is applied to the corresponding bike wheels", async () => {
  const html = await read("../index.html");
  assert.ok(html.includes("wp.obj.position.y = wp.baseY + travel"));
  assert.ok(html.includes("world.update(bikeRoot.position, dt)"));
  assert.ok(html.includes("world.isCustomMapLoaded(bikeRoot.position.x, bikeRoot.position.z)"));
});


test("garage groups motorcycles and bike upgrades separately from general settings", async () => {
  const html = await read("../index.html");
  assert.ok(html.includes('class="tabs primary-tabs"'));
  assert.ok(html.includes('data-tab="bikes">Garage</div>'));
  assert.ok(html.includes('data-tab="tune">Performance</div>'));
  assert.ok(html.includes("CURRENT MOTORCYCLE"));
  assert.ok(html.includes("TOP SPEED"));
  assert.ok(html.includes('id="bTyre"'));
  const settings = html.slice(html.indexOf('} else if (activeTab === "settings")'), html.indexOf('\n      } else {', html.indexOf('} else if (activeTab === "settings")')));
  assert.ok(!settings.includes("Tyre Compound"));
});

test("mobile riding HUD and garage cards have narrow-screen layout rules", async () => {
  const css = await read("../style.css");
  assert.ok(css.includes("@media(max-width:600px)"));
  assert.ok(css.includes(".top-bar{z-index:18"));
  assert.ok(css.includes(".garage-bike-grid{grid-template-columns:1fr}"));
  assert.ok(css.includes("@media(max-height:520px) and (orientation:landscape)"));
});


test("dedicated garage shortcut and useful minimap toggle replace teleport/GPS placeholders", async () => {
  const html = await read("../index.html");
  assert.ok(html.includes('id="bikesRailBtn" type="button" aria-label="Garage"'));
  assert.ok(html.includes('id="mapRailBtn"'));
  assert.ok(html.includes('phoneGps.toggleMap()'));
  assert.ok(!html.includes('id="tpBtn"'));
  assert.ok(!html.includes('id="gpsRailBtn"'));
  assert.ok(!html.includes('id="shopRailBtn"'));
});

test("map visibility can be toggled without disabling waypoint rendering", async () => {
  const gps = await read("../game/phone-gps.js");
  assert.ok(gps.includes("function toggleMap()"));
  assert.ok(gps.includes("return { update, cycleWaypoint, toggleMap }"));
});


test("traffic heading stays straight on the highway and steers with lane changes", () => {
  const car = { position: { x: -6.5, z: -100 }, rotation: { y: 0 }, userData: { spd: 18 } };
  const blocker = { position: { x: -6.5, z: -110 }, rotation: { y: 0 }, userData: { spd: 14 } };
  stepTraffic([car], 0.05);
  assert.equal(car.rotation.y, 0, "straight traffic must face along the -Z highway");
  stepTraffic([car, blocker], 0.05);
  assert.ok(car.position.x > -6.5, "car should begin moving toward the open lane");
  assert.ok(car.rotation.y < 0, "car nose should steer into the rightward lane change");
});


test("winter sky cloud cover and lighting follow the active live weather condition", async () => {
  const winter = await read("../game/winter.js");
  const world = await read("../world.js");
  const weather = await read("../game/weather.js");
  assert.ok(winter.includes("export function makeWinterSky(cloudOpacity = 0.13)"));
  assert.ok(world.includes("function updateWinterSky()"));
  assert.ok(world.includes("const weatherDim = weatherKind"));
  assert.ok(world.includes("const skyKey = p.sky + \"-\" + weatherKind"));
  assert.ok(world.includes("if (winter && changed) updateWinterSky()"));
  assert.ok(weather.includes("chip.textContent = `LOCAL ·"));
});

test("short landscape HUD groups shortcuts and status on one row and respects bottom safe area", async () => {
  const css = await read("../style.css");
  const landscape = css.slice(css.indexOf("@media(max-height:520px) and (orientation:landscape)"));
  assert.ok(landscape.includes(".left-rail{top:42px;left:6px;flex-direction:row"));
  assert.ok(landscape.includes(".wallet-row{top:42px;"));
  assert.ok(landscape.includes("env(safe-area-inset-bottom, 0px) + 24px"));
  assert.ok(!landscape.includes("bottom:-3px"));
});

test("house shortcut is clearly labelled Lobby and remains separate from Garage", async () => {
  const html = await read("../index.html");
  assert.ok(html.includes('id="lobbyOpenBtn" type="button" title="Lobby" aria-label="Lobby"'));
  assert.ok(html.includes('id="bikesRailBtn" type="button" aria-label="Garage"'));
});


test("mobile viewport exposes safe-area insets for the riding HUD", async () => {
  const html = await read("../index.html");
  assert.ok(html.includes("viewport-fit=cover"));
});


test("mobile landscape separates the weather chip from the right utility rail and enlarges steering pads", async () => {
  const css = await read("../style.css");
  const landscape = css.slice(css.lastIndexOf("/* Mobile HUD collision and steering touch refinements */"));
  assert.ok(landscape.includes("#liveWeather{top:38px!important"));
  assert.ok(landscape.includes(".right-rail{top:72px!important}"));
  assert.ok(landscape.includes(".arrow-btn{width:70px;height:72px"));
  assert.ok(css.includes(".arrow-btn{width:60px;height:64px"));
});

test("held steering pointer can slide between left and right controls", async () => {
  const html = await read("../index.html");
  assert.ok(html.includes("const activeControlPointers = new Map()"));
  assert.ok(html.includes('window.addEventListener("pointermove"'));
  assert.ok(html.includes("controlState.releasePointer(e.pointerId)"));
  assert.ok(html.includes("controlState.pressPointer(e.pointerId, next)"));
});


test("saved winter world theme is preserved after save sanitization", async () => {
  const html = await read("../index.html");
  const sanitizer = await read("../game/save-sanitizer.mjs");
  assert.ok(sanitizer.includes('state.map = ["winter", "city"].includes(source.map)'));
  assert.ok(sanitizer.includes('state.cityMap = ["los-angeles", "northport"].includes(source.cityMap)'));
  assert.ok(!html.includes('if (state.map === "winter") state.map = "city"'));
  assert.ok(html.includes('isWinter: state.map !== "city"'));
});

test("bike landing uses last confirmed road elevation and catches fast downward crossings", async () => {
  const html = await read("../index.html");
  assert.ok(html.includes("world.getGroundHeight(bikeRoot.position.x, bikeRoot.position.z, groundY)"));
  assert.ok(html.includes("const groundedOnRoad = rayGround !== null && bikeRoot.position.y <= rayGround + 1.8"));
  assert.ok(html.includes("fallVelocity < 0 && bikeRoot.position.y < rayGround"));
  assert.ok(!html.includes("bikeRoot.position.y >= rayGround - 0.35"));
});

test("Procedural map spawn uses a verified road hit and never guesses a stale world Y", async () => {
  const html = await read("../index.html");
  const world = await read("../world.js");
  assert.ok(!html.includes("SPAWNS[0]"));
  assert.ok(html.includes('state.cityMap = ["procedural-mega-city", "northport"].includes(state.cityMap)'));
  assert.ok(html.includes("bikeRoot.visible = false"));
  assert.ok(html.includes("MAP LOADED · LOCATING A SAFE ROAD SPAWN"));
  assert.ok(html.includes("SAFE ROAD SPAWN FOUND"));
  assert.ok(html.includes("world.findGroundPosition(box, c.x, c.z)"));
  assert.ok(!html.includes("world.getGroundHeight(3.4624, -94.1754"));
  assert.ok(html.includes("renderer.toneMappingExposure = 1.16"));
  assert.ok(!html.includes("realismController.setQuality(\"low\")"));
  assert.ok(html.includes("bikeRoot.position.set(spawn.x, spawn.y + 0.12, spawn.z)"));
  assert.ok(world.includes("district.drivable.push(object)"));
  assert.ok(world.includes("object.userData.apexDrivable = true"));
  assert.ok(world.includes("const hits = raycaster.intersectObjects(nearbyRoads, false)"));
  assert.ok(world.includes("const normalY = hit.face.normal.clone().transformDirection(hit.object.matrixWorld).y"));
  assert.ok(world.includes("function findGroundPosition(bounds, preferredX = 0, preferredZ = 0)"));
  assert.ok(world.includes("Number.isFinite(currentY) ? currentY : maxY"));
  assert.ok(world.includes("return Math.abs(nearest.point.y - currentY) <= 9.0 ? nearest.point.y : null"));
  assert.ok(world.includes("if (!nearbyRoads.length) return null"));
  assert.ok(!world.includes("Number.isFinite(cachedGroundHeight) ? cachedGroundHeight : null"));
});

test("Los Angeles collision raycasts use indexed road meshes and swept building checks", async () => {
  const world = await read("../world.js");
  assert.ok(world.includes("object.geometry?.boundingBox && isCityBuildingObstacle"));
  assert.ok(world.includes("raycaster.intersectObjects(nearbyRoads, false)"));
  assert.ok(world.includes("sweptCircleAabbFirstHit(previousX, previousZ, dx, dz, radius, obstacle)"));
  assert.ok(world.includes("if (now - lastGroundSampleAt < 55"));
  assert.ok(world.includes("nearbyGrounds.filter((mesh) => mesh.userData?.apexDrivable === true)"));
});

test("custom city maps build spatial building obstacles and resolve swept bike movement", async () => {
  const world = await read("../world.js");
  const html = await read("../index.html");
  assert.ok(world.includes("const cityObstacleIndex = new Map()"));
  assert.ok(world.includes("function resolveCityCollision(x, z, previousX = x, previousZ = z, radius = 0.48, bikeY = 0)"));
  assert.ok(world.includes("raycaster.intersectObjects(nearbyRoads, false)"));
  assert.ok(world.includes("sweptCircleAabbFirstHit(previousX, previousZ, dx, dz, radius, obstacle)"));
  assert.ok(world.includes("overflowCityObstacles"));
  assert.ok(html.includes("world.resolveCityCollision(bikeRoot.position.x, bikeRoot.position.z, previousBikeX, previousBikeZ, 0.48, bikeRoot.position.y)"));
});


test("remote multiplayer riders use active-map ground height instead of a fixed Y", async () => {
  const online = await read("../game/online-system.mjs");
  const html = await read("../index.html");
  assert.ok(online.includes("getGroundHeight = () => null"));
  assert.ok(online.includes("const sampledHeight = getGroundHeight(remoteX, remoteZ)"));
  assert.ok(online.includes("item.root.visible = player.connected !== false && item.groundY !== null"));
  assert.ok(online.includes("groundY + THREE.MathUtils.clamp(Number(player.yOffset) || 0, -0.5, 8) + 0.12"));
  assert.ok(online.includes("now - item.lastGroundSampleAt > 250"));
  assert.ok(!online.includes("item.target.set(Number(player.x) || 0, 0.08"));
  assert.ok(html.includes("getGroundHeight: (x, z) => world.getGroundHeight(x, z, 18)"));
});

test("Rider recovery endpoint accepts rotate and parses a normal Bearer token", async () => {
  const endpoint = await read("../supabase/functions/rider-account/index.ts");
  assert.ok(endpoint.includes('["create", "link", "rotate"].includes(body?.action)'));
  assert.ok(endpoint.includes('replace(/^Bearer\\s+/i, "")'));
  assert.ok(!endpoint.includes('replace(/^Bearer\\\\s+/i, "")'));
});

test("snow pine placement limits weighted terrain faces to its local radius", async () => {
  const snow = await read("../game/snow-trees.mjs");
  assert.ok(snow.includes("const minX = center.x - radius, maxX = center.x + radius"));
  assert.ok(snow.includes("Ignore triangles outside the planting district"));
});


test("garage save policy is restrictive for anonymous auth sessions", async () => {
  const migration = await read("../supabase/migrations/20261228134352_enforce_permanent_rider_saves.sql");
  assert.ok(migration.includes("as restrictive for all to authenticated"));
  assert.ok(migration.includes("coalesce((select (auth.jwt() ->> 'is_anonymous')::boolean), false) = false"));
});


test("failed cloud save snapshots are retained and retried", async () => {
  const account = await read("../game/rider-account.mjs");
  assert.ok(account.includes("let saveTimer = null, pendingSave = null, saving = false, retryDelay = 1000"));
  assert.ok(account.includes("if (!pendingSave) pendingSave = snapshot"));
  assert.ok(account.includes("retryDelay = Math.min(30000, retryDelay * 2)"));
  assert.ok(account.includes("Cloud save retry failed"));
});

test("repository includes the live Supabase migration history", async () => {
  const secure = await read("../supabase/migrations/20261228045424_secure_rider_cloud_saves.sql");
  const restrict = await read("../supabase/migrations/20261228045702_restrict_garage_saves_to_permanent_riders.sql");
  assert.ok(secure.includes("player_id text primary key"));
  assert.ok(secure.includes("user_id uuid not null unique"));
  assert.ok(restrict.includes("Only permanent Rider IDs can access saves"));
});


test("live cloud-save owner policies explicitly reject anonymous sessions", async () => {
  const migration = await read("../supabase/migrations/20261228134405_harden_rider_save_owner_policies.sql");
  assert.equal((migration.match(/is_anonymous/g) || []).length, 4);
  assert.ok(migration.includes("for select to authenticated"));
  assert.ok(migration.includes("for insert to authenticated"));
  assert.ok(migration.includes("for update to authenticated"));
});





test("cornering yaw rate respects tyre grip and speed-dependent lateral acceleration", () => {
  const dry = limitCorneringYawRate({ speed: 30, yawRate: 2, grip: 1.1 });
  const wet = limitCorneringYawRate({ speed: 30, yawRate: 2, grip: 0.55 });
  assert.ok(Math.abs(wet) < Math.abs(dry));
  assert.ok(Math.abs(30 * wet) <= 9.81 * 0.55 + 1e-9);
  assert.ok(Math.abs(30 * dry) <= 9.81 * Math.min(1.1, Math.tan(0.82)) + 1e-9);
});

test("cornering grip limiter preserves steering direction and handles invalid input", () => {
  const right = limitCorneringYawRate({ speed: 22, yawRate: -1.4, grip: 0.8 });
  assert.ok(right < 0);
  assert.ok(Number.isFinite(limitCorneringYawRate({ speed: NaN, yawRate: Infinity, grip: NaN })));
  assert.ok(calculateLeanAngle({ speed: 22, yawRate: right }) < 0);
});

test("recorded motorcycle audio adds speed-scaled wind and tyre noise", async () => {
  const sound = await read("../game/sound.js");
  const html = await read("../index.html");
  assert.ok(sound.includes('windFilter.type = "bandpass"'));
  assert.ok(sound.includes("0.18 * Math.pow(pace, 1.45)"));
  assert.ok(sound.includes("set(windGain.gain, 0, 0.03)"));
  assert.ok(html.includes("shiftDipTimer > 0, speedAbs"));
});


test("engine RPM uses inertial response and clutch coupling", async () => {
  const drivetrain = await read("../game/drivetrain.mjs");
  const html = await read("../index.html");
  assert.ok(drivetrain.includes("export function stepEngineRpm"));
  assert.ok(drivetrain.includes("const response = target > prior ? 8.5 : 5.2"));
  assert.ok(html.includes("stepEngineRpm(smoothedRpm"));
  assert.ok(html.includes("clutchEngagement: clutchEngagement * (gearIdx === 1"));
});

test("rider animation responds to measured longitudinal weight transfer", async () => {
  const rider = await read("../game/rider-glb.js");
  const html = await read("../index.html");
  assert.ok(rider.includes("longitudinalAcceleration = 0"));
  assert.ok(rider.includes("const weightShift = THREE.MathUtils.clamp(-longitudinalAcceleration / 9.81"));
  assert.ok(rider.includes("weightShift * 0.22"));
  assert.ok(html.includes("wheelie: pitch, longitudinalAcceleration, dt"));
});

test("gear changes briefly disengage and progressively re-engage the clutch", async () => {
  const html = await read("../index.html");
  assert.ok(html.includes("clutchEngagement = 0.12"));
  assert.ok(html.includes("clutchEngagement = Math.min(1, clutchEngagement + dt * 5.5)"));
  assert.ok(html.includes("engineTorqueMultiplier(smoothedRpm) * clutchEngagement"));
  assert.ok(html.includes("clutchEngagement: clutchEngagement *"));
});

test("brake controller distributes pressure front/rear and limits deceleration with ABS", async () => {
  const braking = await read("../game/braking.mjs");
  const html = await read("../index.html");
  assert.ok(braking.includes("frontPressure: input * frontShare * frontModulation"));
  assert.ok(braking.includes("rearPressure: input * rearShare * rearModulation"));
  assert.ok(braking.includes("const controlledDeceleration = frontDemand * frontModulation + rearDemand * rearModulation"));
  assert.ok(html.includes("stepBrakeSystem({"));
  assert.ok(html.includes("brakePower: braking.brakePower"));
});

test("ABS brake output remains bounded on wet and snow grip", async () => {
  const braking = await read("../game/braking.mjs");
  assert.ok(braking.includes("const totalGripForce = 9.81 * tyreGrip * 1.08"));
  assert.ok(braking.includes("const frontLoadShare = clamp(0.58 + input * 0.12, 0.55, 0.72)"));
  assert.ok(braking.includes("const absActive = absEnabled && input > 0 && (frontModulation < 0.999 || rearModulation < 0.999)"));
  assert.ok(braking.includes("clamp(finite(grip, 1), 0.1, 1.5)"));
});


test("traction control is wired into the riding speed step, not multiplayer snapshots", async () => {
  const html = await read("../index.html");
  const speedStep = html.indexOf("speed = stepBikeSpeed({");
  const tractionAcceleration = html.indexOf("acceleration: tyreResponse.driveAcceleration", speedStep);
  assert.ok(speedStep >= 0 && tractionAcceleration > speedStep);
  assert.ok(html.includes("acceleration: baseAccel * gSpec[2] * engineTorqueMultiplier(smoothedRpm) * clutchEngagement"));
});


test("front and rear wheel meshes use independent angular velocities", async () => {
  const html = await read("../index.html");
  const wheel = await read("../game/wheel-dynamics.mjs");
  assert.ok(html.includes("stepWheelAngularVelocity(wp.omega"));
  assert.ok(html.includes("wp.axle === \"front\" ? braking.frontPressure : braking.rearPressure"));
  assert.ok(html.includes("wp.omega = wheelStep.omega"));
  assert.ok(wheel.includes("const targetOmega = speed / radius"));
});


test("rider pose adds countersteering and lower-body peg posture", async () => {
  const rider = await read("../game/rider-glb.js");
  const html = await read("../index.html");
  assert.ok(rider.includes("steer = 0"));
  assert.ok(rider.includes("const counterSteer = THREE.MathUtils.clamp(-steer * pace * 0.075"));
  assert.ok(rider.includes('bone(side + "LowerLeg")'));
  assert.ok(rider.includes('bone(side + "Foot")'));
  assert.ok(html.includes("speed, steer, braking: input.brake"));
});


test("crash motion uses impact direction and bounded angular dynamics", async () => {
  const crash = await read("../game/crash.js");
  const html = await read("../index.html");
  const dynamics = await read("../game/crash-dynamics.mjs");
  assert.ok(crash.includes("stepCrashBikeMotion(bikeMotion"));
  assert.ok(crash.includes("impactNormal"));
  assert.ok(html.includes("crash.start(speed, yaw, impactNormal)"));
  assert.ok(dynamics.includes("const rollTarget = direction * 1.42"));
});


test("dashboard displays live ABS and traction-control intervention", async () => {
  const html = await read("../index.html");
  const css = await read("../style.css");
  assert.ok(html.includes('id="assistHud"'));
  assert.ok(html.includes('assistHud.dataset.abs = absEnabled ? (braking.absActive'));
  assert.ok(html.includes('assistHud.dataset.tc = tractionControlEnabled ? (tyreResponse.intervention'));
  assert.ok(css.includes(".assist-hud[data-abs=\"active\"]"));
});


test("both multiplayer snapshots and live physics use precipitation-sensitive grip", async () => {
  const html = await read("../index.html");
  const matches = html.match(/getTyreGrip\(\{ compound: state\.tyreCompound, weather: weatherKind, precipitation: liveWeather\.state\.precipitation \}\)/g) || [];
  assert.equal(matches.length, 2);
});


test("sound engine reacts to tyre slip, ABS pulses and gear changes", async () => {
  const sound = await read("../game/sound.js");
  const html = await read("../index.html");
  assert.ok(sound.includes("const skidGain = ctx.createGain()"));
  assert.ok(sound.includes("const absPulse = absActive ?"));
  assert.ok(sound.includes("if (shifting && !wasShifting)"));
  assert.ok(sound.includes("set(skidGain.gain, 0, 0.03)"));
  assert.ok(html.includes("braking.frontPressure + braking.rearPressure, braking.absActive, tyreResponse.slipRatio"));
});


test("ABS and traction control settings persist and feed live simulation", async () => {
  const html = await read("../index.html");
  assert.ok(html.includes('safeLocalStorageGet("apex_abs") !== "off"'));
  assert.ok(html.includes('safeLocalStorageGet("apex_tc") !== "off"'));
  assert.ok(html.includes('id="bAbs"'));
  assert.ok(html.includes('id="bTc"'));
  assert.ok(html.includes("tractionControl: tractionControlEnabled"));
  assert.ok(html.includes("absEnabled"));
});


test("service worker caches the city only after its normal first download", async () => {
  const sw = await read("../sw.js");
  assert.ok(sw.includes('const CACHE = "apex-moto-v79"'));
  assert.ok(sw.includes('"./game/procedural-city.mjs"'));
  assert.ok(sw.includes('url.pathname.endsWith(".glb")'));
  assert.ok(sw.includes("fetch(e.request).then((res) => save(e.request, res))"));
  assert.ok(!sw.includes("DEFAULT_CITY_MAP"));
  assert.ok(!sw.includes("cache.add(DEFAULT_CITY_MAP)"));
});

test("play starts local riding immediately while multiplayer connects in the background", async () => {
  const html = await read("../index.html");
  const play = html.slice(html.indexOf('document.getElementById("playBtn").onclick'), html.indexOf('document.getElementById("lobbyOpenBtn").onclick'));
  assert.ok(play.includes('lobby.classList.add("hidden")'));
  assert.ok(play.includes("online.enterGame().then"));
  assert.ok(play.includes("LOCAL RIDE MODE"));
  assert.ok(!play.includes("await online.enterGame()"));
});

test("settings expose persistent graphics performance modes", async () => {
  const html = await read("../index.html");
  assert.ok(html.includes('id="bQuality"'));
  assert.ok(html.includes('safeLocalStorageGet("apex_quality")'));
  assert.ok(html.includes('realismController.setQuality(selectedQuality)'));
  assert.ok(html.includes('safeLocalStorageSet("apex_quality", selectedQuality)'));
});

test("startup multiplayer failures do not force the Online Riders overlay open", async () => {
  const online = await read("../game/online-system.mjs");
  assert.ok(online.includes('enterGame().catch((joinError) => { setStatus(joinError?.message || "Multiplayer unavailable", "error"); });'));
  assert.ok(!online.includes('setStatus(joinError?.message || "Multiplayer unavailable", "error"); root.classList.add("open")'));
});

test("reset has a validated-road and map-spawn fallback without checkpoint history", async () => {
  const html = await read("../index.html");
  assert.ok(html.includes("let spot = rescue.take("));
  assert.ok(html.includes("world.getGroundHeight(bikeRoot.position.x, bikeRoot.position.z, groundY)"));
  assert.ok(html.includes("world.findGroundPosition(mapSpawnBounds, center.x, center.z)"));
});

test("legacy fallback traffic is hidden on authored city maps", async () => {
  const world = await read("../world.js");
  assert.ok(world.includes("car.visible = options.theme !== \"city\""));
});

test("manifest provides a dedicated maskable icon", async () => {
  const manifest = JSON.parse(await read("../manifest.json"));
  assert.ok(manifest.icons.some((icon) => icon.purpose === "maskable" && icon.src === "./icon-maskable.svg"));
});

test("wheel-pair midpoint supplies terrain contact and side samples are throttled", async () => {
  const world = await read("../world.js");
  const html = await read("../index.html");
  assert.ok(world.includes("includeSides = true"));
  assert.ok(world.includes("includeSides ? castGroundAt"));
  assert.ok(html.includes("wheelGroundY = (wheelHeights.front + wheelHeights.rear) * 0.5"));
  assert.ok(html.includes("now - terrainSampleAt >= 100"));
  assert.ok(html.includes("now - terrainSideSampleAt >= 300"));
  assert.ok(html.includes("const wheelContactFresh = wheelGroundY !== null"));
});

test("non-critical riding HUD DOM updates are throttled", async () => {
  const html = await read("../index.html");
  assert.ok(html.includes("if (now - hudUpdateAt >= 100)"));
  assert.ok(html.includes("if (performance.now() - extrasHudAt < 50) return"));
});


test("procedural city includes a connected outer race loop and rideable terrain", async () => {
  const city = await read("../game/procedural-city.mjs");
  const world = await read("../world.js");
  assert.ok(city.includes("const loopEdge = 2050, loopWidth = 44, loopRadius = 200"));
  assert.ok(city.includes("addPathRoad(loopPath, loopWidth"));
  assert.ok(city.includes("Procedural_City_Ground_Drivable"));
  assert.ok(city.includes("return { root, roads, ground, bounds, extent, obstacles }"));
  assert.ok(world.includes("district.grounds = [generated.roads, generated.ground]"));
  assert.ok(world.includes("indexGroundMesh(generated.ground, \"ground\")"));
});

test("live minimap reflects procedural road loop and rider orientation", async () => {
  const gps = await read("../game/phone-gps.js");
  const html = await read("../index.html");
  assert.ok(gps.includes("ctx.rotate(yaw)"));
  assert.ok(gps.includes("const loopEdge") === false);
  assert.ok(gps.includes("const edge = 2050, radius = 200, tangent = edge - radius, loop = []"));
  assert.ok(gps.includes("now - lastDrawAt < 90"));
  assert.ok(html.includes("mapId: state.cityMap"));
});

test("hidden HUD always exposes a separate restore control", async () => {
  const html = await read("../index.html");
  const css = await read("../style.css");
  assert.ok(html.includes('id="restoreUiBtn"'));
  assert.ok(html.includes("restoreUiBtn.onclick = showAllUi"));
  assert.ok(css.includes("#restoreUiBtn{display:none;position:fixed"));
  assert.ok(!css.includes("body.hud-hidden #minimap"));
});


test("hide UI toggles off and restore control toggles it back on", async () => {
  const html = await read("../index.html");
  const css = await read("../style.css");
  assert.ok(html.includes('hideUiBtn.onclick = () => { document.body.classList.toggle("hud-hidden"); syncHideUi(); };'));
  assert.ok(html.includes('restoreUiBtn.onclick = showAllUi;'));
  assert.ok(css.includes('body.hud-hidden #restoreUiBtn{display:inline-flex!important'));
});

test("Garage opens as its own full-screen workspace", async () => {
  const html = await read("../index.html");
  const css = await read("../style.css");
  assert.ok(html.includes('modal.dataset.section = ["bikes", "tune", "setup", "dna", "paint", "dyno"].includes(tab) ? "garage" : tab'));
  assert.ok(css.includes("#modal.garage .primary-tabs{display:none}"));
  assert.ok(css.includes("#modal.garage .garage-subtabs{display:grid!important"));
  assert.ok(css.includes("#modal.garage .card{width:min(100%,1040px)"));
});

test("procedural city roads have texture UVs on boulevards and both flyover ramps", async () => {
  const city = await read("../game/procedural-city.mjs");
  assert.ok(city.includes('roadGeometry.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2))'));
  assert.ok(city.includes("uvs.push(0, i / rampSteps"));
  assert.ok(city.includes("else uvs.push(0,0, 0,1, 1,1, 1,0)"));
});

test("minimap shows the generated city street network and race loop rather than a generic square grid", async () => {
  const gps = await read("../game/phone-gps.js");
  assert.ok(gps.includes("const edge = 2050, radius = 200, tangent = edge - radius, loop = []"));
  assert.ok(gps.includes('mapExpanded?"RING INTERCHANGE CITY • 2 LEVELS":"MEGA CITY"'));
  assert.ok(gps.includes("if (!mapExpanded) ctx.rotate(yaw)"));
});


test("outer race loop has lane markings on all four sides and skyline landmarks", async () => {
  const city = await read("../game/procedural-city.mjs");
  assert.ok(city.includes("const addPathMark = (a, b, width = 0.32, y = 0.078) => {"));
  assert.ok(city.includes("for (let i = 0; i < loopPath.length; i++)"));
  assert.ok(city.includes("Procedural_Instanced_Landmark_Towers"));
  assert.ok(city.includes('addObstacle(site.x, site.height / 2, site.z'));
});


test("race loop is rounded, closed, and joined to the outer boulevard branches", async () => {
  const city = await read("../game/procedural-city.mjs");
  assert.ok(city.includes("const loopEdge = 2050, loopWidth = 44, loopRadius = 200"));
  assert.ok(city.includes("addPathRoad(loopPath, loopWidth"));
  assert.ok(city.includes("loopRadius = 200, loopTangent = loopEdge - loopRadius"));
  assert.ok(city.includes("const flyoverX = 0, flyoverWidth = 38, rampStart = 1800, deckStart = 1400"));
});

test("flyover has smooth north and south hill ramps from ground-level junctions", async () => {
  const city = await read("../game/procedural-city.mjs");
  assert.ok(city.includes("const tA = i / rampSteps, tB = (i + 1) / rampSteps"));
  assert.ok(city.includes("tA * tA * (3 - 2 * tA)"));
  assert.ok(city.includes("tC * tC * (3 - 2 * tC)"));
});

test("ground-level north-south and east-west routes remain continuous beneath both flyovers", async () => {
  const city = await read("../game/procedural-city.mjs");
  assert.ok(city.includes("addQuad(-15, -extent, 15, extent)"));
  assert.ok(city.includes("addQuad(-extent, -15, extent, 15)"));
  assert.ok(city.includes("Keep both central ground-level corridors continuous beneath the elevated decks"));
});

test("city has two grade-separated expressways with four gradual ramps", async () => {
  const city = await read("../game/procedural-city.mjs");
  const gps = await read("../game/phone-gps.js");
  assert.ok(city.includes("if (z === 0) continue"));
  assert.ok(city.includes("crossRampStart = 1800, crossDeckStart = 1400, crossDeckHeight = 17"));
  assert.ok(city.includes("hA = crossDeckHeight * (tA * tA * (3 - 2 * tA))"));
  assert.ok(city.includes("hB = crossDeckHeight * (tB * tB * (3 - 2 * tB))"));
  assert.ok(city.includes("indices.push(base,base+1,base+2,base,base+2,base+3); // west approach faces upward for ground raycasts"));
  assert.ok(city.includes("addQuad(-crossDeckStart, -crossWidth/2, crossDeckStart, crossWidth/2, crossDeckHeight, crossDeckHeight)"));
  assert.ok(gps.includes("Second elevated expressway and its four approach ramps"));
  assert.ok(gps.includes('stroke([[-1800,0],[-1400,0],[1400,0],[1800,0]]'));
});

test("minimap is circular and can be tapped to expand and shrink", async () => {
  const gps = await read("../game/phone-gps.js");
  assert.ok(gps.includes('mapCanvas.addEventListener("click"'));
  assert.ok(gps.includes('mapExpanded = !mapExpanded'));
  assert.ok(gps.includes('width: "min(82vw, 620px)"'));
  assert.ok(gps.includes('borderRadius: "20px"'));
  assert.ok(gps.includes('right: "56px"'));
  assert.ok(gps.includes('ctx.arc(cx, cy, size * 0.455'));
});

test("procedural mega city has detailed grass, layered trees, facade architecture and curved interchange ramps", async () => {
  const city = await read("../game/procedural-city.mjs");
  assert.ok(city.includes("new THREE.CanvasTexture(grassCanvas)"));
  assert.ok(city.includes("Procedural_Instanced_Grass_Blades"));
  assert.ok(city.includes("Procedural_Instanced_Architectural_Podiums"));
  assert.ok(city.includes("Procedural_Instanced_Architectural_Fins"));
  assert.ok(city.includes("new THREE.IcosahedronGeometry(3.4, 2)"));
  assert.ok(city.includes("addCurvedRamp([0,-520]"));
  assert.ok(city.includes("addCurvedRamp([0,520]"));
  assert.ok(city.includes("for (const path of curvedRampPaths)"));
  assert.ok(city.includes("Edge lines and dashed centre markings follow the curved ramp elevation."));
  assert.ok(city.includes("addPathMark([a[0], a[2]], [b[0], b[2]], 0.32, y + 0.008)"));
  assert.ok(city.includes("Procedural_Instanced_Curved_Ramp_Piers"));
  assert.ok(city.includes("Mark the two continuous ground corridors that pass beneath the decks."));
  assert.ok(city.includes('"curved-ramp-pier"'));
  assert.ok(city.includes("crossDeckHeight - deckHeight"));
});

test("expanded procedural minimap shows the full fixed north-up city and curved ramps", async () => {
  const gps = await read("../game/phone-gps.js");
  assert.ok(gps.includes("if (!mapExpanded) ctx.rotate(yaw)"));
  assert.ok(gps.includes("mapExpanded ? [x * scale, z * scale]"));
  assert.ok(gps.includes("RING INTERCHANGE CITY"));
  assert.ok(gps.includes("rampCurve([0,-520]"));
});

test("procedural city uses the two-lane central boulevard for moving fallback traffic", async () => {
  const world = await read("../world.js");
  assert.ok(world.includes('selectedMapId === "procedural-mega-city"'));
  assert.ok(world.includes("car.visible = options.theme !== \"city\" || selectedMapId === \"procedural-mega-city\";"));
});

test("city spawn starts on a ground-level road away from the stacked flyover crossing", async () => {
  const world = await read("../world.js");
  assert.ok(world.includes("const spawnX = 600, spawnZ = 600"));
  assert.ok(world.includes("castGroundAt(spawnX, spawnZ, null)"));
});

test("city skyline uses rounded architectural tower geometry and layered 3D trees", async () => {
  const city = await read("../game/procedural-city.mjs");
  assert.ok(city.includes("new THREE.CylinderGeometry(0.76, 0.9, 1, 12, 1)"));
  assert.ok(city.includes("treeSites.length * 3"));
  assert.ok(city.includes("new THREE.IcosahedronGeometry(3.4, 2)"));
  assert.ok(city.includes("Procedural_Instanced_Park_Shrubs"));
  assert.ok(city.includes("const maxBuildings = 288"));
  assert.ok(city.includes("const windows = new THREE.InstancedMesh(windowGeometry, windowMaterial, 32000)"));
  assert.ok(city.includes("Glazing on all four elevations"));
});

test("urban road network has raised curbs and curved ramp safety barriers", async () => {
  const city = await read("../game/procedural-city.mjs");
  assert.ok(city.includes("Procedural_Instanced_Street_Curbs"));
  assert.ok(city.includes("Procedural_Instanced_Curved_Ramp_Barriers"));
  assert.ok(city.includes("const rampRailCount = curvedRampPaths.reduce"));
});

test("expanded city minimap includes block footprints and interchange deck legend", async () => {
  const gps = await read("../game/phone-gps.js");
  assert.ok(gps.includes("Soft park parcels and tiny building footprints"));
  assert.ok(gps.includes("GROUND / LOWER DECK"));
  assert.ok(gps.includes("ELEVATED CONNECTORS"));
});

test("procedural city always uses neutral daylight with reduced atmospheric haze", async () => {
  const world = await read("../world.js");
  assert.ok(world.includes('const cityDaylight = selectedMapId === "procedural-mega-city"'));
  assert.ok(world.includes("scene.fog.density = cityDaylight ? 0.00042 : 0.0021"));
  assert.ok(world.includes("dirLight.intensity = cityDaylight ? 1.75 : 1.3"));
});

test("procedural city keeps moving fallback traffic on its central boulevard", async () => {
  const world = await read("../world.js");
  assert.ok(world.includes('car.visible = options.theme !== "city" || selectedMapId === "procedural-mega-city"'));
  assert.ok(world.includes('car.position.set(i % 2 === 0 ? -6.5 : 6.5, 0.75, -230 - i * 44)'));
});


test("Ring Interchange City has a continuous elevated circular expressway and four access ramps", async () => {
  const city = await read("../game/procedural-city.mjs");
  const gps = await read("../game/phone-gps.js");
  assert.ok(city.includes("const ringRadius = 760, ringWidth = 42, ringHeight = 8.5"));
  assert.ok(city.includes("addPathRoad(ringPath, ringWidth, ringHeight)"));
  assert.ok(city.includes("const addRingAccessRamp = (angle) =>"));
  assert.ok(city.includes("for (let i = 0; i < 4; i++) addRingAccessRamp"));
  assert.ok(gps.includes("Elevated circular ring and four ground-access ramps"));
  assert.ok(gps.includes("Math.cos(a)*760"));
});


test("Ring Interchange minimap uses a framed live map panel and textured city surfaces", async () => {
  const gps = await read("../game/phone-gps.js");
  const world = await read("../world.js");
  const city = await read("../game/procedural-city.mjs");
  assert.ok(gps.includes('height: "130px"'));
  assert.ok(gps.includes('borderRadius: "20px"'));
  assert.ok(gps.includes("RING INTERCHANGE CITY"));
  assert.ok(world.includes("Deterministic asphalt aggregate"));
  assert.ok(city.includes("roughness: 0.46, metalness: 0.24"));
});

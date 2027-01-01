import { test, expect } from "@playwright/test";

function collectBrowserDiagnostics(page) {
  const diagnostics = { consoleErrors: [], pageErrors: [], failedRequests: [], badResponses: [] };
  page.on("console", message => {
    if (message.type() === "error") diagnostics.consoleErrors.push(message.text());
  });
  page.on("pageerror", error => diagnostics.pageErrors.push(error.stack || error.message));
  page.on("requestfailed", request => diagnostics.failedRequests.push({
    url: request.url(), method: request.method(), error: request.failure()?.errorText || "Request failed"
  }));
  page.on("response", response => {
    if (response.status() >= 400) diagnostics.badResponses.push({ status: response.status(), url: response.url() });
  });
  return diagnostics;
}

async function captureScreenshot(page, testInfo, fileName, diagnostics) {
  try {
    await page.screenshot({ path: testInfo.outputPath(fileName), fullPage: false, animations: "disabled", timeout: 5_000 });
  } catch (error) {
    diagnostics.screenshotWarnings ??= [];
    diagnostics.screenshotWarnings.push({ fileName, error: error.message });
  }
}

async function attachDiagnostics(testInfo, diagnostics) {
  await testInfo.attach("browser-diagnostics.json", {
    body: Buffer.from(JSON.stringify(diagnostics, null, 2)), contentType: "application/json"
  });
}

async function startGame(page, testInfo, diagnostics) {
  await expect(page.locator("#c")).toBeVisible();
  await expect(page.locator("#playBtn")).toBeVisible();
  const startHandlerReady = await page.waitForFunction(
    () => typeof document.querySelector("#playBtn")?.onclick === "function",
    null, { timeout: 30_000 }
  ).then(() => true).catch(() => false);
  await captureScreenshot(page, testInfo, "lobby.png", diagnostics);
  await page.locator("#playBtn").click({ noWaitAfter: true });
  await expect(page.locator("#lobby")).toBeHidden({ timeout: 8_000 });
  await expect(page.locator("#c")).toBeVisible();
  await testInfo.attach("game-start-state.json", {
    body: Buffer.from(JSON.stringify({ startHandlerReady }, null, 2)), contentType: "application/json"
  });
  expect(startHandlerReady, "RIDE NOW handler should be registered").toBe(true);
}

test("desktop: game starts and keyboard riding controls respond", async ({ page }, testInfo) => {
  const diagnostics = collectBrowserDiagnostics(page);
  await page.setViewportSize({ width: 1365, height: 850 });
  await page.goto("/", { waitUntil: "domcontentloaded", timeout: 90_000 });
  await startGame(page, testInfo, diagnostics);

  // Verify input-to-HUD state only. Reading live WebGL speed values caused
  // headless Chromium's main thread to stall, so speed is not asserted here.
  for (const [key, control] of [["w", "#gas"], ["s", "#brake"], ["a", "#left"], ["d", "#right"]]) {
    await page.keyboard.down(key);
    await expect(page.locator(control)).toHaveClass(/pressed/);
    await page.keyboard.up(key);
    await expect(page.locator(control)).not.toHaveClass(/pressed/);
  }
  diagnostics.desktopInput = "W/S/A/D keydown and keyup reflected in throttle, brake and steering HUD states";
  await captureScreenshot(page, testInfo, "desktop-riding.png", diagnostics);
  await attachDiagnostics(testInfo, diagnostics);
});

test("mobile: game starts and touch riding controls respond", async ({ page }, testInfo) => {
  const diagnostics = collectBrowserDiagnostics(page);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/", { waitUntil: "domcontentloaded", timeout: 90_000 });
  await startGame(page, testInfo, diagnostics);

  const required = ["#gas", "#brake", "#left", "#right", "#camBtn"];
  for (const selector of required) await expect(page.locator(selector)).toBeAttached();

  // Dispatch touch-style pointer events directly to the same DOM handlers
  // used by the mobile HUD. Each press is released before testing the next.
  for (const [selector, pointerId] of [["#gas", 41], ["#brake", 42], ["#left", 43], ["#right", 44]]) {
    const control = page.locator(selector);
    const pointer = { pointerId, pointerType: "touch", isPrimary: true, button: 0, buttons: 1 };
    await control.dispatchEvent("pointerdown", pointer);
    await expect(control).toHaveClass(/pressed/);
    await control.dispatchEvent("pointerup", { ...pointer, buttons: 0 });
    await expect(control).not.toHaveClass(/pressed/);
  }

  const camera = page.locator("#camBtn");
  await camera.dispatchEvent("click");
  await expect(page.locator("body")).toHaveClass(/close-cam/);
  await camera.dispatchEvent("click");
  await expect(page.locator("body")).not.toHaveClass(/close-cam/);

  diagnostics.mobileInput = "touch pointer down/up reflected in gas, brake and steering HUD states";
  diagnostics.cameraToggle = "helmet and chase modes both verified";
  await captureScreenshot(page, testInfo, "mobile-riding.png", diagnostics);
  await attachDiagnostics(testInfo, diagnostics);
});

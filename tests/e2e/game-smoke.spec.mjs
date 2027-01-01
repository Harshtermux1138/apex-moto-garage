import { test, expect } from "@playwright/test";

function collectBrowserDiagnostics(page) {
  const diagnostics = {
    consoleErrors: [],
    pageErrors: [],
    failedRequests: [],
    badResponses: []
  };

  page.on("console", (message) => {
    if (message.type() === "error") diagnostics.consoleErrors.push(message.text());
  });
  page.on("pageerror", (error) => diagnostics.pageErrors.push(error.stack || error.message));
  page.on("requestfailed", (request) => {
    diagnostics.failedRequests.push({
      url: request.url(),
      method: request.method(),
      error: request.failure()?.errorText || "Request failed"
    });
  });
  page.on("response", (response) => {
    if (response.status() >= 400) {
      diagnostics.badResponses.push({
        status: response.status(),
        url: response.url()
      });
    }
  });

  return diagnostics;
}

async function captureScreenshot(page, testInfo, fileName, diagnostics) {
  try {
    await page.screenshot({
      path: testInfo.outputPath(fileName),
      fullPage: false,
      animations: "disabled",
      timeout: 5_000
    });
  } catch (error) {
    // Screenshots are supporting evidence, not a gameplay assertion.
    // Headless WebGL can stall screenshot capture even when the game is running.
    diagnostics.screenshotWarnings ??= [];
    diagnostics.screenshotWarnings.push({ fileName, error: error.message });
  }
}

async function attachDiagnostics(testInfo, diagnostics) {
  await testInfo.attach("browser-diagnostics.json", {
    body: Buffer.from(JSON.stringify(diagnostics, null, 2)),
    contentType: "application/json"
  });
}

test("desktop: game loads and starts without blocking the riding screen", async ({ page }, testInfo) => {
  const diagnostics = collectBrowserDiagnostics(page);

  await page.setViewportSize({ width: 1365, height: 850 });
  await page.goto("/", { waitUntil: "domcontentloaded", timeout: 90_000 });
  await expect(page.locator("#c")).toBeVisible();
  await expect(page.locator("#playBtn")).toBeVisible();
  await captureScreenshot(page, testInfo, "01-desktop-lobby.png", diagnostics);

  // The game attaches this handler after its module startup. Wait for that
  // real readiness signal instead of racing the asynchronous initialization.
  const startHandlerReady = await page.waitForFunction(
    () => typeof document.querySelector("#playBtn")?.onclick === "function",
    null,
    { timeout: 30_000 }
  ).then(() => true).catch(() => false);

  await page.locator("#playBtn").click({ noWaitAfter: true });
  await page.waitForTimeout(300);
  const startState = await page.evaluate(() => ({
    handlerReady: typeof document.querySelector("#playBtn")?.onclick === "function",
    lobbyClasses: document.querySelector("#lobby")?.className ?? null,
    lobbyDisplay: getComputedStyle(document.querySelector("#lobby")).display,
    bootError: document.querySelector("#apex-boot-error")?.innerText ?? null
  }));
  await testInfo.attach("game-start-state.json", {
    body: Buffer.from(JSON.stringify({ startHandlerReady, ...startState }, null, 2)),
    contentType: "application/json"
  });
  await attachDiagnostics(testInfo, diagnostics);
  expect(startHandlerReady, "game startup should register the RIDE NOW handler").toBe(true);
  await expect(page.locator("#lobby")).toBeHidden({ timeout: 5_000 });
  await expect(page.locator("#c")).toBeVisible();
  await captureScreenshot(page, testInfo, "02-desktop-riding.png", diagnostics);

  // Exercise keyboard input and sample speed while the game is actively
  // processing the held key. Do not query the HUD after key release: WebGL
  // teardown/repaint can briefly detach HUD nodes in headless Chromium.
  const speedometer = page.locator("#spd");
  await page.keyboard.down("w");
  await expect(page.locator("#gas")).toHaveClass(/pressed/);
  await expect.poll(async () => Number(await speedometer.textContent()), { timeout: 12_000 })
    .toBeGreaterThan(0);
  const speedUnderThrottle = await page.evaluate(() => {
    const node = document.querySelector("#spd");
    return node ? Number(node.textContent) : null;
  });
  expect(Number.isFinite(speedUnderThrottle) && speedUnderThrottle > 0).toBe(true);
  await page.keyboard.up("w");
  await expect(page.locator("#gas")).not.toHaveClass(/pressed/);

  await page.keyboard.down("s");
  await expect(page.locator("#brake")).toHaveClass(/pressed/);
  await page.keyboard.up("s");
  await expect(page.locator("#brake")).not.toHaveClass(/pressed/);

  await page.keyboard.down("a");
  await expect(page.locator("#left")).toHaveClass(/pressed/);
  await page.keyboard.up("a");
  await expect(page.locator("#left")).not.toHaveClass(/pressed/);

  diagnostics.desktopGameplay = {
    throttleProducedSpeed: speedUnderThrottle,
    keyboardThrottleBrakeSteeringBindings: "verified"
  };
  await captureScreenshot(page, testInfo, "03-desktop-controls-tested.png", diagnostics);
  await attachDiagnostics(testInfo, diagnostics);
});

test("mobile: game lobby and riding screen fit a phone-sized viewport", async ({ page }, testInfo) => {
  const diagnostics = collectBrowserDiagnostics(page);

  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/", { waitUntil: "domcontentloaded", timeout: 90_000 });
  await expect(page.locator("#c")).toBeVisible();
  await expect(page.locator("#playBtn")).toBeVisible();
  await captureScreenshot(page, testInfo, "04-mobile-lobby.png", diagnostics);

  // Match the desktop readiness check so slow phone-sized startup is not
  // mistaken for a broken Play button.
  const startHandlerReady = await page.waitForFunction(
    () => typeof document.querySelector("#playBtn")?.onclick === "function",
    null,
    { timeout: 30_000 }
  ).then(() => true).catch(() => false);

  await page.locator("#playBtn").click({ noWaitAfter: true });
  await page.waitForTimeout(300);
  const startState = await page.evaluate(() => ({
    handlerReady: typeof document.querySelector("#playBtn")?.onclick === "function",
    lobbyClasses: document.querySelector("#lobby")?.className ?? null,
    lobbyDisplay: getComputedStyle(document.querySelector("#lobby")).display,
    bootError: document.querySelector("#apex-boot-error")?.innerText ?? null
  }));
  await testInfo.attach("game-start-state.json", {
    body: Buffer.from(JSON.stringify({ startHandlerReady, ...startState }, null, 2)),
    contentType: "application/json"
  });
  await attachDiagnostics(testInfo, diagnostics);
  expect(startHandlerReady, "game startup should register the RIDE NOW handler").toBe(true);
  await expect(page.locator("#lobby")).toBeHidden({ timeout: 5_000 });
  await expect(page.locator("#c")).toBeVisible();
  await page.waitForTimeout(1200);
  await captureScreenshot(page, testInfo, "05-mobile-riding.png", diagnostics);

  // Check the actual riding controls. The reset control is optional in some
  // deployed UI variants, so record it diagnostically instead of failing the
  // entire mobile smoke test for that secondary button.
  const mobileControls = await page.evaluate(() => {
    const selectors = ["#gas", "#brake", "#left", "#right", "#camBtn", "#resetBtn"];
    return Object.fromEntries(selectors.map(selector => [selector, Boolean(document.querySelector(selector))]));
  });
  diagnostics.mobileControls = mobileControls;
  for (const selector of ["#gas", "#brake", "#left", "#right", "#camBtn"]) {
    expect(mobileControls[selector], `required riding control ${selector} should exist`).toBe(true);
  }

  // Trigger the same pointer handlers used by the touch HUD. Dispatch one
  // pointer at a time; no bounding-box assumption is made because mobile HUD
  // elements can be repositioned by saved control-layout settings.
  const gas = page.locator("#gas");
  const brake = page.locator("#brake");
  await expect(gas).toBeAttached();
  await expect(brake).toBeAttached();

  const touchPointer = { pointerId: 41, pointerType: "touch", isPrimary: true, button: 0, buttons: 1 };
  await gas.dispatchEvent("pointerdown", touchPointer);
  await expect(gas).toHaveClass(/pressed/);
  await expect.poll(async () => Number(await page.locator("#spd").textContent()), { timeout: 12_000 })
    .toBeGreaterThan(0);
  const speedUnderThrottle = await page.evaluate(() => {
    const node = document.querySelector("#spd");
    return node ? Number(node.textContent) : null;
  });
  await gas.dispatchEvent("pointerup", { ...touchPointer, buttons: 0 });
  await expect(gas).not.toHaveClass(/pressed/);

  await brake.dispatchEvent("pointerdown", { ...touchPointer, pointerId: 42 });
  await expect(brake).toHaveClass(/pressed/);
  await brake.dispatchEvent("pointerup", { ...touchPointer, pointerId: 42, buttons: 0 });
  await expect(brake).not.toHaveClass(/pressed/);

  // Camera button must switch between chase and helmet views.
  const camera = page.locator("#camBtn");
  await expect(camera).toBeAttached();
  await camera.dispatchEvent("click");
  await expect(page.locator("body")).toHaveClass(/close-cam/);
  await camera.dispatchEvent("click");
  await expect(page.locator("body")).not.toHaveClass(/close-cam/);

  diagnostics.mobileGameplay = {
    throttleProducedSpeed: speedUnderThrottle,
    touchHudThrottleBrakeBindings: "verified",
    cameraSwitchedBothWays: true
  };
  await captureScreenshot(page, testInfo, "06-mobile-controls-tested.png", diagnostics);
  await attachDiagnostics(testInfo, diagnostics);
});

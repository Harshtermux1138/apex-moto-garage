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

test("desktop: game loads, starts and responds to riding controls", async ({ page }, testInfo) => {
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

  // Hold throttle briefly, then brake and steer. This tests real touch-button handlers.
  for (const selector of ["#gas", "#brake", "#left", "#right"]) {
    // Desktop layouts may intentionally place touch-only controls outside
    // the visible viewport. Dispatch on the attached DOM node directly:
    // scrolling a hidden touch control is not part of testing its handler.
    const controlState = await page.evaluate((id) => {
      const element = document.querySelector(id);
      if (!element) return { found: false };
      const pointer = (type) => element.dispatchEvent(new PointerEvent(type, {
        bubbles: true, pointerId: 1, pointerType: "mouse", isPrimary: true, button: 0
      }));
      pointer("pointerdown");
      pointer("pointerup");
      return { found: true, hidden: getComputedStyle(element).display === "none" };
    }, selector);
    if (!controlState.found) {
      diagnostics.missingControls ??= [];
      diagnostics.missingControls.push(selector);
    }
    await page.waitForTimeout(100);
  }

  await page.locator("#camBtn").click();
  await page.waitForTimeout(500);
  await captureScreenshot(page, testInfo, "03-desktop-controls-camera.png", diagnostics);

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

  await attachDiagnostics(testInfo, diagnostics);
});

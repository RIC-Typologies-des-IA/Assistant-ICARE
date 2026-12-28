import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { createServer } from "node:http";
import { readFile, stat } from "node:fs/promises";
import path from "node:path";

const browserRoot = process.env.PAILLASSE_BROWSER_DIR;
const distRoot = process.env.PAILLASSE_DIST_DIR;
if (!browserRoot || !distRoot) throw new Error("PAILLASSE_BROWSER_DIR et PAILLASSE_DIST_DIR sont requis.");
const requireFromRuntime = createRequire(path.join(browserRoot, "package.json"));
const { chromium } = requireFromRuntime("playwright");

const mimeTypes = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".md": "text/markdown; charset=utf-8",
  ".png": "image/png",
  ".svg": "image/svg+xml",
  ".webmanifest": "application/manifest+json"
};

const server = createServer(async (request, response) => {
  const pathname = new URL(request.url, "http://127.0.0.1").pathname;
  if (pathname === "/__setup") {
    response.writeHead(200, { "content-type": "text/html; charset=utf-8" });
    response.end("<!doctype html><html><body>setup</body></html>");
    return;
  }
  const relative = decodeURIComponent(pathname).replace(/^\/+/, "") || "index.html";
  const target = path.resolve(distRoot, relative);
  if (target !== distRoot && !target.startsWith(distRoot + path.sep)) {
    response.writeHead(403);
    response.end("Forbidden");
    return;
  }
  try {
    const info = await stat(target);
    const file = info.isDirectory() ? path.join(target, "index.html") : target;
    const body = await readFile(file);
    response.writeHead(200, { "content-type": mimeTypes[path.extname(file)] || "application/octet-stream" });
    response.end(body);
  } catch {
    response.writeHead(404);
    response.end("Not found");
  }
});

await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
const address = server.address();
const origin = `http://127.0.0.1:${address.port}`;
const browser = await chromium.launch({ headless: true, args: ["--no-sandbox"] });
try {
  const page = await browser.newPage();
  const pageErrors = [];
  page.on("pageerror", error => pageErrors.push(error.message));

  await page.goto(origin + "/__setup");
  await page.evaluate(async () => {
    const request = indexedDB.open("icare-browser", 1);
    const db = await new Promise((resolve, reject) => {
      request.onupgradeneeded = () => {
        const source = request.result;
        source.createObjectStore("projects", { keyPath: "id" });
        source.createObjectStore("turns", { keyPath: "id" });
        source.createObjectStore("settings", { keyPath: "id" });
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    await new Promise((resolve, reject) => {
      const transaction = db.transaction(["projects", "turns", "settings"], "readwrite");
      transaction.objectStore("projects").put({ id: "legacy-project", name: "Projet historique", createdAt: "2026-01-01" });
      transaction.objectStore("turns").put({ id: "legacy-turn", projectId: "legacy-project", user: "Question", assistant: "Réponse" });
      transaction.objectStore("settings").put({ id: "workspace:legacy-project", referenceDocuments: [{ id: "attachment-1" }] });
      transaction.oncomplete = resolve;
      transaction.onerror = () => reject(transaction.error);
      transaction.onabort = () => reject(transaction.error);
    });
    db.close();
    localStorage.setItem("icare-theme", "dark");
    localStorage.setItem("icare-navigation-state-v1", JSON.stringify({ lastProjectId: "legacy-project" }));
  });

  await page.goto(origin + "/assistant-icare.html");
  await page.waitForSelector(".chat-workspace", { timeout: 15000 });
  await page.waitForFunction(async () => {
    const productId = "org.ric.assistant-icare";
    const request = indexedDB.open("paillasse-browser");
    const db = await new Promise((resolve, reject) => {
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    const result = await new Promise((resolve, reject) => {
      const tx = db.transaction(["projects", "turns", "settings"], "readonly");
      const project = tx.objectStore("projects").get([productId, "legacy-project"]);
      const turn = tx.objectStore("turns").get([productId, "legacy-turn"]);
      const setting = tx.objectStore("settings").get([productId, "workspace:legacy-project"]);
      tx.oncomplete = () => resolve({ project: project.result, turn: turn.result, setting: setting.result });
      tx.onerror = () => reject(tx.error);
    });
    db.close();
    return result.project?.title === "Projet historique"
      && result.turn?.payload?.assistant === "Réponse"
      && result.setting?.value?.referenceDocuments?.[0]?.id === "attachment-1";
  }, undefined, { timeout: 15000 });

  const result = await page.evaluate(async () => {
    const productId = "org.ric.assistant-icare";
    const request = indexedDB.open("icare-browser");
    const source = await new Promise((resolve, reject) => {
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    const sourceCount = await new Promise((resolve, reject) => {
      const count = source.transaction("projects", "readonly").objectStore("projects").count();
      count.onsuccess = () => resolve(count.result);
      count.onerror = () => reject(count.error);
    });
    source.close();
    return {
      title: document.title,
      extensionRegistered: typeof globalThis.PAILLASSE_PRODUCT_EXTENSION?.initializeStorage === "function",
      legacyTheme: localStorage.getItem("icare-theme"),
      copiedTheme: localStorage.getItem("paillasse:theme:" + productId),
      legacyNavigation: localStorage.getItem("icare-navigation-state-v1"),
      copiedNavigation: localStorage.getItem("paillasse:navigation:" + productId),
      sourceProjectCount: sourceCount
    };
  });

  assert.match(result.title, /Assistant ICARE/);
  assert.equal(result.extensionRegistered, true);
  assert.equal(result.legacyTheme, "dark");
  assert.equal(result.copiedTheme, "dark");
  assert.ok(result.legacyNavigation);
  assert.ok(result.copiedNavigation);
  assert.equal(result.sourceProjectCount, 1);

  const prompts = await page.locator(".chat-prompt-select option").allTextContents();
  assert.ok(prompts.some(label => label.includes("Dialogue web")));
  assert.ok(!prompts.some(label => label.includes("agentique historique")));
  assert.deepEqual(pageErrors, []);

  await page.evaluate(async () => { await navigator.serviceWorker.ready; });
  await page.reload();
  await page.waitForFunction(() => Boolean(navigator.serviceWorker.controller), undefined, { timeout: 15000 });
  await page.context().setOffline(true);
  await page.reload({ waitUntil: "domcontentloaded" });
  await page.waitForSelector(".chat-workspace", { timeout: 15000 });
  assert.match(await page.title(), /Assistant ICARE/);
  const offlinePrompts = await page.locator(".chat-prompt-select option").allTextContents();
  assert.ok(offlinePrompts.some(label => label.includes("Dialogue web")));
  assert.deepEqual(pageErrors, []);
  await page.context().setOffline(false);

  // A fresh browser context models publication on a new origin: there is no
  // historical IndexedDB database to recover, and startup must still succeed.
  const freshContext = await browser.newContext();
  try {
    const freshPage = await freshContext.newPage();
    const freshPageErrors = [];
    freshPage.on("pageerror", error => freshPageErrors.push(error.message));
    await freshPage.goto(origin + "/assistant-icare.html");
    await freshPage.waitForSelector(".chat-workspace", { timeout: 15000 });
    const freshState = await freshPage.evaluate(async () => {
      const databases = await indexedDB.databases();
      return {
        title: document.title,
        legacyDatabaseExists: databases.some(database => database.name === "icare-browser"),
        targetDatabaseExists: databases.some(database => database.name === "paillasse-browser"),
        extensionRegistered: typeof globalThis.PAILLASSE_PRODUCT_EXTENSION?.initializeStorage === "function"
      };
    });
    assert.match(freshState.title, /Assistant ICARE/);
    assert.equal(freshState.legacyDatabaseExists, false);
    assert.equal(freshState.targetDatabaseExists, true);
    assert.equal(freshState.extensionRegistered, true);
    assert.deepEqual(freshPageErrors, []);
  } finally {
    await freshContext.close();
  }

  console.log("Assistant ICARE browser preview passed: product boot, optional legacy recovery, fresh-origin startup, prompt selection, source preservation and offline reload.");
} finally {
  await browser.close();
  await new Promise(resolve => server.close(resolve));
}

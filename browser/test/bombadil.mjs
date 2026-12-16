import assert from "node:assert/strict";
import { createServer } from "node:http";
import { spawn } from "node:child_process";
import { access, mkdir, readFile } from "node:fs/promises";
import { constants } from "node:fs";
import { extname, resolve, sep } from "node:path";
import { tmpdir } from "node:os";
import { fileURLToPath } from "node:url";

const browserRoot = resolve(fileURLToPath(new URL("..", import.meta.url)));
const repoRoot = resolve(browserRoot, "..");
const executable = resolve(browserRoot, "node_modules/.bin/bombadil");
const specification = resolve(browserRoot, "test/bombadil.spec.ts");
const outputPath =
  process.env.BOMBADIL_OUTPUT_PATH ??
  resolve(tmpdir(), `icare-bombadil-${process.pid}`);

const mime = {
  ".css": "text/css; charset=utf-8",
  ".gz": "application/gzip",
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".md": "text/markdown; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".png": "image/png",
  ".svg": "image/svg+xml",
  ".wasm": "application/wasm",
  ".webmanifest": "application/manifest+json",
};

await access(executable, constants.X_OK);
await access(specification);
await mkdir(resolve(outputPath, ".."), { recursive: true });

const server = createServer(async (request, response) => {
  try {
    const pathname = decodeURIComponent(new URL(request.url, "http://127.0.0.1").pathname);
    const relativePath = pathname === "/" ? "/index.html" : pathname;
    const file = resolve(browserRoot, "." + relativePath);
    if (file !== browserRoot && !file.startsWith(browserRoot + sep)) {
      response.writeHead(403).end("Forbidden");
      return;
    }
    const body = await readFile(file);
    response.writeHead(200, {
      "Cache-Control": "no-store",
      "Content-Length": body.length,
      "Content-Type": mime[extname(file)] ?? "application/octet-stream",
    }).end(body);
  } catch {
    response.writeHead(404).end("Not found");
  }
});

await new Promise((resolveListen, reject) => {
  server.once("error", reject);
  server.listen(0, "127.0.0.1", resolveListen);
});
const origin = `http://127.0.0.1:${server.address().port}/`;

console.log(`Starting Bombadil against disposable local PWA: ${origin}`);
console.log(`Trace output base: ${outputPath}`);

const args = [
  "browser",
  "fuzz",
  "--headless",
  "--time-limit-fuzz", "90s",
  "--time-limit-run", "20s",
  "--output-path", outputPath,
  origin,
  specification,
];

let exitCode = 1;
try {
  const child = spawn(executable, args, {
    cwd: repoRoot,
    env: process.env,
    stdio: "inherit",
  });
  exitCode = await new Promise((resolveExit, reject) => {
    child.once("error", reject);
    child.once("close", (code, signal) => {
      if (signal) {
        reject(new Error(`Bombadil terminated by signal ${signal}`));
      } else {
        resolveExit(code ?? 1);
      }
    });
  });
} finally {
  await new Promise((resolveClose, reject) =>
    server.close((error) => error ? reject(error) : resolveClose()),
  );
}

assert.equal(
  exitCode,
  0,
  `Bombadil reported a setup error or property violation (exit ${exitCode}). Inspect the trace output.`,
);
console.log("Bombadil browser fuzzing completed without property violations.");

import assert from "node:assert/strict";
import { cp, mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";

const productRoot = path.resolve("pAIllasse-product");
const browserRoot = process.env.PAILLASSE_BROWSER_DIR;
const distRoot = process.env.PAILLASSE_DIST_DIR;
if (!browserRoot || !distRoot) {
  throw new Error("PAILLASSE_BROWSER_DIR et PAILLASSE_DIST_DIR sont requis pour préparer la prévisualisation.");
}

const product = JSON.parse(await readFile(path.join(productRoot, "product.json"), "utf8"));
const productPath = "products/assistant-icare";
const browserProductRoot = path.resolve(browserRoot, productPath);
const distProductRoot = path.resolve(distRoot, productPath);
const descriptor = path.join(productRoot, "product.json");
const references = [...new Set([
  ...product.prompts.items.map(item => item.resourceUrl),
  ...(product.content.documents || []).map(item => item.url)
])];

await mkdir(browserProductRoot, { recursive: true });
await mkdir(distProductRoot, { recursive: true });
await cp(descriptor, path.join(browserProductRoot, "product.json"));
await cp(descriptor, path.join(distProductRoot, "product.json"));
await cp(path.join(productRoot, "resources"), path.join(browserProductRoot, "resources"), { recursive: true });
await cp(path.join(productRoot, "resources"), path.join(distProductRoot, "resources"), { recursive: true });

const requiredAssets = [
  "./assistant-icare.html",
  "./product-extension.js",
  "./products/assistant-icare/product.json",
  ...references.map(reference => {
    const decoded = decodeURIComponent(reference);
    assert.ok(decoded.startsWith("./resources/"), "Ressource hors du répertoire produit : " + reference);
    return "./products/assistant-icare/" + decoded.slice(2);
  })
];

const indexPath = path.join(distRoot, "index.html");
const appTag = '<script type="module" src="./app.bundle.js"></script>';
let html = await readFile(indexPath, "utf8");
assert.ok(html.includes(appTag), "Entrée du runtime introuvable dans index.html.");
html = html.replace(appTag, '<script type="module" src="./product-extension.js"></script>\n  ' + appTag);
await writeFile(indexPath, html);

const assistantIndex = html.replace(
  appTag,
  '<script>const url = new URL(location.href); url.searchParams.set("product", "./products/assistant-icare/product.json"); history.replaceState(null, "", url);</script>\n  ' + appTag
);
await writeFile(path.join(distRoot, "assistant-icare.html"), assistantIndex);

await cp(path.join(distRoot, "product-extension.js"), path.join(browserRoot, "product-extension.js"));
await cp(path.join(distRoot, "assistant-icare.html"), path.join(browserRoot, "assistant-icare.html"));

const serviceWorkerPath = path.join(distRoot, "sw.js");
let serviceWorker = await readFile(serviceWorkerPath, "utf8");
const filesMatch = serviceWorker.match(/const FILES = \[([\s\S]*?)\];/);
assert.ok(filesMatch, "Liste FILES absente du Service Worker.");
const existingAssets = [...filesMatch[1].matchAll(/["']([^"']+)["']/g)].map(match => match[1]);
const allAssets = [...new Set([...existingAssets, ...requiredAssets])];
const filesDeclaration = 'const FILES = [\n' + allAssets.map(asset => "  " + JSON.stringify(asset)).join(",\n") + '\n];';
serviceWorker = serviceWorker.replace(filesMatch[0], filesDeclaration);
await writeFile(serviceWorkerPath, serviceWorker);
await writeFile(path.join(browserRoot, "sw.js"), serviceWorker);

for (const asset of requiredAssets) {
  const relative = asset.replace(/^\.\//, "");
  await readFile(path.join(browserRoot, relative));
  await readFile(path.join(distRoot, relative));
}
console.log("Prepared ICARE preview: product extension, descriptor and " + references.length + " resources are in the PWA precache.");

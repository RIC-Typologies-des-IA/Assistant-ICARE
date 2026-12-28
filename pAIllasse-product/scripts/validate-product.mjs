import assert from "node:assert/strict";
import { access, readFile } from "node:fs/promises";
import { resolve, sep } from "node:path";
import { pathToFileURL } from "node:url";

const productRoot = resolve("pAIllasse-product");
const runtimeRoot = process.env.PAILLASSE_BROWSER_DIR;
if (!runtimeRoot) throw new Error("PAILLASSE_BROWSER_DIR doit désigner le runtime pAIllasse/browser.");

const { validateProductConfiguration } = await import(
  pathToFileURL(resolve(runtimeRoot, "src/product-config.js")).href
);
const { validateWorkflow } = await import(
  pathToFileURL(resolve(runtimeRoot, "src/workflows/engine.js")).href
);

const product = JSON.parse(await readFile(resolve(productRoot, "product.json"), "utf8"));
validateProductConfiguration(product);

assert.equal(product.id, "org.ric.assistant-icare", "L'identifiant doit préserver l'espace de stockage ICARE historique.");
assert.deepEqual(product.scoring.criteria.map(({ id }) => id), ["i", "c", "a", "r", "e"]);
assert.equal(product.prompts.defaultId, "icare-web-system");
assert.equal(product.presentation.laboratoryTitle, "Référentiel ICARE");
assert.equal(product.presentation.principles.length, 3);
assert.ok(!product.prompts.items.some(({ id }) => id === "icare-agentic-legacy"), "Le prompt agentique historique ne doit pas être sélectionnable sans ses outils.");
assert.equal(product.capabilities.experiments, false);
assert.equal(product.capabilities.workflows, false);
assert.equal(product.capabilities.collaboration, false);
assert.equal(product.capabilities.annotations, false);
assert.ok(!("workflow" in product), "Un workflow métier ne doit pas être déclaré actif avant son contrat d’exécution.");
assert.ok(!("collaboration" in product), "Une politique de collaboration ne doit pas être déclarée avant son contrat.");

const references = [
  ...product.prompts.items.map(item => item.resourceUrl),
  ...(product.content.documents || []).map(item => item.url)
];
for (const reference of references) {
  assert.equal(typeof reference, "string", "Chaque ressource doit avoir une URL.");
  const decoded = decodeURIComponent(reference);
  assert.ok(decoded.startsWith("./resources/"), `Ressource hors du répertoire produit : ${reference}`);
  const target = resolve(productRoot, decoded);
  assert.ok(target.startsWith(productRoot + sep), `Ressource sort du répertoire produit : ${reference}`);
  await access(target);
}

const workflowEntry = (product.content.documents || []).find(item => item.id === "icare-workflow");
assert.ok(workflowEntry, "Le workflow historique doit rester référencé.");
const workflowPath = resolve(productRoot, decodeURIComponent(workflowEntry.url));
const workflow = JSON.parse(await readFile(workflowPath, "utf8"));
assert.equal(validateWorkflow(workflow), true);

console.log(`Validated ${product.id} v${product.version}: ${product.prompts.items.length} prompts, ${product.scoring.criteria.length} scoring criteria, ${references.length} resources and one generic workflow.`);

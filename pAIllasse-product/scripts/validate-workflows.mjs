import { readFile } from "node:fs/promises";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { validateWorkflow } from "../../../paillasse/src/workflow-engine.js";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const product = JSON.parse(await readFile(resolve(root, "product.json"), "utf8"));
for (const workflow of product.workflows || []) {
  const definition = JSON.parse(await readFile(resolve(root, workflow.resource), "utf8"));
  validateWorkflow(definition);
  console.log(`Validated workflow ${workflow.id}.`);
}

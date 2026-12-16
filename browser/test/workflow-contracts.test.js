import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { workflowOutputType, workflowAcceptedInputs } from "../workflow-engine.js";

test("browser workflow contracts match the Lean-generated contract", async () => {
  const contracts = JSON.parse(await readFile(new URL("../workflow-contracts.json", import.meta.url), "utf8"));
  assert.equal(contracts.schemaVersion, 1);
  for (const [kind, contract] of Object.entries(contracts.nodes)) {
    assert.equal(workflowOutputType({ type: kind }), contract.output, `output contract drift for ${kind}`);
    assert.deepEqual(workflowAcceptedInputs(kind), contract.inputs, `input contract drift for ${kind}`);
  }
  assert.deepEqual(
    Object.keys(contracts.nodes).sort(),
    ["condition", "model", "output", "score", "tool", "transform"].sort()
  );
});

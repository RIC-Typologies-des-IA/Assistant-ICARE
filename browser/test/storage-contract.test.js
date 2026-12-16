import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { STORAGE_SCHEMA } from "../storage.js";

test("IndexedDB schema remains byte-for-byte compatible at version 1", async () => {
  const contracts = JSON.parse(await readFile(new URL("../workflow-contracts.json", import.meta.url), "utf8"));
  const actual = {
    name: STORAGE_SCHEMA.name,
    version: STORAGE_SCHEMA.version,
    stores: Object.entries(STORAGE_SCHEMA.stores).map(([name, spec]) => ({
      name,
      keyPath: spec.keyPath,
      indexes: Object.keys(spec.indexes)
    }))
  };
  assert.deepEqual(actual, contracts.storage);
  assert.equal(STORAGE_SCHEMA.name, "icare-browser");
  assert.equal(STORAGE_SCHEMA.version, 1);
  assert.deepEqual(Object.keys(STORAGE_SCHEMA.stores), ["projects", "turns", "settings"]);
  assert.deepEqual(Object.keys(STORAGE_SCHEMA.stores.turns.indexes), ["projectId"]);
});

import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { webcrypto } from "node:crypto";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import test from "node:test";

const runtimeRoot = process.env.PAILLASSE_BROWSER_DIR;
if (!runtimeRoot) throw new Error("PAILLASSE_BROWSER_DIR doit désigner pAIllasse/browser.");
const requireFromRuntime = createRequire(resolve(runtimeRoot, "package.json"));
requireFromRuntime("fake-indexeddb/auto");
if (!globalThis.crypto) globalThis.crypto = webcrypto;

const storage = await import(pathToFileURL(resolve(runtimeRoot, "src/storage/indexeddb.js")).href);
const workspace = await import(pathToFileURL(resolve(runtimeRoot, "src/workspace/engine.js")).href);
const { createWorkspaceState } = workspace;
const {
  commitProductImportBatch, getMigrationMarker, getProject, getSetting, listProjects, listTurns,
  openPaillasseDatabase, putProject
} = storage;
const {
  copyLegacyLocalPreferences,
  ICARE_PRODUCT_ID,
  migrateLegacyIcareDatabase,
  restoreLegacyIcareBackup
} = await import("../legacy-migration.js");

let sequence = 0;
const unique = prefix => prefix + "-" + (++sequence);

function requestResult(request) {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

async function createLegacyDatabase(name, { projects = [], turns = [], settings = [] } = {}) {
  const request = indexedDB.open(name, 1);
  request.onupgradeneeded = () => {
    const db = request.result;
    db.createObjectStore("projects", { keyPath: "id" });
    const turnStore = db.createObjectStore("turns", { keyPath: "id" });
    turnStore.createIndex("projectId", "projectId");
    db.createObjectStore("settings", { keyPath: "id" });
  };
  const db = await requestResult(request);
  await new Promise((resolve, reject) => {
    const transaction = db.transaction(["projects", "turns", "settings"], "readwrite");
    for (const project of projects) transaction.objectStore("projects").put(project);
    for (const turn of turns) transaction.objectStore("turns").put(turn);
    for (const setting of settings) transaction.objectStore("settings").put(setting);
    transaction.oncomplete = resolve;
    transaction.onerror = () => reject(transaction.error);
    transaction.onabort = () => reject(transaction.error);
  });
  db.close();
}

async function readLegacyCounts(name) {
  const db = await requestResult(indexedDB.open(name));
  const result = {};
  for (const storeName of ["projects", "turns", "settings"]) {
    result[storeName] = await requestResult(db.transaction(storeName, "readonly").objectStore(storeName).count());
  }
  db.close();
  return result;
}

test("migrates ICARE projects, turns, workspace settings and encrypted credential records", async () => {
  const sourceName = unique("icare-browser");
  const targetName = unique("paillasse-browser");
  const cryptoKey = await crypto.subtle.generateKey({ name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"]);
  await createLegacyDatabase(sourceName, {
    projects: [{ id: "project-1", name: "Projet historique", createdAt: "2026-01-01T00:00:00.000Z" }],
    turns: [{ id: "turn-1", projectId: "project-1", createdAt: "2026-01-02T00:00:00.000Z", user: "Question", assistant: "Réponse", experiment: { branchId: "branch-1" } }],
    settings: [
      { id: "workspace:project-1", referenceDocuments: [{ id: "attachment-1", dataBase64: "AA==" }] },
      { id: "experiments:project-1", branches: [{ id: "branch-1" }] },
      { id: "laboratory:workspace:project-1", promptLibrary: [{ id: "prompt-1" }], documents: {} },
      { id: "credential-encryption-key-v1", key: cryptoKey, algorithm: "AES-GCM", version: 1 },
      { id: "credential-vault-v1", text: { iv: "iv", ciphertext: "ciphertext" }, version: 1 }
    ]
  });
  const db = await openPaillasseDatabase({ name: targetName });
  const first = await migrateLegacyIcareDatabase({ sourceName, targetDb: db });
  assert.equal(first.status, "migrated");
  assert.deepEqual(first.counts, { projects: 1, turns: 1, settings: 5 });

  const projects = await listProjects(db, ICARE_PRODUCT_ID);
  const turns = await listTurns(db, ICARE_PRODUCT_ID, "project-1");
  assert.equal(projects[0].title, "Projet historique");
  assert.equal(projects[0].source.database, sourceName);
  assert.equal(projects[0].payload.id, "project-1");
  assert.equal(turns[0].payload.assistant, "Réponse");
  assert.equal(turns[0].payload.experiment.branchId, "branch-1");

  const workspace = await getSetting(db, ICARE_PRODUCT_ID, "workspace:project-1");
  const laboratory = await getSetting(db, ICARE_PRODUCT_ID, "laboratory:workspace:project-1");
  assert.equal(workspace.referenceDocuments[0].dataBase64, "AA==");
  assert.equal(laboratory.promptLibrary[0].id, "prompt-1");
  const migratedKey = await getSetting(db, ICARE_PRODUCT_ID, "credential-encryption-key-v1");
  assert.equal(migratedKey.key.algorithm.name, "AES-GCM");
  const vault = await getSetting(db, ICARE_PRODUCT_ID, "credential-vault-v1");
  assert.equal(vault.text.ciphertext, "ciphertext");

  const second = await migrateLegacyIcareDatabase({ sourceName, targetDb: db });
  assert.equal(second.status, "already-migrated");
  assert.deepEqual(await readLegacyCounts(sourceName), { projects: 1, turns: 1, settings: 5 });
  assert.deepEqual(await getMigrationMarker(db, ICARE_PRODUCT_ID + ":" + sourceName + ":v1:projects").then(marker => marker.recordCount), 1);
  db.close();
});

test("refuses to overwrite target product data and leaves the historical source intact", async () => {
  const sourceName = unique("icare-browser");
  const db = await openPaillasseDatabase({ name: unique("paillasse-browser") });
  await createLegacyDatabase(sourceName, { projects: [{ id: "project-1", name: "Source" }] });
  await putProject(db, ICARE_PRODUCT_ID, { id: "project-1", title: "Déjà présent" });
  await assert.rejects(migrateLegacyIcareDatabase({ sourceName, targetDb: db }), /données pAIllasse existent déjà/);
  assert.equal((await readLegacyCounts(sourceName)).projects, 1);
  assert.equal((await getProject(db, ICARE_PRODUCT_ID, "project-1")).title, "Déjà présent");
  db.close();
});

test("resumes a partially completed migration by store marker", async () => {
  const sourceName = unique("icare-browser");
  const db = await openPaillasseDatabase({ name: unique("paillasse-browser") });
  await createLegacyDatabase(sourceName, {
    projects: [{ id: "project-1", name: "Projet historique" }],
    turns: [{ id: "turn-1", projectId: "project-1", assistant: "Réponse" }],
    settings: [{ id: "workspace:project-1", referenceDocuments: [] }]
  });
  const markerId = ICARE_PRODUCT_ID + ":" + sourceName + ":v1:projects";
  await commitProductImportBatch(db, {
    productId: ICARE_PRODUCT_ID,
    storeName: "projects",
    records: [{
      productId: ICARE_PRODUCT_ID,
      id: "project-1",
      schemaVersion: 1,
      title: "Projet déjà repris",
      payload: { id: "project-1", name: "Projet historique" },
      source: { database: sourceName, store: "projects", key: "project-1" }
    }],
    marker: { id: markerId, productId: ICARE_PRODUCT_ID, recordCount: 1 }
  });

  const result = await migrateLegacyIcareDatabase({ sourceName, targetDb: db });
  assert.equal(result.status, "migrated");
  assert.deepEqual(result.counts, { projects: 0, turns: 1, settings: 1 });
  assert.equal((await getProject(db, ICARE_PRODUCT_ID, "project-1")).title, "Projet déjà repris");
  assert.equal((await listTurns(db, ICARE_PRODUCT_ID, "project-1"))[0].payload.assistant, "Réponse");
  assert.equal((await getSetting(db, ICARE_PRODUCT_ID, "workspace:project-1")).referenceDocuments.length, 0);
  db.close();
});

test("reports a missing legacy database without manufacturing a source", async () => {
  const sourceName = unique("absent-icare-db");
  const targetDb = await openPaillasseDatabase({ name: unique("paillasse-browser") });
  const result = await migrateLegacyIcareDatabase({ sourceName, targetDb });
  assert.equal(result.status, "not-found");
  assert.ok(!(await indexedDB.databases()).some(item => item.name === sourceName));
  targetDb.close();
});

test("copies local preferences without deleting their historical keys", () => {
  const values = new Map([
    ["icare-theme", "dark"],
    ["icare-navigation-state-v1", JSON.stringify({ lastProjectId: "project-1" })]
  ]);
  const local = {
    getItem: key => values.has(key) ? values.get(key) : null,
    setItem: (key, value) => values.set(key, value)
  };
  assert.deepEqual(copyLegacyLocalPreferences(local), { themeCopied: true, navigationCopied: true });
  assert.equal(local.getItem("icare-theme"), "dark");
  assert.equal(local.getItem("paillasse:theme:" + ICARE_PRODUCT_ID), "dark");
  assert.equal(JSON.parse(local.getItem("paillasse:navigation:" + ICARE_PRODUCT_ID)).lastProjectId, "project-1");
});

test("adapts historical ICARE personal backups without losing generic workspace metadata", () => {
  const current = createWorkspaceState({
    communityProposals: [{ id: "proposal-preserved" }]
  });
  const restored = restoreLegacyIcareBackup(current, {
    format: "icare-personal-customizations",
    schemaVersion: 3,
    documents: { old: { base: "a", draft: "b" } },
    profiles: [],
    traceLinks: []
  });
  assert.equal(restored.documents.old.draft, "b");
  assert.equal(restored.communityProposals[0].id, "proposal-preserved");
});

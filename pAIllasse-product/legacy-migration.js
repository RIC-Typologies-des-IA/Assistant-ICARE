import { createWorkspaceState, restoreWorkspaceBackup } from "../../paillasse/browser/src/workspace/engine.js";
import {
  commitProductImportBatch,
  countProductRecords,
  getMigrationMarker,
  openExistingDatabaseReadOnly
} from "../../paillasse/browser/src/storage/indexeddb.js";

export const ICARE_PRODUCT_ID = "org.ric.assistant-icare";
export const LEGACY_DATABASE_NAME = "icare-browser";
export const LEGACY_DATABASE_VERSION = 1;
export const LEGACY_LOCAL_THEME_KEY = "icare-theme";
export const LEGACY_LOCAL_NAVIGATION_KEY = "icare-navigation-state-v1";

const LEGACY_STORES = ["projects", "turns", "settings"];
const clone = value => structuredClone(value);

function requireRecordId(record, label) {
  if (!record || typeof record !== "object" || typeof record.id !== "string" || !record.id) {
    throw new TypeError("Enregistrement historique invalide dans " + label + ".");
  }
}

function projectIdFromSetting(record) {
  if (typeof record.projectId === "string" && record.projectId) return record.projectId;
  const key = record.id;
  const match = /^(?:workspace|experiments):(.+)$/.exec(key)
    || /^laboratory:workspace:(.+)$/.exec(key);
  return match?.[1] || null;
}

export function mapLegacyProject(record, productId = ICARE_PRODUCT_ID, sourceName = LEGACY_DATABASE_NAME) {
  requireRecordId(record, "projects");
  if (typeof record.name !== "string" || !record.name) throw new TypeError("Projet ICARE sans nom : " + record.id);
  return {
    productId,
    id: record.id,
    schemaVersion: 1,
    title: record.name,
    createdAt: record.createdAt || null,
    updatedAt: record.updatedAt || record.createdAt || null,
    payload: clone(record),
    source: { database: sourceName, store: "projects", key: record.id }
  };
}

export function mapLegacyTurn(record, productId = ICARE_PRODUCT_ID, sourceName = LEGACY_DATABASE_NAME) {
  requireRecordId(record, "turns");
  if (typeof record.projectId !== "string" || !record.projectId) {
    throw new TypeError("Tour ICARE sans projet : " + record.id);
  }
  return {
    productId,
    id: record.id,
    projectId: record.projectId,
    schemaVersion: 1,
    createdAt: record.createdAt || null,
    kind: "conversation-turn",
    payload: clone(record),
    source: { database: sourceName, store: "turns", key: record.id }
  };
}

export function mapLegacySetting(record, productId = ICARE_PRODUCT_ID, sourceName = LEGACY_DATABASE_NAME) {
  requireRecordId(record, "settings");
  return {
    productId,
    key: record.id,
    projectId: projectIdFromSetting(record),
    schemaVersion: 1,
    value: clone(record),
    source: { database: sourceName, store: "settings", key: record.id }
  };
}

export function copyLegacyLocalPreferences(storage, productId = ICARE_PRODUCT_ID) {
  if (!storage?.getItem || !storage?.setItem) return { themeCopied: false, navigationCopied: false };
  let themeCopied = false;
  let navigationCopied = false;
  try {
    const theme = storage.getItem(LEGACY_LOCAL_THEME_KEY);
    const themeKey = "paillasse:theme:" + productId;
    if ((theme === "light" || theme === "dark") && storage.getItem(themeKey) === null) {
      storage.setItem(themeKey, theme);
      themeCopied = true;
    }
  } catch {
    // Le stockage local peut être indisponible ou interdit par le navigateur.
  }
  try {
    const raw = storage.getItem(LEGACY_LOCAL_NAVIGATION_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
        const navigationKey = "paillasse:navigation:" + productId;
        if (storage.getItem(navigationKey) === null) {
          storage.setItem(navigationKey, JSON.stringify(parsed));
          navigationCopied = true;
        }
      }
    }
  } catch {
    // Une préférence locale invalide ne doit pas bloquer la reprise des données IndexedDB.
  }
  return { themeCopied, navigationCopied };
}

export async function migrateLegacyIcareDatabase({
  indexedDBImpl = globalThis.indexedDB,
  sourceName = LEGACY_DATABASE_NAME,
  targetDb,
  productId = ICARE_PRODUCT_ID
} = {}) {
  if (!targetDb) throw new TypeError("La base pAIllasse cible est requise.");
  if (!indexedDBImpl?.open) throw new Error("IndexedDB est indisponible dans ce navigateur.");
  const source = await openExistingDatabaseReadOnly({ indexedDBImpl, name: sourceName });
  if (!source) return { status: "not-found", productId, counts: {} };

  const counts = {};
  let migratedAnyStore = false;
  try {
    if (source.version !== LEGACY_DATABASE_VERSION) {
      throw new Error("Version de base ICARE non prise en charge : " + source.version + ". Version attendue : " + LEGACY_DATABASE_VERSION + ".");
    }
    for (const storeName of LEGACY_STORES) {
      if (!source.hasStore(storeName)) {
        throw new Error("La base historique ne contient pas le magasin attendu : " + storeName);
      }
      const markerId = productId + ":" + sourceName + ":v" + source.version + ":" + storeName;
      if (await getMigrationMarker(targetDb, markerId)) {
        counts[storeName] = 0;
        continue;
      }
      const existingCount = await countProductRecords(targetDb, storeName, productId);
      if (existingCount > 0) {
        throw new Error("Migration interrompue sans marqueur : des données pAIllasse existent déjà pour " + productId + " dans " + storeName + ".");
      }
      const legacyRecords = await source.getAll(storeName);
      const mapper = storeName === "projects"
        ? mapLegacyProject
        : storeName === "turns"
          ? mapLegacyTurn
          : mapLegacySetting;
      const records = legacyRecords.map(record => mapper(record, productId, sourceName));
      const marker = {
        id: markerId,
        productId,
        sourceName,
        sourceVersion: source.version,
        store: storeName,
        recordCount: records.length,
        completedAt: new Date().toISOString()
      };
      await commitProductImportBatch(targetDb, { productId, storeName, records, marker });
      counts[storeName] = records.length;
      migratedAnyStore = true;
    }
  } finally {
    source.close();
  }

  return {
    status: migratedAnyStore ? "migrated" : "already-migrated",
    productId,
    sourceName,
    sourceVersion: LEGACY_DATABASE_VERSION,
    counts
  };
}

export async function initializeStorage({ product, db }) {
  if (product?.id !== ICARE_PRODUCT_ID) {
    return {
      recovery: { status: "not-required", counts: {} },
      preferences: { themeCopied: false, navigationCopied: false }
    };
  }
  const recovery = await migrateLegacyIcareDatabase({ targetDb: db, productId: product.id });
  let storage = null;
  try { storage = globalThis.localStorage || null; } catch { /* Storage may be blocked. */ }
  const preferences = copyLegacyLocalPreferences(storage, product.id);
  return { recovery, preferences };
}

export function restoreLegacyIcareBackup(state, backup) {
  if (!backup || backup.format !== "icare-personal-customizations"
    || (!backup.documents && !Array.isArray(backup.profiles)) || !Array.isArray(backup.traceLinks)) {
    throw new Error("Fichier de personnalisation historique invalide.");
  }
  const current = createWorkspaceState(state);
  return restoreWorkspaceBackup(current, {
    format: "paillasse-personal-workspace",
    schemaVersion: 1,
    exportedAt: backup.exportedAt || null,
    activeProfileId: backup.activeProfileId,
    profiles: backup.profiles,
    documents: backup.documents || {},
    promptLibrary: backup.promptLibrary || [],
    activePromptId: backup.activePromptId || null,
    traceLinks: backup.traceLinks,
    communityProposals: current.communityProposals
  });
}

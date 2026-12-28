import { initializeStorage } from "./legacy-migration.js";

// This module is bundled by the trusted product build. The descriptor never
// chooses or imports executable code.
globalThis.PAILLASSE_PRODUCT_EXTENSION = Object.freeze({ apiVersion: 1, initializeStorage });

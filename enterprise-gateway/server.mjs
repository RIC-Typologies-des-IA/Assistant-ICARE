import { createServer } from "node:http";
import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { pathToFileURL } from "node:url";
import { resolve } from "node:path";

const DEFAULT_CONFIG = new URL("./config.json", import.meta.url);
const MAX_CONFIG_BYTES = 1024 * 1024;

export async function loadConfig(path = process.env.ICARE_GATEWAY_CONFIG || DEFAULT_CONFIG) {
  const raw = await readFile(path, "utf8");
  if (Buffer.byteLength(raw) > MAX_CONFIG_BYTES) throw new Error("Gateway config is too large.");
  const config = JSON.parse(raw);
  validateConfig(config);
  return config;
}

export function validateConfig(config) {
  if (!config || typeof config !== "object") throw new Error("Missing gateway configuration.");
  if (!config.listen || !Number.isInteger(config.listen.port) || config.listen.port < 1 || config.listen.port > 65535) {
    throw new Error("listen.host and a valid listen.port are required.");
  }
  if (!Array.isArray(config.cors?.allowedOrigins) || !config.cors.allowedOrigins.length) {
    throw new Error("At least one exact CORS allowed origin is required.");
  }
  for (const origin of config.cors.allowedOrigins) {
    const parsed = new URL(origin);
    if (parsed.protocol !== "https:" || parsed.origin !== origin) throw new Error("Allowed origins must be exact HTTPS origins.");
  }
  const identityHeader = String(config.auth?.identityHeader || "").toLowerCase();
  const groupsHeader = String(config.auth?.groupsHeader || "").toLowerCase();
  if (!/^x-[a-z0-9-]+$/.test(identityHeader) || !/^x-[a-z0-9-]+$/.test(groupsHeader)) throw new Error("Trusted reverse-proxy identityHeader and groupsHeader are required.");
  if (!Array.isArray(config.models) || !config.models.length) throw new Error("At least one model must be configured.");
  const ids = new Set();
  for (const model of config.models) {
    if (!/^[a-zA-Z0-9._:-]{1,128}$/.test(model.id || "") || ids.has(model.id)) throw new Error("Model IDs must be unique safe identifiers.");
    ids.add(model.id);
    const upstream = new URL(model.upstreamBaseUrl);
    if (upstream.protocol !== "https:" || upstream.username || upstream.password || upstream.search || upstream.hash) {
      throw new Error("Provider upstreamBaseUrl must be a credential-free HTTPS base URL.");
    }
    if (!/^ICARE_[A-Z0-9_]+$/.test(model.apiKeyEnv || "")) throw new Error("Each provider requires an ICARE_* apiKeyEnv variable.");
    if (!Array.isArray(model.capabilities) || !model.capabilities.length ||
        model.capabilities.some(capability => !["chat", "transcription"].includes(capability))) {
      throw new Error("Model capabilities must be chat and/or transcription.");
    }
    if (!String(model.upstreamModel || "").trim()) throw new Error("upstreamModel is required.");
    if (model.allowedGroups !== undefined && (!Array.isArray(model.allowedGroups) || model.allowedGroups.some(group => typeof group !== "string" || !group.trim()))) throw new Error("allowedGroups must be an array of non-empty group names.");
  }
  if (config.defaults !== undefined && (!config.defaults || typeof config.defaults !== "object" || Array.isArray(config.defaults))) throw new Error("defaults must be an object.");
  for (const [capability, id] of Object.entries({ chat: config.defaults?.chatModel, transcription: config.defaults?.transcriptionModel })) {
    if (id && !config.models.some(model => model.id === id && model.capabilities.includes(capability))) throw new Error("Configured default model does not provide capability: " + capability);
  }
  if (config.scoring?.provider === "iajev") {
    if (!/^ICARE_[A-Z0-9_]+$/.test(config.scoring.apiKeyEnv || "")) throw new Error("Jev scoring requires a server-side ICARE_* apiKeyEnv.");
    if (config.scoring.model !== undefined && !["jev", "clef"].includes(config.scoring.model)) throw new Error("Jev scoring model must be jev or clef.");
  } else if (config.scoring?.provider !== undefined && config.scoring.provider !== "custom") throw new Error("Unsupported scoring provider.");
  if (config.scoring?.endpointUrl) {
    const scoringUrl = new URL(config.scoring.endpointUrl);
    const loopback = ["localhost", "127.0.0.1", "::1"].includes(scoringUrl.hostname);
    if ((scoringUrl.protocol !== "https:" && !(scoringUrl.protocol === "http:" && loopback)) || scoringUrl.username || scoringUrl.password || scoringUrl.hash) throw new Error("Scoring endpoint must use HTTPS, except for an explicit local loopback HTTP endpoint.");
  }
  if (config.scoring?.provider === "iajev" && config.scoring.endpointUrl) throw new Error("Jev uses its fixed official endpoint; do not configure endpointUrl.");
  const limits = config.limits || {};
  if (limits.requestsPerMinute !== undefined && (!Number.isInteger(limits.requestsPerMinute) || limits.requestsPerMinute < 1)) {
    throw new Error("limits.requestsPerMinute must be a positive integer.");
  }
  return config;
}

function json(res, status, value) {
  const body = Buffer.from(JSON.stringify(value));
  res.writeHead(status, { "Content-Type": "application/json; charset=utf-8", "Content-Length": body.length, "Cache-Control": "no-store" });
  res.end(body);
}

function applyCors(req, res, config) {
  const origin = req.headers.origin;
  if (!origin || !config.cors.allowedOrigins.includes(origin)) return false;
  res.setHeader("Access-Control-Allow-Origin", origin);
  res.setHeader("Access-Control-Allow-Credentials", "true");
  res.setHeader("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Authorization, Content-Type");
  res.setHeader("Access-Control-Max-Age", "600");
  res.setHeader("Vary", "Origin");
  return true;
}

function readBody(req, maxBytes) {
  return new Promise((resolveBody, reject) => {
    const chunks = [];
    let size = 0;
    req.on("data", chunk => {
      size += chunk.length;
      if (size > maxBytes) {
        reject(Object.assign(new Error("Request body exceeds the configured size limit."), { status: 413 }));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on("end", () => resolveBody(Buffer.concat(chunks)));
    req.on("error", reject);
  });
}

function multipartFields(buffer, contentType) {
  const boundaryMatch = /boundary=(?:"([^"]+)"|([^;]+))/i.exec(contentType || "");
  if (!boundaryMatch) throw Object.assign(new Error("A valid multipart boundary is required."), { status: 400 });
  const boundary = Buffer.from("--" + (boundaryMatch[1] || boundaryMatch[2]).trim());
  const parts = [];
  let cursor = buffer.indexOf(boundary);
  while (cursor !== -1) {
    cursor += boundary.length;
    if (buffer.subarray(cursor, cursor + 2).toString() === "--") break;
    if (buffer.subarray(cursor, cursor + 2).toString() === "\r\n") cursor += 2;
    const next = buffer.indexOf(boundary, cursor);
    if (next === -1) break;
    let part = buffer.subarray(cursor, next);
    if (part.subarray(-2).toString() === "\r\n") part = part.subarray(0, -2);
    const separator = part.indexOf(Buffer.from("\r\n\r\n"));
    if (separator < 0) { cursor = next; continue; }
    const headers = part.subarray(0, separator).toString("utf8");
    const disposition = /content-disposition:\s*form-data;[^\r\n]*name="([^"]+)"(?:;\s*filename="([^"]*)")?/i.exec(headers);
    if (disposition) {
      const type = /content-type:\s*([^\r\n]+)/i.exec(headers)?.[1]?.trim() || "application/octet-stream";
      parts.push({ name: disposition[1], filename: disposition[2], type, data: part.subarray(separator + 4) });
    }
    cursor = next;
  }
  return parts;
}

function createRateLimiter(limit) {
  const buckets = new Map();
  return user => {
    const now = Date.now();
    const bucket = buckets.get(user) || { start: now, count: 0 };
    if (now - bucket.start >= 60_000) { bucket.start = now; bucket.count = 0; }
    bucket.count++;
    buckets.set(user, bucket);
    return bucket.count <= limit;
  };
}

function requestGroups(req, config) {
  const header = String(req.headers[String(config.auth.groupsHeader).toLowerCase()] || "");
  return new Set(header.split(",").map(group => group.trim()).filter(Boolean));
}

function visibleModels(config, groups) {
  return config.models.filter(model => !model.allowedGroups?.length || model.allowedGroups.some(group => groups.has(group)));
}

function modelFor(config, id, capability, groups) {
  const model = visibleModels(config, groups).find(candidate => candidate.id === id && candidate.capabilities.includes(capability));
  if (!model) throw Object.assign(new Error("The requested model or capability is not enabled for this enterprise identity."), { status: 403 });
  const apiKey = process.env[model.apiKeyEnv];
  if (!apiKey) throw Object.assign(new Error("The administrator has not configured credentials for this provider."), { status: 503 });
  return { ...model, apiKey };
}

async function upstreamFetch(model, suffix, options, config) {
  const base = model.upstreamBaseUrl.replace(/\/+$/, "");
  return fetch(base + suffix, { ...options, signal: AbortSignal.timeout(config.limits?.timeoutMs || 90_000) });
}

function sanitizeChatPayload(payload, upstreamModel) {
  const allowed = ["messages", "temperature", "top_p", "n", "stop", "max_tokens", "max_completion_tokens", "frequency_penalty", "presence_penalty", "tools", "tool_choice", "response_format", "seed", "user", "parallel_tool_calls"];
  const clean = {};
  for (const key of allowed) if (payload[key] !== undefined) clean[key] = payload[key];
  clean.model = upstreamModel;
  clean.stream = false;
  return clean;
}

const JEV_API = "https://iajev.com/api/v1";
const ICARE_DIMENSIONS = {
  I: "Intention — dans quelle mesure le texte exprime-t-il une intention, une finalité, un objectif ou un besoin ?",
  C: "Contexte — dans quelle mesure le texte décrit-il la situation, les acteurs, l’environnement, les contraintes ou les relations ?",
  A: "Action — dans quelle mesure le texte décrit-il des actions, activités, opérations ou interventions concrètes ?",
  R: "Régulation — dans quelle mesure le texte décrit-il une évaluation, un retour d’information, un ajustement, une régulation ou une gouvernance ?",
  E: "Évolution — dans quelle mesure le texte décrit-il une transformation, un apprentissage, une émergence ou une dynamique temporelle ?"
};
const JEV_SCORE_CRITERIA = ["0 — absente", "1 — très faible", "2 — faible", "3 — modérée", "4 — forte", "5 — très forte"];
function stableJevIdempotencyKey({ text, model, code }) {
  return createHash("sha256").update(JSON.stringify({ provider: "iajev", model, code, text, question: ICARE_DIMENSIONS[code], criteria: JEV_SCORE_CRITERIA })).digest("hex");
}
async function runIajevMultilabel(payload, config, fetchImpl) {
  const scoring = config.scoring, apiKey = process.env[scoring.apiKeyEnv];
  if (!apiKey) throw Object.assign(new Error("The administrator has not configured the Jev API key."), { status: 503 });
  if (payload.text.length > 8000 || Buffer.byteLength(payload.text, "utf8") > 16000) throw Object.assign(new Error("Jev accepts at most 8,000 characters and 16,000 UTF-8 bytes."), { status: 413 });
  const model = scoring.model || "jev", scores = {};
  for (const code of ["I", "C", "A", "R", "E"]) {
    const response = await fetchImpl(JEV_API + "/decisions/run", {
      method: "POST",
      headers: { "Authorization": "Bearer " + apiKey, "Idempotency-Key": stableJevIdempotencyKey({ text: payload.text, model, code }), "Content-Type": "application/json" },
      body: JSON.stringify({ model, state: { message: payload.text }, decision: { type: "score", question: ICARE_DIMENSIONS[code], criteria: JEV_SCORE_CRITERIA } }),
      signal: AbortSignal.timeout(Math.min(config.limits?.timeoutMs || 90_000, model === "clef" ? 90_000 : 15_000))
    });
    const raw = await response.text(); let data;
    try { data = JSON.parse(raw); } catch { throw Object.assign(new Error("Jev returned invalid JSON."), { status: 502 }); }
    if (!response.ok) {
      const detail = data?.error?.message || data?.message || data?.error || "Jev decision failed.";
      throw Object.assign(new Error("Jev scoring failed (" + response.status + "): " + detail), { status: response.status >= 400 && response.status < 600 ? response.status : 502 });
    }
    const value = Number(data.decision);
    if (!Number.isFinite(value) || value < 0 || value > 5) throw Object.assign(new Error("Jev returned an invalid score for dimension " + code + "."), { status: 502 });
    scores[code] = Math.max(0, Math.min(1, value / 5));
  }
  return { method: "icare-jev-score-multilabel", model, scores, createdAt: new Date().toISOString() };
}

export function createGatewayServer(config, { fetchImpl = fetch } = {}) {
  validateConfig(config);
  const allowRequest = createRateLimiter(config.limits?.requestsPerMinute || 60);
  return createServer(async (req, res) => {
    try {
      const path = new URL(req.url, "http://gateway.invalid").pathname;
      if (req.method === "GET" && path === "/healthz") { json(res, 200, { status: "ok", service: "icare-enterprise-gateway" }); return; }
      if (!applyCors(req, res, config)) {
        json(res, 403, { error: { message: "Origin not allowed by this enterprise gateway." } });
        return;
      }
      if (req.method === "OPTIONS") { res.writeHead(204); res.end(); return; }
      const user = String(req.headers[String(config.auth.identityHeader).toLowerCase()] || "").trim();
      if (!user || user.length > 256 || /[\r\n]/.test(user)) {
        json(res, 401, { error: { message: "An authenticated enterprise identity is required. Configure the trusted authentication reverse proxy." } });
        return;
      }
      if (!allowRequest(user)) { json(res, 429, { error: { message: "Enterprise gateway request quota exceeded." } }); return; }

      const groups = requestGroups(req, config);
      if (req.method === "GET" && path === "/v1/icare/config") {
        const available = visibleModels(config, groups);
        const chat = available.find(model => model.id === config.defaults?.chatModel && model.capabilities.includes("chat")) || available.find(model => model.capabilities.includes("chat"));
        const audio = available.find(model => model.id === config.defaults?.transcriptionModel && model.capabilities.includes("transcription")) || available.find(model => model.capabilities.includes("transcription"));
        json(res, 200, { service: "icare-enterprise-gateway", capabilities: { chat: !!chat, transcription: !!audio, scoring: !!(config.scoring?.endpointUrl || config.scoring?.provider === "iajev") }, defaults: { chatModel: chat?.id || "", transcriptionModel: audio?.id || "" } });
        return;
      }
      if (req.method === "GET" && path === "/v1/models") {
        json(res, 200, { object: "list", data: visibleModels(config, groups).map(model => ({ id: model.id, object: "model", owned_by: "icare-enterprise", labels: model.capabilities })) });
        return;
      }

      if (req.method === "GET" && path === "/v1/icare/scoring/models" && config.scoring?.provider === "iajev") {
        const apiKey = process.env[config.scoring.apiKeyEnv];
        if (!apiKey) { json(res, 503, { error: { message: "The administrator has not configured the Jev API key." } }); return; }
        const upstream = await fetchImpl(JEV_API + "/models", { headers: { Authorization: "Bearer " + apiKey }, signal: AbortSignal.timeout(config.limits?.timeoutMs || 90_000) });
        const raw = await upstream.text(); let data;
        try { data = JSON.parse(raw); } catch { json(res, 502, { error: { message: "Jev returned an invalid model catalogue." } }); return; }
        if (!upstream.ok) { json(res, upstream.status, { error: { message: data?.error?.message || data?.message || "Jev model catalogue unavailable." } }); return; }
        const entries = Array.isArray(data.models) ? data.models : Array.isArray(data.data) ? data.data : [];
        const models = entries.filter(item => item && item.available === true).map(item => ({ id: String(item.id || item.model || ""), available: true, name: String(item.name || item.display_name || item.id || item.model || "") })).filter(item => item.id);
        json(res, 200, { models }); return;
      }

      if (req.method === "POST" && path === "/v1/icare/scoring") {
        const body = await readBody(req, config.limits?.maxJsonBytes || 2 * 1024 * 1024);
        let payload;
        try { payload = JSON.parse(body.toString("utf8")); } catch { json(res, 400, { error: { message: "Invalid JSON request." } }); return; }
        const codes = Array.isArray(payload.dimensions) ? payload.dimensions.map(item => item?.code) : [];
        if (typeof payload.text !== "string" || !payload.text.trim() || payload.text.length > (config.limits?.maxScoringChars || 12000) ||
            payload.multi_label !== true || codes.length !== 5 || new Set(codes).size !== 5 ||
            ["I","C","A","R","E"].some(code => !codes.includes(code))) {
          json(res, 400, { error: { message: "A text and exactly five ICARE multilabel dimensions are required." } }); return;
        }
        if (config.scoring?.provider === "iajev") {
          const result = await runIajevMultilabel(payload, config, fetchImpl);
          const valid = result.scores && ["I", "C", "A", "R", "E"].every(code => Number.isFinite(result.scores[code]) && result.scores[code] >= 0 && result.scores[code] <= 1);
          if (!valid) { json(res, 502, { error: { message: "Jev must return five independent ICARE scores between 0 and 1." } }); return; }
          json(res, 200, result); return;
        }
        const endpoint = config.scoring?.endpointUrl;
        if (!endpoint) { json(res, 503, { error: { message: "No scoring endpoint is configured on this Gateway." } }); return; }
        const upstream = await fetchImpl(endpoint, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
          signal: AbortSignal.timeout(config.limits?.timeoutMs || 90_000)
        });
        const responseText = await upstream.text();
        if (upstream.ok) {
          let result;
          try { result = JSON.parse(responseText); } catch { json(res, 502, { error: { message: "The scoring provider returned invalid JSON." } }); return; }
          const scores = result?.scores;
          const valid = scores && ["I", "C", "A", "R", "E"].every(code => Number.isFinite(scores[code]) && scores[code] >= 0 && scores[code] <= 1);
          if (!valid) { json(res, 502, { error: { message: "The scoring provider must return five independent ICARE scores between 0 and 1." } }); return; }
        }
        res.writeHead(upstream.status, { "Content-Type": upstream.headers.get("content-type") || "application/json", "Cache-Control": "no-store" });
        res.end(responseText);
        return;
      }

                  if (req.method === "POST" && path === "/v1/chat/completions") {
        const body = await readBody(req, config.limits?.maxJsonBytes || 2 * 1024 * 1024);
        let payload;
        try { payload = JSON.parse(body.toString("utf8")); } catch { json(res, 400, { error: { message: "Invalid JSON request." } }); return; }
        if (!Array.isArray(payload.messages) || payload.stream === true) {
          json(res, 400, { error: { message: "messages must be an array; streaming is not enabled by this gateway version." } }); return;
        }
        const model = modelFor(config, payload.model, "chat", groups);
        const forwarded = sanitizeChatPayload(payload, model.upstreamModel);
        const upstream = await upstreamFetch(model, "/chat/completions", {
          method: "POST",
          headers: { "Content-Type": "application/json", Authorization: "Bearer " + model.apiKey },
          body: JSON.stringify(forwarded)
        }, config);
        const text = await upstream.text();
        res.writeHead(upstream.status, { "Content-Type": upstream.headers.get("content-type") || "application/json", "Cache-Control": "no-store" });
        res.end(text);
        return;
      }

      if (req.method === "POST" && path === "/v1/audio/transcriptions") {
        const body = await readBody(req, config.limits?.maxAudioBytes || 25 * 1024 * 1024);
        const parts = multipartFields(body, req.headers["content-type"]);
        const modelPart = parts.find(part => part.name === "model");
        const filePart = parts.find(part => part.name === "file" && part.filename !== undefined);
        if (!modelPart || !filePart || !filePart.data.length) {
          json(res, 400, { error: { message: "A model field and non-empty audio file are required." } }); return;
        }
        const model = modelFor(config, modelPart.data.toString("utf8").trim(), "transcription", groups);
        const form = new FormData();
        form.append("model", model.upstreamModel);
        form.append("file", new File([filePart.data], filePart.filename || "audio.bin", { type: filePart.type }));
        const upstream = await upstreamFetch(model, "/audio/transcriptions", {
          method: "POST",
          headers: { Authorization: "Bearer " + model.apiKey },
          body: form
        }, config);
        const text = await upstream.text();
        res.writeHead(upstream.status, { "Content-Type": upstream.headers.get("content-type") || "application/json", "Cache-Control": "no-store" });
        res.end(text);
        return;
      }

      json(res, 404, { error: { message: "Route not found." } });
    } catch (error) {
      if (!res.headersSent) json(res, error.status || 502, { error: { message: error.status ? error.message : "The upstream provider is unavailable or timed out." } });
      else res.destroy();
    }
  });
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const config = await loadConfig();
  const server = createGatewayServer(config);
  server.listen(config.listen.port, config.listen.host, () => {
    process.stdout.write(`ICARE Enterprise Gateway listening on ${config.listen.host}:${config.listen.port}\n`);
  });
}

import { execFile } from "node:child_process";
import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { promisify } from "node:util";

const execFileAsync = promisify(execFile);

const MAX_CODE_BYTES = 16384;
const MAX_BODY_BYTES = 32768;
const EXEC_TIMEOUT_MS = 2500;
const EXEC_MAX_BUFFER = 256 * 1024;
const TMP_BINARY_PATH = "/tmp/uptrans-0.2.2";
const UPTRANS_RELEASE_URLS = [
  process.env.UPTRANS_DOWNLOAD_URL,
  "https://github.com/KennethanCeyer/uptrans/releases/latest/download/uptrans-linux-x86_64",
  "https://github.com/KennethanCeyer/uptrans/releases/download/v0.2.2/uptrans-linux-x86_64",
  "https://github.com/KennethanCeyer/uptrans/releases/download/v0.2.0/uptrans-linux-x86_64",
].filter((u, idx, arr) => Boolean(u) && arr.indexOf(u) === idx);

let downloadPromise = null;

function isExecutable(filePath) {
  if (!filePath) return false;
  try {
    const st = fs.statSync(filePath);
    if (!st.isFile()) return false;
    fs.accessSync(filePath, fs.constants.X_OK);
    return true;
  } catch {
    return false;
  }
}

async function supportsAllTargets(filePath) {
  if (!isExecutable(filePath)) return false;
  try {
    const { stdout, stderr } = await execFileAsync(filePath, ["--help"], {
      timeout: 2000,
      maxBuffer: 64 * 1024,
    });
    const out = `${stdout || ""}\n${stderr || ""}`;
    return out.includes("emit-js") && out.includes("emit-java") && out.includes("emit-swift");
  } catch {
    return false;
  }
}

async function resolveUptransBinary() {
  const candidates = [
    process.env.UPTRANS_BIN,
    path.join(os.homedir(), ".local/bin/uptrans"),
    TMP_BINARY_PATH,
  ].filter(Boolean);

  for (const candidate of candidates) {
    if (await supportsAllTargets(candidate)) {
      return candidate;
    }
  }

  if (downloadPromise) {
    return downloadPromise;
  }

  downloadPromise = (async () => {
    const partPath = `${TMP_BINARY_PATH}.${process.pid}.${crypto.randomBytes(4).toString("hex")}`;
    try {
      let lastErr = null;
      for (const url of UPTRANS_RELEASE_URLS) {
        try {
          const resp = await fetch(url, { redirect: "follow" });
          if (!resp.ok) {
            lastErr = new Error(`Failed to fetch uptrans binary (HTTP ${resp.status})`);
            continue;
          }
          const buf = Buffer.from(await resp.arrayBuffer());
          fs.writeFileSync(partPath, buf, { mode: 0o755 });
          fs.chmodSync(partPath, 0o755);
          if (!(await supportsAllTargets(partPath))) {
            lastErr = new Error("Downloaded uptrans binary is missing emit-java / emit-swift");
            continue;
          }
          fs.renameSync(partPath, TMP_BINARY_PATH);
          return TMP_BINARY_PATH;
        } catch (err) {
          lastErr = err;
        }
      }
      throw lastErr || new Error("Failed to fetch uptrans binary");
    } catch (err) {
      try {
        fs.unlinkSync(partPath);
      } catch {}
      throw err;
    } finally {
      downloadPromise = null;
    }
  })();

  return downloadPromise;
}

function stripStringsAndComments(source) {
  let out = "";
  let i = 0;
  const n = source.length;
  while (i < n) {
    const ch = source[i];
    const next = i + 1 < n ? source[i + 1] : "";
    if (ch === "/" && next === "/") {
      while (i < n && source[i] !== "\n") i += 1;
      out += "\n";
      continue;
    }
    if (ch === "/" && next === "*") {
      i += 2;
      while (i < n && !(source[i] === "*" && source[i + 1] === "/")) i += 1;
      i += 2;
      out += " ";
      continue;
    }
    if (ch === "\"" || ch === "'" || ch === "`") {
      const quote = ch;
      i += 1;
      while (i < n) {
        if (source[i] === "\\") {
          i += 2;
          continue;
        }
        if (source[i] === quote) {
          i += 1;
          break;
        }
        i += 1;
      }
      out += " ";
      continue;
    }
    out += ch;
    i += 1;
  }
  return out;
}

function hasJsxSyntax(code) {
  const stripped = stripStringsAndComments(code);
  if (/<>|<\/>/.test(stripped)) return true;
  if (/<\/[A-Za-z][A-Za-z0-9._-]*\s*>/.test(stripped)) return true;
  if (/(?:^|[\s(=,?:[{>&|])<[A-Za-z][A-Za-z0-9._-]*(?:\s+[^<>]*)?\/>/m.test(stripped)) return true;
  if (/(?:^|[\s(=,?:[{>&|])<[A-Za-z][A-Za-z0-9._-]*\s+[A-Za-z_:][A-Za-z0-9_:-]*\s*=/m.test(stripped)) return true;
  return false;
}

function resolveFileSpec(rawFilename, code) {
  const inputName = typeof rawFilename === "string" ? path.basename(rawFilename.trim()) : "";
  const explicitlyUpx = inputName.toLowerCase().endsWith(".upx");
  const isJsx = explicitlyUpx || hasJsxSyntax(code);
  const ext = isJsx ? ".upx" : ".up";

  const stemRaw = inputName
    .replace(/\.(upx|up)$/i, "")
    .replace(/[^A-Za-z0-9_-]/g, "")
    .slice(0, 48);
  const stem = stemRaw || (ext === ".upx" ? "App" : "main");
  const filename = `${stem}${ext}`;
  return { ext, stem, filename };
}

function sanitizeOutput(text, paths) {
  if (!text) return "";
  let cleaned = String(text);
  cleaned = cleaned.split(paths.mapFile).join(paths.safeMapName);
  cleaned = cleaned.split(paths.mapBase).join(paths.safeMapName);
  cleaned = cleaned.split(paths.outFile).join(paths.safeJsName);
  cleaned = cleaned.split(paths.outBase).join(paths.safeJsName);
  cleaned = cleaned.split(paths.inFile).join(paths.safeFilename);
  cleaned = cleaned.split(paths.inBase).join(paths.safeFilename);
  cleaned = cleaned.replace(/\/tmp\/uptrans-[^\s"'`<>:)]+/g, paths.safeFilename);
  return cleaned;
}

function sanitizeSourceMap(rawMap, paths) {
  if (!rawMap) return "";
  try {
    const parsed = JSON.parse(rawMap);
    parsed.file = paths.safeJsName;
    if (Array.isArray(parsed.sources)) {
      parsed.sources = parsed.sources.map((src) => sanitizeOutput(src, paths));
    }
    return JSON.stringify(parsed, null, 2);
  } catch {
    return sanitizeOutput(rawMap, paths);
  }
}

async function readJsonBody(req) {
  if (req.body && typeof req.body === "object" && !Buffer.isBuffer(req.body)) {
    return req.body;
  }
  if (typeof req.body === "string") {
    if (Buffer.byteLength(req.body, "utf8") > MAX_BODY_BYTES) {
      const err = new Error("Request body too large");
      err.statusCode = 413;
      throw err;
    }
    return JSON.parse(req.body);
  }
  if (Buffer.isBuffer(req.body)) {
    if (req.body.length > MAX_BODY_BYTES) {
      const err = new Error("Request body too large");
      err.statusCode = 413;
      throw err;
    }
    return JSON.parse(req.body.toString("utf8"));
  }

  const chunks = [];
  let total = 0;
  for await (const chunk of req) {
    const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
    total += buf.length;
    if (total > MAX_BODY_BYTES) {
      const err = new Error("Request body too large");
      err.statusCode = 413;
      throw err;
    }
    chunks.push(buf);
  }
  const raw = Buffer.concat(chunks).toString("utf8");
  if (!raw.trim()) {
    return {};
  }
  return JSON.parse(raw);
}

function sendJson(res, statusCode, payload) {
  res.statusCode = statusCode;
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  res.setHeader("Cache-Control", "no-store");
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "POST, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type");
  res.end(JSON.stringify(payload));
}

export default async function handler(req, res) {
  const method = (req.method || "GET").toUpperCase();

  if (method === "OPTIONS") {
    res.statusCode = 204;
    res.setHeader("Access-Control-Allow-Origin", "*");
    res.setHeader("Access-Control-Allow-Methods", "POST, OPTIONS");
    res.setHeader("Access-Control-Allow-Headers", "Content-Type");
    res.setHeader("Cache-Control", "no-store");
    res.end();
    return;
  }

  if (method !== "POST") {
    res.setHeader("Allow", "POST, OPTIONS");
    sendJson(res, 405, {
      ok: false,
      js: "",
      sourcemap: "",
      error: "Method not allowed. Use POST /api/transpile.",
      elapsedMs: 0,
      engine: "uptrans emit-js",
      filename: "main.up",
    });
    return;
  }

  let body;
  try {
    body = await readJsonBody(req);
  } catch (err) {
    const status = err && err.statusCode === 413 ? 413 : 400;
    sendJson(res, status, {
      ok: false,
      js: "",
      sourcemap: "",
      error: status === 413 ? "Request payload exceeds limit." : "Invalid JSON body.",
      elapsedMs: 0,
      engine: "uptrans emit-js",
      filename: "main.up",
    });
    return;
  }

  const code = body && typeof body.code === "string" ? body.code : "";
  const codeBytes = Buffer.byteLength(code, "utf8");
  if (!code.trim()) {
    sendJson(res, 400, {
      ok: false,
      js: "",
      sourcemap: "",
      error: "Source code must be a non-empty string.",
      elapsedMs: 0,
      engine: "uptrans emit-js",
      filename: "main.up",
    });
    return;
  }

  if (codeBytes > MAX_CODE_BYTES) {
    sendJson(res, 413, {
      ok: false,
      js: "",
      sourcemap: "",
      error: `Source code exceeds ${MAX_CODE_BYTES} byte limit.`,
      elapsedMs: 0,
      engine: "uptrans emit-js",
      filename: "main.up",
    });
    return;
  }

  const rawTarget = body && typeof body.target === "string" ? body.target.trim().toLowerCase() : "js";
  const target = rawTarget === "java" || rawTarget === "swift" || rawTarget === "dts" ? rawTarget : "js";
  const spec = resolveFileSpec(body.filename, code);
  const runId = crypto.randomUUID();
  const inFile = `/tmp/uptrans-in-${runId}${spec.ext}`;
  const outExt = target === "java" ? ".java" : (target === "swift" ? ".swift" : ".js");
  const outFile = `/tmp/uptrans-out-${runId}${outExt}`;
  const dtsFile = `/tmp/uptrans-out-${runId}.d.ts`;
  const mapFile = `${outFile}.map`;
  const engineName = target === "java"
    ? "uptrans emit-java --android"
    : (target === "swift"
      ? "uptrans emit-swift"
      : (target === "dts" ? "uptrans emit-js --dts" : "uptrans emit-js"));
  const pathMeta = {
    inFile,
    inBase: path.basename(inFile),
    outFile,
    outBase: path.basename(outFile),
    mapFile,
    mapBase: path.basename(mapFile),
    safeFilename: spec.filename,
    safeJsName: `${spec.stem}${target === "dts" ? ".d.ts" : outExt}`,
    safeMapName: `${spec.stem}${outExt}.map`,
  };

  let uptransBin;
  try {
    uptransBin = await resolveUptransBinary();
  } catch (err) {
    sendJson(res, 500, {
      ok: false,
      target,
      js: "",
      code: "",
      sourcemap: "",
      error: err && err.message ? err.message : "Failed to initialize uptrans binary.",
      elapsedMs: 0,
      engine: engineName,
      filename: spec.filename,
    });
    return;
  }

  const startNs = process.hrtime.bigint();
  try {
    fs.writeFileSync(inFile, code, { encoding: "utf8", mode: 0o600 });
    const cliArgs = target === "java"
      ? ["emit-java", inFile, "--package", "dev.uplang.sdkdemo", "--android", "-o", outFile]
      : (target === "swift"
        ? ["emit-swift", inFile, "-o", outFile]
        : (target === "dts"
          ? ["emit-js", inFile, "-o", outFile, "--dts", "--no-sourcemap", "--no-check"]
          : ["emit-js", inFile, "-o", outFile, "--sourcemap", "--no-check"]));

    await execFileAsync(
      uptransBin,
      cliArgs,
      {
        timeout: EXEC_TIMEOUT_MS,
        maxBuffer: EXEC_MAX_BUFFER,
        env: { PATH: "/usr/bin:/bin", HOME: "/tmp" },
      }
    );

    const rawOut = fs.existsSync(outFile) ? fs.readFileSync(outFile, "utf8") : "";
    const rawDts = target === "dts" && fs.existsSync(dtsFile) ? fs.readFileSync(dtsFile, "utf8") : "";
    const rawMap = target === "js" && fs.existsSync(mapFile) ? fs.readFileSync(mapFile, "utf8") : "";
    const elapsedMs = Math.max(
      0.01,
      Math.round((Number(process.hrtime.bigint() - startNs) / 1e6) * 100) / 100
    );
    const cleanedOut = sanitizeOutput(target === "dts" ? rawDts : rawOut, pathMeta).trimEnd();

    sendJson(res, 200, {
      ok: true,
      target,
      js: target === "dts" ? sanitizeOutput(rawOut, pathMeta).trimEnd() : cleanedOut,
      dts: target === "dts" ? cleanedOut : "",
      code: cleanedOut,
      sourcemap: sanitizeSourceMap(rawMap, pathMeta),
      error: "",
      elapsedMs,
      engine: engineName,
      filename: spec.filename,
    });
  } catch (err) {
    const elapsedMs = Math.max(
      0.01,
      Math.round((Number(process.hrtime.bigint() - startNs) / 1e6) * 100) / 100
    );
    const stderr = err && typeof err.stderr === "string" ? err.stderr.trim() : "";
    const stdout = err && typeof err.stdout === "string" ? err.stdout.trim() : "";
    const timedOut = Boolean(err && err.killed && err.signal === "SIGTERM");
    const rawMsg = timedOut
      ? `Transpilation timed out after ${EXEC_TIMEOUT_MS} ms.`
      : stderr || stdout || (err && err.message) || `${engineName} failed.`;

    sendJson(res, 200, {
      ok: false,
      target,
      js: "",
      code: "",
      sourcemap: "",
      error: sanitizeOutput(rawMsg, pathMeta),
      elapsedMs,
      engine: engineName,
      filename: spec.filename,
    });
  } finally {
    for (const file of [inFile, outFile, dtsFile, mapFile]) {
      try {
        fs.unlinkSync(file);
      } catch {}
    }
  }
}

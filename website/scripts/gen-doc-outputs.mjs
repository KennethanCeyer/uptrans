import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";

const rootDir = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
const ssrDir = path.join(rootDir, ".ssr");

function resolveUptransBin() {
  const candidates = [
    process.env.UPTRANS_BIN,
    process.env.UPX_BIN,
    path.join(os.homedir(), ".local/bin/uptrans"),
    path.join(rootDir, ".cache/uptrans"),
    "/usr/local/bin/uptrans",
    "/usr/bin/uptrans",
  ].filter(Boolean);
  for (const c of candidates) {
    try {
      fs.accessSync(c, fs.constants.X_OK);
      return c;
    } catch {}
  }
  return execFileSync("which", ["uptrans"], { encoding: "utf8" }).trim();
}

function hasJsx(code, title) {
  if (title && title.toLowerCase().endsWith(".upx")) return true;
  if (code.includes("<>") || code.includes("</>")) return true;
  if (/<\/[A-Za-z][A-Za-z0-9._-]*\s*>/.test(code)) {
    if (code.includes("`") && !code.includes("return <") && !code.includes("className=")) return false;
    return true;
  }
  return false;
}

function sanitizePaths(text, tmpDir, stem, inFileName) {
  let out = String(text || "");
  out = out.split(tmpDir + "/").join("");
  out = out.split(tmpDir).join(".");
  out = out.replace(/\/tmp\/uptrans-docgen-[^/\s"'`]+/g, ".");
  if (inFileName) {
    out = out.split(stem + ".upx").join(inFileName);
    out = out.split(stem + ".up").join(inFileName);
  }
  return out.trim();
}

function formatSourceMapPreview(rawMap, safeJsName, safeInName) {
  try {
    const parsed = JSON.parse(rawMap);
    const preview = {
      version: parsed.version,
      file: safeJsName,
      sources: [safeInName],
      names: parsed.names || [],
      mappings: parsed.mappings,
      sourcesContent: [
        `[${Array.isArray(parsed.sourcesContent) && parsed.sourcesContent[0] ? parsed.sourcesContent[0].length : 0} bytes embedded from ${safeInName}]`,
      ],
    };
    return JSON.stringify(preview, null, 2);
  } catch {
    return rawMap.trim();
  }
}

async function main() {
  const bin = resolveUptransBin();
  fs.rmSync(ssrDir, { recursive: true, force: true });
  execFileSync(bin, ["emit-js", "src", "-o", ".ssr", "--no-check"], {
    cwd: rootDir,
    stdio: "inherit",
  });

  const { DOC_CHAPTERS } = await import(pathToFileURL(path.join(ssrDir, "data/docs.js")).href);
  const { runUpInBrowser } = await import(pathToFileURL(path.join(ssrDir, "lib/upRunner.js")).href);

  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "uptrans-docgen-"));
  const results = {};
  let totalArtifacts = 0;

  try {
    for (const ch of DOC_CHAPTERS) {
      for (const sec of ch.sections) {
        if (!sec.outputKey || !sec.code || !Array.isArray(sec.emitTargets) || sec.emitTargets.length === 0) {
          continue;
        }
        const safeInName = path.basename(sec.codeTitle || `${sec.id}.up`);
        const isJsx = hasJsx(sec.code, safeInName);
        const stem = safeInName.replace(/\.(upx|up)$/i, "").replace(/[^A-Za-z0-9_-]/g, "") || sec.id;
        const secDir = path.join(tmpDir, `${ch.slug}_${sec.id}`);
        fs.mkdirSync(secDir, { recursive: true });
        const inFile = path.join(secDir, `${stem}${isJsx ? ".upx" : ".up"}`);
        fs.writeFileSync(inFile, sec.code, "utf8");

        const artifacts = [];

        for (const t of sec.emitTargets) {
          if (t === "js") {
            const outJs = path.join(secDir, `${stem}.js`);
            execFileSync(bin, ["emit-js", inFile, "-o", outJs, "--no-sourcemap", "--no-check"], {
              stdio: "pipe",
              timeout: 15000,
            });
            const code = sanitizePaths(fs.readFileSync(outJs, "utf8"), secDir, stem, safeInName);
            artifacts.push({
              id: "js",
              label: "ES2022 JS",
              lang: "js",
              filename: `${stem}.js`,
              bytes: Buffer.byteLength(code, "utf8"),
              code,
            });
            totalArtifacts++;
          } else if (t === "dts") {
            const outJs = path.join(secDir, `${stem}_dts.js`);
            const outDts = path.join(secDir, `${stem}_dts.d.ts`);
            execFileSync(bin, ["emit-js", inFile, "-o", outJs, "--dts", "--no-sourcemap", "--no-check"], {
              stdio: "pipe",
              timeout: 15000,
            });
            const code = sanitizePaths(fs.readFileSync(outDts, "utf8"), secDir, stem, safeInName);
            artifacts.push({
              id: "dts",
              label: "TypeScript .d.ts",
              lang: "ts",
              filename: `${stem}.d.ts`,
              bytes: Buffer.byteLength(code, "utf8"),
              code,
            });
            totalArtifacts++;
          } else if (t === "sourcemap") {
            const outJs = path.join(secDir, `${stem}_sm.js`);
            const outMap = `${outJs}.map`;
            execFileSync(bin, ["emit-js", inFile, "-o", outJs, "--sourcemap", "--no-check"], {
              stdio: "pipe",
              timeout: 15000,
            });
            const rawMap = fs.readFileSync(outMap, "utf8");
            const code = formatSourceMapPreview(rawMap, `${stem}.js`, safeInName);
            artifacts.push({
              id: "sourcemap",
              label: "Source Map v3",
              lang: "json",
              filename: `${stem}.js.map`,
              bytes: Buffer.byteLength(rawMap, "utf8"),
              code,
            });
            totalArtifacts++;
          } else if (t === "java") {
            const outJava = path.join(secDir, `${stem}.java`);
            execFileSync(
              bin,
              ["emit-java", inFile, "--package", "dev.uplang.demo", "--android", "-o", outJava],
              { stdio: "pipe", timeout: 15000 }
            );
            const code = sanitizePaths(fs.readFileSync(outJava, "utf8"), secDir, stem, safeInName);
            artifacts.push({
              id: "java",
              label: "Java 8 / Android",
              lang: "java",
              filename: `${stem}.java`,
              bytes: Buffer.byteLength(code, "utf8"),
              code,
            });
            totalArtifacts++;
          } else if (t === "swift") {
            const outSwift = path.join(secDir, `${stem}.swift`);
            execFileSync(bin, ["emit-swift", inFile, "-o", outSwift], {
              stdio: "pipe",
              timeout: 15000,
            });
            const code = sanitizePaths(fs.readFileSync(outSwift, "utf8"), secDir, stem, safeInName);
            artifacts.push({
              id: "swift",
              label: "Swift 5.9 / iOS",
              lang: "swift",
              filename: `${stem}.swift`,
              bytes: Buffer.byteLength(code, "utf8"),
              code,
            });
            totalArtifacts++;
          } else if (t === "ui_dsl") {
            const runRes = runUpInBrowser(sec.code, true);
            if (!runRes.ok) {
              throw new Error(`ui_dsl execution failed for ${sec.outputKey}: ${runRes.error}`);
            }
            const htmlOut = runRes.output.trim();
            artifacts.push({
              id: "ui_dsl",
              label: "Rendered HTML",
              lang: "html",
              filename: `${stem}.html`,
              bytes: Buffer.byteLength(htmlOut, "utf8"),
              code: htmlOut,
            });
            totalArtifacts++;
          } else if (t === "bundle") {
            const outBundleDir = path.join(secDir, "dist");
            execFileSync(
              bin,
              ["web", "bundle", inFile, "-o", outBundleDir, "--minify", "--tree-shake", "--no-sourcemap", "--no-check"],
              { stdio: "pipe", timeout: 15000 }
            );
            const bundleJs = path.join(outBundleDir, "bundle.js");
            const code = sanitizePaths(fs.readFileSync(bundleJs, "utf8"), secDir, stem, safeInName);
            artifacts.push({
              id: "bundle",
              label: "Minified Bundle",
              lang: "js",
              filename: "dist/bundle.js",
              bytes: Buffer.byteLength(code, "utf8"),
              code,
            });
            totalArtifacts++;
          } else if (t === "check_json") {
            const raw = execFileSync(bin, ["check", inFile, "--json"], {
              encoding: "utf8",
              stdio: ["ignore", "pipe", "pipe"],
              timeout: 15000,
            });
            const cleaned = sanitizePaths(raw, secDir, stem, safeInName);
            let pretty = cleaned;
            try {
              pretty = JSON.stringify(JSON.parse(cleaned), null, 2);
            } catch {}
            artifacts.push({
              id: "check_json",
              label: "check --json",
              lang: "json",
              filename: "check.json",
              bytes: Buffer.byteLength(pretty, "utf8"),
              code: pretty,
            });
            totalArtifacts++;
          } else {
            throw new Error(`Unknown emitTarget "${t}" on ${sec.outputKey}`);
          }
        }

        // Verify executable snippets also succeed in runUpInBrowser
        if (sec.canExecute) {
          const runRes = runUpInBrowser(sec.code, true);
          if (!runRes.ok) {
            throw new Error(`runUpInBrowser failed for ${sec.outputKey}: ${runRes.error}`);
          }
        }

        results[sec.outputKey] = artifacts;
      }
    }

    const outPath = path.join(rootDir, "src/data/docOutputs.upx");
    const header =
      "// Auto-generated by website/scripts/gen-doc-outputs.mjs from the real uptrans binary.\n" +
      "// Do not hand-edit; re-run `node scripts/gen-doc-outputs.mjs` whenever docs snippets change.\n\n";
    const body = `export const DOC_OUTPUTS = ${JSON.stringify(results, null, 2)}\n`;
    fs.writeFileSync(outPath, header + body, "utf8");
    console.log(
      `[gen-doc-outputs] Generated ${totalArtifacts} real uptrans artifact(s) across ${Object.keys(results).length} doc snippet(s) into src/data/docOutputs.upx`
    );
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
}

main().catch((err) => {
  console.error("[gen-doc-outputs] fatal:", err);
  process.exit(1);
});

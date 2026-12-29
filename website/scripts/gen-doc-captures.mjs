import { execFile, execFileSync } from "node:child_process";
import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { promisify } from "node:util";

const execFileAsync = promisify(execFile);

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const assetsDir = path.join(rootDir, "public/assets");
const fontsDir = path.join(rootDir, "public/fonts");

function resolveChrome() {
  const candidates = [
    process.env.CHROME_BIN,
    "/usr/bin/chromium",
    "/usr/bin/chromium-browser",
    "/usr/bin/google-chrome",
  ].filter(Boolean);
  const pwDir = path.join(os.homedir(), ".cache/ms-playwright");
  if (fs.existsSync(pwDir)) {
    for (const ent of fs.readdirSync(pwDir)) {
      if (ent.startsWith("chromium-")) {
        candidates.unshift(path.join(pwDir, ent, "chrome-linux64/chrome"));
      }
    }
  }
  for (const c of candidates) {
    if (fs.existsSync(c)) return c;
  }
  throw new Error("Headless Chromium binary not found.");
}

function resolveUptransBin() {
  const candidates = [
    process.env.UPTRANS_BIN,
    path.join(os.homedir(), ".local/bin/uptrans"),
    path.join(rootDir, ".cache/uptrans"),
  ].filter(Boolean);
  for (const c of candidates) {
    try {
      fs.accessSync(c, fs.constants.X_OK);
      return c;
    } catch {}
  }
  return execFileSync("which", ["uptrans"], { encoding: "utf8" }).trim();
}

function baseStyle(theme) {
  const dark = theme === "dark";
  const bg = dark ? "#000000" : "#FFFFFF";
  const surface = dark ? "#111111" : "#FAFAFA";
  const elevated = dark ? "#1A1A1A" : "#F3F3F5";
  const border = dark ? "#262626" : "#EAEAEA";
  const ink = dark ? "#FFFFFF" : "#101216";
  const sub = dark ? "#A1A1AA" : "#52525B";
  const muted = dark ? "#71717A" : "#71717A";
  return `
@font-face { font-family: 'Gilroy'; src: url('/fonts/Gilroy-Regular.woff') format('woff'); font-weight: 400; }
@font-face { font-family: 'Gilroy'; src: url('/fonts/Gilroy-Medium.woff') format('woff'); font-weight: 500 600; }
@font-face { font-family: 'Gilroy'; src: url('/fonts/Gilroy-Bold.woff') format('woff'); font-weight: 700 800; }
* { box-sizing: border-box; }
html, body {
  margin: 0; padding: 0; background: ${bg}; color: ${ink};
  font-family: 'Gilroy', -apple-system, BlinkMacSystemFont, sans-serif;
  -webkit-font-smoothing: antialiased;
}
.stage {
  min-height: 100vh; display: flex; flex-direction: column; justify-content: center;
  padding: 28px 36px; gap: 18px;
}
.stage-top {
  display: flex; align-items: center; justify-content: space-between;
  padding-bottom: 12px; border-bottom: 1px solid ${border};
}
.stage-tag {
  font-family: 'Roboto Mono', ui-monospace, monospace; font-size: 12px; font-weight: 600;
  letter-spacing: 0.05em; text-transform: uppercase; color: ${sub};
}
.stage-meta {
  font-family: 'Roboto Mono', ui-monospace, monospace; font-size: 12px; color: ${muted};
}
.card-shell {
  padding: 24px; border-radius: 10px; background: ${surface}; border: 1px solid ${border};
}
.uptrans-card { display: flex; flex-direction: column; gap: 14px; }
.uptrans-card-head { display: flex; align-items: baseline; justify-content: space-between; gap: 12px; }
.uptrans-card-title { font-size: 22px; font-weight: 700; letter-spacing: -0.02em; color: ${ink}; }
.uptrans-card-meta { font-family: 'Roboto Mono', ui-monospace, monospace; font-size: 13px; color: ${sub}; padding: 3px 8px; border-radius: 4px; background: ${elevated}; }
.uptrans-card-body { font-size: 15px; line-height: 1.6; color: ${sub}; }
.uptrans-card-actions { display: flex; gap: 10px; margin-top: 4px; }
.uptrans-btn-primary {
  padding: 9px 16px; border-radius: 6px; border: 1px solid ${ink};
  background: ${ink}; color: ${bg}; font-family: inherit; font-size: 13.5px; font-weight: 600;
}
.uptrans-btn-secondary {
  padding: 9px 16px; border-radius: 6px; border: 1px solid ${border};
  background: ${bg}; color: ${ink}; font-family: inherit; font-size: 13.5px; font-weight: 600;
}
.task-panel { display: flex; flex-direction: column; gap: 14px; }
.task-tabs { display: flex; gap: 8px; }
.task-tabs button {
  padding: 6px 12px; border-radius: 6px; border: 1px solid ${border};
  background: ${bg}; color: ${ink}; font-family: 'Roboto Mono', ui-monospace, monospace; font-size: 12.5px; font-weight: 600;
}
.task-tabs button:first-child { background: ${ink}; color: ${bg}; border-color: ${ink}; }
.task-panel ul { list-style: none; padding: 0; margin: 0; display: flex; flex-direction: column; gap: 8px; }
.task-panel li button {
  width: 100%; text-align: left; padding: 11px 14px; border-radius: 6px;
  border: 1px solid ${border}; background: ${bg}; color: ${ink};
  font-family: 'Roboto Mono', ui-monospace, monospace; font-size: 13px;
}
.ssr-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 16px; }
.ssr-col { padding: 18px; border-radius: 8px; background: ${surface}; border: 1px solid ${border}; display: flex; flex-direction: column; gap: 8px; }
.ssr-col h4 { margin: 0; font-size: 13px; font-family: 'Roboto Mono', ui-monospace, monospace; text-transform: uppercase; letter-spacing: 0.05em; color: ${sub}; }
.ssr-col pre { margin: 0; font-family: 'Roboto Mono', ui-monospace, monospace; font-size: 12px; line-height: 1.55; color: ${ink}; white-space: pre-wrap; word-break: break-word; }
.ssr-badge { display: inline-block; align-self: flex-start; padding: 3px 8px; border-radius: 4px; background: ${ink}; color: ${bg}; font-family: 'Roboto Mono', ui-monospace, monospace; font-size: 11.5px; font-weight: 600; }
`;
}

async function captureUrl(chrome, url, outPath, width, height) {
  await execFileAsync(
    chrome,
    [
      "--headless=new",
      "--no-sandbox",
      "--disable-gpu",
      "--disable-dev-shm-usage",
      "--hide-scrollbars",
      "--force-device-scale-factor=2",
      `--window-size=${width},${height}`,
      "--virtual-time-budget=2500",
      `--screenshot=${outPath}`,
      url,
    ],
    { timeout: 25000, maxBuffer: 2 * 1024 * 1024 }
  );
}

async function main() {
  const chrome = resolveChrome();
  const bin = resolveUptransBin();
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "uptrans-doc-captures-"));

  try {
    // 1. Load real uptrans outputs generated by gen-doc-outputs.mjs
    const rawOutputs = fs.readFileSync(path.join(rootDir, "src/data/docOutputs.upx"), "utf8");
    const docOutputs = JSON.parse(rawOutputs.slice(rawOutputs.indexOf("{")));
    const uiDslHtml = docOutputs["ui-dsl/uidsl-live-example"][0].code;

    // 2. Bundle real React 19 FilterableTaskList.upx with uptrans web bundle!
    const reactAppDir = path.join(tmpDir, "react-app");
    fs.mkdirSync(reactAppDir, { recursive: true });
    // Symlink website/node_modules so react & react-dom resolve
    fs.symlinkSync(path.join(rootDir, "node_modules"), path.join(reactAppDir, "node_modules"));

    const docsWebMod = await import(pathToFileURL(path.join(rootDir, ".ssr/data/docsWebAndBundler.js")).href);
    const rhChapter = docsWebMod.DOC_CHAPTERS_WEB_AND_BUNDLER.find((c) => c.slug === "react-hooks");
    const rhCode = rhChapter.sections.find((s) => s.id === "rh-example").code;

    fs.writeFileSync(path.join(reactAppDir, "FilterableTaskList.upx"), rhCode, "utf8");
    fs.writeFileSync(
      path.join(reactAppDir, "entry.upx"),
      `import { createRoot, hydrateRoot } from 'react-dom/client'
import { FilterableTaskList } from './FilterableTaskList.upx'
const el = document.getElementById("app")
if el != null {
  if el.hasChildNodes() { hydrateRoot(el, <FilterableTaskList />) }
  else { createRoot(el).render(<FilterableTaskList />) }
}
`,
      "utf8"
    );
    fs.writeFileSync(
      path.join(reactAppDir, "ssr_demo.upx"),
      `import { renderToString } from 'react-dom/server'
import { FilterableTaskList } from './FilterableTaskList.upx'
export func renderDemo() { return renderToString(<FilterableTaskList />) }
`,
      "utf8"
    );

    // Bundle with real uptrans web bundle
    const bundleOut = path.join(reactAppDir, "dist");
    execFileSync(
      bin,
      ["web", "bundle", "entry.upx", "-o", bundleOut, "--minify", "--no-sourcemap"],
      { cwd: reactAppDir, stdio: "pipe", timeout: 20000 }
    );
    const findFirstJs = (dir) => {
      for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
        const full = path.join(dir, ent.name);
        if (ent.isDirectory()) {
          const hit = findFirstJs(full);
          if (hit) return hit;
        } else if (ent.name.endsWith(".js")) {
          return full;
        }
      }
      return null;
    };
    const bundleJsPath = findFirstJs(bundleOut);
    if (!bundleJsPath) throw new Error("No emitted JS bundle found in " + bundleOut);
    const bundledReactJs = fs.readFileSync(bundleJsPath, "utf8");

    // Emit SSR module with real uptrans emit-js & execute renderToString in Node!
    const ssrOut = path.join(reactAppDir, "ssr-out");
    execFileSync(bin, ["emit-js", ".", "-o", ssrOut], {
      cwd: reactAppDir,
      stdio: "pipe",
      timeout: 20000,
    });
    const ssrMod = await import(pathToFileURL(path.join(ssrOut, "ssr_demo.js")).href);
    const ssrRenderedHtml = ssrMod.renderDemo();

    // Serve capture pages over local HTTP so self-hosted Gilroy fonts load cleanly
    const pages = {};
    for (const theme of ["light", "dark"]) {
      const modeLabel = theme === "dark" ? "Dark (#000000)" : "Light (#FFFFFF)";
      pages[`ui_dsl_${theme}.html`] = `<!doctype html><html><head><meta charset="utf-8"><style>${baseStyle(theme)}</style></head><body>
        <div class="stage">
          <div class="stage-top">
            <span class="stage-tag">uptrans ui_dsl &mdash; Real Emitted HTML Render</span>
            <span class="stage-meta">release_card.up, ${modeLabel}</span>
          </div>
          <div class="card-shell">${uiDslHtml}</div>
        </div>
      </body></html>`;

      pages[`react_hooks_${theme}.html`] = `<!doctype html><html><head><meta charset="utf-8"><style>${baseStyle(theme)}</style></head><body>
        <div class="stage">
          <div class="stage-top">
            <span class="stage-tag">React 19 .upx &mdash; uptrans web bundle</span>
            <span class="stage-meta">FilterableTaskList.upx, ${modeLabel}</span>
          </div>
          <div class="card-shell"><div id="app"></div></div>
        </div>
        <script>${bundledReactJs}</script>
      </body></html>`;

      const escHtml = ssrRenderedHtml
        .replaceAll("&", "&amp;")
        .replaceAll("<", "&lt;")
        .replaceAll(">", "&gt;");
      pages[`ssr_hydration_${theme}.html`] = `<!doctype html><html><head><meta charset="utf-8"><style>${baseStyle(theme)}</style></head><body>
        <div class="stage">
          <div class="stage-top">
            <span class="stage-tag">React 19 SSR + hydrateRoot &mdash; emit-js + web bundle</span>
            <span class="stage-meta">${ssrRenderedHtml.length} B pre-rendered HTML, ${modeLabel}</span>
          </div>
          <div class="ssr-grid">
            <div class="ssr-col">
              <h4>1. Node.js renderToString (.ssr/)</h4>
              <span class="ssr-badge">Pre-rendered HTML</span>
              <pre>${escHtml.slice(0, 460)}...</pre>
            </div>
            <div class="ssr-col">
              <h4>2. Browser hydrateRoot (dist/bundle.js)</h4>
              <span class="ssr-badge" id="hyd-state">Hydrated Live</span>
              <div id="app">${ssrRenderedHtml}</div>
            </div>
          </div>
        </div>
        <script>${bundledReactJs}</script>
      </body></html>`;
    }

    const server = http.createServer((req, res) => {
      const cleanUrl = (req.url || "/").split("?")[0];
      if (cleanUrl.startsWith("/fonts/")) {
        const fontFile = path.join(fontsDir, path.basename(cleanUrl));
        if (fs.existsSync(fontFile)) {
          res.writeHead(200, { "Content-Type": "font/woff" });
          fs.createReadStream(fontFile).pipe(res);
          return;
        }
      }
      const key = cleanUrl.replace(/^\/+/, "");
      if (pages[key]) {
        res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
        res.end(pages[key]);
        return;
      }
      res.writeHead(404);
      res.end("not found");
    });

    await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
    const port = server.address().port;

    try {
      const jobs = [
        ["ui_dsl_light.html", "docs_ui_dsl_light.png", 860, 320],
        ["ui_dsl_dark.html", "docs_ui_dsl_dark.png", 860, 320],
        ["react_hooks_light.html", "docs_react_hooks_light.png", 860, 380],
        ["react_hooks_dark.html", "docs_react_hooks_dark.png", 860, 380],
        ["ssr_hydration_light.html", "docs_ssr_hydration_light.png", 940, 420],
        ["ssr_hydration_dark.html", "docs_ssr_hydration_dark.png", 940, 420],
      ];
      for (const [pageKey, outName, w, h] of jobs) {
        const outPath = path.join(assetsDir, outName);
        await captureUrl(chrome, `http://127.0.0.1:${port}/${pageKey}`, outPath, w, h);
        const sz = fs.statSync(outPath).size;
        console.log(`[gen-doc-captures] captured ${outName} (${w * 2}x${h * 2}px, ${sz} B)`);
      }
    } finally {
      server.close();
    }
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
}

main().catch((err) => {
  console.error("[gen-doc-captures] fatal:", err);
  process.exit(1);
});

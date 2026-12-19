import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";

const rootDir = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
const ssrDir = path.join(rootDir, ".ssr");
const distDir = path.join(rootDir, "dist");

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

function inferTarget(source, explicitTarget) {
  if (explicitTarget === "java" || explicitTarget === "swift" || explicitTarget === "js") {
    return explicitTarget;
  }
  const text = String(source || "");
  if (
    text.includes('"android.') ||
    text.includes("android.app.") ||
    text.includes("android.widget.") ||
    /\b(?:from|import)\s+android\.[A-Za-z0-9_.]+/.test(text) ||
    /\bclass\s+[A-Za-z_][A-Za-z0-9_]*\s*:\s*(?:Activity|AppCompatActivity|Fragment|Service)\b/.test(text)
  ) {
    return "java";
  }
  if (
    text.includes('"UIKit"') ||
    text.includes('"SwiftUI"') ||
    text.includes('"Foundation"') ||
    text.includes("UIViewController") ||
    /\bimport\s+(?:Foundation|UIKit|SwiftUI)\b/.test(text)
  ) {
    return "swift";
  }
  return "js";
}

function hasJsx(code, title) {
  if (title && title.toLowerCase().endsWith(".upx")) return true;
  if (code.includes("<>") || code.includes("</>")) return true;
  if (/<\/[A-Za-z][A-Za-z0-9._-]*\s*>/.test(code)) {
    if (code.includes("`") && !code.includes("return <") && !code.includes("className=")) return false;
    return true;
  }
  if (/(?:^|[\s(=,?:[{>&|])<[A-Za-z][A-Za-z0-9._-]*(?:\s+[^<>]*)?\/>/m.test(code)) return true;
  return false;
}

function compileWithUptrans(bin, tmpDir, id, code, target, title) {
  const isJsx = target === "js" && hasJsx(code, title);
  const inFile = path.join(tmpDir, `${id}${isJsx ? ".upx" : ".up"}`);
  const outExt = target === "java" ? ".java" : target === "swift" ? ".swift" : ".js";
  const outFile = path.join(tmpDir, `${id}${outExt}`);
  fs.writeFileSync(inFile, code, "utf8");
  const args =
    target === "java"
      ? ["emit-java", inFile, "--package", "dev.uplang.test", "--android", "-o", outFile]
      : target === "swift"
        ? ["emit-swift", inFile, "-o", outFile]
        : ["emit-js", inFile, "-o", outFile, "--sourcemap", "--no-check"];
  execFileSync(bin, args, { stdio: "pipe", timeout: 10000 });
  const emitted = fs.readFileSync(outFile, "utf8");
  if (!emitted.trim()) {
    throw new Error(`Empty emitted output for ${id} (${target})`);
  }
  return { emitted, isJsx };
}

function walkFiles(dir, out = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walkFiles(full, out);
    else out.push(full);
  }
  return out;
}

async function main() {
  if (!fs.existsSync(path.join(ssrDir, "lib/upRunner.js")) || !fs.existsSync(distDir)) {
    throw new Error("Missing website/.ssr or website/dist. Run `npm run build` first.");
  }

  const bin = resolveUptransBin();
  const { runUpInBrowser } = await import(pathToFileURL(path.join(ssrDir, "lib/upRunner.js")).href);
  const { PLAYGROUND_PRESETS } = await import(pathToFileURL(path.join(ssrDir, "data/presets.js")).href);
  const { DOC_CHAPTERS } = await import(pathToFileURL(path.join(ssrDir, "data/docs.js")).href);
  const { DOC_OUTPUTS } = await import(pathToFileURL(path.join(ssrDir, "data/docOutputs.js")).href);
  const { GALLERY_ITEMS } = await import(pathToFileURL(path.join(ssrDir, "data/gallery.js")).href);

  // Extract HERO_TABS from HomePage.upx source
  const homeSrc = fs.readFileSync(path.join(rootDir, "src/pages/HomePage.upx"), "utf8");
  const heroTabsMatch = homeSrc.match(/const HERO_TABS = \[([\s\S]*?)\n\]/);
  if (!heroTabsMatch) throw new Error("Failed to locate HERO_TABS in HomePage.upx");
  const heroTabs = new Function(`return [${heroTabsMatch[1]}\n]`)();

  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "uptrans-snippet-audit-"));
  const failures = [];
  let checked = 0;

  try {
    // 1. HomePage HERO_TABS
    for (const tab of heroTabs) {
      checked++;
      const target = inferTarget(tab.code, "");
      if (target !== "js") {
        failures.push(`HERO_TABS/${tab.id}: expected target=js, got ${target}`);
        continue;
      }
      try {
        compileWithUptrans(bin, tmpDir, `hero_${tab.id}`, tab.code, target);
        const res = runUpInBrowser(tab.code, true);
        if (!res.ok) failures.push(`HERO_TABS/${tab.id}: runtime error: ${res.error}`);
      } catch (err) {
        failures.push(`HERO_TABS/${tab.id}: ${err.message}`);
      }
    }

    // 2. Playground presets
    for (const p of PLAYGROUND_PRESETS) {
      checked++;
      const inferred = inferTarget(p.code, "");
      if (inferred !== p.target) {
        failures.push(`PRESET/${p.id}: inferTarget=${inferred}, expected ${p.target}`);
      }
      try {
        const { isJsx } = compileWithUptrans(bin, tmpDir, `preset_${p.id}`, p.code, p.target);
        if (p.target === "js" && !isJsx) {
          const res = runUpInBrowser(p.code, true);
          if (!res.ok) failures.push(`PRESET/${p.id}: runtime error: ${res.error}`);
        }
      } catch (err) {
        failures.push(`PRESET/${p.id}: ${err.message}`);
      }
    }

    // 3. Docs structural quality & runnable snippets
    const slugSet = new Set(DOC_CHAPTERS.map((c) => c.slug));
    if (DOC_CHAPTERS.length < 18) {
      failures.push(`DOCS: expected >= 18 chapters, got ${DOC_CHAPTERS.length}`);
    }
    for (const ch of DOC_CHAPTERS) {
      if (!Array.isArray(ch.related) || ch.related.length < 2 || ch.related.length > 4) {
        failures.push(`DOC/${ch.slug}: expected 2-4 related docs, got ${ch.related ? ch.related.length : 0}`);
      } else {
        for (const rel of ch.related) {
          if (!slugSet.has(rel) || rel === ch.slug) {
            failures.push(`DOC/${ch.slug}: invalid related slug "${rel}"`);
          }
        }
      }
      for (const sec of ch.sections) {
        if (sec.outputKey) {
          const arts = DOC_OUTPUTS[sec.outputKey];
          if (!Array.isArray(arts) || arts.length === 0) {
            failures.push(`DOC/${ch.slug}#${sec.id}: missing DOC_OUTPUTS entry for "${sec.outputKey}"`);
          }
        }
        if (!sec.runnable || !sec.code) continue;
        checked++;
        const explicitTgt = sec.liveTarget === "java" || sec.liveTarget === "swift" ? sec.liveTarget : "";
        const target = inferTarget(sec.code, explicitTgt);
        try {
          const { isJsx } = compileWithUptrans(bin, tmpDir, `doc_${ch.slug}_${sec.id}`, sec.code, target, sec.codeTitle);
          if (target === "js" && !isJsx) {
            const res = runUpInBrowser(sec.code, true);
            if (!res.ok) failures.push(`DOC/${ch.slug}#${sec.id}: runtime error: ${res.error}`);
          }
        } catch (err) {
          failures.push(`DOC/${ch.slug}#${sec.id}: ${err.message}`);
        }
      }
    }

    // 4. Gallery items ("Open in Playground")
    for (const item of GALLERY_ITEMS) {
      checked++;
      const inferred = inferTarget(item.code, "");
      if (item.playgroundTarget && inferred !== item.playgroundTarget) {
        failures.push(`GALLERY/${item.id}: inferTarget=${inferred}, expected ${item.playgroundTarget}`);
      }
      const target = item.playgroundTarget || inferred;
      try {
        const { isJsx } = compileWithUptrans(bin, tmpDir, `gallery_${item.id}`, item.code, target);
        if (target === "js" && !isJsx) {
          const res = runUpInBrowser(item.code, true);
          if (!res.ok) failures.push(`GALLERY/${item.id}: runtime error: ${res.error}`);
        }
      } catch (err) {
        failures.push(`GALLERY/${item.id}: ${err.message}`);
      }
    }

    // 5. Built assets audit: zero unresolved CSS @import & zero missing local assets
    const distFiles = walkFiles(distDir);
    const cssFiles = distFiles.filter((f) => f.endsWith(".css"));
    for (const cssFile of cssFiles) {
      const css = fs.readFileSync(cssFile, "utf8");
      const imports = [...css.matchAll(/@import\s+(?:url\()?["']?([^"')]+)["']?\)?/gi)];
      for (const m of imports) {
        const ref = m[1].trim();
        if (!ref.startsWith("http://") && !ref.startsWith("https://")) {
          failures.push(`CSS ${path.relative(distDir, cssFile)}: unresolved @import "${ref}"`);
        }
      }
    }

    const htmlFiles = distFiles.filter((f) => f.endsWith(".html"));
    const checkedAssets = new Set();
    for (const htmlFile of htmlFiles) {
      const html = fs.readFileSync(htmlFile, "utf8");
      for (const m of html.matchAll(/\b(?:src|href)="(\/(?:assets\/|favicon|apple-touch-icon|og-image)[^"?#]*)/g)) {
        const assetPath = m[1];
        if (checkedAssets.has(assetPath)) continue;
        checkedAssets.add(assetPath);
        const full = path.join(distDir, assetPath.replace(/^\/+/, ""));
        if (!fs.existsSync(full)) {
          failures.push(`HTML ${path.relative(distDir, htmlFile)}: missing local asset ${assetPath}`);
        }
      }
    }

    if (failures.length > 0) {
      console.error(`[audit-snippets] FAILED (${failures.length} issue(s) across ${checked} snippet(s)):`);
      for (const f of failures) console.error("  -", f);
      process.exit(1);
    }

    console.log(
      `[audit-snippets] PASS: ${checked} runnable snippet(s), ${cssFiles.length} CSS file(s), ${htmlFiles.length} HTML route(s), ${checkedAssets.size} local asset(s) verified.`
    );
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
}

main().catch((err) => {
  console.error("[audit-snippets] fatal:", err);
  process.exit(1);
});

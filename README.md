<p align="center">
  <img src="./docs/logo_dark.svg#gh-dark-mode-only" width="144" alt="uptrans logo" />
  <img src="./docs/logo_light.svg#gh-light-mode-only" width="144" alt="uptrans logo" />
</p>

<h1 align="center">uptrans</h1>

<p align="center">
  Multi-target Web (ES2022/JSX), Android (Java SDK &amp; JNI), and iOS (Swift &amp; Mach-O) transpiler and web bundler for <a href="https://uplang.dev">up</a>.
</p>

<p align="center">
  <a href="https://github.com/KennethanCeyer/uptrans/actions/workflows/ci.yml"><img src="https://img.shields.io/github/actions/workflow/status/KennethanCeyer/uptrans/ci.yml?branch=main&style=flat&label=CI&labelColor=222222" alt="CI" /></a>
  <a href="https://github.com/KennethanCeyer/uptrans/releases"><img src="https://img.shields.io/github/v/release/KennethanCeyer/uptrans?style=flat&label=release&labelColor=222222&color=555555" alt="Release" /></a>
  <a href="./LICENSE"><img src="https://img.shields.io/github/license/KennethanCeyer/uptrans?style=flat&label=license&labelColor=222222&color=555555" alt="License" /></a>
  <a href="https://uptrans.uplang.dev"><img src="https://img.shields.io/badge/docs-uptrans.uplang.dev-555555?style=flat&labelColor=222222" alt="Docs" /></a>
</p>

<p align="center">
  <img src="./docs/assets/demo_dark.svg#gh-dark-mode-only" width="680" alt="uptrans transpiler and web bundler demo" />
  <img src="./docs/assets/demo_light.svg#gh-light-mode-only" width="680" alt="uptrans transpiler and web bundler demo" />
</p>

`uptrans` compiles `.up` and `.upx` codebases into production **Web** bundles (ES2022, React 19 JSX, Source Map v3), **Android** Java 8 Activities and native JNI bridges, and **iOS** Swift 5.9 controllers and Mach-O C-ABI packages. For running `.up` scripts directly on a JIT/Bytecode VM, see [`upx`](https://upx.uplang.dev).

## Install

Install the latest prebuilt release (SHA-256 verified, with automatic source fallback on platforms without a prebuilt binary):

```bash
curl -fsSL https://raw.githubusercontent.com/KennethanCeyer/uptrans/main/install.sh | sh
```

Or download a standalone binary directly from [GitHub Releases](https://github.com/KennethanCeyer/uptrans/releases).

<details>
<summary>Other install options (wget, pin version, build from source)</summary>

With `wget` or a pinned release:

```bash
wget -qO- https://raw.githubusercontent.com/KennethanCeyer/uptrans/main/install.sh | sh
curl -fsSL https://raw.githubusercontent.com/KennethanCeyer/uptrans/main/install.sh | UPTRANS_VERSION=v0.2.0 sh
```

Build manually from source with standalone [`up` v0.3.0](https://uplang.dev):

```bash
git clone --depth 1 --branch v0.3.0 https://github.com/KennethanCeyer/up.git
git clone --depth 1 https://github.com/KennethanCeyer/upx.git
git clone --depth 1 https://github.com/KennethanCeyer/uptrans.git
cd uptrans
UP_PATH=src:plugins/dts:plugins/jsx:plugins/js_interop:plugins/web_assets:../upx/src:../up/src \
  up build -O3 -o ~/.local/bin/uptrans src/main.up
```

</details>

## Quick Start

Transpile and bundle Web apps, Android Activities/JNI libraries, or iOS Swift/Mach-O modules from one CLI:

```bash
# Web: transpile to ES2022 or bundle a .upx React app
uptrans emit-js src/app.up -o dist/app.js --sourcemap
uptrans web bundle src/main.upx -o dist --sourcemap --minify --html index.html

# Android: transpile Activity to Java 8 or generate a Gradle + JNI bridge
uptrans emit-java examples/android_sdk/SdkDemoActivity.up \
  --package dev.uplang.sdkdemo --android -o build/SdkDemoActivity.java
uptrans android bridge examples/native_bridge/calc_engine.up \
  --package dev.uplang.calc --lib calcengine --gradle -o build/android-calc

# iOS: transpile UIKit to Swift 5.9 or generate an SPM Mach-O C-ABI bridge
uptrans emit-swift examples/ios_sdk/ProfileViewController.up -o build/ProfileViewController.swift
uptrans ios bridge examples/native_bridge/calc_engine.up --module CalcEngine --spm -o build/ios-calc
```

## Targets

| Target | Commands | Outputs | Guide |
| --- | --- | --- | --- |
| **Web / Node.js** | `emit-js`, `web bundle`, `check`, `lsp` | ES2022 `.js`, `.js.map`, CSS/SVG bundles | [uptrans.uplang.dev](https://uptrans.uplang.dev/docs/emit-js) |
| **Android** | `emit-java --android`, `android bridge --gradle` | Java 8 Android SDK, JNI `_jni.ll` + `.so`, Gradle/Kotlin | [Android Interop](./docs/android_interop.md) |
| **iOS** | `emit-swift`, `ios bridge --spm` | Swift 5.9 UIKit/SwiftUI, `UpBridge.h`, Mach-O `.a`, SPM | [iOS Interop](./docs/ios_interop.md) |

<p align="center">
  <img src="./docs/assets/ecosystem_arch_dark.svg#gh-dark-mode-only" width="840" alt="uptrans multi-target architecture" />
  <img src="./docs/assets/ecosystem_arch_light.svg#gh-light-mode-only" width="840" alt="uptrans multi-target architecture" />
</p>

## Showcase

Browse live Android 14, iOS 18 Simulator, React 19, and Next.js demos at **[uptrans.uplang.dev/gallery](https://uptrans.uplang.dev/gallery)**.

<p align="center">
  <img src="./docs/assets/gallery_ios_todo.webp" width="220" alt="iPhone 16 Pro Simulator capture of TodoViewController" />
  &nbsp;&nbsp;&nbsp;
  <img src="./docs/assets/ios_sdk_demo.webp" width="220" alt="iPhone 16 Pro Simulator capture of ProfileViewController" />
  &nbsp;&nbsp;&nbsp;
  <img src="./docs/assets/gallery_ios_focus.webp" width="220" alt="iPhone 16 Pro Simulator capture of FocusSession" />
</p>

## Web Bundler Benchmarks

Measured on an isolated ephemeral **GCP `n2-standard-8` (Intel Ice Lake Xeon @ 2.60 GHz, 8 vCPU, 31.3 GiB RAM, Ubuntu 24.04.5 LTS, OS page caches dropped; [run 50139539527](https://github.com/KennethanCeyer/up/actions/runs/50139539527))** across a realistic 200-module multi-edge DAG with runtime seed (no static constant-folding cheat), CSS + inline SVG assets, Source Map v3, and minification (median of 7 cold runs after 2 warmups, identical Node.js verified output `144151`):

<p align="center">
  <img src="./docs/assets/bench_bundler_dark.svg#gh-dark-mode-only" width="820" alt="uptrans web bundler vs Bun, esbuild, Vite, Rollup, and Webpack on GCP n2-standard-8" />
  <img src="./docs/assets/bench_bundler_light.svg#gh-light-mode-only" width="820" alt="uptrans web bundler vs Bun, esbuild, Vite, Rollup, and Webpack on GCP n2-standard-8" />
</p>

| Bundler | Cold Time (ms) | Peak RSS (MB) | Bundle Size (B) | Scope |
| --- | ---: | ---: | ---: | --- |
| **`uptrans web bundle`** | **14.29** | **5.9** | **19,215** | Parallel `.up` type-check + ES2022 transpile + scope-hoist minify + CSS/SVG + Source Map v3 |
| Bun build (`1.4.5`) | 14.53 | 21.6 | 22,581 | Parallel Zig JS + CSS bundler |
| esbuild (`0.28.2`) | 28.74 | 20.5 | 20,965 | Parallel Go JS + CSS bundler |
| Vite 8 (`8.4.4`) | 223.15 | 161.9 | 31,330 | Rolldown + esbuild library build with CSS extraction |
| Rollup 5 (`5.0.2`) | 582.79 | 128.7 | 39,323 | Node.js ESM bundler + sourcemap |
| Webpack 5 | 931.59 | 198.7 | 19,604 | Node.js production mode + source-map |

## Documentation

| Guide | What it covers |
| --- | --- |
| [Android Ecosystem Interop](./docs/android_interop.md) | `emit-java`, `android bridge`, SDK mappings, Gradle AAR, and Jetpack Compose |
| [iOS Ecosystem Interop](./docs/ios_interop.md) | `emit-swift`, `ios bridge`, Mach-O cross-compilation, SPM, and XCFramework |
| [VS Code Extension](https://github.com/KennethanCeyer/up/blob/main/docs/editors/vscode.md) | Marketplace install (`kennethceyer.up-lang`) and `uptrans lsp` setup |
| [Contributing Guide](./docs/contributing.md) | Architecture overview, adding emitters, and running the test suite |

## License

Apache-2.0. See [LICENSE](./LICENSE).

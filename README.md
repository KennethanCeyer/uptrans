<p align="center">
  <img src="./docs/logo_dark.svg#gh-dark-mode-only" width="144" alt="uptrans logo" />
  <img src="./docs/logo_light.svg#gh-light-mode-only" width="144" alt="uptrans logo" />
</p>

<h1 align="center">uptrans</h1>

<p align="center">
  Isomorphic Web (ES2022/JSX), Android (Java SDK &amp; Native JNI), and iOS (Swift &amp; Mach-O C-ABI) transpiler and ecosystem bridge for <code>up</code>.
</p>

<p align="center">
  <a href="https://github.com/KennethanCeyer/uptrans/actions/workflows/ci.yml"><img src="https://img.shields.io/github/actions/workflow/status/KennethanCeyer/uptrans/ci.yml?branch=main&style=flat&label=CI&labelColor=222222" alt="CI" /></a>
  <a href="./LICENSE"><img src="https://img.shields.io/github/license/KennethanCeyer/uptrans?style=flat&label=license&labelColor=222222&color=555555" alt="License" /></a>
  <a href="https://github.com/KennethanCeyer/up"><img src="https://img.shields.io/badge/built%20with-up%20LLVM%2018-555555?style=flat&labelColor=222222" alt="Built with up LLVM 18" /></a>
</p>

<p align="center">
  <img src="./docs/assets/ecosystem_arch_dark.svg#gh-dark-mode-only" width="880" alt="uptrans multi-target ecosystem architecture" />
  <img src="./docs/assets/ecosystem_arch_light.svg#gh-light-mode-only" width="880" alt="uptrans multi-target ecosystem architecture" />
</p>

`uptrans` connects [up](https://github.com/KennethanCeyer/up) codebases directly to existing **Web**, **Android**, and **iOS** ecosystems without rewriting application logic or abandoning platform SDKs:

- **Web (`emit-js`, `web bundle`)**: Compiles `.up` and `.upx` JSX into ES2022 JavaScript with VLQ Source Map v3, `.d.ts` / `.up.d.type` type-checking, and zero-dependency browser bundling.
- **Android (`emit-java`, `android bridge`)**: Transpiles `.up` classes and Android `Activity` subclasses into Java 8+ calling `android.*` / `androidx.*` SDKs directly, and generates `public static native` JNI bridges, pure LLVM 18 IR JNI thunks (`_jni.ll`), Android SDK adapters (`SharedPreferences`, `Toast`, `Intent`, `ClipboardManager`, `Build`, `Log`), Gradle `build.gradle.kts` modules, and Kotlin/Jetpack Compose wrappers.
- **iOS (`emit-swift`, `ios bridge`)**: Transpiles `.up` into Swift 5.9+ with `UIKit`/`SwiftUI`/`Foundation` imports and native `extension` lowering, and generates `UpBridge.h`, `module.modulemap`, pure LLVM 18 IR Mach-O C-ABI thunks (`_ios.ll`), `ObservableObject` Swift bridges, and Swift Package Manager (`Package.swift`) layouts.

For running `.up` scripts directly on a native x86-64 JIT and Bytecode VM, see [upx](https://github.com/KennethanCeyer/upx).

## Showcase Gallery

Browse verified apps authored in `.up` and `.upx` with real Android 14 emulator captures, real iOS 18 iPhone 16 Pro Simulator captures, and React 19 / Next.js browser builds at **[uptrans.uplang.dev/gallery](https://uptrans.uplang.dev/gallery)**:

- **Android Tasks (Light & Dark UI Kit)**: [`examples/android_todo/TodoActivity.up`](./examples/android_todo/TodoActivity.up) — 17 KB signed Android 14 APK (`uptrans emit-java --android`)
- **iOS Tasks & Focus Timer (Light & Dark UIKit)**: [`examples/ios_todo/TodoViewController.up`](./examples/ios_todo/TodoViewController.up), [`examples/ios_focus/FocusSession.up`](./examples/ios_focus/FocusSession.up), and [`examples/ios_sdk/ProfileViewController.up`](./examples/ios_sdk/ProfileViewController.up) — live iOS 18 Simulator captures (`uptrans emit-swift`)
- **React 19 Sprint Board**: [`examples/react_tasks/App.upx`](./examples/react_tasks/App.upx) — zero-dep monochrome board (`uptrans web bundle`)
- **Next.js Edge Telemetry**: [`examples/nextjs_telemetry/page.upx`](./examples/nextjs_telemetry/page.upx) + [`metrics.up`](./examples/nextjs_telemetry/metrics.up) (`uptrans emit-js --sourcemap`)

## Target & Ecosystem Matrix

| Target | CLI Command | Primary Outputs | Native Binary Link | Ecosystem Integration | Guide |
| --- | --- | --- | --- | --- | --- |
| **Web / Node.js** | `uptrans emit-js`, `uptrans web bundle` | `.js`, `.js.map`, `.css`, HTML bundle | n/a (ES2022 / React 19 JSX) | `node_modules`, TypeScript `.d.ts`, React, Vite/Webpack replacement | [Quick Start](#quick-start) |
| **Android (Java SDK)** | `uptrans emit-java --android` | `.java` (Java 8+, Android API 24+) | `javac` + `d8 --release` + `aapt2` | Direct `android.app.Activity`, `SharedPreferences`, `Toast`, `Intent`, `View`, lambdas | [Android Interop Guide](./docs/android_interop.md) |
| **Android (Native JNI)** | `uptrans android bridge --gradle` | `*Bridge.java`, `*Sdk.java`, `*_jni.ll`, `build.gradle.kts`, `*Client.kt` | `UP_EXTRA_IR=*_jni.ll up build --shared --target aarch64-linux-android` | `public static native` JNI symbols in `lib*.so`, Android Studio AAR, Kotlin, Jetpack Compose | [Android Interop Guide](./docs/android_interop.md) |
| **iOS (Swift SDK)** | `uptrans emit-swift` | `.swift` (Swift 5.9+, iOS 15+) | Xcode / `swiftc` | Direct `UIKit`, `SwiftUI`, `Foundation`, `UserDefaults`, `UIDevice`, Swift `extension`s | [iOS Interop Guide](./docs/ios_interop.md) |
| **iOS (Mach-O C-ABI)** | `uptrans ios bridge --spm` | `UpBridge.h`, `module.modulemap`, `*Bridge.swift`, `*_ios.ll`, `Package.swift` | `UP_EXTRA_IR=*_ios.ll up build --target aarch64-apple-ios` | Zero-leak Mach-O `arm64`/`x86_64` `.a` & `.xcframework`, SwiftUI, UIKit, SPM | [iOS Interop Guide](./docs/ios_interop.md) |

## Quick Start

Build `uptrans` from source inside the `up` workspace:

```bash
UP_PATH=src:plugins/dts:plugins/jsx:plugins/js_interop:plugins/web_assets:../upx/src:../src \
  up build -O3 -o ~/.local/bin/uptrans src/main.up
```

Common workflows across Web, Android, and iOS:

```bash
# 1. Web: transpile and bundle a .upx app
uptrans emit-js src/app.up -o dist/app.js --sourcemap
uptrans web bundle src/main.upx -o dist --sourcemap --minify --html index.html

# 2. Android: transpile an Android SDK Activity to Java 8
uptrans emit-java examples/android_sdk/SdkDemoActivity.up \
  --package dev.uplang.sdkdemo --android -o build/SdkDemoActivity.java

# 3. Android: generate native JNI bridge + LLVM JNI thunks + Android SDK adapter + Gradle module
uptrans android bridge examples/native_bridge/calc_engine.up \
  --package dev.uplang.calc --lib calcengine --gradle -o build/android-calc

# 4. iOS: transpile a UIKit controller to Swift 5.9 and generate a native SPM Mach-O bridge
uptrans emit-swift examples/ios_sdk/ProfileViewController.up -o build/ProfileViewController.swift
uptrans ios bridge examples/native_bridge/calc_engine.up --module CalcEngine --spm -o build/ios-calc
```

## Android SDK & Native JNI Preview

<p align="center">
  <img src="./docs/assets/android_java_preview_dark.svg#gh-dark-mode-only" width="880" alt="uptrans emit-java Android SDK preview" />
  <img src="./docs/assets/android_java_preview_light.svg#gh-light-mode-only" width="880" alt="uptrans emit-java Android SDK preview" />
</p>

Every exported primitive/string function in a `.up` module also compiles into a real `public static native` JNI symbol in `lib*.so` (zero C files, zero leaks via `@up_scope_enter`/`@up_scope_exit`):

```bash
uptrans android bridge examples/native_bridge/calc_engine.up \
  --package dev.uplang.calc --lib calcengine --gradle -o /tmp/android-calc

UP_EXTRA_IR=/tmp/android-calc/CalcEngine_jni.ll \
  up build --shared -O2 --target aarch64-linux-android \
  -o /tmp/android-calc/src/main/jniLibs/arm64-v8a/libcalcengine.so \
  examples/native_bridge/calc_engine.up
```

Verified exported symbols (`nm -D libcalcengine.so`):

```text
T Java_dev_uplang_calc_CalcEngineBridge_computeTax
T Java_dev_uplang_calc_CalcEngineBridge_formatReceipt
T Java_dev_uplang_calc_CalcEngineBridge_isDiscountEligible
```

See the full [Android Ecosystem Interop Guide](./docs/android_interop.md) for SDK API tables, Gradle/AAR integration, Kotlin/Jetpack Compose examples, and JNI type mappings.

## iOS Swift & Mach-O C-ABI Preview

<p align="center">
  <img src="./docs/assets/ios_swift_preview_dark.svg#gh-dark-mode-only" width="880" alt="uptrans emit-swift iOS preview" />
  <img src="./docs/assets/ios_swift_preview_light.svg#gh-light-mode-only" width="880" alt="uptrans emit-swift iOS preview" />
</p>

<p align="center">
  <img src="./docs/assets/gallery_ios_todo.webp" width="240" alt="Animated iPhone 16 Pro Simulator capture of TodoViewController in Light and Dark themes" />
  &nbsp;&nbsp;&nbsp;&nbsp;
  <img src="./docs/assets/ios_sdk_demo.webp" width="240" alt="Animated iPhone 16 Pro Simulator capture of ProfileViewController with UserDefaults persistence" />
  &nbsp;&nbsp;&nbsp;&nbsp;
  <img src="./docs/assets/gallery_ios_focus.webp" width="240" alt="Animated iPhone 16 Pro Simulator capture of FocusSession timer" />
</p>

```bash
uptrans ios bridge examples/native_bridge/calc_engine.up --module CalcEngine --spm -o /tmp/ios-calc

UP_EXTRA_IR=/tmp/ios-calc/CalcEngine_ios.ll \
  up build -O2 --target aarch64-apple-ios \
  -o /tmp/ios-calc/libcalcengine_arm64.a examples/native_bridge/calc_engine.up
```

See the full [iOS Ecosystem Interop Guide](./docs/ios_interop.md) for Mach-O cross-compilation from Linux and macOS, SwiftUI/UIKit hosting, SPM integration, and XCFramework packaging.

## Web Bundler Demo & Benchmarks

<p align="center">
  <img src="./docs/assets/demo_dark.svg#gh-dark-mode-only" width="680" alt="uptrans transpiler and web bundler demo" />
  <img src="./docs/assets/demo_light.svg#gh-light-mode-only" width="680" alt="uptrans transpiler and web bundler demo" />
</p>

Cold bundle time across 50 interconnected modules with CSS, inline SVG assets, and Source Map v3 (median of 5 runs after warmup):

<p align="center">
  <img src="./docs/assets/bench_bundler_dark.svg#gh-dark-mode-only" width="860" alt="uptrans web bundler vs Webpack 5 and Vite 6" />
  <img src="./docs/assets/bench_bundler_light.svg#gh-light-mode-only" width="860" alt="uptrans web bundler vs Webpack 5 and Vite 6" />
</p>

| Bundler (50 modules + CSS + SVG + Source Map v3) | Cold Time (ms) | Relative Speed |
| --- | ---: | ---: |
| `uptrans web bundle` | 17.10 | 1.0x |
| Webpack 5 | 864.50 | 50.6x slower |
| Vite 6 | 1145.54 | 67.0x slower |

## Documentation & Contributor Onboarding

| Guide | Audience | What You Will Find |
| --- | --- | --- |
| [Android Ecosystem Interop](./docs/android_interop.md) | Android / Kotlin / Java developers | `emit-java`, `android bridge`, Android SDK mapping tables, native JNI thunks, Gradle AAR, Jetpack Compose |
| [iOS Ecosystem Interop](./docs/ios_interop.md) | iOS / Swift / UIKit / SwiftUI developers | `emit-swift`, `ios bridge`, Mach-O cross-compilation, `UpBridge.h`, SPM, XCFramework |
| [VS Code Extension](https://github.com/KennethanCeyer/up/blob/main/docs/editors/vscode.md) | `.up` and `.upx` editor users | Marketplace install (`kennethceyer.up-lang`), `uptrans lsp` configuration, `.vsix` packaging |
| [Contributing Guide](./docs/contributing.md) | New and returning contributors | Architecture map, shared AST walkthrough, adding emitters/SDK adapters, test & coverage commands, PR checklist |

## Testing

Run the full Web, JSX, `.d.ts`, LSP, Android Java/JNI, and iOS Swift/C-ABI test suite:

```bash
UP_PATH=src:plugins/dts:plugins/jsx:plugins/js_interop:plugins/web_assets:../upx/src:../src \
  up test tests/
```

## License

Apache-2.0. See [LICENSE](./LICENSE).

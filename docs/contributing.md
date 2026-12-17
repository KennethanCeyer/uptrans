# Contributing to `uptrans`

Thank you for contributing to `uptrans`. This guide explains how the codebase is structured, how it shares the compiler frontend with `up` and `upx`, and how to build, test, lint, and add new target emitters or SDK adapters.

## Repository Layout

`uptrans` is written in pure `up` and reuses the shared lexer, AST, diagnostics, and parser modules from the parent `up` and sibling `upx` repositories:

```text
uptrans/
  src/
    main.up            CLI entrypoint
    cli.up             Command routing (emit-js, emit-java, emit-swift, android bridge, ios bridge, web bundle, check, lsp)
    js_emit.up         ES2022 JavaScript emitter with Source Map v3 tracking
    java_emit.up       Java 8+ / Android SDK transpiler
    android_bridge.up  Android JNI bridge, LLVM 18 _jni.ll thunk, Android SDK adapter, and Gradle/Kotlin generator
    swift_emit.up      Swift 5.9+ / iOS SDK transpiler
    ios_bridge.up      iOS C-ABI header, modulemap, LLVM 18 _ios.ll thunk, Swift bridge, and SPM generator
    bundler.up         Zero-dependency browser bundler
    npm_linker.up      node_modules package.json exports and CommonJS resolver
    sourcemap.up       VLQ Source Map v3 builder
    ui_dsl.up          Pure-up HTML receiver UI DSL
    uptrans_lsp.up     Language Server Protocol implementation
    web_runtime.up     On-demand JS concurrency & runtime helpers
  plugins/
    dts/               TypeScript .d.ts type declaration loader
    jsx/               .upx JSX parser and React 19 lowering
    js_interop/        Cross-module .up.d.type + .d.ts type resolution
    web_assets/        CSS and SVG asset processor
  examples/
    android_sdk/       Runnable Android SDK Activity example (.up -> Java 8 -> APK)
    ios_sdk/           iOS UIKit ViewController example (.up -> Swift 5.9)
    native_bridge/     Shared .up library exported as native Android JNI (.so) and iOS Mach-O (.a)
  tests/               Unit, integration, CLI, and coverage test suites
  docs/                Interop guides, contributor docs, and monochrome SVG asset renderer
```

## Development Setup

1. Ensure standalone `up` (`v0.3.0`, pinned in `upkg.toml` under `[toolchain]`) is installed on `PATH` and you are inside the `up` workspace containing `src/`, `upx/`, and `uptrans/`.
2. Build `uptrans` locally (`-O3`):

```bash
cd uptrans
UP_PATH=src:plugins/dts:plugins/jsx:plugins/js_interop:plugins/web_assets:../upx/src:../src \
  up build -O3 -o ~/.local/bin/uptrans src/main.up
```

3. Run all tests and coverage (`>=95%` gate + automatic 0-byte leak checks):

```bash
UP_PATH=src:plugins/dts:plugins/jsx:plugins/js_interop:plugins/web_assets:../upx/src:../src \
  up test --coverage --min-coverage 95 --no-cache tests/
```

4. Lint `.up` sources and tests:

```bash
UP_PATH=src:plugins/dts:plugins/jsx:plugins/js_interop:plugins/web_assets:../upx/src:../src \
  up lint src/ plugins/ tests/
```

## How to Add a New Target Emitter or Ecosystem Adapter

1. **Reuse `UsParser` (`upx_parser.up`) and `UsNode` (`upx_ast.up`)**: Do not duplicate parsing logic. Parse any `.up` / `.upx` source with `p = UsParser(src, file); p.parseProgram()`.
2. **Create a focused emitter module under `src/`**: Follow the pattern of `src/java_emit.up` and `src/swift_emit.up` (a result class + emitter class + top-level entry function `uptransEmit<Target>`).
3. **Wire the CLI subcommand in `src/cli.up`**: Update `uptransUsage()` and `uptransRunCli()` with clear flags and exit codes.
4. **Add end-to-end verification tests under `tests/`**:
   - Test both syntax lowering (classes, methods, receivers, `match`, string interpolation, concurrency) and real downstream toolchain compilation when available (`node`, `javac`, `d8`, `zig cc`).
5. **Update documentation and visuals**:
   - Keep all repository code, comments, and docs in clear, concise English.
   - Regenerate monochrome Light (`#ffffff`) and Dark (`#000000`) SVG visuals via `up run docs/render_assets.up` whenever updating architecture diagrams or previews.

## Coding Conventions & PR Checklist

- Identifiers: `camelCase` for functions, variables, and methods; `PascalCase` for classes and enums.
- Zero emojis and zero drop shadows in SVG documentation assets; verify Light and Dark mode legibility.
- Before opening a pull request, confirm:
  - `up test tests/` passes with 0 failures and maintains high line coverage.
  - `up lint` reports 0 errors on all changed `.up` files.
  - Android bridge changes still compile cleanly against `android-34/android.jar` with `javac -source 8 -target 8`.
  - iOS bridge changes still cross-compile cleanly with `up build --target aarch64-apple-ios`.

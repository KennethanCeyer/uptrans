<p align="center">
  <img src="./docs/logo.svg" width="128" alt="uptrans logo" />
</p>

<h1 align="center">uptrans</h1>

<p align="center">
  An ES2022 transpiler, <code>.upx</code> JSX compiler, and zero-dependency web bundler for <code>up</code>.
</p>

<p align="center">
  <a href="https://github.com/KennethanCeyer/uptrans/actions/workflows/ci.yml"><img src="https://img.shields.io/github/actions/workflow/status/KennethanCeyer/uptrans/ci.yml?branch=main&style=flat&label=CI&labelColor=222222" alt="CI" /></a>
  <a href="./LICENSE"><img src="https://img.shields.io/github/license/KennethanCeyer/uptrans?style=flat&label=license&labelColor=222222&color=555555" alt="License" /></a>
  <a href="https://github.com/KennethanCeyer/up"><img src="https://img.shields.io/badge/built%20with-up%20LLVM%2018-555555?style=flat&labelColor=222222" alt="Built with up LLVM 18" /></a>
</p>

<p align="center">
  <img src="./docs/assets/demo_dark.svg#gh-dark-mode-only" width="680" alt="uptrans transpiler and web bundler demo" />
  <img src="./docs/assets/demo_light.svg#gh-light-mode-only" width="680" alt="uptrans transpiler and web bundler demo" />
</p>

<p align="center">
  <sub>Transpiling a <code>.up</code> file to ES2022 with Source Map v3, bundling into a minified web output, and running it on Node.js. Recorded with <a href="https://github.com/KennethanCeyer/termrec">termrec</a>.</sub>
</p>

`uptrans` compiles [up](https://github.com/KennethanCeyer/up) and `.upx` JSX projects to ES2022 JavaScript with VLQ Source Map v3, and bundles browser applications including `node_modules`, CSS, fonts, and SVG assets without `esbuild`, Webpack, or Rollup.

For running `.up` scripts natively on a Bytecode VM, see [upx](https://github.com/KennethanCeyer/upx).

## Quick Start

Build `uptrans` from source inside the `up` repository workspace:

```bash
UP_PATH=src:plugins/dts:plugins/jsx:plugins/js_interop:plugins/web_assets:../upx/src:../src \
  up build -O3 -o ~/.local/bin/uptrans src/main.up
```

Transpile a `.up` file or directory to ES2022 JavaScript with Source Map v3:

```bash
uptrans emit-js src/app.up -o dist/app.js --sourcemap
uptrans emit-js src -o dist --sourcemap
```

Bundle a browser application with CSS, assets, and `node_modules`:

```bash
uptrans web bundle src/main.upx -o dist --sourcemap --minify --html index.html --public-dir public
```

Type-check `.up` and `.upx` modules along with `.d.ts` declarations:

```bash
uptrans check src/
```

## Examples

### Compiling `.up` to JavaScript

```up
func int.cube() -> int => this * this * this

func main() {
    print((4).cube())
}
```

Emit and run the JavaScript output:

```bash
uptrans emit-js main.up -o main.mjs --no-sourcemap
node main.mjs
```

### Receiver UI DSL Without JSX

Build escaped HTML trees directly in pure `.up`:

```up
import uiRoot from ui_dsl

func renderCard(title: str) -> str {
    card = uiRoot("section", "card").attr("id", "hero")
    hdr = card.div("card-header")
    hdr.span("title", title)
    hdr.button("btn-primary", "Run").attr("type", "button")
    return card.renderHtml()
}
```

## Benchmarks

Cold bundle time on 50 interconnected modules with CSS, inline SVG assets, and Source Map v3 (median of 5 runs after warmup):

<p align="center">
  <img src="./docs/assets/bench_bundler_dark.svg#gh-dark-mode-only" width="860" alt="uptrans web bundler vs Webpack 5 and Vite 6" />
  <img src="./docs/assets/bench_bundler_light.svg#gh-light-mode-only" width="860" alt="uptrans web bundler vs Webpack 5 and Vite 6" />
</p>

| Bundler (50 modules + CSS + SVG + Source Map v3) | Cold Time (ms) | Relative Speed |
| --- | ---: | ---: |
| `uptrans web bundle` | 17.10 | 1.0x |
| Webpack 5 | 864.50 | 50.6x slower |
| Vite 6 | 1145.54 | 67.0x slower |

Reproduce locally from [`benchmarks/`](./benchmarks/):

```bash
python3 benchmarks/run.py && python3 benchmarks/render_charts.py
```

## Testing

Run the transpiler and bundler test suite:

```bash
UP_PATH=src:plugins/dts:plugins/jsx:plugins/js_interop:plugins/web_assets:../upx/src:../src \
  up test tests/
```

## License

Apache-2.0. See [LICENSE](./LICENSE).

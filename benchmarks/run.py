#!/usr/bin/env python3
"""Reproducible web bundler benchmark runner for uptrans vs Webpack 5 and Vite 6."""
import json
import os
import shutil
import statistics
import subprocess
import tempfile
import time
from pathlib import Path

ROOT = Path(__file__).resolve().parent
UPTRANS_BIN = shutil.which("uptrans") or str(Path.home() / ".local/bin/uptrans")
WEBPACK_BIN = shutil.which("webpack") or "/tmp/upx_bench_tools/node_modules/.bin/webpack"
VITE_BIN = shutil.which("vite") or "/tmp/upx_bench_tools/node_modules/.bin/vite"


def measure(cmd, runs=5, warmup=1, cwd=None):
    env = os.environ.copy()
    env["NO_COLOR"] = "1"
    out0 = None
    for _ in range(warmup):
        r = subprocess.run(cmd, cwd=cwd, env=env, capture_output=True, text=True, timeout=60)
        if r.returncode != 0:
            raise RuntimeError(f"failed: {cmd}\n{r.stdout}\n{r.stderr}")
        out0 = r.stdout.strip()
    times = []
    for _ in range(runs):
        t0 = time.perf_counter()
        r = subprocess.run(cmd, cwd=cwd, env=env, capture_output=True, text=True, timeout=60)
        dt = (time.perf_counter() - t0) * 1000.0
        if r.returncode != 0:
            raise RuntimeError(f"failed: {cmd}\n{r.stdout}\n{r.stderr}")
        times.append(dt)
    return round(statistics.median(times), 2), out0


def run_bundler_suite():
    results = {}
    with tempfile.TemporaryDirectory(prefix="uptrans_wb_bench_") as td:
        td_p = Path(td)
        us_src = td_p / "us_proj" / "src"
        js_src = td_p / "js_proj" / "src"
        us_src.mkdir(parents=True)
        js_src.mkdir(parents=True)

        svg = "<!-- icon --><svg xmlns='http://www.w3.org/2000/svg' width='24' height='24'><circle cx='12' cy='12' r='10'/></svg>"
        css = "/* bench */\n.badge { background: url('./icon.svg'); color: #111; padding: 8px; }\n"
        (us_src / "icon.svg").write_text(svg)
        (us_src / "style.css").write_text(css)
        (js_src / "icon.svg").write_text(svg)
        (js_src / "style.css").write_text(css)

        num_mods = 50
        for i in range(num_mods):
            if i == 0:
                (us_src / f"m{i}.up").write_text(f"export func calc{i}(x: int) -> int {{ return x + {i + 1} }}\n")
                (js_src / f"m{i}.js").write_text(f"export function calc{i}(x) {{ return x + {i + 1}; }}\n")
            else:
                (us_src / f"m{i}.up").write_text(
                    f"import {{ calc{i-1} }} from './m{i-1}'\nexport func calc{i}(x: int) -> int {{ return calc{i-1}(x) + {i + 1} }}\n"
                )
                (js_src / f"m{i}.js").write_text(
                    f"import {{ calc{i-1} }} from './m{i-1}.js';\nexport function calc{i}(x) {{ return calc{i-1}(x) + {i + 1}; }}\n"
                )

        (us_src / "entry.up").write_text(
            f"import './style.css'\nimport {{ calc{num_mods-1} }} from './m{num_mods-1}'\nconsole.log(calc{num_mods-1}(10))\n"
        )
        (js_src / "entry.js").write_text(
            f"import {{ calc{num_mods-1} }} from './m{num_mods-1}.js';\nconsole.log(calc{num_mods-1}(10));\n"
        )

        us_out = td_p / "us_dist" / "bundle.js"
        ms_ut, _ = measure([UPTRANS_BIN, "web", "bundle", str(us_src / "entry.up"), "-o", str(us_out), "--sourcemap", "--minify"], runs=5, warmup=1)
        out_ut = subprocess.run(["node", str(us_out)], capture_output=True, text=True, check=True).stdout.strip()
        ut_size = us_out.stat().st_size
        results["uptrans web bundle"] = {"time_ms": ms_ut, "bundle_bytes": ut_size, "output": out_ut}
        print(f"[bundler 50 mods] uptrans web bundle  : {ms_ut:8.2f} ms  ({ut_size} B, out={out_ut})")

        if Path(WEBPACK_BIN).exists():
            wp_cfg = td_p / "js_proj" / "webpack.config.cjs"
            wp_out_dir = td_p / "wp_dist"
            wp_cfg.write_text(f"""
module.exports = {{
  mode: 'production',
  devtool: 'source-map',
  entry: './src/entry.js',
  output: {{ path: {json.dumps(str(wp_out_dir))}, filename: 'bundle.js' }},
}};
""")
            ms_wp, _ = measure([WEBPACK_BIN, "--config", str(wp_cfg)], runs=5, warmup=1, cwd=str(td_p / "js_proj"))
            out_wp = subprocess.run(["node", str(wp_out_dir / "bundle.js")], capture_output=True, text=True, check=True).stdout.strip()
            assert out_wp == out_ut
            wp_size = (wp_out_dir / "bundle.js").stat().st_size
            results["Webpack 5"] = {"time_ms": ms_wp, "bundle_bytes": wp_size, "output": out_wp}
            print(f"[bundler 50 mods] Webpack 5           : {ms_wp:8.2f} ms  ({wp_size} B, out={out_wp})")

        if Path(VITE_BIN).exists():
            vt_cfg = td_p / "js_proj" / "vite.config.mjs"
            vt_out = td_p / "vt_dist"
            vt_cfg.write_text(f"""
export default {{
  build: {{
    outDir: {json.dumps(str(vt_out))},
    sourcemap: true,
    lib: {{ entry: 'src/entry.js', formats: ['es'], fileName: () => 'bundle.js' }}
  }}
}};
""")
            ms_vt, _ = measure([VITE_BIN, "build", "--config", str(vt_cfg)], runs=5, warmup=1, cwd=str(td_p / "js_proj"))
            out_vt = subprocess.run(["node", str(vt_out / "bundle.js")], capture_output=True, text=True, check=True).stdout.strip()
            assert out_vt == out_ut
            vt_size = (vt_out / "bundle.js").stat().st_size
            results["Vite 6"] = {"time_ms": ms_vt, "bundle_bytes": vt_size, "output": out_vt}
            print(f"[bundler 50 mods] Vite 6              : {ms_vt:8.2f} ms  ({vt_size} B, out={out_vt})")

    return results


def main():
    data = {"bundler": run_bundler_suite()}
    out_json = ROOT / "results.json"
    out_json.write_text(json.dumps(data, indent=2) + "\n")
    print(f"\nSaved bundler benchmark results to {out_json}")


if __name__ == "__main__":
    main()

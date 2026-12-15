# Android Ecosystem Interop Guide

`uptrans` bridges isomorphic `up` modules into the existing Android ecosystem (Android SDK, Java 8+, Kotlin, Jetpack Compose, Gradle/AAR, and Android NDK) through two complementary models. You can use either model independently or combine them in the same Android Studio project.

<p align="center">
  <img src="./assets/android_java_preview_dark.svg#gh-dark-mode-only" width="880" alt="uptrans emit-java Android SDK preview" />
  <img src="./assets/android_java_preview_light.svg#gh-light-mode-only" width="880" alt="uptrans emit-java Android SDK preview" />
</p>

<p align="center">
  <img src="./assets/android_sdk_emulator.png" width="280" alt="SdkDemoActivity running live on Android 14 API 34 emulator with SharedPreferences persistence" />
</p>

<p align="center">
  <sub><code>SdkDemoActivity.up</code> transpiled via <code>uptrans emit-java --android</code>, packaged as a 16 KB APK, tapped twice, force-stopped, and relaunched on Android 14 (API 34) confirming <code>SharedPreferences</code> persistence (<code>Saved clicks: 2</code>) alongside <code>Build.MODEL</code> and <code>Toast</code>.</sub>
</p>

## Choosing Your Integration Model

| Integration Model | Command | Execution Engine | Best Suited For |
| --- | --- | --- | --- |
| **Model A: Direct Java / Android SDK Transpilation** | `uptrans emit-java <file.up> --android` | Android ART (JVM bytecode via `javac` + `d8`) | Writing Android `Activity`, `Fragment`, `BroadcastReceiver`, `Service`, or `View` glue directly against `android.*` and `androidx.*` SDK classes |
| **Model B: Native LLVM 18 `.so` + Typed `native` JNI Bridge** | `uptrans android bridge <file.up> --gradle` + `up build --shared` | Native LLVM 18 `-O2`/`-O3` (`arm64-v8a` + `x86_64`) + thin Java/Kotlin bridge | Compute-heavy logic, shared cross-platform state, zero-GC engines, and isomorphic `up_ui.up` screens embedded inside existing Kotlin/Compose/Java apps |

---

## Model A: Direct Android SDK Access (`uptrans emit-java`)

`uptrans emit-java` compiles `.up` source files into clean Java 8+ source compatible with Android API 24+ (`javac -source 8 -target 8 -classpath android.jar` and `d8 --release --min-api 24`).

### Complete Runnable Example (`SdkDemoActivity.up`)

Source: [`examples/android_sdk/SdkDemoActivity.up`](../examples/android_sdk/SdkDemoActivity.up)

```up
import Activity from "android.app.Activity"
import Context from "android.content.Context"
import SharedPreferences from "android.content.SharedPreferences"
import Build from "android.os.Build"
import Bundle from "android.os.Bundle"
import Button from "android.widget.Button"
import LinearLayout from "android.widget.LinearLayout"
import TextView from "android.widget.TextView"
import Toast from "android.widget.Toast"

class SdkDemoActivity : Activity {
    clicks: int = 0

    func onCreate(savedInstanceState: Bundle?) -> nil {
        super.onCreate(savedInstanceState)

        prefs = this.getSharedPreferences("up_sdk_demo", Context.MODE_PRIVATE)
        this.clicks = prefs.getInt("clicks", 0)

        root = LinearLayout(this)
        root.setOrientation(LinearLayout.VERTICAL)
        root.setPadding(48, 96, 48, 48)

        counter = TextView(this)
        counter.setText(`Saved clicks: ${this.clicks}`)
        root.addView(counter)

        btn = Button(this)
        btn.setText("Increment & Save to SharedPreferences")
        btn.setOnClickListener((v) => {
            this.clicks += 1
            prefs.edit().putInt("clicks", this.clicks).apply()
            counter.setText(`Saved clicks: ${this.clicks}`)
            Toast.makeText(this, `Saved click #${this.clicks}`, Toast.LENGTH_SHORT).show()
        })
        root.addView(btn)
        this.setContentView(root)
    }
}
```

Transpile and compile against the real Android 14 SDK (`android-34/android.jar`):

```bash
uptrans emit-java examples/android_sdk/SdkDemoActivity.up \
  --package dev.uplang.sdkdemo --android \
  -o build/dev/uplang/sdkdemo/SdkDemoActivity.java

javac -source 8 -target 8 -classpath "$ANDROID_SDK_ROOT/platforms/android-34/android.jar" \
  -d build/classes build/dev/uplang/sdkdemo/SdkDemoActivity.java

"$ANDROID_SDK_ROOT/build-tools/35.0.0/d8" --release --min-api 24 \
  --lib "$ANDROID_SDK_ROOT/platforms/android-34/android.jar" \
  --output build/dex build/classes/dev/uplang/sdkdemo/*.class
```

### Android SDK Feature Mapping Table

| `up` Construct | Emitted Java 8 / Android SDK Code | Notes |
| --- | --- | --- |
| `import Toast from "android.widget.Toast"` | `import android.widget.Toast;` | Supports `android.*`, `androidx.*`, `java.*`, `kotlin.*`, `com.*`, `org.*`, `dev.*` |
| `import Context, Intent from "android.content"` | `import android.content.Context;` + `import android.content.Intent;` | Named imports expand to explicit Java imports |
| `class Foo : Activity` | `public class Foo extends Activity` | Single-class files emit directly as the top-level public Java class |
| `func onCreate(saved: Bundle?) -> nil` | `@Override protected void onCreate(Bundle saved)` | Standard Android lifecycle methods receive `@Override` and `protected` visibility automatically |
| `LinearLayout(this)` | `new LinearLayout(this)` | Uppercase class/SDK constructors emit `new ...(...)` automatically |
| `(v) => { ... }` | `(v) -> { ... }` | Compatible with `View.OnClickListener`, `Runnable`, and functional SAM interfaces |
| `` `Click #${n}` `` | `("Click #" + (n))` | String interpolation lowers to Java concatenation |
| `a == b` (when `str`) | `Objects.equals(a, b)` | Prevents Java reference-equality bugs on `String` |
| `up expr` / `down flow` | `CompletableFuture.supplyAsync(...)` / `.join()` | Maps structured concurrency to standard JDK `CompletableFuture` |
| `func str.slug() -> str` | `public static String slug(String it)` | Receiver methods lower to static utility helpers |

---

## Model B: Native LLVM 18 `.so` + `public static native` JNI Bridge (`uptrans android bridge`)

When you want native LLVM 18 execution speed and zero garbage collection while staying first-class inside an existing Java, Kotlin, or Jetpack Compose Android app, run `uptrans android bridge`:

```bash
uptrans android bridge examples/native_bridge/calc_engine.up \
  --package dev.uplang.calc --lib calcengine --gradle \
  -o build/android-calc
```

### Generated Artifacts

| Generated File | Role |
| --- | --- |
| `src/main/java/<pkg>/<Name>Bridge.java` | Typed `public static native` JNI declarations + `System.loadLibrary("<lib>")` |
| `src/main/java/<pkg>/<Name>Sdk.java` | Ready-to-use Android SDK adapter (`SharedPreferences`, `Toast`, `Intent`, `ClipboardManager`, `Build`, `Log`, `dispatchSdkAction`) |
| `<Name>_jni.ll` | Pure LLVM 18 IR JNI thunks (`Java_<pkg>_<Name>Bridge_<fn>`) wrapped in `@up_scope_enter` / `@up_scope_exit` (zero leaked bytes) |
| `build.gradle.kts` | Drop-in `com.android.library` Gradle module (`compileSdk = 34`, `minSdk = 24`, `arm64-v8a` + `x86_64` `jniLibs`) |
| `src/main/AndroidManifest.xml` | Library manifest matching `--package` |
| `src/main/java/<pkg>/<Name>Client.kt` | Idiomatic Kotlin / Jetpack Compose client wrapper |

### Native JNI Type Mapping Table

| `up` Type | Java JNI Type | LLVM JNI ABI Type | Conversion & Memory Guarantee |
| --- | --- | --- | --- |
| `int` / `i32` | `int` | `i32` | Sign-extended to `i64` into `@u_<fn>`, truncated to `i32` on return |
| `i64` | `long` | `i64` | Passed directly in registers |
| `float` / `f64` | `double` | `double` | Passed directly in FP registers |
| `f32` | `float` | `float` | Promoted to `double` for `@u_<fn>`, narrowed to `float` on return |
| `bool` | `boolean` | `i8` (`jboolean`) | Converted between `i8` and `i1` |
| `str` | `String` | `ptr` (`jstring`) | `GetStringUTFChars` -> `@u_<fn>` -> `NewStringUTF` -> `@up_scope_exit` -> `ReleaseStringUTFChars` (0 leaks) |
| `nil` | `void` | `void` | Scope exited before returning `void` |

### Compiling Native `.so` Libraries with Custom `native` Exports

Pass the generated `*_jni.ll` via `UP_EXTRA_IR` to embed your custom `Java_*` symbols directly into the same LLVM 18 module as your `.up` code (enabling full `-O2`/`-O3` inlining and zero extra C files):

```bash
UP_EXTRA_IR=build/android-calc/CalcEngine_jni.ll \
  up build --shared -O2 --target aarch64-linux-android \
  -o build/android-calc/src/main/jniLibs/arm64-v8a/libcalcengine.so \
  examples/native_bridge/calc_engine.up

UP_EXTRA_IR=build/android-calc/CalcEngine_jni.ll \
  up build --shared -O2 --target x86_64-linux-android \
  -o build/android-calc/src/main/jniLibs/x86_64/libcalcengine.so \
  examples/native_bridge/calc_engine.up
```

Verify the exported JNI symbols in `libcalcengine.so`:

```bash
nm -D build/android-calc/src/main/jniLibs/arm64-v8a/libcalcengine.so | grep Java_dev_uplang_calc
```

```text
0000000000003de0 T Java_dev_uplang_calc_CalcEngineBridge_computeTax
0000000000004040 T Java_dev_uplang_calc_CalcEngineBridge_formatReceipt
0000000000003f20 T Java_dev_uplang_calc_CalcEngineBridge_isDiscountEligible
```

### Calling Native `up` Functions from Kotlin & Jetpack Compose

Once the Gradle module is included in `settings.gradle.kts` (`include(":android-calc")`), Kotlin and Jetpack Compose screens invoke the native LLVM 18 functions directly:

```kotlin
import dev.uplang.calc.CalcEngineBridge
import dev.uplang.calc.CalcEngineSdk

@Composable
fun CheckoutSummary(context: Context, price: Int) {
    val tax = CalcEngineBridge.computeTax(price, 10)
    val total = price + tax
    val receipt = CalcEngineBridge.formatReceipt("Keyboard", total)
    val eligible = CalcEngineBridge.isDiscountEligible(total)

    Button(onClick = {
        CalcEngineSdk.prefsPutString(context, "last_receipt", receipt)
        CalcEngineSdk.showToast(context, receipt, false)
    }) {
        Text(if (eligible) "$receipt (Discount Eligible)" else receipt)
    }
}
```

### Built-In Android SDK Action Adapter (`*Sdk.dispatchSdkAction`)

Isomorphic `.up` UI apps (using `up_ui.up`) can trigger Android platform services without writing per-app Java glue by returning `sdk:*` actions from buttons or event handlers:

| Action Prefix | Android SDK Service | Example |
| --- | --- | --- |
| `sdk:toast:<msg>` | `android.widget.Toast` | `onClick = "sdk:toast:Saved"` |
| `sdk:prefs_save:<key>` | `android.content.SharedPreferences` | Dispatched with `payload` value |
| `sdk:copy:<text>` | `android.content.ClipboardManager` | `onClick = "sdk:copy:ORDER-1042"` |
| `sdk:open_url:<url>` | `android.content.Intent` (`ACTION_VIEW`) | `onClick = "sdk:open_url:https://uplang.dev"` |
| `sdk:share:<subject>` | `android.content.Intent` (`ACTION_SEND` chooser) | Dispatched with `payload` body |

## Troubleshooting

| Symptom | Cause | Fix |
| --- | --- | --- |
| `UnsatisfiedLinkError` on Android 14 | `.so` inside APK was compressed or unaligned | Package `lib/` uncompressed (`zip -0`) and align with `zipalign -f -p 4` |
| `d8` crashes with `NullPointerException` under JDK 21 | Older `build-tools;34.0.0` R8 8.2.2 vs JDK 21 classfile | Use Android SDK `build-tools;35.0.0` (or newer) |
| Custom function missing from `*Bridge.java` | Parameter or return type is a `.up` class instead of a JNI primitive/String | Serialize complex structs as JSON `str` across JNI or expose primitive/String entry points |

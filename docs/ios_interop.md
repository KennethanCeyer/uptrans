# iOS & iPhone Ecosystem Interop Guide

`up` and `uptrans` support native iOS development across **iPhone devices (`aarch64-apple-ios`)**, **Apple Silicon iOS Simulators (`aarch64-apple-ios-simulator`)**, and **Intel iOS Simulators (`x86_64-apple-ios-simulator`)**. Mach-O static libraries (`.a`) can be cross-compiled directly from Linux or macOS, while final app signing, `.xcframework` bundling, and Simulator/device execution run in Xcode on macOS.

<p align="center">
  <img src="./assets/ios_swift_preview_dark.svg#gh-dark-mode-only" width="780" alt="uptrans emit-swift iOS preview" />
  <img src="./assets/ios_swift_preview_light.svg#gh-light-mode-only" width="780" alt="uptrans emit-swift iOS preview" />
</p>

<p align="center">
  <img src="./assets/ios_sdk_demo.webp" width="300" alt="Animated recording of ProfileViewController running live on iPhone 16 Pro iOS 18.5 Simulator with UserDefaults persistence and int.doubled() receiver extension" />
</p>

<p align="center">
  <sub>Live iPhone 16 Pro (iOS 18.5) Simulator recording of <code>ProfileViewController.up</code> transpiled via <code>uptrans emit-swift</code>, persisting taps in <code>UserDefaults</code> and invoking the Swift <code>Int.doubled()</code> extension lowered from <code>up</code>.</sub>
</p>

## Architecture & 2 Interop Models

| Model | Command | Output | Best Suited For |
| --- | --- | --- | --- |
| **Model A: Swift 5.9 / iOS SDK Transpilation** | `uptrans emit-swift <file.up>` | `.swift` (`UIKit`, `SwiftUI`, `Foundation`) | Writing iOS ViewControllers, `UserDefaults` helpers, and Swift `extension` utilities in `.up` |
| **Model B: Native Mach-O Static Library + C-ABI Bridge** | `uptrans ios bridge <file.up> --spm` + `up build --target aarch64-apple-ios` | `libupapp.a` (Mach-O `arm64`/`x86_64`), `UpBridge.h`, `module.modulemap`, `*Bridge.swift`, `*_ios.ll`, `Package.swift` | Zero-GC native engines, shared Android/iOS business logic, and isomorphic `up_ui.up` screens hosted in SwiftUI or UIKit |

---

## Model A: Direct Swift & iOS SDK Transpilation (`uptrans emit-swift`)

Source: [`examples/ios_sdk/ProfileViewController.up`](../examples/ios_sdk/ProfileViewController.up)

```up
import Foundation
import UIKit

func int.doubled() -> int => it * 2

class ProfileViewController : UIViewController {
    tapCount: int = 0

    func viewDidLoad() -> nil {
        super.viewDidLoad()
        this.tapCount = UserDefaults.standard.integer(forKey = "up_taps")
        label = UILabel()
        label.text = `iOS Device: {UIDevice.current.model} (taps: {this.tapCount})`
        this.view.addSubview(label)
    }

    func incrementAndSave() -> int {
        this.tapCount += 1
        UserDefaults.standard.set(this.tapCount, forKey = "up_taps")
        return this.tapCount.doubled()
    }
}
```

Transpile to Swift 5.9+:

```bash
uptrans emit-swift examples/ios_sdk/ProfileViewController.up -o build/ProfileViewController.swift
```

### `up` to Swift / iOS SDK Mapping Table

| `up` Construct | Emitted Swift 5.9 Code | Notes |
| --- | --- | --- |
| `import UIKit` | `import UIKit` | Supports `Foundation`, `UIKit`, `SwiftUI`, `Combine`, `CoreLocation`, `UserNotifications`, `StoreKit`, `WebKit`, `AVFoundation` |
| `func int.doubled() -> int => it * 2` | `public extension Int { public func doubled() -> Int { ... } }` | Receiver methods lower to native Swift `extension` blocks |
| `class VC : UIViewController` | `public class VC: UIViewController` | UIKit lifecycle methods (`viewDidLoad`, `viewWillAppear`, etc.) automatically emit `override` |
| `forKey = "up_taps"` in call args | `forKey: "up_taps"` | Named arguments map directly to Swift argument labels |
| `` `Taps: {n}` `` | `"Taps: \(n)"` | Native Swift string interpolation |
| `List<T>` / `Map<K, V>` / `T?` | `[T]` / `[K: V]` / `T?` | Maps cleanly to Swift standard collections and optionals |
| `up expr` / `down flow` | `Task { expr }` / `await flow.value` | Maps structured concurrency to Swift Concurrency |

---

## Model B: Native Mach-O Static Libraries & Zero-Leak C-ABI Bridge (`uptrans ios bridge`)

<p align="center">
  <img src="./assets/ios_workflow_dark.svg#gh-dark-mode-only" width="780" alt="Animated recording of uptrans emit-swift, ios bridge, and Mach-O arm64 compilation" />
  <img src="./assets/ios_workflow_light.svg#gh-light-mode-only" width="780" alt="Animated recording of uptrans emit-swift, ios bridge, and Mach-O arm64 compilation" />
</p>

<p align="center">
  <sub>Build verification recording of <code>uptrans emit-swift</code>, <code>uptrans ios bridge --spm</code>, <code>up build --target aarch64-apple-ios</code>, and exported Mach-O symbol checks.</sub>
</p>

Generate the C bridging header, module map, LLVM 18 C-ABI thunks (`*_ios.ll`), Swift `ObservableObject` bridge, and Swift Package Manager manifest:

```bash
uptrans ios bridge examples/native_bridge/calc_engine.up \
  --module CalcEngine --spm -o build/ios-calc
```

Cross-compile the `.up` module into real Mach-O static libraries for all three Apple iOS slices directly from Linux or macOS:

```bash
# iPhone device (Mach-O arm64)
UP_EXTRA_IR=build/ios-calc/CalcEngine_ios.ll \
  up build -O2 --target aarch64-apple-ios \
  -o build/ios-calc/libcalcengine_arm64.a examples/native_bridge/calc_engine.up

# Apple Silicon iOS Simulator (Mach-O arm64-simulator)
UP_EXTRA_IR=build/ios-calc/CalcEngine_ios.ll \
  up build -O2 --target aarch64-apple-ios-simulator \
  -o build/ios-calc/libcalcengine_sim_arm64.a examples/native_bridge/calc_engine.up

# Intel iOS Simulator (Mach-O x86_64-simulator)
UP_EXTRA_IR=build/ios-calc/CalcEngine_ios.ll \
  up build -O2 --target x86_64-apple-ios-simulator \
  -o build/ios-calc/libcalcengine_sim_x64.a examples/native_bridge/calc_engine.up
```

### Native C-ABI Type Mapping & Memory Contract

Every exported thunk in `runtime/ios_bridge.ll` and `*_ios.ll` wraps the call in `@up_scope_enter` and `@up_scope_exit`. Returned strings are duplicated with `strdup` before scope exit so `up_ios_mem_live()` remains `0`, and Swift releases the C buffer deterministically with `defer { up_ios_free_str(ptr) }`:

| `up` Type | C Header (`UpBridge.h`) | Swift Type | Exported Mach-O Symbol |
| --- | --- | --- | --- |
| `int` / `i64` | `int64_t` | `Int64` | `_up_native_<fn>` |
| `float` / `f64` | `double` | `Double` | `_up_native_<fn>` |
| `bool` | `bool` | `Bool` | `_up_native_<fn>` |
| `str` | `const char *` (param) / `char *` (return) | `String` (freed via `up_ios_free_str`) | `_up_native_<fn>` |
| UI Lifecycle Hooks | `up_ios_init`, `up_ios_render`, `up_ios_dispatch`, `up_ios_mem_live`, `up_ios_free_str` | `UpAppStore` (`@MainActor ObservableObject`) | `_up_ios_*` |

### Bundling an `.xcframework` on macOS / Xcode

On macOS with Xcode command-line tools installed, run the provided helper script to package all three Mach-O slices into a universal `UpApp.xcframework`:

```bash
./examples/ios/build_ios_lib.sh examples/ios/ios_showcase.up /tmp/up_ios_build
```

Then drag `UpApp.xcframework` into your Xcode target (or reference it via `Package.swift`) and embed either `UpSwiftUIHost()` (SwiftUI) or `UpUIKitViewController` (UIKit).

### iOS Showcase Captures (iPhone 16 Pro Simulator)

<p align="center">
  <img src="./assets/gallery_ios_todo.webp" width="260" alt="Animated iPhone 16 Pro Simulator capture of TodoViewController in Light and Dark themes" />
  &nbsp;&nbsp;&nbsp;&nbsp;
  <img src="./assets/gallery_ios_focus.webp" width="260" alt="Animated iPhone 16 Pro Simulator capture of FocusSession timer in Light and Dark themes" />
</p>

<p align="center">
  <sub>Left: <code>TodoViewController.up</code> with adaptive Light and Dark UIKit themes and <code>UserDefaults</code> persistence. Right: <code>FocusSession.up</code> Pomodoro timer using <code>func int.asClock()</code> lowered to a Swift 5.9 <code>Int</code> extension.</sub>
</p>

### Verification Matrix (Linux vs macOS)

| Verification Step | Linux x86-64 Host | macOS + Xcode Host |
| --- | --- | --- |
| Native `.up` logic & JSON UI tree parity (`up run`) | Verified (`IOS_SHOWCASE_OK`) | Verified |
| Mach-O `arm64` device `.o` / `.a` compilation (embedded LLVM 18 + LLD 18) | Verified (`Mach-O 64-bit arm64`, 110 KB) | Verified |
| Mach-O `arm64-sim` & `x86_64-sim` compilation | Verified (`110 KB` / `87 KB`) | Verified |
| Exported `_up_ios_*` & `_up_native_*` Mach-O symbols | Verified via binary symbol inspection | Verified via `nm` / `otool` |
| `swiftc` + iOS 18 iPhone 16 Pro Simulator UI launch & capture | Requires macOS Xcode SDK | Verified (`ProfileViewController`, `TodoViewController`, `FocusSession`) |

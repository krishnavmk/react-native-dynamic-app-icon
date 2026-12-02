# Architecture & Design: `@krishnavm/react-native-dynamic-app-icon`

## 1. Overview

`@krishnavm/react-native-dynamic-app-icon` provides **Dynamic App Icon Switching**, **Animated In-App Splash Overlays**, and **Persisted Brand/Theme State** for React Native (New Architecture & Legacy Architecture) and Expo Development Builds.

## 2. Architecture

```mermaid
flowchart TD
    APP["Consumer App"] --> PROV["DynamicAppIconProvider / BrandProvider"]
    PROV --> HOOK["useDynamicAppIcon / useBranding"]
    APP --> SPLASH["DynamicSplashScreen (JS Animated Overlay)"]
    HOOK --> FACADE["DynamicAppIcon / Branding"]
    FACADE --> IM["IconManager"]
    FACADE --> BM["AppIconManager / BrandManager"]
    FACADE --> TM["ThemeManager"]
    BM --> ST["Storage (AsyncStorage + In-Memory Fallback)"]
    TM --> ST
    IM --> SPEC["NativeDynamicAppIcon (Codegen TurboModule + Interop)"]
    SPEC --> AND["Android: DynamicAppIconModule.kt (BaseReactPackage)"]
    SPEC --> IOS["iOS: DynamicAppIcon.mm (RCTTurboModule / RCTBridgeModule)"]
    AND --> PM["PackageManager (Metadata-Tagged activity-alias)"]
    IOS --> UIAPP["UIApplication.setAlternateIconName"]
```

## 3. Native Modules

- **Codegen Spec**: `packages/library/src/NativeDynamicAppIcon.ts` (`codegenConfig` in `packages/library/package.json`).
- **Android**:
  - `DynamicAppIconPackage.kt` extends `BaseReactPackage` and exposes `ReactModuleInfo` with `isTurboModule = BuildConfig.IS_NEW_ARCHITECTURE_ENABLED`.
  - `DynamicAppIconModule.kt` extends Codegen `NativeDynamicAppIconSpec` (with `src/oldarch` fallback when `newArchEnabled=false`), synchronizes concurrent requests, records prior states for rollback, and only manages `<activity-alias>` entries (`targetActivity != null`) tagged with `com.dynamicappicon.ICON_NAME` (or legacy `MainActivity*` aliases). Real `<activity>` components are never disabled.
- **iOS**:
  - `DynamicAppIcon.h` / `DynamicAppIcon.mm` adopt `NativeDynamicAppIconSpec` and `getTurboModule:` when `RCT_NEW_ARCH_ENABLED` is defined, and fall back to `RCTBridgeModule` on Old Architecture.
  - All `UIApplication.sharedApplication` calls run on the main queue, serialize concurrent requests via a monotonic token, check `supportsAlternateIcons`, and retry transient `EAGAIN` (POSIX 11) simulator errors.

## 4. Storage, Branding & Splash

- **Storage**: `Storage.ts` lazily requires `@react-native-async-storage/async-storage` and falls back to an in-memory `Map` when unavailable.
- **Security**: `AppIconManager.fetchRemoteBrand` and `downloadAssets` enforce `https:`, request timeouts (`15s`), response validation, and max asset size checks (`10 MB`).
- **Splash Overlay**: `DynamicSplashScreen.tsx` renders an animated JS overlay (`fade`, `scale`, `slide`, `none`) with `AccessibilityInfo.isReduceMotionEnabled` and Android `BackHandler` support. Note that a JS overlay cannot replace the OS pre-JS launch screen (`LaunchScreen.storyboard` / Android `Theme.App.SplashScreen`).

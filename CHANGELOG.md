# Changelog

All notable changes to `@krishnavm/react-native-dynamic-app-icon` will be documented in this file.

## [1.1.0] - 2026-12-02

### Fixed
- **npm Package (`DAI-001`)**: Included `app.plugin.js`, `plugin/package.json`, `plugin/build`, and `react-native.config.js` in `packages/library/package.json` `"files"`, and excluded local `android/build*` and `android/.gradle` artifacts.
- **Android Native Safety (`DAI-002`, `DAI-005`, `DAI-006`)**:
  - Restricted alias discovery to `<activity-alias>` entries (`targetActivity != null`) with `com.dynamicappicon.ICON_NAME` metadata (or legacy `MainActivity*` aliases), preventing unrelated `<activity>` components from being disabled.
  - Added `synchronized(LOCK)` concurrency protection, no-op short-circuiting, and reverse-order rollback on partial `PackageManager` failure.
  - Fixed `getCurrentIcon()` for `COMPONENT_ENABLED_STATE_DEFAULT` and underscore-prefixed aliases.
- **Expo Config Plugin (`DAI-003`, `DAI-008`, `DAI-009`)**:
  - Preserved existing unrelated `<activity-alias>` entries on Android and kept `MainActivityDefault` on `@mipmap/ic_launcher` (with safe `android:roundIcon` fallback).
  - Added `CFBundleIcons~ipad`, merged `CFBundleAlternateIcons`, used `IOSConfig.Paths.getSourceRoot`, and deduplicated Xcode resource additions on iOS.
- **iOS Native (`DAI-007`)**: Unified `changeIcon` and `restoreDefaultIcon` validation (`supportsAlternateIcons` + short-circuit), added monotonic request token serialization, and fixed `NSPOSIXErrorDomain` comparison.
- **Splash & Security (`DAI-010`, `DAI-014`)**: Implemented `slide` and `none` exit animations, fixed `scale`, added `AccessibilityInfo.isReduceMotionEnabled` and Android `BackHandler`, enforced `https:` + `15s` timeout + `10 MB` max size + `BrandConfig` schema validation.
- **CI/CD, Docs & Tests (`DAI-011`–`DAI-016`)**: Updated CI to Node 20, `npm ci`, `lint`, `build`, `npm pack` verification, and iOS `xcodebuild`; fixed `jest.config.js` mock mapping and added config plugin and security tests.

### Added
- **New Architecture Codegen (`DAI-004`)**: Added `codegenConfig` (`RNDynamicAppIconSpec`), Android `BaseReactPackage` + Codegen `NativeDynamicAppIconSpec` (with `src/oldarch` fallback), and iOS `RCT_NEW_ARCH_ENABLED` `NativeDynamicAppIconSpec` + `getTurboModule:`.

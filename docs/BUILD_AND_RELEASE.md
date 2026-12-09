# Build and Release

**Status:** environment requirements fixed in Phase 1. Commands become runnable after Phase 3
scaffolding; native release verification happens in Phase 9. Nothing here has been executed yet.

---

## 1. Environment

| Requirement | Version | Verify |
|---|---|---|
| Node.js | 22 LTS or newer | `node -v` |
| JDK | **17 or 21** (Temurin recommended) | `java -version` |
| Android SDK platform | 36 | `sdkmanager --list_installed` |
| Android build-tools | matching 36.x | |
| NDK | 27.x | |
| Device | physical ARM64 with USB debugging | `adb devices` |
| Python (build machine only) | 3.12, used by Chaquopy to assemble the runtime | `python --version` |

**This machine currently has JDK 26 only.** AGP/Gradle in the Expo SDK 58 window do not support it,
so install JDK 21 and either set `JAVA_HOME` for builds or pin it inside `android/gradle.properties`:

```properties
org.gradle.java.home=C:\\Program Files\\Eclipse Adoptium\\jdk-21
```

Machine-wide environment variables:

```text
ANDROID_HOME=C:\Users\<user>\AppData\Local\Android\Sdk
JAVA_HOME=C:\Program Files\Eclipse Adoptium\jdk-21     (for shell sessions)
```

## 2. First-time setup

```bash
git clone <repo> && cd Grabber
npm ci                              # after package.json exists (Phase 3)
npx expo-doctor                     # must be clean before building
npx expo run:android                # dev build installs a debug APK
```

Expo Go is not supported at any point: the app requires Chaquopy, FFmpeg and custom Kotlin.

## 3. Application identity

| Field | Value | Where |
|---|---|---|
| Package id | `com.grabber.app` (confirm before first release) | `app.json` → `android.package` |
| Display name | Grabber | `app.json` → `name` |
| Version | `version` (semver, user-visible) | `app.json` |
| Version code | `android.versionCode` (monotonic integer) | `app.json` |
| minSdk | 24+ (ADR-008) | `android/app/build.gradle` |
| target/compileSdk | 36 | same |

Version rules: bump `versionCode` on every uploaded artifact; `version` follows semver and matches
the CHANGELOG heading. Tag the release commit `vX.Y.Z` on `main`.

## 4. Build commands

```bash
# Debug development build
npx expo run:android

# Release APK (local)
npx expo run:android --variant release

# Gradle only
cd android
./gradlew :app:assembleDebug
./gradlew :app:assembleRelease
./gradlew :app:bundleRelease          # AAB for Play
./gradlew clean
```

Local release builds need signing config (§5). Without it, Gradle produces an unsigned APK that will
not install.

## 5. Signing

- Create one upload keystore, store it outside the repository and back it up:

```bash
keytool -genkeypair -v -keystore grabber-upload.jks -alias grabber \
  -keyalg RSA -keysize 4096 -validity 10000
```

- Credentials go in `android/keystore.properties` (git-ignored) or CI secrets:

```properties
storeFile=../../grabber-upload.jks
storePassword=...
keyAlias=grabber
keyPassword=...
```

- `android/app/build.gradle` reads that file if present and only applies the release signing config
  when the file exists, so a fresh clone can still build debug.
- **Losing the upload key blocks future updates.** Documented here so it is never casual.
- Play App Signing should be enabled so the upload key can be reset if compromised.

## 6. EAS (optional)

EAS Build is supported for convenience, but the native module means the project must be built as a
development/release build, not with Expo Go. If EAS is used:

- `eas.json` with `development`, `preview`, `production` profiles.
- `credentials.json`/EAS-managed keystore, never committed.
- `npx eas build --platform android --profile production` produces the AAB.
- Local Gradle remains the source of truth for verifying that Chaquopy and FFmpeg artifacts are
  actually packaged.

## 7. What must be inside the artifact

Check with `unzip -l` / `apkanalyzer` before shipping:

- `lib/arm64-v8a/` containing Chaquopy python libs, FFmpeg libs, and the app's native module.
- Python bytecode / stdlib assets for the embedded runtime.
- `yt-dlp` package importable (verified by the in-app version string, not by file listing alone).
- No debug keystore signature, no `android:debuggable`, no test sources.
- 16 KB page alignment for native libraries (`zipalign -c -P 16` / AGP checks).
- Correct app icon (adaptive), splash, and notification icon (monochrome).

## 8. Size budget

| Component | Budget |
|---|---|
| Python runtime (Chaquopy) | ≤ 12 MB per ABI |
| yt-dlp + pure-python deps | ≤ 6 MB |
| FFmpeg AAR (chosen variant) | ≤ 25 MB per ABI |
| JS bundle | ≤ 4 MB |

Record actual numbers per ABI in `docs/ANDROID_INTEGRATION.md` §9 during Phase 2. If `arm64-v8a` only
keeps the APK under ~70 MB, ship that; adding `armeabi-v7a` doubles the native payload and needs a
measured decision (ADR-007).

## 9. Release checklist

1. `git switch develop` → all gates green (lint, typecheck, tests).
2. Device matrix run per `docs/TESTING.md` §7–8; results noted in the release commit or PR.
3. Bump `version` and `versionCode`; move CHANGELOG entries from `Unreleased` to `vX.Y.Z`.
4. Update docs touched since the last release (versions, screenshots, commands).
5. Build release APK **and** AAB; install the signed APK on a clean device.
6. Verify: cold start, one Facebook download, one TikTok download, cancel, restart recovery,
   notification action, share from Saved, theme switch, delete.
7. `--no-ff` merge into `main`; tag `vX.Y.Z`; push tag.
8. Archive the artifact + mapping file (`mapping.txt` if minified) for the version.

## 10. Troubleshooting

| Symptom | Cause | Fix |
|---|---|---|
| `Unsupported class file major version` | JDK 26 | pin JDK 21 |
| `Module not found: com.chaquo.python` | plugin not applied / offline | check plugins block, Gradle sync |
| APK installs but downloader reports missing module | ABI filter excluded device, Python assets missing | check `abiFilters`, inspect APK contents |
| `UnsatisfiedLinkError` for FFmpeg | AAR variant lacks the ABI | verify variant and page alignment |
| MediaStore insert fails | bad MIME/relative path, or pending flag misuse | check `RELATIVE_PATH`, MIME, `IS_PENDING` |
| Download dies when backgrounded | foreground/job misconfiguration | verify FGS type declaration and notification |
| Release works, debug fails (or vice versa) | ProGuard/R8 stripping bridge classes | keep rules for the Expo module and Chaquopy |

## 11. Rollback

- Keep the previous APK/AAB and `versionCode`; a bad release is superseded, not deleted.
- If a database migration is at fault, ship a forward-fix migration; never downgrade
  `user_version` in the field.
- CHANGELOG records what shipped, so a rollback target is always identifiable.

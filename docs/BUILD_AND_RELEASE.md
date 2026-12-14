# Build and Release

**Status:** the debug build is produced by Gradle in Phase 3. Release signing and device
verification happen in Phase 9; nothing here has been through a release run yet.

---

## 1. Environment

| Requirement | Version | Verify |
|---|---|---|
| Node.js | 22 LTS or newer | `node -v` |
| JDK | **17 or 21** (Temurin recommended) | `java -version` |
| Android SDK platform | 37 (installed automatically if missing) | `sdkmanager --list_installed` |
| Android build-tools | matching 37.x | |
| NDK | 27.x | |
| Device | physical ARM64 with USB debugging | `adb devices` |
| Python (build machine only) | 3.12+, used by Chaquopy to assemble the runtime | `python --version` |

**This machine's default JDK is 26, which AGP/Gradle reject.** Temurin 21 is installed at
`%LOCALAPPDATA%\jdks\jdk21\jdk-21.0.13.1+2` and pinned in the **user-level** Gradle properties
(`%USERPROFILE%\.gradle\gradle.properties`):

```properties
org.gradle.java.home=C:/Users/<user>/AppData/Local/jdks/jdk21/jdk-21.0.13.1+2
```

That file is deliberately outside the repository: an absolute path committed to
`android/gradle.properties` would be wrong on every other machine. Do not add one.

Machine-wide environment variables:

```text
ANDROID_HOME=C:\Users\<user>\AppData\Local\Android\Sdk
```

## 2. First-time setup

```bash
git clone <repo> && cd ClipMate
npm ci
npx expo-doctor                     # passes except the expected non-CNG warning (ADR-004)
npx expo run:android                # dev build installs a debug APK
```

Expo Go is not supported at any point: the app requires Chaquopy, FFmpeg and custom Kotlin.

## 3. Application identity

| Field | Value | Where |
|---|---|---|
| Package id | `com.clipmate.app` (confirm before first release) | `app.json` → `android.package` |
| Display name | ClipMate | `app.json` → `name` |
| Version | `version` (semver, user-visible) | `app.json` |
| Version code | `android.versionCode` (monotonic integer) | `app.json` |
| minSdk | 29 (ADR-014) | `android/gradle.properties` |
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

Release builds are **`arm64-v8a` only** (ADR-007). `:app:assembleRelease` already filters the APK to
that ABI, but pass the two properties as well so Chaquopy does not build an interpreter the artifact
never contains:

```bash
./gradlew :app:assembleRelease -PclipmateAbis=arm64-v8a -PreactNativeArchitectures=arm64-v8a
```

Debug builds still contain every ABI (`reactNativeArchitectures` in `gradle.properties`), so an
x86_64 emulator keeps working. To produce an x86_64 release APK for emulator testing, build with
`-PclipmateAbis=x86_64 -PreactNativeArchitectures=x86_64`; FFmpeg is unavailable on that ABI, which
the app surfaces as `MERGE_UNAVAILABLE`.

Local release builds need signing config (§5). Without it, Gradle produces an unsigned APK that will
not install.

## 5. Signing

- Create one upload keystore, store it outside the repository and back it up:

```bash
keytool -genkeypair -v -keystore clipmate-upload.jks -alias clipmate \
  -keyalg RSA -keysize 4096 -validity 10000
```

- Credentials go in `android/keystore.properties` (git-ignored) or CI secrets:

```properties
storeFile=../../clipmate-upload.jks
storePassword=...
keyAlias=clipmate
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
- A production JS bundle that still contains the compiled utility styles. Cheapest check (the bundle
  is Hermes bytecode, so text search works on ASCII string literals only):

  ```bash
  python -c "import zipfile;b=zipfile.ZipFile('app-release.apk').read('assets/index.android.bundle');print(b'\$compiled' in b)"
  ```

  It must print `True`. If it prints `False`, the release will boot to a blank screen (`className`
  styles missing) even though the JS runs — see the troubleshooting table in §10 and ADR-016.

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
| Release APK opens to a blank/grey screen while the debug build works | the bundler ran through a junction or symlinked path, so NativeWind's compiled stylesheet was never injected and every `className` became a no-op (see ADR-016) | build from the real project path; confirm the bundle contains `$compiled` before shipping |
| `installDebugPythonRequirements` fails with `PermissionError ... Access is denied` | antivirus holding the freshly unpacked wheel on Windows | re-run the build; it is transient and succeeds on the second attempt |
| Home still shows the engine notice after adding the module | the installed APK predates the module (Expo Go always does) | rebuild and reinstall: `npx expo run:android` |

## 11. Rollback

- Keep the previous APK/AAB and `versionCode`; a bad release is superseded, not deleted.
- If a database migration is at fault, ship a forward-fix migration; never downgrade
  `user_version` in the field.
- CHANGELOG records what shipped, so a rollback target is always identifiable.

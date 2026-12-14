const fs = require('node:fs');
const path = require('node:path');

const { getDefaultConfig } = require('expo/metro-config');
const { withNativeWind } = require('nativewind/metro');

/** @type {import('expo/metro-config').MetroConfig} */
const config = getDefaultConfig(__dirname);

/**
 * NativeWind compiles `global.css` into `react-native-css-interop/.cache/<platform>.js`
 * and swaps the stylesheet import for that generated module, but only when Metro's
 * resolved path matches the entry exactly, and only when the generated file's
 * directory matches its `cssInterop_outputDirectory` option.
 *
 * Both paths are derived from `process.cwd()`, while Metro resolves every module
 * through its *real* path. When the project is opened through a Windows junction or
 * symlink (`D:\p` -> `D:\Grabber`), the comparison fails, the compiled stylesheet is
 * never injected, and every `className` silently becomes a no-op in production
 * bundles: the app still renders, but flex containers collapse to zero height and the
 * screen stays blank. Debug builds hid this because the dev server takes a different
 * code path.
 *
 * Anchoring both values to the real project root keeps builds identical no matter
 * where the command was started.
 */
const projectRoot = fs.realpathSync.native(__dirname);

function realPath(target) {
  try {
    return fs.realpathSync.native(target);
  } catch {
    return target;
  }
}

const cssInput = path.join(projectRoot, 'src', 'global.css');

const cssInteropCache = path.join(
  path.dirname(require.resolve('react-native-css-interop/package.json')),
  '.cache',
);

// Metro reports module paths relative to the project root, so express this the same way.
const cssInteropOutputDirectory = path.relative(
  projectRoot,
  realPath(cssInteropCache),
);

const nativeWindConfig = withNativeWind(config, { input: cssInput });

nativeWindConfig.transformer = {
  ...nativeWindConfig.transformer,
  cssInterop_outputDirectory: cssInteropOutputDirectory,
};

/**
 * The product website in `website/` has its own Node toolchain and must never
 * enter the Android bundle. Blocking the directory keeps Metro from watching or
 * resolving it if a stray relative import ever points that way.
 */
const websiteDir = path.join(projectRoot, 'website');
const blockedPattern = new RegExp(
  `^${websiteDir.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}[\\\\/]`,
);
const existingBlockList = nativeWindConfig.resolver.blockList;
nativeWindConfig.resolver.blockList = [
  ...(Array.isArray(existingBlockList)
    ? existingBlockList
    : existingBlockList
      ? [existingBlockList]
      : []),
  blockedPattern,
];

module.exports = nativeWindConfig;

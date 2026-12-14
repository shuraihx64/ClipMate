module.exports = function (api) {
  api.cache(true);
  return {
    presets: [['babel-preset-expo', { jsxImportSource: 'nativewind' }], 'nativewind/babel'],
    // Must stay last: the worklets plugin rewrites gesture/animation worklets.
    plugins: ['react-native-worklets/plugin'],
  };
};

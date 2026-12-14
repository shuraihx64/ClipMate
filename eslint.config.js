const { defineConfig } = require('eslint/config');
const expoConfig = require('eslint-config-expo/flat');

module.exports = defineConfig([
  expoConfig,
  {
    ignores: ['android/**', 'ios/**', 'node_modules/**', '.expo/**', 'dist/**', 'website/**'],
  },
  {
    rules: {
      // Import order is handled by review, not by autofix churn.
      'import/no-unresolved': 'off',
    },
  },
]);

// https://docs.expo.dev/guides/using-eslint/
const { defineConfig } = require('eslint/config');
const expoConfig = require('eslint-config-expo/flat');
const globals = require('globals');

module.exports = defineConfig([
  expoConfig,
  {
    // public/ocr : fichiers recopiés depuis node_modules (scripts/copy-ocr-assets.js)
    ignores: ['dist/*', 'public/ocr/*'],
  },
  {
    // Plugins de configuration et scripts : exécutés par Node
    files: ['plugins/**/*.js', 'scripts/**/*.js'],
    languageOptions: { globals: globals.node },
  },
]);

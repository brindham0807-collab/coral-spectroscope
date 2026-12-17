import js from '@eslint/js';
import globals from 'globals';

/**
 * Coral Spectroscope lint rules.
 *
 * The game ships no runtime dependencies and the simulation is meant to be
 * deterministic, so the rules worth enforcing are the ones that catch real
 * mistakes: unused bindings, accidental globals, fallthrough, shadowing.
 * Stylistic questions belong to Prettier and .editorconfig, not here.
 */
export default [
  {
    ignores: ['dist/**', 'node_modules/**', 'docs/**', 'scripts/**'],
  },
  js.configs.recommended,
  {
    files: ['**/*.js'],
    languageOptions: {
      ecmaVersion: 2022,
      sourceType: 'module',
      globals: { ...globals.browser },
    },
    rules: {
      'no-unused-vars': ['error', { argsIgnorePattern: '^_', caughtErrors: 'none' }],
      'no-console': ['warn', { allow: ['warn', 'error'] }],
      'no-shadow': 'error',
      'no-fallthrough': 'error',
      'no-implicit-globals': 'error',
      'prefer-const': 'error',
      'no-var': 'error',
      eqeqeq: ['error', 'smart'],
    },
  },
  {
    // The test suite and the build config run in Node.
    files: ['tests/**/*.js', 'vite.config.js', 'vitest.config.js'],
    languageOptions: { globals: { ...globals.node } },
  },
];

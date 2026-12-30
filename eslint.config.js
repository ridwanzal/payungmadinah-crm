// Lint fokus pada BUG (variabel tak terdefinisi, kode mati, duplikat kunci) dan gaya yang sudah
// dominan di repo (kutip tunggal, titik koma). Bukan formatter — tak mengubah tata letak.
const js = require('@eslint/js');
const globals = require('globals');

module.exports = [
  {
    ignores: [
      'node_modules/**', 'public/assets/vendor/**', 'public/stylesheets/**', 'public/**/*.min.js',
      'storage/**', 'tmp_uploads/**', 'backups/**', 'claudereferences/**', 'envcomp/**', 'screenshots/**',
      // Vendor/legacy (Sneat, lightbox ter-minify, data statis) — bukan kode kita.
      'public/assets/**', 'public/javascripts/base/**', 'public/javascripts/main.js', 'public/json/**',
      // driver.js 1.8.0 (MIT) bundel IIFE apa adanya — panduan fitur baru (config/fiturbaru.js).
      'public/javascripts/vendor/driver-*/**',
    ],
  },
  { linterOptions: { reportUnusedDisableDirectives: 'off' } },
  js.configs.recommended,
  {
    files: ['**/*.js'],
    languageOptions: {
      ecmaVersion: 2022,
      sourceType: 'commonjs',
      globals: { ...globals.node },
    },
    rules: {
      'no-unused-vars': ['warn', { args: 'none', caughtErrors: 'none', ignoreRestSiblings: true }],
      'no-empty': ['warn', { allowEmptyCatch: true }],
      'no-useless-escape': 'off',
      'no-prototype-builtins': 'off',
      'no-control-regex': 'off',
      'no-inner-declarations': 'off',
      quotes: ['warn', 'single', { avoidEscape: true, allowTemplateLiterals: true }],
      semi: ['warn', 'always'],
      'prefer-const': 'warn',
      'no-var': 'warn',
      'no-regex-spaces': 'off',
      'no-irregular-whitespace': ['error', { skipStrings: true, skipRegExps: true, skipTemplates: true, skipComments: true }],
      'no-cond-assign': ['error', 'except-parens'],
      eqeqeq: ['warn', 'smart'],
    },
  },
  {
    // Kutip ganda di sini DIKUNCI test grep sumber (mis. menu-jamaah, seat-monitoring-akses).
    files: ['routes/common.routes.js', 'routes/hr.routes.js', 'routes/dashboard.routes.js', 'routes/operation.routes.js'],
    rules: { quotes: 'off' },
  },
  {
    files: ['public/**/*.js'],
    languageOptions: {
      sourceType: 'script',
      globals: {
        ...globals.browser,
        Alpine: 'readonly', lucide: 'readonly', Quill: 'readonly', echarts: 'readonly',
        ApexCharts: 'readonly', L: 'readonly', PMMap: 'readonly', toast: 'readonly',
      },
    },
    // Skrip klien sengaja ES5-ish (`var` di tingkat atas = global lintas-skrip); jangan diubah ke let.
    rules: { 'no-var': 'off', 'prefer-const': 'off' },
  },
  {
    // Data dari server lewat <script> inline di view.
    files: ['public/javascripts/halaman/diskusi.js', 'public/javascripts/halaman/feed.js'],
    languageOptions: {
      globals: {
        DISC_CHANNELS: 'readonly', DISC_ME: 'readonly', DISC_BISA_BUAT_GRUP: 'readonly',
        DISC_BISA_UBAH_CHANNEL: 'readonly', DISC_PALET: 'readonly', DISC_KOMUNITAS: 'readonly', DISC_BISA_BUAT_KOMUNITAS: 'readonly', MENTIONABLES: 'readonly',
        FEED_ME: 'readonly', FEED_ADMIN: 'readonly', FEED_CAN_LIKERS: 'readonly', FEED_MEDIA: 'readonly',
        FEED_POSTS: 'readonly',
      },
    },
  },
  {
    files: ['public/sw.js'],
    languageOptions: { globals: { ...globals.serviceworker } },
  },
  {
    files: ['test/**/*.js'],
    languageOptions: { globals: { ...globals.node, ...globals.mocha } },
    rules: { 'no-sparse-arrays': 'off', 'no-self-assign': 'off' },
  },
];

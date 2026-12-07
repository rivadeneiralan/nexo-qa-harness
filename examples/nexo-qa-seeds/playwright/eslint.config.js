import tseslint from 'typescript-eslint'
export default tseslint.config(
  {
    ignores: [
      'node_modules/**',
      'test-results/**',
      'playwright-report/**',
      '.nexo/**',
      '.agents/**',
      '.claude/**',
    ],
  },
  ...tseslint.configs.recommended,
  { rules: { 'no-empty-pattern': ['error', { allowObjectPatternsAsParameters: true }] } },
)

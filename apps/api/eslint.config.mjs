import { createBaseEslintConfig } from '@dental-crm/config/eslint';

export default [
  ...createBaseEslintConfig(),
  {
    rules: {
      // NestJS uses empty @Module() classes and runtime class imports for emitDecoratorMetadata DI.
      '@typescript-eslint/no-extraneous-class': 'off',
      '@typescript-eslint/consistent-type-imports': 'off',
    },
  },
];

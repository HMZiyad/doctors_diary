import { defineConfig } from 'tsup';

export default defineConfig({
  entry: ['src/**/*.ts', 'src/**/*.tsx', '!src/__tests__/**', '!src/**/*.test.*'],
  format: ['cjs', 'esm'],
  dts: true,
  bundle: false,
  splitting: false,
  clean: true,
  external: ['react', 'react-dom'],
});

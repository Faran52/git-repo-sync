import { defineConfig } from 'tsdown';

export default defineConfig({
  entry: { cli: 'src/main.ts' },
  format: ['esm'],
  platform: 'node',
  target: 'node22.18',
  fixedExtension: false,
  dts: false,
  clean: true,
});

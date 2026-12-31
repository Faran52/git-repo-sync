import { base } from '@linteljs/eslint-config/base';
import { typescript } from '@linteljs/eslint-config/typescript';
import { vitest } from '@linteljs/eslint-config/vitest';

const config = [
  { linterOptions: { noInlineConfig: true } },
  ...base({
    resolver: { project: 'tsconfig.json' },
    ignores: [
      '**/dist/**',
      '**/coverage/**',
      '**/node_modules/**',
    ],
  }),
  ...typescript(),
  ...vitest(),
  {
    // Running the git the user has on PATH is what this tool is for.
    rules: { 'sonarjs/no-os-command-from-path': 'off' },
  },
];

export default config;

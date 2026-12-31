import { linteljs } from '@linteljs/eslint-config';

const standard = await linteljs({
  root: import.meta.dirname,
  typescript: true,
  naming: {
    'src/**/!(*.d|*.test|*.spec|*.styles).ts': 'CAMEL_CASE',
    'src/**/*.styles.ts': '!([a-z]*[A-Z]*)',
    '**/utils/*.ts': '*Utils',
    'src/**/*.d.ts': '@(+([a-z0-9])*(-+([a-z0-9]))|+([a-z])*([a-zA-Z0-9]))',
  },
  folderNaming: {
    'src/**/': '@(+([a-z0-9])*(-+([a-z0-9]))|__tests__)',
  },
  ignores: [
    'dist/**',
    'coverage/**',
    '.claude/**',
    '.agents/**',
    'plugins/linteljs/**',
  ],
  testing: 'vitest',
});

const config = [
  ...standard,
  {
    // Running the git the user has on PATH is what this tool is for.
    rules: { 'sonarjs/no-os-command-from-path': 'off' },
  },
  {
    // Imports run inward: cli, then config and git, then model.
    files: ['src/**/*.ts'],
    ignores: ['**/*.test.ts'],
    rules: {
      'import-x/no-restricted-paths': ['error', {
        zones: [
          {
            target: './src/model',
            from: [
              './src/cli',
              './src/config',
              './src/git',
            ],
          },
          {
            target: ['./src/config', './src/git'],
            from: './src/cli',
          },
        ],
      }],
    },
  },
];

export default config;

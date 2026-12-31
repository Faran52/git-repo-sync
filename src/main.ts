#!/usr/bin/env node
import { run } from './cli/run/runCli.ts';
import { terminalUi } from './cli/terminal/terminalCli.ts';

process.exitCode = await run(process.argv.slice(2), {
  ui: terminalUi,
  env: process.env,
  cwd: process.cwd(),
  interactive: process.stdin.isTTY && process.stdout.isTTY,
});

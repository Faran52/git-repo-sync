import { execFileSync, spawnSync } from 'node:child_process';
import {
  mkdtempSync,
  readdirSync,
  rmSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import {
  commit,
  look,
  type Workspace,
  workspace,
} from '@mocks/workspace.ts';

const root = join(import.meta.dirname, '..');
// npm and pnpm are batch files on Windows, which only a shell can start.
const inShell = {
  shell: process.platform === 'win32',
  stdio: 'pipe',
} as const;
const prefix = join(tmpdir(), 'git-repo-sync-e2e-');

let folder = '';

beforeAll(() => {
  folder = mkdtempSync(prefix);

  execFileSync('pnpm', [
    'pack',
    '--pack-destination',
    folder,
  ], {
    ...inShell,
    cwd: root,
  });

  const packed = readdirSync(folder)
    .filter((file) => {
      return file.endsWith('.tgz');
    });

  execFileSync('npm', [
    'install',
    '--prefix',
    '.',
    ...packed,
  ], {
    ...inShell,
    cwd: folder,
  });
});

afterAll(() => {
  rmSync(folder, {
    recursive: true,
    force: true,
    maxRetries: 3,
  });
});

const sync = ({ root: cwd, config }: Workspace, ...args: readonly string[]): number | null => {
  const cli = join(folder, 'node_modules', '@faran52', 'git-repo-sync', 'dist', 'cli.js');
  const { status } = spawnSync(process.execPath, [
    cli,
    '--config',
    config,
    ...args,
  ], { cwd });

  return status;
};

describe('the installed command', () => {
  it('copies new commits to the other clone', () => {
    const space = workspace();
    const head = commit(space.work, 'b.txt', 'two\n');

    const code = sync(space, 'site', '--from', 'work', '--yes', '--offline');
    const after = look(space.home);

    expect(code).toBe(0);
    expect(after.main).toBe(head);
  });

  it('changes nothing on a dry run', () => {
    const space = workspace();
    const before = look(space.home);

    commit(space.work, 'b.txt', 'two\n');

    const code = sync(space, 'site', '--from', 'work', '--dry-run', '--offline');

    const after = look(space.home);

    expect(code).toBe(0);
    expect(after).toEqual(before);
  });

  it('refuses to drop commits only the target has, then keeps a backup when told to', () => {
    const space = workspace();
    const lost = commit(space.home, 'c.txt', 'three\n');
    const head = commit(space.work, 'b.txt', 'two\n');

    const refused = sync(space, 'site', '--from', 'work', '--yes', '--offline');

    const untouched = look(space.home);

    expect(refused).toBe(1);
    expect(untouched.main).toBe(lost);

    const allowed = sync(space, 'site', '--from', 'work', '--yes', '--overwrite', '--offline');

    const after = look(space.home);

    expect(allowed).toBe(0);
    expect(after.main).toBe(head);
    expect(after.backups).toContain(lost);
  });
});

# Contributing

```sh
pnpm install
pnpm check
```

`pnpm check` lints, typechecks, runs the tests with coverage and builds. Coverage has to stay at 100%. The
tests use real repositories in a temporary folder, never yours.

The setup is [LintelJS](https://github.com/Faran52/linteljs) 2.1.

## Layout

```
src/main.ts     the entry, built to dist/cli.js
src/cli/        commands, menu and prompts
src/config/     the saved pairs
src/git/        every Git command, and the plan for a sync
src/model/      errors
docs/           the documentation and its screenshots
```

`cli` may import `config`, `git` and `model`. Nothing imports the other way, and the linter checks it.

## Checks on GitHub

Every push and pull request runs `pnpm check` on Linux, macOS and Windows, starts the build on the oldest
supported Node, and audits the dependencies. The audit also runs every Monday.

## Release

1. Set the version in `package.json` and write what changed in `CHANGELOG.md`, under `## <version>`.
2. Push to `main` and wait for the checks.
3. Push that commit as a branch named after the version: `git push origin main:refs/heads/v<version>`.

`release.yml` waits for the checks, publishes to npm, tags the commit, writes the GitHub release and
deletes the branch. If it stops halfway, rerun it.

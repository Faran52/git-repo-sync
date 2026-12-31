# git-repo-sync

[![Build Status](https://img.shields.io/github/actions/workflow/status/Faran52/git-repo-sync/ci.yml?branch=main&logo=github&style=for-the-badge)](https://github.com/Faran52/git-repo-sync/actions/workflows/ci.yml)
[![npm](https://img.shields.io/npm/v/@faran52/git-repo-sync.svg?style=for-the-badge)](https://www.npmjs.com/package/@faran52/git-repo-sync)
[![Node](https://img.shields.io/node/v/@faran52/git-repo-sync?style=for-the-badge)](https://www.npmjs.com/package/@faran52/git-repo-sync)

Copy a branch between two local clones that do not share a remote, without losing commits.

It is for one project that lives in two places, such as two Git hosts or two accounts, with a clone
of each on your machine. Commits are copied as they are, so hashes, authors and dates stay the same.

- **Shows the change first.** You see which commits the target gains and which it would drop.
- **Keeps what it drops.** Dropped commits get a backup, and you get the command that restores them.
- **Leaves your edits alone.** A sync that would replace an uncommitted file stops.
- **Leaves nothing behind.** No remote is added to either clone, and nothing is pushed.

## Install

Needs Node 22.18 or later, and Git.

```sh
npm install --global @faran52/git-repo-sync
```

## Use

```sh
git-repo-sync
```

This opens a menu with your saved pairs of clones. Pick one to sync, or add, edit or remove a pair.
The first run starts with adding one. Then it asks for the direction and the branch. `git repo-sync` works too.

You can also give the answers up front:

```sh
git-repo-sync add website work=~/code/website-work personal=~/code/website

git-repo-sync website --from work
git-repo-sync website --from work --branch main --yes
```

| Command | What it does |
| --- | --- |
| `git-repo-sync [pair]` | Sync a branch, asking for what is missing. Alone, it opens the menu |
| `git-repo-sync add <pair> <side>=<path> <side>=<path>` | Save a pair of clones |
| `git-repo-sync edit <pair>` | Change a pair's names and paths, one question at a time |
| `git-repo-sync edit <pair> <side>=<path>` | Change a path without questions |
| `git-repo-sync list` | Show the saved pairs |
| `git-repo-sync remove <pair>` | Forget a pair. The clones stay |

| Option | What it does |
| --- | --- |
| `-f`, `--from <side>` | The side to copy from |
| `-b`, `--branch <name>` | The branch to copy. Default: the one checked out there |
| `-n`, `--dry-run` | Show what would change, and stop |
| `-y`, `--yes` | Do not ask. Still refuses to drop commits without `--overwrite` |
| `--overwrite` | Allow dropping commits that only the target has |
| `--offline` | Do not fetch the source's own remote first |
| `-c`, `--config <file>` | Use this config file |

The exit code is 0 when the sync is done, 1 when it failed and 130 when you cancelled.

## What a sync does

1. Fetches the source's own remote, and warns if the source is behind it.
2. Copies the branch's commits into the target. No branch or file changes yet.
3. Shows the difference and asks.
4. Moves the target's branch to the same commit as the source's.

If only the target has some commits, the sync drops them from the branch and keeps them under
`refs/git-repo-sync/backups/`. Delete a backup with `git update-ref -d <ref>` once you do not need it.

Tags, uncommitted changes and other branches are not copied. Files that you had staged in the target
may end up unstaged after a sync that drops commits. Their contents stay.

## Config

Pairs are saved in `~/.config/git-repo-sync/config.json`, or under `$XDG_CONFIG_HOME` if it is set.
`GIT_REPO_SYNC_CONFIG` or `--config` names another file. A relative path in it starts from the file's folder.

```json
{
  "pairs": {
    "website": {
      "work": "~/code/website-work",
      "personal": "~/code/website"
    }
  }
}
```

## Develop

```sh
pnpm install
pnpm check
```

The setup is [LintelJS](https://github.com/Faran52/linteljs) 2.1. `pnpm check` lints, typechecks, runs the
tests and builds. The tests use real repositories in a temporary folder.

## License

[MIT](LICENSE)

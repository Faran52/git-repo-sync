# git-repo-sync

[![Build Status](https://img.shields.io/github/actions/workflow/status/Faran52/git-repo-sync/ci.yml?branch=main&logo=github&style=for-the-badge)](https://github.com/Faran52/git-repo-sync/actions/workflows/ci.yml)
[![npm](https://img.shields.io/npm/v/@faran52/git-repo-sync.svg?style=for-the-badge)](https://www.npmjs.com/package/@faran52/git-repo-sync)
[![Node](https://img.shields.io/node/v/@faran52/git-repo-sync?style=for-the-badge)](https://www.npmjs.com/package/@faran52/git-repo-sync)

Copy a branch between two local clones that do not share a remote, without losing commits.

It is for one project that lives in two places, such as two Git hosts or two accounts, with a clone
of each on your machine. Commits are copied as they are, so hashes, authors and dates stay the same.

![A sync from start to finish: pick the pair, the direction and the branch, see the two new commits, and confirm](https://raw.githubusercontent.com/Faran52/git-repo-sync/main/docs/images/sync.png)

- **Shows the change first.** You see which commits the target gains and which it would drop.
- **Keeps what it drops.** Dropped commits get a backup, and you get the command that restores them.
- **Leaves your edits alone.** A sync that would replace an uncommitted file stops.
- **Pushes nothing.** No remote is added to either clone, and what happens next is up to you.

## Install

Needs Node 22.18 or later, and Git.

```sh
npm install --global @faran52/git-repo-sync
```

## Quick start

```sh
git-repo-sync
```

The first run asks for a pair: a name, then the name and path of each clone. After that it opens a
menu, where you pick a pair to sync, or add, edit or remove one.

![The menu, with two saved pairs and the actions to add, edit and remove one](https://raw.githubusercontent.com/Faran52/git-repo-sync/main/docs/images/menu.png)

Or give the answers up front:

```sh
git-repo-sync add website work=~/code/website-work personal=~/code/website
git-repo-sync website --from work
```

Then push from the target as you normally would.

## Documentation

- [Guide](https://github.com/Faran52/git-repo-sync/blob/main/docs/guide.md): every situation, step by step, with screenshots
- [Commands and config](https://github.com/Faran52/git-repo-sync/blob/main/docs/commands.md): all commands, options, exit codes and the config file
- [How it works](https://github.com/Faran52/git-repo-sync/blob/main/docs/how-it-works.md): what a sync runs, what it never touches, and backups
- [Troubleshooting](https://github.com/Faran52/git-repo-sync/blob/main/docs/troubleshooting.md): what each message means and what to do
- [Contributing](https://github.com/Faran52/git-repo-sync/blob/main/CONTRIBUTING.md) and the [changelog](https://github.com/Faran52/git-repo-sync/blob/main/CHANGELOG.md)

## License

[MIT](https://github.com/Faran52/git-repo-sync/blob/main/LICENSE)

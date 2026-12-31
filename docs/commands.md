# Commands and config

## Commands

| Command | What it does |
| --- | --- |
| `git-repo-sync` | Open the menu: sync, add, edit or remove a pair |
| `git-repo-sync <pair>` | Sync a branch, asking for what is missing |
| `git-repo-sync add` | Save a pair, one question at a time |
| `git-repo-sync add <pair> <side>=<path> <side>=<path>` | Save a pair without questions |
| `git-repo-sync edit <pair>` | Change a pair's names and paths, one question at a time |
| `git-repo-sync edit <pair> <side>=<path>` | Change a path without questions |
| `git-repo-sync list` | Show the saved pairs |
| `git-repo-sync remove <pair>` | Forget a pair. The clones stay |

`git repo-sync` works too, because Git runs any `git-*` command on your path.

A pair cannot be named `add`, `edit`, `list` or `remove`, or start with `-`.

## Sync options

| Option | What it does |
| --- | --- |
| `-f`, `--from <side>` | The side to copy from |
| `-b`, `--branch <name>` | The branch to copy. Default: the one checked out there |
| `-n`, `--dry-run` | Show what would change, and stop |
| `-y`, `--yes` | Do not ask. Still refuses to drop commits without `--overwrite` |
| `--overwrite` | Allow dropping commits that only the target has. A backup is kept |
| `--offline` | Do not fetch the source's own remote first |

With one saved pair, `--from` is enough and the pair's name can be left out.

## Other options

| Option | What it does |
| --- | --- |
| `-c`, `--config <file>` | Use this config file. Works with every command |
| `-h`, `--help` | Show the help |
| `-v`, `--version` | Show the version |

## Exit codes

| Code | Meaning |
| --- | --- |
| 0 | Done, already in sync, or a dry run |
| 1 | Failed, or stopped because commits would be dropped |
| 130 | You cancelled |

Warnings and errors go to stderr.

## Config file

Pairs are saved as JSON. The first of these that is set names the file:

1. `--config <file>`
2. `GIT_REPO_SYNC_CONFIG`
3. `$XDG_CONFIG_HOME/git-repo-sync/config.json`
4. `~/.config/git-repo-sync/config.json`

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

Each pair has exactly two sides. You can edit the file by hand: `~` is your home folder, and a relative
path starts from the file's own folder. The commands save full paths.

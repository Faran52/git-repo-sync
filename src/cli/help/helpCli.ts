import packageJson from '../../../package.json' with { type: 'json' };

export const HELP = `git-repo-sync ${packageJson.version}
${packageJson.description}

Usage
  git-repo-sync [pair] [options]                    Sync a branch. Alone, it opens a menu
  git-repo-sync add <pair> <side>=<path> <side>=<path>  Save a pair of clones
  git-repo-sync edit <pair> [<side>=<path>...]      Change a pair's names or paths
  git-repo-sync list                                Show the saved pairs
  git-repo-sync remove <pair>                       Forget a pair. The clones stay

Sync options
  -f, --from <side>     The side to copy from
  -b, --branch <name>   The branch to copy (default: the one checked out there)
  -n, --dry-run         Show what would change, and stop
  -y, --yes             Do not ask. Still refuses to drop commits without --overwrite
      --overwrite       Allow dropping commits that only the target has
      --offline         Do not fetch the source's own remote first

Options
  -c, --config <file>   Use this config file
  -h, --help            Show this help
  -v, --version         Show the version`;

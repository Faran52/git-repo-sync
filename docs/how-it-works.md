# How it works

## What a sync does

1. **Checks the source.** It fetches the source's own remote and warns if the branch is behind it. It
   also warns if the source has uncommitted changes, since only commits are copied.
2. **Copies the commits.** The target fetches the branch straight from the source's folder. No branch,
   file or remote in the target changes yet.
3. **Compares.** It lists the commits the target gains and the ones only the target has.
4. **Asks.**
5. **Checks again.** If the target's branch moved while the question was open, it stops.
6. **Moves the branch** to the same commit as the source's.

How the branch moves depends on what was found:

| In the target | Branch checked out | Branch not checked out |
| --- | --- | --- |
| Has no commits of its own | `git merge --ff-only` | `git branch --force` |
| Has commits the source does not | Backup, then `git reset --keep` | Backup, then `git branch --force` |
| Does not have the branch | | The branch is created |

Both `merge --ff-only` and `reset --keep` refuse to replace a file with uncommitted changes.

## What it leaves alone

- The source's branches and files. Only its remote-tracking branches are updated, by the fetch.
  `--offline` skips that.
- Your remotes. None is added, and nothing is pushed.
- Tags, stashes, uncommitted changes and every other branch. They are not copied.

Files staged in the target may end up unstaged after a sync that drops commits. Their contents stay.

Git LFS files are not copied, only the pointers that are in the commits.

## Backups

Before commits are dropped, the old tip of the branch is saved in the target under
`refs/git-repo-sync/backups/<timestamp>/<branch>`. Git never cleans up commits that a ref points to, so a
backup stays until you delete it.

```sh
# List them
git for-each-ref refs/git-repo-sync/backups

# See what one holds
git log <ref>

# Bring one back as a new branch
git branch rescued <ref>

# Delete one
git update-ref -d <ref>
```

A normal `git push` does not push backups. `git push --mirror` does.

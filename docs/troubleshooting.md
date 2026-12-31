# Troubleshooting

### Your local changes to the following files would be overwritten

The target has uncommitted edits in a file that the sync changes. Commit or stash them there, then run it
again. Nothing was moved.

### Nothing was changed. Pass --overwrite to drop those commits

The target has commits that the source does not, and nobody was asked because of `--yes` or because there
is no terminal. Check the listed commits, then add `--overwrite`. A backup is kept.

### The source has nothing new. Did you mean to sync from the other side?

The target is ahead of the source. You most likely picked the wrong direction. Cancel and pick the other.

### The source is behind its own remote

Someone pushed to the source's remote and your clone does not have it yet. Pull in the source first, or go
on without those commits.

### Could not fetch the remote

The sync goes on with what the source already has. Check your network and your login for that remote. It
never asks for a password, so a remote that needs one typed in fails here. `--offline` skips the fetch.

### The branch moved after it was checked

Something committed to the target while the question was open. Run the sync again.

### Both sides are the same repository

The two paths lead to one repository. Two worktrees of a repository count as one, and already share their
branches.

### Not a git repository

The path is wrong or the clone was moved. Fix it with `git-repo-sync edit <pair> <side>=<path>`.

### The source has no branch checked out

It is on a detached HEAD. Name the branch with `--branch`.

### Cannot use the config file

The file is not valid, and the message says where. Fix it by hand, or point `--config` at another file. See
[the format](commands.md#config-file).

## Still stuck?

[Open an issue](https://github.com/Faran52/git-repo-sync/issues) with the command, its output and
`git --version`. Remove any private paths and commit messages first.

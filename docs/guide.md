# Guide

A **pair** is two local clones of the same project. Each clone is a **side** with a name you choose.
This guide uses a project called `website`, with a `work` side and a `personal` side.

- [Add a pair](#add-a-pair)
- [Copy new commits](#copy-new-commits)
- [Look without changing anything](#look-without-changing-anything)
- [When both sides have new commits](#when-both-sides-have-new-commits)
- [When an uncommitted edit is in the way](#when-an-uncommitted-edit-is-in-the-way)
- [Change or remove a pair](#change-or-remove-a-pair)
- [Use it in a script](#use-it-in-a-script)

## Add a pair

Run `git-repo-sync`. With nothing saved yet, it starts by asking for a pair:

![Adding a pair: its name, then the name and path of each side. The menu opens after it is saved](images/add.png)

The names `work` and `personal` are only suggestions. Each path is checked as you enter it: it has to
be a Git repository, and the two sides cannot be the same one.

In one line:

```sh
git-repo-sync add website work=~/code/website-work personal=~/code/website
```

## Copy new commits

Pick the pair, the direction and the branch. The branch starts as the one checked out in the source.

![Two commits are copied from work to personal after you confirm](images/sync.png)

`personal` is now on the same commit as `work`, with the same hashes. Nothing was pushed, so push from
`personal` when you are ready.

If the source is behind its own remote, you are told first, and can stop to pull there.

## Look without changing anything

`--dry-run` shows the difference and stops:

![A dry run lists two commits and changes nothing](images/dry-run.png)

## When both sides have new commits

A sync makes the target match the source. It does not merge. Commits that only the target has leave
its branch, so they are listed and the question starts on **No**:

![One commit would be dropped. After you agree, a backup and an undo command are printed](images/backup.png)

The dropped commits are kept as a backup. Paste the `To undo` command to put the branch back.

To keep both sets of commits, answer No, sync the other way into a separate branch or merge by hand, and
then sync the result.

## When an uncommitted edit is in the way

If a sync would replace a file you have changed but not committed, Git refuses and nothing moves:

![The sync stops because header.ts has local changes](images/blocked.png)

Commit or stash the file in the target, then run it again. Edits to files that the sync does not touch
do not stop it.

## Change or remove a pair

Pick **Edit a pair** or **Remove a pair** in the menu, or use the commands:

![Listing the pairs, changing a path and removing a pair](images/list.png)

Removing a pair only takes it off the list. The clones stay.

## Use it in a script

Name the pair and the side to copy from, and pass `--yes`:

```sh
git-repo-sync website --from work --yes
```

It will not drop commits on `--yes` alone. It exits with code 1 until you also pass `--overwrite`, and
it still keeps a backup:

![Without --overwrite the sync stops. With it, the commit is dropped and a backup is kept](images/script.png)

Where there is no terminal, such as in a cron job, it never asks, even without `--yes`.

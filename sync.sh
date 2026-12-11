#!/bin/sh
# Push this laptop's Herdr UI changes and pull the others'. The repo is PUBLIC.
cd "$(dirname "$0")" || exit 1
# Commits go out under GitHub's no-reply address, never the machine's own email.
git config user.name sgoroshko
git config user.email 19594664+sgoroshko@users.noreply.github.com

git add -A
# ponytail: pattern check only (common tokens, private keys, home paths), not a full secret scanner
if git diff --cached -U0 | grep '^+' | grep -E 'sk-[A-Za-z0-9_-]{20,}|gh[pousr]_[A-Za-z0-9]{30,}|github_pat_[A-Za-z0-9_]{20,}|glpat-[A-Za-z0-9_-]{20}|AKIA[0-9A-Z]{16}|BEGIN [A-Z ]*PRIVATE KEY|/(Users|home)/[A-Za-z0-9]'; then
  git reset -q
  echo "Stopped: the lines above look private. Nothing was committed or pushed." >&2
  exit 1
fi
git diff --cached --quiet || git commit -qm "ui: sync"

if ! git pull -q --rebase; then
  git rebase --abort 2>/dev/null
  echo "Pull failed (conflict or no network). Local files are unchanged; ask Claude to resolve it." >&2
  exit 1
fi
git push -q && echo "Synced."

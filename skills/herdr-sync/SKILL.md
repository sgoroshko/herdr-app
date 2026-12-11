---
name: herdr-sync
description: Use when the user asks to sync the Herdr UI between laptops ("синхронизируй хердер", "запушь интерфейс herdr", "подтяни изменения хердера", "sync herdr"). Pushes local ~/.config/herdr-app changes to the public GitHub repo and pulls changes made on other machines.
---

# herdr-sync

The repo in `~/.config/herdr-app` is **public** (github.com/sgoroshko/herdr-app).

1. `git -C ~/.config/herdr-app status --short` and `git diff`: read what is about to be published. Nothing personal may go out (work project names, hosts, tokens). If unsure, ask the user first.
2. Remember `git -C ~/.config/herdr-app rev-parse HEAD`, then run `~/.config/herdr-app/sync.sh`.
3. On a conflict: `git pull --rebase`, resolve keeping both sides' intent, `git rebase --continue`, run `sync.sh` again. Never leave conflict markers: Herdr reloads files as they change.
4. For every mod that changed since the remembered commit, run `herdr-app check ~/.config/herdr-app/mods/<name>`.
5. Tell the user in a few lines what went out and what came in.

Never loosen `.gitignore` or the secret check in `sync.sh` just to make a sync pass.

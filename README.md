# herdr-app

My [Herdr](https://herdr.dev) desktop layout (`my-layout`) and its mods. The repo mirrors `~/.config/herdr-app`; only what `.gitignore` whitelists is tracked.

## Install on another Mac

Open Herdr once, quit it, then:

```sh
rsync -a --exclude '*.sock' ~/.config/herdr-app/ ~/herdr-app.bak/   # backup
cd ~/.config/herdr-app
git init -b main
git remote add origin https://github.com/sgoroshko/herdr-app.git
git fetch origin
git checkout -f -B main origin/main      # overwrites keys.json, settings.json
git config credential.helper '!gh auth git-credential'   # push with your `gh auth login`
mkdir -p ~/.claude/skills
ln -s ~/.config/herdr-app/skills/herdr-sync ~/.claude/skills/herdr-sync
```

Open Herdr and run `herdr-app do layout.switch '{"name":"my-layout"}'`.

For the Claude limits widget, pipe your Claude Code status line's input JSON into `~/.config/herdr-app/mods/my-limits/save-limits.sh`.

Pushing needs GitHub access (`gh auth login`).

## Sync

`~/.config/herdr-app/sync.sh`, or ask Claude to "sync herdr". Herdr reloads changed files by itself.

## License

Apache-2.0. Built on other people's work: see `NOTICE` and `THIRD_PARTY.md`.

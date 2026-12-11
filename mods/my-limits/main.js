// Claude Code and Codex limits (5-hour and weekly) as compact bars under the sidebar, with a toast at 80% and 100%.
// Claude: ~/.cache/herdr-claude-limits/<account>.json, written by save-limits.sh from the status line's JSON.
// Codex: codex-limits.py reads the newest Codex session log. Nothing here touches the network.
import { View, div, image } from "gpui-kit";
import { v_flex, h_flex } from "gpui-base";
import { exec, watchFolder, home, theme, notify, shared, setShared, run, layout } from "herdr";

const STALE = 30 * 60; // a snapshot older than this says how old it is
const ALERTED = "my-limits.alerted"; // "<provider>:<window>:<resets_at>:<level>" already toasted
const ICON = 24, ROW = 10, PAD = 8, GAP = 8, BAR = 4; // ICON: provider mark; ROW: one window's line; BAR: progress bar thickness
const MARK = "C"; // time marker on the bar: A triangle below, B dot, C stripe
const SEG = 10; // cells per bar, like HP pips
const DIR = "mods/my-limits";

const span = (s) => {
  const d = Math.floor(s / 86400), h = Math.floor((s % 86400) / 3600), m = Math.floor((s % 3600) / 60);
  return d ? `${d}d ${h}h` : h ? `${h}h ${m}m` : `${Math.max(m, 1)}m`;
};
// The sidebar as a narrow rail (same test as my-sidebar): limits shrink to the mark and the percentages, no bars.
const findNode = (n, id) => (n?.id === id ? n : (n?.children ?? []).map((c) => findNode(c, id)).find(Boolean) ?? null);
const sidebarW = () => findNode(layout(), "sidebar")?.size?.px ?? Infinity;
const narrow = () => sidebarW() < 120;
const winLabel = (min) => (min === 300 ? "5h" : min === 10080 ? "7d" : min ? `${Math.round(min / 60)}h` : "–");

export default class Limits extends View {
  init(_props, cx) {
    this.dir = `${home()}/.cache/herdr-claude-limits`;
    this.claude = [];
    this.codex = null;
    this.height = 0;
    this.load(cx);
    cx.timer.every(30000, (cx) => this.load(cx)); // also moves the countdowns on
    cx.spawn(async (cx) => { try { for (;;) { await watchFolder(this.dir); this.load(cx); } } catch { /* no folder yet: the timer finds it */ } });
  }

  load(cx) {
    cx.spawn(async (cx) => {
      try {
        const r = await exec("sh", ["-c", 'for f in "$1"/*.json; do [ -f "$f" ] && cat "$f" && echo; done', "limits", this.dir]);
        const list = [];
        for (const line of r.stdout.split("\n")) {
          try { const s = JSON.parse(line); if (s?.account && s.rate_limits) list.push(s); } catch { /* half-written */ }
        }
        this.claude = list.sort((a, b) => a.account.localeCompare(b.account));
      } catch { this.claude = []; }
      try {
        const r = await exec("python3", ["-I", `${home()}/.config/herdr-app/mods/my-limits/codex-limits.py`]);
        this.codex = r.code === 0 && r.stdout.trim() ? JSON.parse(r.stdout) : null;
      } catch { this.codex = null; }
      this.alert();
      cx.notify();
    });
  }

  // One provider per entry: { id, name, plan, updated, rows: [{ key, label, pct, resets }] }.
  providers() {
    const out = this.claude.map((a) => ({
      id: `claude:${a.account}`, name: a.account === "claude" ? "Claude" : `Claude ${a.account.replace(/^claude-/, "")}`, plan: a.plan, updated: a.updated,
      rows: [["five_hour", "5h"], ["seven_day", "7d"]].filter(([k]) => a.rate_limits[k])
        .map(([k, label]) => ({ key: k, label, pct: a.rate_limits[k].used_percentage, resets: a.rate_limits[k].resets_at, len: k === "five_hour" ? 18000 : 604800 })),
    }));
    const c = this.codex?.rate_limits;
    if (c) {
      out.push({
        id: "codex", name: "Codex", plan: c.plan_type ? c.plan_type[0].toUpperCase() + c.plan_type.slice(1) : "", updated: this.codex.at,
        rows: [c.primary, c.secondary].filter(Boolean).map((w, i) => ({ key: i ? "secondary" : "primary", label: winLabel(w.window_minutes), pct: w.used_percent, resets: w.resets_at, len: (w.window_minutes ?? 0) * 60 })),
      });
    }
    return out;
  }

  alert() {
    const now = Date.now() / 1000, seen = { ...(shared(ALERTED) ?? {}) };
    let changed = false;
    for (const k of Object.keys(seen)) if (Number(k.split(":").slice(-2)[0]) <= now) { delete seen[k]; changed = true; }
    for (const p of this.providers()) {
      if (now - (p.updated ?? 0) > STALE) continue;
      for (const w of p.rows) {
        if (!w.resets || w.resets <= now) continue;
        const pct = Math.round(w.pct ?? 0), level = [100, 80].find((x) => pct >= x);
        if (!level) continue;
        const id = `${p.id}:${w.key}:${w.resets}:${level}`;
        if (seen[id]) continue;
        seen[id] = true; changed = true;
        if (level === 100) seen[`${p.id}:${w.key}:${w.resets}:80`] = true;
        notify({ title: `${p.name} ${w.label} limit at ${pct}%`, body: `${p.plan ? p.plan + " · " : ""}resets in ${span(w.resets - now)}`, level: level === 100 ? "error" : "warning" });
      }
    }
    if (changed) setShared(ALERTED, seen);
  }

  // A window's state: percent used now (0 once its reset has passed), and the color it deserves.
  state(t, w, now) {
    const over = w.resets && w.resets <= now;
    const pct = over ? 0 : Math.max(0, Math.min(100, Math.round(w.pct ?? 0)));
    return { pct, over, color: pct >= 80 ? t.blocked : pct >= 50 ? t.ansi3 : t.accent };
  }

  mark(p, size) {
    return image(`${DIR}/icons/${p.id.startsWith("claude") ? "claude" : p.id}.svg`).size(size).flex_none().rounded(5);
  }

  // A full-width bar that fills left to right.
  bar(t, color, pct) {
    return h_flex().flex_1().min_w(0).h(BAR).gap(2).children(Array.from({ length: SEG }, (_, i) => {
      const f = Math.max(0, Math.min(100, (pct - (i * 100) / SEG) * SEG)); // how much of this cell is filled
      return div().flex_1().min_w(0).h_full().rounded(1).bg(t.raised).overflow_hidden().when(f > 0, (el) => el.child(div().h_full().w(`${f}%`).bg(color)));
    }));
  }

  // Height of one provider's block. Same at every width, so crossing a threshold never resizes the block (that made it jump).
  provH(p) { return Math.max(ICON, p.rows.length * ROW); }

  tip(p, now) {
    return `${p.name}${p.plan ? " " + p.plan : ""}\n` + p.rows.map((w) => {
      const { pct, over } = this.state({}, w, now);
      return `${w.label}: ${pct}% used${over ? " (reset)" : w.resets ? ` · resets in ${span(w.resets - now)}` : ""}`;
    }).join("\n");
  }

  render(cx) {
    const t = theme(), now = Date.now() / 1000, list = this.providers(), w = sidebarW(), rail = w < 120, wide = w >= 220;
    const gap = GAP;
    const height = list.length ? 2 * PAD + list.reduce((h, p) => h + this.provH(p), 0) + (list.length - 1) * gap : 1;
    if (height !== this.height) { this.height = height; cx.spawn(async () => run("layout.resize", { id: "limits", px: height })); }
    if (!list.length) return div();
    const box = v_flex().id("limits").size_full().min_h(0).bg(t.chrome).border_t(1).border_color(t.border).py(PAD);
    // Narrow: the mark and the percentages. Medium: plus bars. Wide: plus the time to reset and the age.
    if (rail) {
      return box.items_center().gap(gap).children(list.map((p) =>
        h_flex().id(`p-${p.id}`).h(this.provH(p)).flex_none().gap(5).items_center().tooltip(this.tip(p, now)).child(this.mark(p, ICON))
          .child(v_flex().children(p.rows.map((r) => {
            const { pct, color } = this.state(t, r, now);
            return div().h(ROW).flex().items_center().text_size(10.5).font_semibold().text_color(pct >= 50 ? color : t.foreground).child(`${pct}%`);
          })))));
    }
    // Per provider: the mark and two bars (5h above, 7d below). The fill is the usage; the dot is how far the window has run
    // (left end: it opened, right end: it resets). Percent and reset time are in the tooltip.
    return box.px(10).gap(gap).children(list.map((p) => {
      const st = p.rows.map((r) => ({ r, ...this.state(t, r, now) }));
      const tick = (x) => (x.r.len && x.r.resets && !x.over ? Math.max(0, Math.min(100, 100 - ((x.r.resets - now) / x.r.len) * 100)) : null);
      return h_flex().id(`p-${p.id}`).h(this.provH(p)).flex_none().gap(8).items_center().tooltip(this.tip(p, now)).child(this.mark(p, ICON))
        .child(v_flex().flex_1().min_w(0).self_start().children(st.map((x) => {
          const at = tick(x);
          // One usage bar; the marker runs along it as the window elapses (left: opened, right: resets).
          const m = () => MARK === "A" ? div().absolute().top(4).left(`${at}%`).ml(-5).text_size(10).text_color(t.foreground).child("▴")
            : MARK === "B" ? div().absolute().top((ROW - 6) / 2).left(`${at}%`).ml(-3).size(6).rounded(3).bg(t.foreground)
            : div().absolute().top(0).left(`${at}%`).ml(-1).w(2).h(ROW).rounded(1).bg(t.foreground);
          return h_flex().h(ROW).flex().items_center().relative().child(this.bar(t, x.color, x.pct)).when(at !== null, (el) => el.child(m()));
        })));
    }));
  }
}

// MODIFIED FILE (Apache-2.0, section 4b): based on Herdr's shipped `new-menu` mod. See NOTICE.
import { View, div, svg, image } from "gpui-kit";
import { h_flex, v_flex } from "gpui-base";
import { theme, spaces, panes, knownAgents, run, openOverlay, closeOverlay, props, window, keys, shared, setShared } from "herdr";

// The last agents each machine reported, shown at once while knownAgents() checks again.
const KNOWN = "new-menu.agents";
// Only these agents are listed (by key or name prefix).
const SHOW = ["claude", "codex"];
// Global keys for them (keys.json: cmd-shift-1, cmd-shift-2), shown as a hint.
const GLOBAL = { claude: "⇧⌘1", codex: "⇧⌘2" };

function shortcut(name) {
  const k = keys().find(b => b.section === "global" && b.action === name);
  if (!k?.keys.trim()) return "";
  const mac = window()?.platform === "macos";
  const names = mac ? { ctrl: "⌃", alt: "⌥", shift: "⇧", cmd: "⌘", fn: "fn" } : { ctrl: "Ctrl", alt: "Alt", shift: "Shift", cmd: "Super", fn: "Fn" };
  const alias = { secondary: mac ? "cmd" : "ctrl", super: "cmd", win: "cmd" };
  return k.keys.trim().split(/\s+/).map(stroke => {
    const parts = stroke.split("-");
    let key = parts.pop();
    if (key === "") { key = "-"; parts.pop(); }
    const held = new Set(parts.map(m => alias[m.toLowerCase()] ?? m.toLowerCase()));
    if (/^[A-Z]$/.test(key)) held.add("shift");
    const label = key.length === 1 ? key.toUpperCase() : key[0].toUpperCase() + key.slice(1).toLowerCase();
    return [...Object.keys(names).filter(m => held.has(m)).map(m => names[m]), label].join(mac ? "" : "+");
  }).join(" ");
}

export default class NewMenu extends View {
  init(_props, cx) {
    const machine = spaces().find(s => s.active)?.machine;
    const where = machine ?? "";
    this.agents = shared(KNOWN)?.[where] ?? [];
    this.handle = cx.focus_handle();
    this.handle.focus();
    cx.spawn(async cx => {
      try {
        this.agents = await knownAgents({ on: machine });
        setShared(KNOWN, { ...shared(KNOWN), [where]: this.agents });
      }
      catch { this.failed = true; }
      cx.notify();
    });
  }
  // Rows: { id, icon, name, hint, enabled, act, before }. `before` is a section label or a divider drawn above the row.
  items(space, installed) {
    const t = theme();
    const go = (argv, name) => () => run("tab.new", { name, space: space?.id, argv });
    const out = [{ id: "terminal", icon: svg("icons/shell.svg").size(14), name: "Terminal", hint: [shortcut("tab.new"), "t"].filter(Boolean).join("  ·  "), enabled: true, act: () => run("tab.new", { space: space?.id }) }];
    installed.forEach((a, i) => out.push({
      id: a.key, icon: a.tint ? svg(a.icon).size(14).text_color(t.foreground) : image(a.icon).size(14), name: a.name, hint: [GLOBAL[a.key], i < 9 ? String(i + 1) : ""].filter(Boolean).join("  ·  "), enabled: true,
      act: go(a.run, a.name), agent: true, before: i === 0 ? "label" : null,
    }));
    const folder = panes().find(p => p.focused)?.cwd;
    const wt = (action, width, height) => () => openOverlay({ mod: "worktree", kind: "dialog", width, height, props: { space: space?.id, folder, action } });
    out.push({ id: "space", icon: div().w(14).child("+"), name: "New space", hint: shortcut("space.new"), enabled: true, act: () => run("space.new"), before: "divider" });
    out.push({ id: "worktree", icon: svg("mods/workspace-chrome/branch.svg").size(14), name: "New worktree\u2026", hint: "", enabled: Boolean(space), act: wt("new", 460, 280) });
    out.push({ id: "worktree-open", icon: svg("mods/workspace-chrome/branch.svg").size(14), name: "Open worktree\u2026", hint: "", enabled: Boolean(space), act: wt("open", 560, 480) });
    return out;
  }
  row(it, selected, cx) {
    const t = theme();
    return h_flex().id(it.id).h(31).px(9).gap(10).rounded(7).items_center().flex_none()
      .text_color(it.enabled ? t.foreground : t.dim).when(selected && it.enabled, el => el.bg(t.selected))
      .on_mouse_move((_e, c) => { const i = this.list.indexOf(it); if (it.enabled && this.sel !== i) { this.sel = i; c.notify(); } })
      .on_click(() => { if (it.enabled) { closeOverlay(props().overlay); it.act(); } })
      .child(it.icon).child(div().flex_1().child(it.name)).child(div().text_size(11).text_color(t.dim).child(it.hint));
  }
  render() {
    const t = theme();
    const space = spaces().find(s => s.active);
    const installed = this.agents.filter(a => a.installed && SHOW.some(k => a.key === k || a.name.toLowerCase().startsWith(k)));
    const list = this.list = this.items(space, installed);
    this.sel = Math.min(this.sel ?? 0, list.length - 1);
    const pick = (it) => { closeOverlay(props().overlay); it.act(); };
    const step = (d) => { let i = this.sel; do i = (i + d + list.length) % list.length; while (!list[i].enabled); this.sel = i; };
    const children = [];
    list.forEach((it, i) => {
      if (it.before === "label") children.push(div().px(9).pt(8).pb(4).text_size(11).text_color(t.dim).child("Start an agent"));
      if (it.before === "divider") children.push(div().h(1).mx(4).my(5).bg(t.border));
      children.push(this.row(it, i === this.sel));
    });
    return v_flex().min_h(0).w_full().h(Math.min(491, 167 + Math.max(1, installed.length) * 31)).bg(t.popover).p(5).text_size(12.8)
      .id("new-menu").track_focus(this.handle)
      .on_key_down((e, cx) => {
        if (e.modifiers.control || e.modifiers.platform || e.modifiers.alt) return;
        const k = e.key;
        if (k === "down") step(1);
        else if (k === "up") step(-1);
        else if (k === "enter") return (cx.stop_propagation(), pick(list[this.sel]));
        else if (k === "escape") return (cx.stop_propagation(), closeOverlay(props().overlay));
        else if (k === "t") return (cx.stop_propagation(), pick(list[0]));
        else if (/^[1-9]$/.test(k)) { const a = list.filter(x => x.agent)[Number(k) - 1]; if (!a) return; return (cx.stop_propagation(), pick(a)); }
        else return;
        cx.stop_propagation(); cx.notify();
      })
      .children(children);
  }
}

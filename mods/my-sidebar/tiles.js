// Tiles view for my-sidebar. The tile-grid idea is from mercy719/herdr-arc; the code here is new.
// Also the view toggle and the project avatar, which the tree view uses too.
import { div, svg, image } from "gpui-kit";
import { v_flex, h_flex, Avatar, AvatarImage, AvatarFallback } from "gpui-base";
import { spaces, agents, run, theme, shared, setShared, settings, openOverlay, readTextFile, appHome } from "herdr";
import { openSpaceMenu } from "./menu.js";

const MARK = { ansi6: "#22a99a", ansi3: "#e3814f", ansi4: "#5b8def", ansi5: "#8b7cf6", ansi2: "#3fae6a", ansi1: "#d9649a" };
const TILE_MIN = 56, GAP = 4, PAD_X = 8;
const columnsFor = (w) => Math.max(2, Math.min(8, Math.floor((w - 2 * PAD_X + GAP) / (TILE_MIN + GAP))));
const GREEN = "#34c759";
const agentTitle = (a) => (a?.title ?? "").replace(/^[^\p{L}\p{N}]+/u, "").trim();

export const mode = () => (shared("sidebar.view") === "tiles" ? "tiles" : "tree");
export const setMode = (m) => setShared("sidebar.view", m);
export const toggleMode = () => setMode(mode() === "tiles" ? "tree" : "tiles");

// Space color: the one the tree view stores (shared "space.colors"), so a project looks the same in both views.
export function colorOf(t, s) {
  const c = (shared("space.colors") ?? {})[s.id] ?? "ansi6";
  return c.startsWith("#") ? c : (MARK[c] ?? t[c] ?? t.accent);
}

// A project's picture, under mods/my-sidebar/icons/ (Herdr loads images only from under mods/). Picked from the
// right-click menu (shared "sidebar.icons": space id -> file), or listed by space name in icons/index.json
// ({"my-space": "my-space.png"}), which is how an agent can hand a project a drawn icon. None: its letter on its color.
export const ICONS_DIR = "mods/my-sidebar/icons";
let byName = {};
export async function loadIconIndex() {
  try { byName = JSON.parse(await readTextFile(`${appHome()}/${ICONS_DIR}/index.json`)); } catch { byName = {}; }
}
export function iconOf(s) {
  const f = (shared("sidebar.icons") ?? {})[s.id] ?? (s.name ? byName[s.name] : null);
  return typeof f === "string" && f ? `${ICONS_DIR}/${f.replace(/[^A-Za-z0-9_.-]/g, "_")}` : null;
}

export function avatar(t, s, size, radius, fill = colorOf(t, s)) {
  const letter = ([...(s.name ?? "")][0] ?? "?").toUpperCase();
  const box = (el) => el.size(size).flex_none().rounded(radius).bg(fill).items_center().justify_center()
    .text_size(Math.round(size * 0.48)).font_bold().text_color("#ffffff").child(letter);
  const custom = iconOf(s);
  if (!custom) return box(h_flex());
  return Avatar.new().w(size).h(size).flex_none().rounded(radius).overflow_hidden()
    .image(AvatarImage.new(custom).size_full())
    .fallback(AvatarFallback.new().size_full().bg(fill).items_center().justify_center()
      .text_size(Math.round(size * 0.48)).font_bold().text_color("#ffffff").child(letter));
}

// Two small buttons, the shown view lit.
export function viewToggle(t) {
  const now = mode();
  const btn = (m, tip) => div().id(`view-${m}`).size(24).flex_none().flex().items_center().justify_center().rounded(6).cursor_pointer()
    .tooltip(tip).accessibility_label(tip)
    .when(now === m, (el) => el.bg(t.selected).text_color(t.foreground))
    .when(now !== m, (el) => el.text_color(t.dim).hover((s) => s.bg(t.hover).text_color(t.foreground)))
    .on_click(() => setMode(m))
    .child(svg(`mods/my-sidebar/view-${m}.svg`).size(14));
  return h_flex().flex_none().gap(2).mr(4).child(btn("tree", "Tree (cmd-shift-e)")).child(btn("tiles", "Tiles (cmd-shift-e)"));
}

export function badge(t, s, size) {
  const mine = agents().filter((a) => a.space === s.id);
  const has = (st) => mine.some((a) => a.status === st) || s.status === st;
  const [color, period] = has("blocked") ? [t.blocked, 700] : has("done") ? [t.success ?? GREEN, 0] : has("working") ? [t.working, 1100] : [];
  if (!color) return null;
  return div().size(Math.round(size * 0.64)).flex_none().rounded_full().bg(color).border(1.5).border_color(t.chrome)
    .when(period > 0, (el) => el.loop("opacity", { from: 0.2, to: 1, period }));
}

function tabMark(t, status) {
  if (status === "working") return svg("mods/workspace-chrome/spinner.svg").size(12).flex_none().text_color(t.working).spin(900);
  if (status === "blocked") return div().flex_none().px(6).h(18).rounded(5).bg(t.blocked + "26").text_size(10.5).font_semibold().text_color(t.blocked).flex().items_center().child("Needs you");
  if (status === "done") return div().size(7).mx(3).flex_none().rounded_full().bg(t.success ?? GREEN);
  return null;
}

const ago = (ms) => (ms < 60e3 ? "now" : ms < 3600e3 ? `${Math.floor(ms / 60e3)}m` : ms < 86400e3 ? `${Math.floor(ms / 3600e3)}h` : `${Math.floor(ms / 86400e3)}d`);

function tile(v, t, s, all) {
  const st = v.tiles, color = colorOf(t, s), dot = badge(t, s, 14);
  const order = all.map((x) => x.id);
  const forward = order.indexOf(st.pressed) < order.indexOf(s.id);
  return v_flex().id(`tile-${s.id}`).flex_1().min_w(0).h(46).rounded(8).gap(3).items_center().justify_center().relative()
    .bg(s.active ? color + "2e" : t.raised).border(1).border_color(s.active ? color : t.border)
    .hover((x) => x.bg(s.active ? color + "3a" : t.hover)).cursor_pointer()
    .tooltip(`${s.name}${s.status ? " · " + s.status : ""} (drag to reorder, right-click for more)`)
    .when(st.pressed === s.id && st.over && st.over !== s.id, (el) => el.opacity(0.45))
    .when(Boolean(st.pressed) && st.over === s.id && st.pressed !== s.id, (el) => el.child(
      div().absolute().top(4).bottom(4).w(2).rounded(1).bg(t.accent).when(forward, (l) => l.right(-3)).when(!forward, (l) => l.left(-3))))
    .on_mouse_down("left", () => { st.pressed = s.id; st.over = s.id; })
    .on_mouse_move((_e, cx) => {
      if (!st.pressed) return;
      const from = all.find((x) => x.id === st.pressed);
      const over = from && (from.machine ?? null) === (s.machine ?? null) ? s.id : null;
      if (st.over !== over) { st.over = over; cx.notify(); }
    })
    .on_mouse_up("left", (_e, cx) => {
      const from = st.pressed, over = st.over;
      st.pressed = st.over = null;
      if (from && over === s.id && from !== s.id) run("space.move", { id: from, index: all.findIndex((x) => x.id === s.id) + 1 });
      else if (from === s.id) run("space.select", { id: s.id });
      cx.notify();
    })
    .on_mouse_down("right", (_e, cx) => { cx.stop_propagation(); openSpaceMenu(s); })
    .child(avatar(t, s, 20, 6, color))
    .child(div().w_full().px(4).text_size(9.5).text_center().truncate().text_color(s.active ? t.foreground : t.muted).child(s.name))
    .when(Boolean(dot), (el) => el.child(div().absolute().top(4).right(4).child(dot)));
}

function grid(v, t, all) {
  const n = v.tiles.cols, tiles = all.map((s) => tile(v, t, s, all)), rows = [];
  for (let i = 0; i < tiles.length; i += n) {
    const slice = tiles.slice(i, i + n), row = h_flex().gap(GAP).children(slice);
    for (let k = slice.length; k < n; k++) row.child(div().flex_1());
    rows.push(row);
  }
  return v_flex().gap(GAP).children(rows);
}

function tabRow(v, t, s, tab, color) {
  const ag = agents().find((a) => a.space === s.id && a.tab === tab.id);
  const p = ag?.program;
  const pic = p?.icon ? (p.tint ? svg(p.icon).size(15).flex_none().text_color(t.foreground) : image(p.icon).w(15).h(15).flex_none())
    : svg("mods/workspace-chrome/terminal.svg").size(14).flex_none().text_color(t.dim);
  const name = /^tb\d+$/.test(tab.name) ? agentTitle(ag) || p?.name || "Terminal" : tab.name;
  const hov = v.tiles.hoverTab === tab.id;
  return h_flex().id(`tab-${tab.id}`).h(32).px(8).gap(9).items_center().rounded(8).cursor_pointer()
    .bg(tab.active ? t.background : color + "00").when(tab.active, (el) => el.border(1).border_color(color + "55"))
    .hover((x) => x.bg(tab.active ? t.background : t.hover))
    .on_click(() => run("tab.select", { id: tab.id }))
    .on_mouse_down("right", (_e, cx) => { cx.stop_propagation(); openOverlay({ mod: "menu", kind: "popup", width: 200, props: { tab: "tab", target: { id: tab.id, space: s.id } } }); })
    .on_mouse_down("middle", (_e, cx) => { cx.stop_propagation(); run("tab.close", { id: tab.id }); })
    .on_hover((on, cx) => { if (on) v.tiles.hoverTab = tab.id; else if (v.tiles.hoverTab === tab.id) v.tiles.hoverTab = null; cx.notify(); })
    .child(pic)
    .child(div().flex_1().min_w(0).truncate().text_size(13).text_color(tab.active ? t.foreground : t.muted).child(name))
    .when(Boolean(tabMark(t, tab.status)), (el) => el.child(tabMark(t, tab.status)))
    .child(div().id(`close-${tab.id}`).size(18).flex_none().flex().items_center().justify_center().rounded(4)
      .when(hov || tab.active, (el) => el.text_color(t.dim).hover((x) => x.bg(t.hover).text_color(t.foreground))
        .on_mouse_down("left", (_e, cx) => cx.stop_propagation())
        .on_click((_e, cx) => { cx.stop_propagation(); run("tab.close", { id: tab.id }); })
        .child(svg("mods/pane/close.svg").size(12))));
}

function card(v, t, s) {
  const color = colorOf(t, s);
  const head = h_flex().h(30).px(4).gap(8).items_center()
    .child(avatar(t, s, 18, 5, color))
    .child(div().id("project-name").flex_1().min_w(0).truncate().text_size(13.5).font_semibold().text_color(color).cursor_pointer()
      .tooltip("double-click to rename")
      .on_click((e) => { if (e?.click_count >= 2) run("space.rename", { id: s.id }); })
      .child(s.name))
    .when(Boolean(s.branch), (el) => el.child(h_flex().gap(3).items_center().text_size(11).text_color(t.dim)
      .child(svg("mods/workspace-chrome/git-branch.svg").size(11)).child(div().max_w(80).truncate().child(s.branch))))
    .child(div().id("new-tab").size(22).flex_none().rounded(6).flex().items_center().justify_center().text_color(t.muted)
      .hover((x) => x.bg(t.hover).text_color(t.foreground)).tooltip("New tab in this space")
      .on_click(() => run("tab.new", { space: s.id })).child(svg("mods/workspace-chrome/plus.svg").size(14)));
  const live = (s.tabs ?? []).filter((x) => !x.settled);
  return v_flex().p(6).gap(4).rounded(12).bg(color + "1c").border(1).border_color(color + "40")
    .child(head).child(v_flex().gap(2).children(live.map((x) => tabRow(v, t, s, x, color))));
}

// Agents in other spaces that need you or just finished.
function waiting(v, t, active) {
  const list = agents().filter((a) => a.space !== active?.id && (a.status === "blocked" || a.status === "done"))
    .sort((a, b) => (a.status === "blocked" ? 0 : 1) - (b.status === "blocked" ? 0 : 1) || b.seq - a.seq);
  if (!list.length) return null;
  const byId = Object.fromEntries(spaces().map((s) => [s.id, s]));
  const shown = list.slice(0, v.tiles.waitAll ? list.length : 4);
  const rows = shown.map((a) => {
    const s = byId[a.space];
    const at = s?.tabs?.find((x) => x.id === a.tab)?.changed_at;
    return h_flex().id(`wait-${a.address}`).h(28).px(6).gap(8).items_center().rounded(7).cursor_pointer()
      .hover((x) => x.bg(t.hover)).tooltip(`${a.space_name} · ${a.tab_name} · ${a.status}`)
      .on_click(() => run("agent.focus", { terminal: a.address }))
      .when(Boolean(s), (el) => el.child(avatar(t, s, 16, 4)))
      .child(h_flex().flex_1().min_w(0).gap(6).items_baseline()
        .child(div().flex_shrink(1).min_w(0).truncate().text_size(12.5).text_color(t.foreground).child(agentTitle(a) || a.tab_name))
        .child(div().flex_shrink(1).min_w(0).truncate().text_size(11).text_color(t.dim).child(a.space_name)))
      .when(Boolean(at), (el) => el.child(div().flex_none().text_size(11).text_color(t.dim).child(ago(Date.now() - at))))
      .child(tabMark(t, a.status) ?? div());
  });
  const more = list.length - shown.length;
  return v_flex().gap(1)
    .child(div().h(20).px(2).text_size(11).text_color(t.dim).child(`${list.length} waiting on you`))
    .children(rows)
    .when(more > 0, (el) => el.child(div().id("wait-more").px(8).h(20).flex().items_center().rounded(5).text_size(11).text_color(t.dim).cursor_pointer()
      .hover((x) => x.bg(t.hover).text_color(t.foreground)).on_click((_e, cx) => { v.tiles.waitAll = true; cx.notify(); }).child(`${more} more`)));
}

export function tilesView(v, t) {
  v.tiles ??= { cols: 4, pressed: null, over: null, hoverTab: null, waitAll: false };
  const all = spaces(), active = all.find((s) => s.active);
  const w = waiting(v, t, active);
  return v_flex().id("my-sidebar").size_full().min_h(0).bg(t.chrome).text_size(13)
    .child(h_flex().h(28).pl(12).pr(8).items_center().text_size(11.5).text_color(t.dim)
      .child(div().flex_1().child("Spaces"))
      .child(viewToggle(t))
      .child(div().id("space-new").size(26).flex_none().flex().items_center().justify_center().rounded(6).hover((s) => s.bg(t.hover).text_color(t.foreground))
        .on_click(() => run("space.new")).child(svg("mods/workspace-chrome/plus.svg").size(14))))
    .child(v_flex().id("tiles-scroll").flex_1().min_h(0).px(PAD_X).pb(10).gap(10).overflow_y_scrollbar()
      .on_mouse_up("left", (_e, cx) => { if (v.tiles.pressed) { v.tiles.pressed = v.tiles.over = null; cx.notify(); } })
      .on_size_change((size, cx) => {
        const n = columnsFor(size.width / (settings().zoom || 1));
        if (n !== v.tiles.cols) { v.tiles.cols = n; cx.notify(); }
      })
      .child(grid(v, t, all))
      .when(Boolean(active), (el) => el.child(card(v, t, active)))
      .when(Boolean(w), (el) => el.child(div().flex_1().min_h(8)).child(w)));
}

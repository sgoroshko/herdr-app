// Right-click menu for a space (a popup copy of this mod: props.menuFor = space id) and the icon picker it asks the
// sidebar for (a popup closes when the file dialog takes focus, so the sidebar's own copy runs the dialog).
import { div, svg } from "gpui-kit";
import { v_flex, h_flex } from "gpui-base";
import { run, theme, shared, setShared, props, exec, appHome, openOverlay, closeOverlay } from "herdr";
import { ICONS_DIR, iconOf } from "./tiles.js";

const ICON = (name) => `mods/workspace-chrome/${name}.svg`;

export function openSpaceMenu(space) {
  openOverlay({ mod: "my-sidebar", kind: "popup", width: 190, height: 190, props: { menuFor: space.id } });
}

export function renderMenu() {
  const t = theme();
  const id = props().menuFor;
  const done = () => closeOverlay(props().overlay);
  const items = [
    ["Rename", "square-pen", () => run("space.rename", { id })],
    ["Change icon…", "folder", () => setShared("sidebar.iconPick", { id, at: Date.now() })],
    ...(iconOf({ id }) ? [["Default icon", "minus", () => {
      const icons = { ...(shared("sidebar.icons") ?? {}) }; delete icons[id]; setShared("sidebar.icons", icons);
    }]] : []),
    ["More…", "settings", () => openOverlay({ mod: "menu", kind: "popup", width: 200, height: 260, props: { tab: "space", target: { id } } })],
    ["Close space", "x", () => run("space.close", { id }), true],
  ];
  return v_flex().id("sidebar-menu").w_full().p(5).bg(t.popover).text_size(12.8).children(items.map(([label, icon, act, danger], i) =>
    v_flex().when(Boolean(danger), (el) => el.child(div().mx(7).my(4).h(1).bg(t.border)))
      .child(h_flex().id(`sm-${i}`).h(30).px(8).gap(9).rounded(7).items_center().cursor_pointer()
        .text_color(danger ? t.blocked : t.foreground).hover((s) => s.bg(t.hover))
        .on_click(() => { done(); act(); })
        .child(svg(ICON(icon)).size(14).flex_none().text_color(danger ? t.blocked : t.muted))
        .child(label))));
}

// In the sidebar's copy: when the menu asks, show a file dialog and keep a 256px square PNG under mods/my-sidebar/icons/.
export function watchIconPicks(view, cx) {
  view.iconAsked = shared("sidebar.iconPick")?.at ?? 0;
  cx.timer.every(400, (cx) => {
    const ask = shared("sidebar.iconPick");
    if (!ask || ask.at <= view.iconAsked) return;
    view.iconAsked = ask.at;
    cx.spawn(async (cx) => {
      const r = await exec("osascript", ["-e", 'POSIX path of (choose file with prompt "Pick an image for this space" of type {"public.image"})']).catch(() => null);
      const src = r?.code === 0 ? r.stdout.trim() : "";
      if (!src) return; // cancelled
      const name = `${ask.id.replace(/[^A-Za-z0-9_-]/g, "_")}-${Date.now()}.png`;
      const tmp = `/tmp/my-sidebar-icon-${name}`;
      const dest = `${appHome()}/${ICONS_DIR}/${name}`;
      await exec("mkdir", ["-p", `${appHome()}/${ICONS_DIR}`]).catch(() => null);
      const out = await exec("sips", ["-s", "format", "png", "-Z", "256", src, "--out", tmp]).catch(() => null);
      if (out?.code !== 0) return;
      await exec("sips", ["-p", "256", "256", tmp]).catch(() => null);
      const old = iconOf({ id: ask.id });
      setShared("sidebar.icons", { ...(shared("sidebar.icons") ?? {}), [ask.id]: name });
      if (old?.includes("/icons/")) await exec("rm", ["-f", `${appHome()}/${old}`]).catch(() => null);
      await exec("mv", ["-f", tmp, dest]).catch(() => null); // last: a new file in a mod's folder reloads it
      cx.notify();
    });
  });
}

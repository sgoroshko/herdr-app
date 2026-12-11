// Rail: the sidebar at a narrow width — one picture per space, nothing else.
import { div } from "gpui-kit";
import { v_flex, h_flex } from "gpui-base";
import { spaces, run, shared, setShared, window, layout } from "herdr";
import { avatar, colorOf, badge } from "./tiles.js";
import { openSpaceMenu } from "./menu.js";

// Same as the brand row's button: the rail is as wide as the traffic lights need on macOS; the wide width is remembered.
const px = (n, id = "sidebar") => (n?.id === id ? n.size?.px : (n?.children ?? []).map((c) => px(c, id)).find(Boolean));
export function toggleRail(isRail) {
  if (!isRail) setShared("sidebar.width", px(layout()));
  setShared("sidebar.collapsed", !isRail);
  run("layout.resize", { id: "sidebar", px: isRail ? (shared("sidebar.width") ?? 268) : 56 });
}

function cell(t, s) {
  const color = colorOf(t, s), dot = badge(t, s, 14);
  return div().id(`rail-${s.id}`).size(40).flex_none().relative().flex().items_center().justify_center().rounded(10).cursor_pointer()
    .when(s.active, (el) => el.bg(color + "2e").border(1.5).border_color(color))
    .when(!s.active, (el) => el.hover((x) => x.bg(t.hover)))
    .tooltip(`${s.name}${s.branch ? " · " + s.branch : ""}`)
    .on_click(() => run("space.select", { id: s.id }))
    .on_mouse_down("right", (_e, cx) => { cx.stop_propagation(); openSpaceMenu(s); })
    .child(avatar(t, s, 28, 8, color))
    .when(Boolean(dot), (el) => el.child(div().absolute().top(1).right(1).child(dot)));
}

export function railView(t) {
  return v_flex().id("my-sidebar").size_full().min_h(0).bg(t.chrome).items_center()
    .child(v_flex().id("rail-list").flex_1().min_h(0).w_full().items_center().gap(4).pt(8).pb(8).overflow_y_scrollbar()
      .children(spaces().map((s) => cell(t, s))));
}

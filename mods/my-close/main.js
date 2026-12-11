// Close the focused pane (cmd-w); asks first when an agent's prompt box holds typed, unsent text.
// Opens as an overlay (mod.open); with nothing typed it closes the pane at once and goes away.
// Reads the screen with `hc read` and looks at the prompt line: Claude "❯ …" inside two rules, Codex "› …".
import { View, div } from "gpui-kit";
import { v_flex, h_flex } from "gpui-base";
import { run, hc, focused, closeOverlay, props, theme } from "herdr";

const PLACEHOLDER = /^(Try "|Ask Codex|Explain this|Summarize recent|Find and fix|Write tests|Improve documentation|Implement \{|Use \/skills|Run \/review)/;

// The unsent text in the prompt box, "" when empty. ponytail: screen-scraping heuristic, only agents; shells are never asked.
export function typed(text) {
  const lines = text.split("\n"), rule = (l) => /^─{10,}\s*$/.test(l);
  const bottom = lines.map(rule).lastIndexOf(true);
  const top = bottom > 0 ? lines.slice(0, bottom).map(rule).lastIndexOf(true) : -1;
  let first = null, rest = [];
  if (top >= 0) { // Claude: the box between the last two rules
    const box = lines.slice(top + 1, bottom);
    if (box[0]?.startsWith("❯")) { first = box[0].slice(1).trim(); rest = box.slice(1); }
  } else { // Codex: the last "›" line and what follows it
    const i = lines.map((l) => /^\s*›/.test(l)).lastIndexOf(true);
    if (i >= 0) { first = lines[i].replace(/^\s*›/, "").trim(); rest = lines.slice(i + 1); }
  }
  if (first == null || PLACEHOLDER.test(first)) return "";
  return [first, ...rest.map((l) => l.trim())].join(" ").trim();
}

export default class MyClose extends View {
  init(_props, cx) {
    this.handle = cx.focus_handle();
    this.pane = focused()?.pane;
    this.ask = false;
    const term = focused()?.terminal;
    cx.spawn(async (cx) => {
      let text = "";
      try {
        const r = term ? await hc(["read", "--json", term]) : null;
        if (r?.code === 0) text = typed(JSON.parse(r.stdout).text ?? "");
      } catch { /* can't read it: just close */ }
      if (!text) { closeOverlay(props().overlay); if (this.pane) run("pane.close", { pane: this.pane }); return; }
      this.ask = true; this.text = text;
      this.handle.focus();
      cx.notify();
    });
  }

  yes() { closeOverlay(props().overlay); run("pane.close", { pane: this.pane }); }

  render() {
    if (!this.ask) return div();
    const t = theme();
    const button = (id, label, bg, fg, on) => h_flex().id(id).h(32).px(14).items_center().rounded(8).border_1().border_color(id === "no" ? t.input : bg)
      .bg(bg).text_color(fg).cursor_pointer().hover((s) => s.opacity(0.88)).on_click(on).child(label);
    return v_flex().id("my-close").track_focus(this.handle).size_full().min_h(0).p(18).gap(10).rounded(8).bg(t.popover).text_size(13)
      .on_key_down((e, cx) => {
        if (e.key === "enter") this.yes(); else if (e.key === "escape") closeOverlay(props().overlay); else return;
        cx.stop_propagation();
      })
      .child(div().text_size(15).font_semibold().text_color(t.foreground).child("Close this pane?"))
      .child(div().flex_1().min_h(0).overflow_hidden().text_color(t.muted).child(`Unsent text in the prompt: “${this.text.length > 90 ? this.text.slice(0, 90) + "…" : this.text}”`))
      .child(h_flex().justify_end().gap(8).text_size(12)
        .child(button("no", "Cancel", t.raised, t.foreground, () => closeOverlay(props().overlay)))
        .child(button("yes", "Close", t.solid, t.solid_foreground, () => this.yes())));
  }
}

// A Markdown reader pane. Props: { file } (absolute path). Re-reads the file when it changes on disk.
// Open one: run("pane.split", { direction: "right", mod: "md-viewer", props: { file } }).
import { View } from "gpui-kit";
import { v_flex, TextView } from "gpui-base";
import { readTextFile, watchFolder, props, theme, exec } from "herdr";
import { openMd } from "./open.js";

export default class MdViewer extends View {
  init(_props, cx) {
    this.file = props()?.file;
    this.text = null;
    this.load(cx);
    const dir = this.file?.replace(/\/[^/]*$/, "") || "/";
    cx.spawn(async (cx) => { try { for (;;) { await watchFolder(dir); this.load(cx); } } catch { /* no folder: static view */ } });
  }

  load(cx) {
    cx.spawn(async (cx) => {
      try { this.text = this.file ? await readTextFile(this.file) : null; } catch { this.text = null; }
      cx.notify();
    });
  }

  // A link in the text: .md files open as their own tab (relative ones next to this file), everything else goes to the system opener.
  follow(url) {
    const [raw] = url.split("#");
    if (/^[a-z][a-z0-9+.-]*:/i.test(raw) && !raw.startsWith("file:")) return exec("open", [url]);
    let path = decodeURIComponent(raw.replace(/^file:\/\//, ""));
    if (!path.startsWith("/")) path = `${this.file.replace(/\/[^/]*$/, "")}/${path}`;
    const out = [];
    for (const part of path.split("/")) part === ".." ? out.pop() : part && part !== "." && out.push(part);
    path = `/${out.join("/")}`;
    return /\.(md|markdown)$/i.test(path) ? openMd(path, false) : exec("open", [path]);
  }

  render() {
    const t = theme();
    const box = v_flex().id("md").size_full().min_h(0).bg(t.background).text_color(t.foreground);
    if (this.text === null) return box.p(16).text_color(t.dim).child(this.file ? "Cannot read this file" : "No file");
    // ponytail: the default Markdown style of TextView; tune fonts/colors here if it looks off.
    return box.child(TextView.markdown("md-text", this.text).selectable(true).scrollable(true).on_link_click((url) => this.follow(url)).flex_1().min_h(0).px(28).py(20));
  }
}

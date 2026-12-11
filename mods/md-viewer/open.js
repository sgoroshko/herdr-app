// Open a Markdown file as a tab of its own (in the shown space), or, if its tab is already open, close it (toggle) or just select it.
import { spaces, run, exec, shared, setShared } from "herdr";

const tabIds = () => new Set(spaces().flatMap((s) => s.tabs.map((t) => t.id)));

export async function openMd(file, toggle) {
  const map = shared("md-viewer.tabs") ?? {}, id = map[file];
  if (id && tabIds().has(id)) return run(toggle ? "tab.close" : "tab.select", toggle ? { id, confirmed: true } : { id });
  const before = tabIds();
  run("tab.new", { name: file.split("/").pop(), mod: "md-viewer", props: { file } });
  await exec("sleep", ["0.2"]); // the new tab shows up in spaces() a moment later
  const fresh = [...tabIds()].find((i) => !before.has(i));
  if (fresh) setShared("md-viewer.tabs", { ...(shared("md-viewer.tabs") ?? {}), [file]: fresh });
}

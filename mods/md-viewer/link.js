// A click on a .md path in a terminal opens it as a tab (or selects its tab if already open).
import { openMd } from "./open.js";

export function handleLink({ link }) {
  if (!link.path) return "pass";
  openMd(link.path, false);
  return "handled";
}

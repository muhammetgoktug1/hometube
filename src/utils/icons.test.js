// node src/utils/icons.test.js — every icon name the app asks <Icon> for is one Icon draws (an unknown name renders nothing
// with hand-drawn paths, and throws with the icon components), including the names picked in an expression.
import assert from "node:assert/strict";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";

const root = new URL("../../", import.meta.url).pathname;
const icon = readFileSync(join(root, "src/components/Icon/index.js"), "utf8");
const known = new Set([...icon.slice(icon.indexOf("const ICONS")).matchAll(/^\s{2}(\w+):/gm)].map((m) => m[1]));

const files = (dir) =>
  readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    return statSync(path).isDirectory() ? files(path) : path.endsWith(".js") && !path.endsWith(".test.js") ? [path] : [];
  });

const used = new Map();
for (const path of [...files(join(root, "app")), ...files(join(root, "src"))]) {
  const src = readFileSync(path, "utf8");
  // <Icon name="x" …> and <Icon name={cond ? "x" : "y"} …>, <Icon name={{ a: "x" }[k] || "y"} …>
  for (const m of src.matchAll(/<Icon\s+name=(?:"([\w-]+)"|\{((?:[^{}]|\{[^{}]*\})*)\})/g)) {
    // in an expression, a string compared with (video.status === "failed") is a value, not an icon name
    const expr = m[2]?.replace(/[!=]==?\s*"[^"]*"|"[^"]*"\s*[!=]==?/g, "");
    const names = m[1] ? [m[1]] : [...expr.matchAll(/"([\w-]+)"/g)].map((x) => x[1]);
    for (const n of names) used.set(n, [...(used.get(n) || []), path.slice(root.length)]);
  }
}

assert.ok(known.size >= 20, `Icon's names were read (${known.size})`);
assert.ok(used.size >= 20, `icon names in use were found (${used.size})`);
const missing = [...used].filter(([n]) => !known.has(n));
assert.deepEqual(missing, [], "every icon name in use is drawn by Icon");
console.log(`icons ok (${used.size} names in use, ${known.size} drawn)`);

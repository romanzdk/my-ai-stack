import { test } from "node:test";
import assert from "node:assert/strict";
import { TOOLS, CATEGORIES } from "../site/tools.js";
import { isDomain } from "../site/stack.js";

test("every catalog tool has a stable id, a name, a valid domain and category", () => {
  for (const [id, t] of Object.entries(TOOLS)) {
    assert.equal(t.id, id);
    assert.match(id, /^[a-z0-9-]+$/, id);
    assert.ok(t.name, id);
    assert.ok(isDomain(t.domain), `${id}: ${t.domain}`);
    assert.ok(Object.hasOwn(CATEGORIES, t.cat), `${id}: ${t.cat}`);
  }
});

test("catalog ids are unique", async () => {
  const src = await import("node:fs").then((fs) => fs.readFileSync(new URL("../site/tools.js", import.meta.url), "utf8"));
  const ids = [...src.matchAll(/^\s*\["([^"]+)"/gm)].map((m) => m[1]);
  assert.equal(new Set(ids).size, ids.length);
  assert.equal(ids.length, Object.keys(TOOLS).length);
});

test("every category has an icon in site/icons.svg", async () => {
  const { readFile } = await import("node:fs/promises");
  const svg = await readFile(new URL("../site/icons.svg", import.meta.url), "utf8");
  for (const c of Object.keys(CATEGORIES)) assert.match(svg, new RegExp(`<symbol id="${c}"`), c);
});

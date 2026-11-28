import { test } from "node:test";
import assert from "node:assert/strict";
import { clean, info } from "../site/stack.js";

test("keeps a valid catalog entry", () => {
  const s = clean({ n: "Roman", t: [{ i: "claude-code", r: 4, u: "d", f: "2025-03", m: "hi" }] });
  assert.deepEqual(s.t, [{ i: "claude-code", r: 4, u: "d", f: "2025-03", m: "hi" }]);
  assert.equal(s.n, "Roman");
});

test("drops unknown ids and entries without a name", () => {
  assert.deepEqual(clean({ t: [{ i: "nope" }, {}, null, 5] }).t, []);
});

test("custom tool: bad domain and unknown category are dropped", () => {
  const [e] = clean({ t: [{ n: "X", d: "javascript:alert(1)", c: "evil" }] }).t;
  assert.equal(e.d, undefined);
  assert.equal(e.c, "other");
  assert.equal(clean({ t: [{ n: "X", d: "example.com" }] }).t[0].d, "example.com");
});

test("clamps rating and rejects bad months, usage and types", () => {
  const [e] = clean({ t: [{ i: "cursor", r: 99, u: "x", f: "2025-3", e: "<b>", m: 42 }] }).t;
  assert.deepEqual(e, { i: "cursor", r: 5 });
  assert.equal(clean({ t: [{ i: "cursor", r: -3 }] }).t[0].r, 0);
});

test("caps lengths and entry count", () => {
  const s = clean({ n: "a".repeat(500), b: "b".repeat(500), t: Array(400).fill({ i: "cursor", m: "m".repeat(900) }) });
  assert.equal(s.n.length, 60);
  assert.equal(s.b.length, 200);
  assert.equal(s.t.length, 300);
  assert.equal(s.t[0].m.length, 500);
});

test("survives non-object input", () => {
  for (const raw of [null, undefined, "x", 1, []]) assert.deepEqual(clean(raw).t, []);
});

test("info resolves catalog and custom tools", () => {
  assert.equal(info({ i: "cursor" }).name, "Cursor");
  assert.deepEqual(info({ n: "Mine", d: "a.b", c: "video" }), { id: "custom:Mine", name: "Mine", domain: "a.b", cat: "video" });
});

test("ignores inherited object keys as ids, categories and usage", () => {
  assert.deepEqual(clean({ t: [{ i: "constructor" }, { i: "__proto__" }, { i: "toString" }] }).t, []);
  const [e] = clean({ t: [{ n: "X", c: "toString", u: "constructor" }] }).t;
  assert.equal(e.c, "other");
  assert.equal(e.u, undefined);
});

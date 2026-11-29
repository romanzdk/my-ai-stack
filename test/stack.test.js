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
  const s = clean({ n: "a".repeat(500), b: "b".repeat(500), t: Array.from({ length: 400 }, (_, i) => ({ n: "tool " + i, m: "m".repeat(900) })) });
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

test("parseMonth accepts what people type where the month picker is missing", async () => {
  const { parseMonth } = await import("../site/stack.js");
  assert.equal(parseMonth("2025-03"), "2025-03");
  assert.equal(parseMonth("2025-3"), "2025-03");
  assert.equal(parseMonth("03/2025"), "2025-03");
  assert.equal(parseMonth("3.2025"), "2025-03");
  assert.equal(parseMonth(" 2025/11 "), "2025-11");
  for (const bad of ["2025-13", "13/2025", "march", "", "2025", "00/2025"]) assert.equal(parseMonth(bad), null, bad);
});

test("drops duplicate catalog tools, keeping the first", () => {
  const t = clean({ t: [{ i: "cursor", r: 5 }, { i: "cursor", r: 1 }] }).t;
  assert.deepEqual(t, [{ i: "cursor", r: 5 }]);
});

test("drops a stopped month that is before the since month", () => {
  const [e] = clean({ t: [{ i: "cursor", f: "2026-11", e: "2025-04" }] }).t;
  assert.equal(e.f, "2026-11");
  assert.equal(e.e, undefined);
});

test("cuts text by characters, never in the middle of an emoji", () => {
  const s = clean({ n: "🚀".repeat(80), t: [{ n: "  🤖bot  " }] });
  assert.equal([...s.n].length, 60);
  assert.ok(!s.n.includes("�") && s.n.isWellFormed());
  assert.equal(s.t[0].n, "🤖bot");
});

test("whitespace-only custom names are dropped", () => {
  assert.deepEqual(clean({ t: [{ n: "   " }] }).t, []);
});

test("isStack accepts only a plain object", async () => {
  const { isStack } = await import("../site/stack.js");
  assert.ok(isStack({ t: [] }));
  for (const x of [null, [], "x", 1]) assert.equal(isStack(x), false);
});

test("update date must look like YYYY-MM-DD", () => {
  assert.equal(clean({ s: "2026-11-29" }).s, "2026-11-29");
  assert.equal(clean({ s: "yesterday!" }).s, "");
});

test("bidi controls are removed from names, bio and notes; emoji stay whole", () => {
  const s = clean({ n: "a\u202Eb", b: "x\u2066y\u200Fz", t: [{ n: "evil\u202Emoc.elgoog", m: "n\u061Cote 👨‍👩‍👧" }] });
  assert.equal(s.n, "ab");
  assert.equal(s.b, "xyz");
  assert.equal(s.t[0].n, "evilmoc.elgoog");
  assert.equal(s.t[0].m, "note 👨‍👩‍👧");
});

import { test } from "node:test";
import assert from "node:assert/strict";
import { encode, decode } from "../site/codec.js";

test("encode/decode round-trips unicode and long notes", async () => {
  const stack = { n: "Žluťoučký kůň", t: [{ i: "claude-code", r: 5, m: "ěščř 🚀 " + "x".repeat(400) }] };
  const s = await encode(stack);
  assert.match(s, /^[\w-]+$/, "URL-safe alphabet only");
  assert.deepEqual(await decode(s), stack);
});

test("decode rejects garbage", async () => {
  await assert.rejects(decode("not-valid"));
});

test("decode refuses links that inflate to more than 1 MB", async () => {
  const bomb = await encode({ n: "x".repeat(3_000_000) });
  assert.ok(bomb.length < 20_000, "a small link…");
  await assert.rejects(decode(bomb), /too large/);
});

test("decode refuses overly long links before inflating", async () => {
  await assert.rejects(decode("A".repeat(200_001)), /too large/);
});

test("encode handles the largest stack clean() allows", async () => {
  const t = Array.from({ length: 300 }, (_, i) => ({ n: "tool " + i, m: String(Math.random()).repeat(25).slice(0, 500) }));
  assert.deepEqual(await decode(await encode({ t })), { t });
});

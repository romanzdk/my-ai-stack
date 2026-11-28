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

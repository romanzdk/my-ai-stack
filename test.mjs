import assert from "node:assert/strict";
import { encode, decode } from "./codec.js";

const stack = { n: "Žluťoučký kůň", t: [{ i: "claude-code", r: 5, m: "ěščř 🚀 " + "x".repeat(400) }] };
const s = await encode(stack);
assert.match(s, /^[\w-]+$/);
assert.deepEqual(await decode(s), stack);
await assert.rejects(decode("not-valid"));
console.log("ok", s.length, "chars");

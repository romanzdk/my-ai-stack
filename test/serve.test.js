import { test } from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";

test("dev server survives malformed paths and never serves outside site/", async () => {
  const port = String(40000 + Math.floor(Math.random() * 10000));
  const server = spawn(process.execPath, ["scripts/serve.js"], { env: { ...process.env, PORT: port } });
  try {
    await new Promise((ok) => server.stdout.once("data", ok));
    const get = (p) => fetch(`http://127.0.0.1:${port}${p}`).then((r) => r.status);
    assert.equal(await get("/%"), 404);
    assert.equal(await get("/%2e%2e/package.json"), 404);
    assert.equal(await get("/"), 200);
    assert.equal(await get("/app.js"), 200);
  } finally {
    server.kill();
  }
});

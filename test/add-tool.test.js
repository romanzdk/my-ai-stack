import { test } from "node:test";
import { readFile } from "node:fs/promises";
import assert from "node:assert/strict";
import { CATEGORIES } from "../site/tools.js";
import { parseForm, toEntry, insertEntry } from "../scripts/add-tool.js";

const body = (name, site, cat) => `### Tool name\n\n${name}\n\n### Website\n\n${site}\n\n### Category\n\n${cat}\n\n### Why should it be in the catalog?\n\n_No response_`;
const SRC = `const RAW = [
  ["chatgpt", "ChatGPT", "chatgpt.com", "assistants"],
  ["claude", "Claude", "claude.ai", "assistants"],

  ["cursor", "Cursor", "cursor.com", "coding"],
];
`;

test("parses the issue form into its fields", () => {
  assert.deepEqual(parseForm(body("Jasper", "https://jasper.ai/", "Writing & productivity")),
    { "Tool name": "Jasper", Website: "https://jasper.ai/", Category: "Writing & productivity", "Why should it be in the catalog?": "_No response_" });
  assert.equal(parseForm(body("Jasper", "jasper.ai", "Image").replaceAll("\n", "\r\n"))["Tool name"], "Jasper");
});

test("builds a catalog entry from the form", () => {
  assert.deepEqual(toEntry(parseForm(body("Z.ai (GLM)", "https://chat.z.ai/path?q=1", "Assistants")), SRC),
    { id: "z-ai-glm", name: "Z.ai (GLM)", domain: "chat.z.ai", cat: "assistants" });
  assert.equal(toEntry(parseForm(body("Matt Pocock's Skills", "aihero.dev", "Skills & plugins")), SRC).id, "matt-pocock-s-skills");
  assert.equal(toEntry(parseForm(body("tl;dv", "WWW.TLDV.IO", "Writing & productivity")), SRC).domain, "tldv.io");
});

test("rejects bad submissions with a readable reason", () => {
  const bad = (n, s, c, re) => assert.throws(() => toEntry(parseForm(body(n, s, c)), SRC), re);
  bad("", "jasper.ai", "Image", /name/i);
  bad("A".repeat(41), "jasper.ai", "Image", /name/i);
  bad("<script>", "jasper.ai", "Image", /name/i);
  bad("Evil‮exe", "jasper.ai", "Image", /name/i);
  bad("Jasper", "not a site", "Image", /website/i);
  bad("Jasper", "localhost", "Image", /website/i);
  bad("Jasper", "javascript:alert(1)", "Image", /website/i);
  bad("Jasper", "http://192.168.1.1", "Image", /website/i);
  bad("Jasper", "jasper.ai", "Other", /category/i);
  bad("Jasper", "jasper.ai", "Nope", /category/i);
  bad("ChatGPT", "chatgpt.com", "Assistants", /already/i);
  bad("chat gpt", "chatgpt.com", "Assistants", /already/i);
  bad("!!!", "jasper.ai", "Image", /name/i);
});

test("inserts the entry at the end of its category, JSON-encoded", () => {
  const out = insertEntry(SRC, { id: "jasper", name: 'Jas"per', domain: "jasper.ai", cat: "assistants" });
  assert.match(out, /\["claude", "Claude", "claude.ai", "assistants"\],\n {2}\["jasper", "Jas\\"per", "jasper.ai", "assistants"\],\n\n/);
  assert.throws(() => insertEntry(SRC, { id: "x", name: "X", domain: "x.ai", cat: "video" }), /category/i);
});

test("the issue form offers exactly the catalog categories", async () => {
  const yml = await readFile(new URL("../.github/ISSUE_TEMPLATE/tool.yml", import.meta.url), "utf8");
  const options = [...yml.split("options:")[1].matchAll(/^\s+- (.+)$/gm)].map((m) => m[1].trim()).filter((o) => !o.includes(":"));
  assert.deepEqual(options, Object.entries(CATEGORIES).filter(([k]) => k !== "other").map(([, v]) => v));
});

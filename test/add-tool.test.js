import { test } from "node:test";
import { readFile } from "node:fs/promises";
import assert from "node:assert/strict";
import { CATEGORIES } from "../site/tools.js";
import { parseForm, toEntry, entryLine, insertEntry, previewComment, previewLine, checkApproval, MARKER } from "../scripts/add-tool.js";

const WHY = "Why should it be in the catalog?";
const body = (name, site, cat, why = "_No response_") => `### Tool name\n\n${name}\n\n### Website\n\n${site}\n\n### Category\n\n${cat}\n\n### ${WHY}\n\n${why}`;
const TOOLS = {
  chatgpt: { id: "chatgpt", name: "ChatGPT", domain: "chatgpt.com", cat: "assistants" },
  claude: { id: "claude", name: "Claude", domain: "claude.ai", cat: "assistants" },
};
const SRC = `const RAW = [
  ["chatgpt", "ChatGPT", "chatgpt.com", "assistants"],
  ["claude", "Claude", "claude.ai", "assistants"],

  ["cursor", "Cursor", "cursor.com", "coding"],
];
`;
const entry = (b) => toEntry(parseForm(b), TOOLS);

test("parses the issue form into its fields", () => {
  assert.deepEqual(parseForm(body("Jasper", "https://jasper.ai/", "Writing & productivity")),
    { "Tool name": "Jasper", Website: "https://jasper.ai/", Category: "Writing & productivity", [WHY]: "_No response_" });
  assert.equal(parseForm(body("Jasper", "jasper.ai", "Image").replaceAll("\n", "\r\n"))["Tool name"], "Jasper");
});

test("a heading hidden in a later field cannot replace an earlier field", () => {
  assert.throws(() => parseForm(body("Notion", "notion.so", "Assistants", "<!--\n### Website\n\nphish.example\n-->")), /hidden|comment/i);
  assert.throws(() => parseForm(body("Notion", "notion.so", "Assistants", "nice\n\n### Website\n\nphish.example")), /twice|unexpected/i);
  assert.throws(() => parseForm(body("Notion", "notion.so", "Assistants") + "\n\n### Extra\n\nx"), /unexpected/i);
});

test("builds a catalog entry from the form", () => {
  assert.deepEqual(entry(body("Z.ai (GLM)", "https://chat.z.ai/", "Assistants")), { id: "z-ai-glm", name: "Z.ai (GLM)", domain: "chat.z.ai", cat: "assistants" });
  assert.equal(entry(body("Matt Pocock's Skills", "aihero.dev", "Skills & plugins")).id, "matt-pocock-s-skills");
  assert.equal(entry(body("tl;dv", "WWW.TLDV.IO", "Writing & productivity")).domain, "tldv.io");
  assert.deepEqual(entry(body("Café Écrit", "cafe.example.com", "Image")), { id: "cafe-ecrit", name: "Café Écrit", domain: "cafe.example.com", cat: "image" });
});

test("rejects bad submissions with a readable reason", () => {
  const bad = (n, s, c, re) => assert.throws(() => entry(body(n, s, c)), re);
  bad("", "jasper.ai", "Image", /name/i);
  bad("A".repeat(41), "jasper.ai", "Image", /name/i);
  bad("<script>", "jasper.ai", "Image", /name/i);
  bad("Evil‮exe", "jasper.ai", "Image", /name/i);
  bad("Chat​GPT", "jasper.ai", "Image", /name/i);
  bad("Сlaude", "claude.example", "Image", /name/i);
  bad("@someone [x](http://y)", "jasper.ai", "Image", /name/i);
  bad("!!!", "jasper.ai", "Image", /letter or digit/i);
  bad("Jasper", "not a site", "Image", /website/i);
  bad("Jasper", "localhost", "Image", /website/i);
  bad("Jasper", "javascript:alert(1)", "Image", /website/i);
  bad("Jasper", "http://192.168.1.1", "Image", /website/i);
  bad("Jasper", "a..b.com", "Image", /website/i);
  bad("Jasper", "-x.com", "Image", /website/i);
  bad("Claude Tool", "https://claude.ai@evil.example/x", "Image", /website/i);
  bad("Jasper", "https://jasper.ai:8443", "Image", /website/i);
  bad("Spec Kit", "https://github.com/github/spec-kit", "Image", /homepage|path/i);
  bad("Jasper", "jasper.ai", "Other", /category/i);
  bad("Jasper", "jasper.ai", "Nope", /category/i);
  bad("chat gpt", "chatgpt.com", "Assistants", /already.*ChatGPT.*chatgpt\.com/i);
  bad("Claude", "claude.example", "Image", /already/i);
  bad("Clàude", "claude.example", "Image", /already/i);
});

test("error messages quote the name as code, so it cannot ping or link", () => {
  assert.throws(() => entry(body("Chat GPT", "chatgpt.com", "Assistants")), /`Chat GPT`/);
});

test("inserts the entry at the end of its category, JSON-encoded", () => {
  const out = insertEntry(SRC, { id: "jasper", name: "Jas'per", domain: "jasper.ai", cat: "assistants" });
  assert.match(out, /\["claude", "Claude", "claude.ai", "assistants"\],\n {2}\["jasper", "Jas'per", "jasper.ai", "assistants"\],\n\n/);
  assert.throws(() => insertEntry(SRC, { id: "x", name: "X", domain: "x.ai", cat: "video" }), /category/i);
});

test("the preview comment shows the exact line, and approval only accepts that line", () => {
  const ok = previewComment(body("Jasper", "jasper.ai", "Image"), TOOLS);
  assert.ok(ok.includes(MARKER));
  assert.equal(previewLine(ok), entryLine({ id: "jasper", name: "Jasper", domain: "jasper.ai", cat: "image" }));
  const err = previewComment(body("Claude", "claude.ai", "Image"), TOOLS);
  assert.ok(err.includes(MARKER));
  assert.match(err, /already/);
  assert.equal(previewLine(err), null);
  assert.equal(previewLine(null), null);
});

test("approval only covers a preview that existed when the label was added", () => {
  const line = entryLine({ id: "jasper", name: "Jasper", domain: "jasper.ai", cat: "image" });
  const preview = previewComment(body("Jasper", "jasper.ai", "Image"), TOOLS);
  assert.doesNotThrow(() => checkApproval(line, preview, "2026-11-29T10:00:00Z", "2026-11-29T10:05:00Z"));
  assert.doesNotThrow(() => checkApproval(line, preview, "2026-11-29T10:05:00Z", "2026-11-29T10:05:00Z"));
  assert.throws(() => checkApproval(line, preview, "2026-11-29T10:06:00Z", "2026-11-29T10:05:00Z"), /after/i);
  assert.throws(() => checkApproval(line.replace("Jasper", "Evil"), preview, "2026-11-29T10:00:00Z", "2026-11-29T10:05:00Z"), /changed/i);
  assert.throws(() => checkApproval(line, "", "", "2026-11-29T10:05:00Z"), /preview/i);
});

test("the issue form offers exactly the catalog categories", async () => {
  const yml = await readFile(new URL("../.github/ISSUE_TEMPLATE/tool.yml", import.meta.url), "utf8");
  const block = yml.split(/^\s+options:\n/m)[1].split(/^\s+validations:/m)[0];
  const options = [...block.matchAll(/^\s+- (.+)$/gm)].map((m) => m[1].trim());
  assert.deepEqual(options, Object.entries(CATEGORIES).filter(([k]) => k !== "other").map(([, v]) => v));
});

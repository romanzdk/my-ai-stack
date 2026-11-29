// Turns an "Add a tool" issue form into a line in site/tools.js. Used by .github/workflows/add-tool.yml.
// The issue body is untrusted: every value is validated here and written JSON-encoded.
//   node scripts/add-tool.js preview  ISSUE_BODY -> comment.md (the exact line, or why it can't be added)
//   node scripts/add-tool.js add      ISSUE_BODY + PREVIEW, PREVIEW_AT (the preview comment and when it last changed)
//                                     + APPROVED_AT (when the label was added) -> edits site/tools.js
import { readFileSync, writeFileSync, appendFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { TOOLS, CATEGORIES } from "../site/tools.js";
import { isDomain } from "../site/stack.js";

export const MARKER = "<!-- add-tool-preview -->";
const FIELDS = ["Tool name", "Website", "Category", "Why should it be in the catalog?"];

export function parseForm(body) {
  const text = body.replace(/\r\n/g, "\n");
  // GitHub hides HTML comments, so a heading inside one would change the entry without the approver seeing it.
  if (text.includes("<!--")) throw new Error("The issue contains a hidden HTML comment. Remove it and save the issue again.");
  const fields = {};
  for (const part of text.split(/^### /m).slice(1)) {
    const [label, ...rest] = part.split("\n");
    const key = label.trim();
    if (!FIELDS.includes(key) || key in fields) throw new Error(`Unexpected or repeated heading \`### ${key.replace(/`/g, "")}\` – use the form's fields only, once each.`);
    fields[key] = rest.join("\n").trim();
  }
  return fields;
}

// Latin letters (with accents), digits and a few punctuation marks: no look-alike scripts, no hidden characters, no @ or links.
const NAME_OK = /^[\p{Script=Latin}0-9 .,;:'()&+!?#/_-]+$/u;
const DOMAIN_OK = /^([a-z0-9]([a-z0-9-]*[a-z0-9])?\.)+[a-z]{2,}$/;
const ascii = (s) => s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
const norm = (s) => ascii(s).replace(/[^a-z0-9]/g, "");

export function toEntry(fields, tools) {
  const name = (fields["Tool name"] || "").normalize("NFKC").trim();
  if (!name || name.length > 40 || !NAME_OK.test(name)) throw new Error("The tool name must be 1–40 characters: Latin letters, digits, spaces and . , ; : ' ( ) & + ! ? # / _ -");
  const id = ascii(name).replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
  if (!id) throw new Error("The tool name needs at least one letter or digit A–Z / 0–9.");

  let url;
  try {
    const raw = (fields.Website || "").trim();
    url = new URL(/^[a-z][a-z0-9+.-]*:/i.test(raw) ? raw : "https://" + raw);
  } catch {}
  const domain = url?.hostname.toLowerCase().replace(/^www\./, "");
  if (!url || !["https:", "http:"].includes(url.protocol) || url.username || url.password || url.port || !isDomain(domain) || !DOMAIN_OK.test(domain)) {
    throw new Error("The website must be a public domain like example.com (no login, port or IP address).");
  }
  if (url.pathname !== "/" || url.search || url.hash) throw new Error("Use the tool's own homepage, like example.com. The site links to the domain's homepage, so a page on a shared site (github.com/…) would point to the wrong place.");

  const cat = Object.keys(CATEGORIES).find((k) => k !== "other" && CATEGORIES[k] === (fields.Category || "").trim());
  if (!cat) throw new Error("Pick a category from the list in the form.");

  const dup = Object.values(tools).find((t) => t.id === id || norm(t.name) === norm(name));
  if (dup) throw new Error(`\`${name}\` is already in the catalog as \`${dup.name}\` (${dup.domain}).`);
  return { id, name, domain, cat };
}

export const entryLine = ({ id, name, domain, cat }) => `[${[id, name, domain, cat].map((v) => JSON.stringify(v)).join(", ")}]`;

export function insertEntry(src, entry) {
  const lines = src.split("\n");
  const last = lines.findLastIndex((l) => l.trimEnd().endsWith(`, ${JSON.stringify(entry.cat)}],`));
  if (last < 0) throw new Error(`No category ${entry.cat} in the catalog.`);
  lines.splice(last + 1, 0, `  ${entryLine(entry)},`);
  return lines.join("\n");
}

export function previewComment(body, tools) {
  try {
    const line = entryLine(toEntry(parseForm(body), tools));
    return `${MARKER}\nThis is the line that will be added to the catalog:\n\n\`\`\`js\n${line}\n\`\`\`\n\nThe maintainer adds the \`approved\` label to publish exactly this. This comment updates when the issue is edited.`;
  } catch (err) {
    return `${MARKER}\nThis can't be added yet: ${err.message}\n\nEdit the issue to fix it; this comment updates when you save.`;
  }
}

export const previewLine = (comment) => comment?.match(/```js\n(\[.*\])\n```/)?.[1] ?? null;

// The owner approves what the preview showed at label time; a body or preview changed later is not approved.
export function checkApproval(line, preview, previewAt, approvedAt) {
  if (!previewLine(preview)) throw new Error("There is no valid preview of this entry. Fix the issue, wait for the preview, then add `approved` again.");
  if (!(previewAt <= approvedAt)) throw new Error("The preview was updated after the `approved` label was added. Check the preview and add `approved` again.");
  if (line !== previewLine(preview)) throw new Error("The issue changed after the preview. Check the preview and add `approved` again.");
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const mode = process.argv[2];
  const body = process.env.ISSUE_BODY || "";
  if (mode === "preview") {
    writeFileSync("comment.md", previewComment(body, TOOLS) + "\n");
  } else if (mode === "add") {
    const file = new URL("../site/tools.js", import.meta.url);
    try {
      const entry = toEntry(parseForm(body), TOOLS);
      checkApproval(entryLine(entry), process.env.PREVIEW, process.env.PREVIEW_AT || "", process.env.APPROVED_AT || "");
      writeFileSync(file, insertEntry(readFileSync(file, "utf8"), entry));
      if (process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT, `id=${entry.id}\n`);
      console.log(`Added ${entryLine(entry)}`);
    } catch (err) {
      writeFileSync("add-tool-error.txt", err.message + "\n");
      console.error(err.message);
      process.exit(1);
    }
  } else {
    console.error("usage: node scripts/add-tool.js preview|add");
    process.exit(2);
  }
}

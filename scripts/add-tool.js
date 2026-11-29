// Turns an "Add a tool" issue form into a line in site/tools.js. Used by .github/workflows/add-tool.yml.
// The issue body is untrusted: every value is validated here and written JSON-encoded.
import { readFileSync, writeFileSync, appendFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { CATEGORIES } from "../site/tools.js";
import { isDomain } from "../site/stack.js";

export function parseForm(body) {
  const fields = {};
  for (const part of body.replace(/\r\n/g, "\n").split(/^### /m).slice(1)) {
    const [label, ...rest] = part.split("\n");
    fields[label.trim()] = rest.join("\n").trim();
  }
  return fields;
}

const BAD_NAME = /[\u0000-\u001F\u007F-\u009F؜‎‏‪-‮⁦-⁩<>"`\\]/;
const norm = (s) => s.toLowerCase().replace(/[^a-z0-9]/g, "");

export function toEntry(fields, src) {
  const name = (fields["Tool name"] || "").trim();
  const id = name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
  if (!name || name.length > 40 || BAD_NAME.test(name) || !id) throw new Error("The tool name must be 1–40 characters, without < > \" ` or \\.");

  let domain;
  try {
    const raw = (fields.Website || "").trim();
    const url = new URL(/^[a-z][a-z0-9+.-]*:/i.test(raw) ? raw : "https://" + raw);
    if (url.protocol === "https:" || url.protocol === "http:") domain = url.hostname.toLowerCase().replace(/^www\./, "");
  } catch {}
  if (!isDomain(domain) || !domain.includes(".") || /^[\d.]+$/.test(domain)) throw new Error("The website must be a public domain like example.com.");

  const cat = Object.keys(CATEGORIES).find((k) => k !== "other" && CATEGORIES[k] === (fields.Category || "").trim());
  if (!cat) throw new Error("Pick a category from the list in the form.");

  for (const [, oldId, oldName] of src.matchAll(/^\s*\["([^"]+)", "((?:[^"\\]|\\.)*)"/gm)) {
    if (oldId === id || norm(JSON.parse(`"${oldName}"`)) === norm(name)) throw new Error(`${name} is already in the catalog (id "${oldId}").`);
  }
  return { id, name, domain, cat };
}

export function insertEntry(src, { id, name, domain, cat }) {
  const lines = src.split("\n");
  const last = lines.findLastIndex((l) => l.trimEnd().endsWith(`, ${JSON.stringify(cat)}],`));
  if (last < 0) throw new Error(`No category ${cat} in the catalog.`);
  lines.splice(last + 1, 0, `  [${[id, name, domain, cat].map((v) => JSON.stringify(v)).join(", ")}],`);
  return lines.join("\n");
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const file = new URL("../site/tools.js", import.meta.url);
  const out = (k, v) => process.env.GITHUB_OUTPUT && appendFileSync(process.env.GITHUB_OUTPUT, `${k}=${v}\n`);
  try {
    const src = readFileSync(file, "utf8");
    const entry = toEntry(parseForm(process.env.ISSUE_BODY || ""), src);
    writeFileSync(file, insertEntry(src, entry));
    out("id", entry.id);
    console.log(`Added ${entry.id} (${entry.domain}, ${entry.cat})`);
  } catch (err) {
    writeFileSync("add-tool-error.txt", err.message + "\n");
    console.error(err.message);
    process.exit(1);
  }
}

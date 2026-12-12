import { encode, decode } from "./codec.js";
import { TOOLS, CATEGORIES } from "./tools.js";
import { USAGE, clean, info, isDomain, isStack, parseMonth } from "./stack.js";

const OWN_KEY = "my-ai-stack:own";
const app = document.getElementById("app");

let stack = null;
let editing = false;
let filter = { q: "", cat: "" };

function h(tag, attrs = {}, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v == null || v === false) continue;
    if (k.startsWith("on")) el.addEventListener(k.slice(2), v);
    else if (k in el && k !== "list") el[k] = v;
    else el.setAttribute(k, v);
  }
  el.append(...kids.flat().filter((k) => k != null && k !== false));
  return el;
}

const key = (e) => info(e).id;

function logo(t, size = 32) {
  const letter = h("span", { className: `logo letter s${size}`, "aria-hidden": "true" }, [...t.name][0]?.toUpperCase());
  if (!t.domain) return letter;
  const img = h("img", {
    className: `logo s${size}`,
    src: `https://www.google.com/s2/favicons?domain=${t.domain}&sz=64`,
    alt: "",
    width: size,
    height: size,
    loading: "lazy",
    onerror: () => img.replaceWith(letter),
  });
  return img;
}

const monthLabel = (m) =>
  m ? new Date(m + "-01T00:00").toLocaleDateString("en", { month: "short", year: "numeric" }) : "";

const stars = (r) => (r ? h("span", { className: "stars", title: `${r}/5`, role: "img", "aria-label": `Rated ${r} of 5` }, "★".repeat(r) + "☆".repeat(5 - r)) : null);

let saveTimer = null;
// Only your own edits become "Continue my last stack", not links you merely view.
async function persist(own) {
  clearTimeout(saveTimer);
  saveTimer = null;
  const url = location.pathname + "#s=" + (await encode(stack));
  history.replaceState(null, "", url);
  if (own) try { localStorage.setItem(OWN_KEY, url); } catch {}
}
function save() {
  stack.s = new Date().toISOString().slice(0, 10);
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => persist(true), 250);
}
addEventListener("pagehide", () => { if (saveTimer) persist(true); });

// ---------- view ----------

// Most used first; dropped tools last but still in their category.
const ORDER = ["d", "r", "b", "t", undefined];
const rank = (e) => (e.e ? ORDER.length : ORDER.indexOf(e.u));

function icon(cat) {
  const NS = "http://www.w3.org/2000/svg";
  const svg = document.createElementNS(NS, "svg"), use = document.createElementNS(NS, "use");
  svg.setAttribute("class", "icon");
  svg.setAttribute("aria-hidden", "true");
  use.setAttribute("href", `icons.svg#${cat}`);
  svg.append(use);
  return svg;
}

let pops = 0;
const usageLabel = (e) => (e.e ? "Dropped" : USAGE[e.u]);
const tileClass = (e) => "tile" + (e.e ? " gone" : e.u ? " u-" + e.u : "");
// Browsers without the popover API ignore the attribute and show the details under the tile.
function tile(e) {
  const t = info(e), id = `tool-${++pops}`;
  const usage = usageLabel(e);
  const when = e.f && e.e ? `${monthLabel(e.f)} – ${monthLabel(e.e)}` : e.f ? `since ${monthLabel(e.f)}` : e.e && `until ${monthLabel(e.e)}`;
  const meta = [e.e && USAGE[e.u] ? `Dropped (was ${USAGE[e.u].toLowerCase()})` : usage, when].filter(Boolean).join(" · ");
  const pop = h("div", { className: "pop", id, popover: "auto", role: "dialog", "aria-labelledby": id + "-name" },
    h("div", { className: "pop-head" }, logo(t, 48),
      h("div", {},
        h("strong", { id: id + "-name" }, t.domain ? h("a", { href: `https://${t.domain}`, target: "_blank", rel: "noopener noreferrer nofollow" }, t.name) : t.name),
        h("div", { className: "muted" }, CATEGORIES[t.cat]),
        !e.i && t.domain && h("div", { className: "muted domain" }, t.domain))),
    stars(e.r),
    meta && h("p", { className: "muted" }, meta),
    e.m && h("p", { className: "note" }, e.m));
  const btn = h("button", {
    className: tileClass(e), "data-focus": "tile:" + key(e),
    "aria-haspopup": "dialog",
    "aria-describedby": e.m ? id + "-hint" : null,
  },
    logo(t, 48), h("span", { className: "tile-name" }, t.name), " ",
    !e.i && t.domain && h("span", { className: "domain" }, t.domain), " ",
    usage && h("span", { className: "usage" }, usage),
    e.m && h("span", { className: "dot", "aria-hidden": "true" }),
    e.m && h("span", { id: id + "-hint", hidden: true }, "Has a note"));
  btn.popoverTargetElement = pop;
  return h("li", {}, btn, pop);
}

function timeline(entries) {
  const events = entries.flatMap((e) => [
    e.f && { m: e.f, txt: "Started", t: info(e) },
    e.e && { m: e.e, txt: "Stopped", t: info(e) },
  ]).filter(Boolean).sort((a, b) => b.m.localeCompare(a.m));
  if (!events.length) return null;
  return h("details", { className: "timeline", open: true },
    h("summary", {}, "Timeline"),
    h("ol", {}, events.map((ev) =>
      h("li", {}, h("span", { className: "muted when" }, monthLabel(ev.m)),
        h("span", { className: ev.txt === "Started" ? "tag start" : "tag stop" }, ev.txt),
        logo(ev.t, 18), ev.t.name))));
}

const heading = (text) => h("h1", { tabIndex: -1, "data-focus": "h1" }, text);

function viewStack() {
  const inUse = stack.t.filter((e) => !e.e).length, dropped = stack.t.length - inUse;
  const bands = Object.keys(CATEGORIES)
    .map((c) => [c, stack.t.filter((e) => info(e).cat === c).sort((a, b) => rank(a) - rank(b))])
    .filter(([, list]) => list.length);
  return h("div", {},
    h("header", { className: "profile" },
      heading(stack.n ? `${stack.n}'s AI stack` : "An AI stack"),
      stack.b && h("p", { className: "bio" }, stack.b),
      h("p", { className: "muted" },
        [`${inUse} ${inUse === 1 ? "tool" : "tools"} in use`, dropped && `${dropped} dropped`, stack.s && `updated ${stack.s}`].filter(Boolean).join(" · "))),
    !stack.t.length && h("p", { className: "empty" }, "No tools yet."),
    bands.map(([c, list]) => h("section", { className: `band c-${c}` },
      h("h2", { className: "band-label" }, icon(c), CATEGORIES[c],
        " ", list.some((e) => !e.e) && h("span", { className: "count" }, `${list.filter((e) => !e.e).length} in use`)),
      h("ul", { className: "tiles" }, list.map(tile)))),
    timeline(stack.t));
}

// ---------- edit ----------

function pickButton(t, chosen) {
  return h("button", {
    className: "pick" + (chosen.has(t.id) ? " on" : ""),
    "aria-pressed": String(chosen.has(t.id)),
    "data-focus": "pick:" + t.id,
    onclick: () => {
      if (chosen.has(t.id)) stack.t = stack.t.filter((e) => e.i !== t.id);
      else stack.t.push({ i: t.id, r: 0 });
      save(); render();
    },
  }, logo(t, 20), t.name);
}

function picker() {
  const grid = h("div", { className: "grid" });
  const count = h("p", { className: "muted", role: "status" });
  // Typing only refreshes the grid: replacing the input would break the caret and IME input.
  const fill = () => {
    const chosen = new Set(stack.t.map(key));
    const q = filter.q.toLowerCase();
    const list = Object.values(TOOLS).filter((t) =>
      (!filter.cat || t.cat === filter.cat) && (!q || t.name.toLowerCase().includes(q)));
    grid.replaceChildren(...list.map((t) => pickButton(t, chosen)));
    count.textContent = list.length ? `${list.length} ${list.length === 1 ? "tool" : "tools"}` : "No tools match – add your own below.";
  };
  fill();
  return h("section", { id: "picker" },
    h("h2", {}, "1. Pick your tools"),
    stack.t.length > 0 && h("button", { className: "skip", onclick: () => app.querySelector('[data-focus="rate"]')?.focus() }, "Skip to rating ", h("span", { "aria-hidden": "true" }, "↓")),
    h("input", {
      type: "search", placeholder: "Search tools…", value: filter.q, "aria-label": "Search tools", "data-focus": "search",
      oninput: (ev) => { filter.q = ev.target.value; fill(); },
    }),
    h("div", { className: "chips" },
      [["", "All"], ...Object.entries(CATEGORIES).filter(([c]) => c !== "other")].map(([c, label]) =>
        h("button", { className: "chip" + (filter.cat === c ? " on" : ""), "aria-pressed": String(filter.cat === c), "data-focus": "chip:" + c, onclick: () => { filter.cat = c; render(); } }, label))),
    count,
    grid,
    customForm());
}

function fieldError(input, msg) {
  const err = input.parentElement.querySelector(".field-error");
  input.setAttribute("aria-invalid", String(!!msg));
  err.textContent = msg || "";
}

// "" for blank, null for not a domain.
function toDomain(v) {
  const s = v.trim();
  if (!s) return "";
  let d;
  try { d = new URL(/^https?:\/\//.test(s) ? s : "https://" + s).hostname; } catch {}
  return isDomain(d) && d.includes(".") ? d : null;
}

// Built once and reused, so its open state and typed text survive re-renders.
let custom = null;
function customForm() {
  if (custom) return custom;
  const name = h("input", { placeholder: "Tool name", "aria-label": "Tool name", maxLength: 60, "aria-describedby": "custom-name-err" });
  const site = h("input", { placeholder: "Website (optional)", "aria-label": "Website (optional)", inputMode: "url", autocapitalize: "off", "aria-describedby": "custom-site-err" });
  const cat = h("select", { "aria-label": "Category" }, Object.entries(CATEGORIES).map(([c, l]) => h("option", { value: c, selected: c === "other" }, l)));
  const status = h("p", { className: "muted", role: "status" });
  const field = (input, id) => h("span", { className: "field" }, input, h("span", { className: "field-error", id }));
  custom = h("details", { className: "custom" },
    h("summary", {}, "Missing a tool? Add your own"),
    h("form", {
      onsubmit: (ev) => {
        ev.preventDefault();
        status.textContent = "";
        const n = name.value.trim();
        fieldError(name, n ? "" : "Enter a name.");
        const d = toDomain(site.value);
        fieldError(site, d === null ? "Use a domain like example.com." : "");
        const invalid = custom.querySelector("[aria-invalid=true]");
        if (invalid) return invalid.focus();
        const before = stack.t.length;
        stack.t = clean({ t: [...stack.t, { n, d, c: cat.value }] }).t;
        if (stack.t.length === before) { fieldError(name, `${n} is already in your stack.`); return name.focus(); }
        status.textContent = `Added ${n}.`;
        name.value = site.value = "";
        cat.value = "other";
        save(); render(); name.focus();
      },
    }, field(name, "custom-name-err"), field(site, "custom-site-err"), cat, h("button", { type: "submit" }, "Add")),
    status);
  return custom;
}

function editRow(e, i, list) {
  const t = info(e);
  const label = (text) => `${t.name}: ${text}`;
  const upd = (k) => (ev) => {
    const v = ev.target.value.trim();
    if (v) e[k] = v; else delete e[k];
    save();
  };
  // Desktop Safari shows a plain text field for type=month, so people type 03/2025 and similar.
  const month = (k) => (ev) => {
    const el = ev.target, v = el.value.trim(), m = parseMonth(v);
    const f = k === "f" ? m : e.f, end = k === "e" ? m : e.e;
    const msg = v && !m ? "Use MM/YYYY, e.g. 03/2025." : f && end && end < f ? "Stopped must be after Since." : "";
    fieldError(el, msg);
    if (msg) return;
    if (m) { e[k] = m; el.value = m; } else delete e[k];
    save();
  };
  const monthField = (k, text) => {
    const id = `err-${k}-${i}`;
    return h("label", {}, text,
      h("input", { type: "month", value: e[k] || "", placeholder: "YYYY-MM", "aria-label": label(text), "aria-describedby": id, "data-focus": `${k}:${key(e)}`, onchange: month(k) }),
      h("span", { className: "field-error", id }));
  };
  // Own tools: name and website stay editable. Refocus by row index, since the name is part of the key.
  const own = (k, text, check, attrs) => {
    const id = `err-${k}-${i}`;
    return h("label", {}, text,
      h("input", { ...attrs, value: e[k] || "", "aria-label": label(text), "aria-describedby": id, "data-focus": `${k}:${i}`,
        onchange: (ev) => {
          const v = check(ev.target.value);
          fieldError(ev.target, v.error || "");
          if (v.error) return;
          if (v.value) e[k] = v.value; else delete e[k];
          // change fires before Tab moves focus; render after it so focus lands on the next field.
          save(); setTimeout(render);
        } }),
      h("span", { className: "field-error", id }));
  };
  const ownName = (v) => {
    const n = clean({ t: [{ n: v }] }).t[0]?.n;
    if (!n) return { error: "Enter a name." };
    if (stack.t.some((x) => x !== e && key(x) === "custom:" + n)) return { error: `${n} is already in your stack.` };
    return { value: n };
  };
  const ownSite = (v, d = toDomain(v)) => (d === null ? { error: "Use a domain like example.com." } : { value: d });
  const next = list[i + 1] || list[i - 1];
  return h("li", { className: "edit-row" },
    h("div", { className: "edit-head" }, logo(t), h("strong", {}, t.name),
      h("div", { className: "rate", role: "group", "aria-label": label("rating") },
        [1, 2, 3, 4, 5].map((n) => h("button", {
          className: "star" + (n <= e.r ? " on" : ""), title: `${n}/5`, "aria-label": `${n} of 5`,
          "aria-pressed": String(n === e.r), "data-focus": `star:${key(e)}:${n}`,
          onclick: () => { e.r = e.r === n ? 0 : n; save(); render(); },
        }, "★"))),
      h("button", { className: "remove", title: "Remove", "aria-label": `Remove ${t.name}`, "data-focus": "remove:" + key(e),
        onclick: () => { stack.t = stack.t.filter((x) => x !== e); save(); render(next ? "remove:" + key(next) : "rate"); } }, "✕")),
    h("div", { className: "edit-fields" },
      !e.i && own("n", "Name", ownName, { maxLength: 60 }),
      !e.i && own("d", "Website", ownSite, { inputMode: "url", autocapitalize: "off" }),
      h("label", {}, "How much",
        h("select", { "aria-label": label("how much"), "data-focus": "u:" + key(e), onchange: upd("u") }, h("option", { value: "" }, "—"),
          Object.entries(USAGE).map(([k, l]) => h("option", { value: k, selected: e.u === k }, l)))),
      monthField("f", "Since"),
      monthField("e", "Stopped"),
      h("label", { className: "wide" }, "Note",
        h("textarea", { rows: 2, maxLength: 500, value: e.m || "", "aria-label": label("note"), placeholder: "What you use it for, what you like…", oninput: upd("m") }))));
}

function editStack() {
  return h("div", {},
    h("section", {},
      heading("Edit your stack"),
      h("div", { className: "edit-fields" },
        h("label", {}, "Name", h("input", { value: stack.n, maxLength: 60, "data-focus": "name", placeholder: "Roman", oninput: (ev) => { stack.n = ev.target.value; save(); } })),
        h("label", { className: "wide" }, "About", h("input", { value: stack.b, maxLength: 200, placeholder: "Data engineer, Prague", oninput: (ev) => { stack.b = ev.target.value; save(); } })))),
    picker(),
    h("section", {},
      h("h2", { tabIndex: -1, "data-focus": "rate" }, `2. Rate and comment (${stack.t.length})`),
      h("p", { className: "muted" }, "Set “Stopped” when you drop a tool – it stays greyed out in its category and shows in the timeline."),
      h("ul", { className: "edit-list" }, stack.t.map(editRow))));
}

// ---------- shell ----------

function ownLink() {
  let own = null;
  try { own = localStorage.getItem(OWN_KEY); } catch {}
  // Other pages on the shared github.io origin can write this key, so only accept our own link shape.
  return typeof own === "string" && own.startsWith(location.pathname + "#s=") && /^[^#]*#s=[\w-]+$/.test(own) ? own : null;
}

// Events carry only a fixed name, never anything from the stack.
const track = (name) => window.goatcounter?.count?.({ path: name, title: name, event: true });

function landing() {
  const own = ownLink();
  return h("div", { className: "landing" },
    heading("Your AI stack, one link."),
    h("p", { className: "lead" }, "Click together the AI tools you use, rate them, add a note. You get a link to share. No sign-up: the link itself holds your stack."),
    h("p", {}, "For anyone who uses AI tools and wants to share them: to inspire others, get feedback on their setup and keep getting better."),
    h("div", { className: "actions" },
      h("button", { className: "primary", onclick: () => { track("start-stack"); stack = clean({}); editing = true; render("name"); } }, "Start my stack"),
      own && h("a", { className: "button", href: own }, "Continue my last stack"),
      h("a", { className: "button", href: "https://github.com/romanzdk/my-ai-stack" }, "Star on GitHub")),
    preview(),
    // Safari drops list semantics when list-style is none.
    h("ol", { className: "steps", role: "list" },
      step("Pick your tools", `${Object.keys(TOOLS).length} AI tools to choose from, or add your own.`),
      step("Rate and note", "Stars, a note, and when you started or stopped using it."),
      step("Share one link", "No sign-up. The link holds your stack – nothing is stored on a server.")));
}

const step = (title, text) => h("li", {}, h("h2", {}, title), h("p", { className: "muted" }, text));

function preview() {
  const ex = clean(EXAMPLE);
  return h("a", { className: "preview", href: "#example" },
    h("ul", { className: "tiles", "aria-hidden": "true" }, ex.t.map((e) => {
      const t = info(e);
      return h("li", {}, h("span", { className: tileClass(e) },
        logo(t, 48), h("span", { className: "tile-name" }, t.name), h("span", { className: "usage" }, usageLabel(e))));
    })),
    h("p", { className: "muted" }, `${ex.n} · ${ex.b} · See the full stack`, h("span", { "aria-hidden": "true" }, " →")));
}

const EXAMPLE = {
  n: "Alex", b: "Example stack – backend developer",
  t: [
    { i: "claude-code", r: 5, u: "d", f: "2025-03", m: "Main coding agent." },
    { i: "cursor", r: 3, u: "t", f: "2024-06", e: "2025-04", m: "Moved to a terminal agent." },
    { i: "chatgpt", r: 4, u: "r", f: "2023-01" },
    { i: "perplexity", r: 4, u: "r", f: "2024-02", m: "Quick research with sources." },
    { i: "n8n", r: 4, u: "b", f: "2025-01" },
    { i: "elevenlabs", r: 3, u: "t", f: "2025-06" },
  ],
};

function toolbar() {
  const home = h("a", { className: "brand", href: location.pathname, onclick: () => { stack = null; } },
    h("img", { src: "favicon.svg", alt: "", width: 24, height: 24 }), h("span", { className: "wide-only" }, "My AI Stack"));
  if (!stack) return h("header", { className: "toolbar" }, home);
  const status = h("span", { className: "sr-only", role: "status" });
  const copy = h("button", { className: "primary", onclick: async () => {
    // Safari drops clipboard access after a slow await, so skip the encode when the URL is already current.
    if (saveTimer) await persist(true);
    track("copy-link");
    try { await navigator.clipboard.writeText(location.href); copy.textContent = status.textContent = "Link copied ✓"; }
    catch { prompt("Copy your link:", location.href); }
    setTimeout(() => { copy.textContent = "Copy share link"; status.textContent = ""; }, 2000);
  } }, "Copy share link");
  return h("header", { className: "toolbar" }, home,
    h("button", { "data-focus": "toggle", onclick: () => { editing = !editing; render(); } },
      ...(editing ? [h("span", { "aria-hidden": "true" }, "← "), "Back", h("span", { className: "wide-only" }, " to stack")] : ["Edit"])),
    stack.t.length ? copy : null, status,
    h("a", { className: "button ghost wide-only", href: location.pathname, onclick: () => { stack = null; } }, "New"));
}

// Re-rendering replaces every node, so put keyboard focus back where it was (or where asked).
// document.title stays fixed on purpose: GoatCounter sends it, and it must never carry a stack's name.
function render(focus) {
  focus ??= document.activeElement?.dataset?.focus;
  app.replaceChildren(
    toolbar(),
    !stack ? landing() : editing ? editStack() : viewStack(),
    editing ? h("p", { className: "hint" }, "Everything lives in the link in your address bar. Bookmark it – it is the only copy. Editing someone else's link makes a new link; theirs stays as it was.") : "");
  if (focus) app.querySelector(`[data-focus="${CSS.escape(focus)}"]`)?.focus();
}

let loads = 0;
async function load(ev) {
  const id = ++loads;
  clearTimeout(saveTimer);
  saveTimer = null;
  const focus = ev ? "h1" : undefined;
  if (location.hash === "#example") {
    const example = clean(EXAMPLE);
    const url = location.pathname + "#s=" + (await encode(example));
    if (id !== loads) return;
    stack = example; editing = false;
    track("open-example");
    history.replaceState(null, "", url);
  } else if (location.hash.startsWith("#s=")) {
    // Links pasted into prose often pick up a trailing "." or ")".
    const data = location.hash.slice(3).replace(/[.,;:!?)\]>'"]+$/, "");
    let raw, error;
    try {
      if (!/^[\w-]+$/.test(data)) throw new Error("bad link");
      raw = await decode(data);
      if (!isStack(raw)) throw new Error("bad link");
    } catch (err) {
      error = /too large/i.test(err.message) ? "This link is too large to open." : "This link is broken or incomplete. Ask the sender for the full link.";
    }
    if (id !== loads) return;
    if (error) {
      stack = null;
      render(focus);
      app.prepend(h("p", { className: "error", role: "alert" }, error));
      return;
    }
    stack = clean(raw); editing = false;
    if (ownLink() !== location.pathname + location.hash) track("open-shared");
  } else stack = null;
  if (id === loads) render(focus);
}

if (window.top !== window.self) {
  app.replaceChildren(h("p", {}, h("a", { href: location.href, target: "_top" }, "Open My AI Stack")));
} else {
  addEventListener("hashchange", load);
  load();
}

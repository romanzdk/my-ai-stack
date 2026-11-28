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

let saveTimer;
// Only your own edits become "Continue my last stack", not links you merely view.
async function persist(own) {
  clearTimeout(saveTimer);
  const url = location.pathname + "#s=" + (await encode(stack));
  history.replaceState(null, "", url);
  if (own) try { localStorage.setItem(OWN_KEY, url); } catch {}
}
function save() {
  stack.s = new Date().toISOString().slice(0, 10);
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => persist(true), 250);
}

// ---------- view ----------

function card(e) {
  const t = info(e);
  const meta = [USAGE[e.u], e.f && e.e ? `${monthLabel(e.f)} – ${monthLabel(e.e)}` : e.f ? `since ${monthLabel(e.f)}` : e.e && `until ${monthLabel(e.e)}`]
    .filter(Boolean).join(" · ");
  return h("li", { className: "card" + (e.e ? " past" : "") },
    logo(t),
    h("div", { className: "card-body" },
      h("div", { className: "card-title" },
        t.domain ? h("a", { href: `https://${t.domain}`, target: "_blank", rel: "noopener" }, t.name) : t.name,
        stars(e.r)),
      !e.i && t.domain && h("div", { className: "muted domain" }, t.domain),
      meta && h("div", { className: "muted" }, meta),
      e.m && h("p", { className: "note" }, e.m)));
}

function grouped(entries) {
  return Object.keys(CATEGORIES).map((c) => {
    const list = entries.filter((e) => info(e).cat === c);
    return list.length ? h("section", { className: "cat" }, h("h3", {}, CATEGORIES[c]), h("ul", { className: "cards" }, list.map(card))) : null;
  });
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

function viewStack() {
  const current = stack.t.filter((e) => !e.e);
  const past = stack.t.filter((e) => e.e);
  return h("div", {},
    h("header", { className: "profile" },
      h("h1", {}, stack.n ? `${stack.n}'s AI stack` : "An AI stack"),
      stack.b && h("p", { className: "bio" }, stack.b),
      h("p", { className: "muted" }, `${current.length} ${current.length === 1 ? "tool" : "tools"} in use` + (stack.s ? ` · updated ${stack.s}` : ""))),
    !stack.t.length && h("p", { className: "empty" }, "No tools yet."),
    current.length ? h("section", {}, h("h2", {}, "Using now"), grouped(current)) : null,
    past.length ? h("section", {}, h("h2", {}, "Used before"), grouped(past)) : null,
    timeline(stack.t));
}

// ---------- edit ----------

function picker() {
  const chosen = new Set(stack.t.map(key));
  const q = filter.q.toLowerCase();
  const list = Object.values(TOOLS).filter((t) =>
    (!filter.cat || t.cat === filter.cat) && (!q || t.name.toLowerCase().includes(q)));
  const grid = h("div", { className: "grid" }, list.map((t) =>
    h("button", {
      className: "pick" + (chosen.has(t.id) ? " on" : ""),
      "aria-pressed": String(chosen.has(t.id)),
      "data-focus": "pick:" + t.id,
      onclick: () => {
        if (chosen.has(t.id)) stack.t = stack.t.filter((e) => e.i !== t.id);
        else stack.t.push({ i: t.id, r: 0 });
        save(); render();
      },
    }, logo(t, 20), t.name)));
  const search = h("input", {
    type: "search", placeholder: "Search tools…", value: filter.q, "aria-label": "Search tools", "data-focus": "search",
    oninput: (ev) => { filter.q = ev.target.value; render(); },
  });
  return h("section", { id: "picker" },
    h("h2", {}, "1. Pick your tools"),
    search,
    h("div", { className: "chips" },
      [["", "All"], ...Object.entries(CATEGORIES).filter(([c]) => c !== "other")].map(([c, label]) =>
        h("button", { className: "chip" + (filter.cat === c ? " on" : ""), "aria-pressed": String(filter.cat === c), "data-focus": "chip:" + c, onclick: () => { filter.cat = c; render(); } }, label))),
    grid,
    customForm());
}

function customForm() {
  const name = h("input", { placeholder: "Tool name", "aria-label": "Tool name", required: true, maxLength: 60 });
  const site = h("input", { placeholder: "Website (optional)", "aria-label": "Website (optional)", inputMode: "url", autocapitalize: "off" });
  const cat = h("select", { "aria-label": "Category" }, Object.entries(CATEGORIES).map(([c, l]) => h("option", { value: c, selected: c === "other" }, l)));
  return h("details", { className: "custom" },
    h("summary", {}, "Missing a tool? Add your own"),
    h("form", {
      onsubmit: (ev) => {
        ev.preventDefault();
        if (!name.value.trim()) return name.focus();
        let d;
        try { d = new URL(/^https?:\/\//.test(site.value) ? site.value : "https://" + site.value).hostname; } catch {}
        stack.t = clean({ t: [...stack.t, { n: name.value, d: site.value && isDomain(d) ? d : undefined, c: cat.value }] }).t;
        save(); render();
      },
    }, name, site, cat, h("button", { type: "submit", "data-focus": "add" }, "Add")));
}

function editRow(e) {
  const t = info(e);
  const upd = (k) => (ev) => {
    const v = ev.target.value.trim();
    if (v) e[k] = v; else delete e[k];
    save();
  };
  // Safari has no month picker, so people type 03/2025 and similar.
  const month = (k) => (ev) => {
    const el = ev.target, v = el.value.trim(), m = parseMonth(v);
    el.setAttribute("aria-invalid", String(!!v && !m));
    if (v && !m) return;
    if (m) { e[k] = m; el.value = m; } else delete e[k];
    save();
  };
  return h("li", { className: "edit-row" },
    h("div", { className: "edit-head" }, logo(t), h("strong", {}, t.name),
      h("div", { className: "rate", role: "group", "aria-label": "Rating" },
        [1, 2, 3, 4, 5].map((n) => h("button", {
          className: "star" + (n <= e.r ? " on" : ""), title: `${n}/5`, "aria-label": `${n} of 5`,
          "aria-pressed": String(n === e.r), "data-focus": `star:${key(e)}:${n}`,
          onclick: () => { e.r = e.r === n ? 0 : n; save(); render(); },
        }, "★"))),
      h("button", { className: "remove", title: "Remove", "aria-label": `Remove ${t.name}`,
        onclick: () => { stack.t = stack.t.filter((x) => x !== e); save(); render(); } }, "✕")),
    h("div", { className: "edit-fields" },
      h("label", {}, "How much",
        h("select", { onchange: upd("u") }, h("option", { value: "" }, "—"),
          Object.entries(USAGE).map(([k, l]) => h("option", { value: k, selected: e.u === k }, l)))),
      h("label", {}, "Since", h("input", { type: "month", value: e.f || "", placeholder: "YYYY-MM", onchange: month("f") })),
      h("label", {}, "Stopped", h("input", { type: "month", value: e.e || "", placeholder: "YYYY-MM", "data-focus": "stopped:" + key(e), onchange: month("e") })),
      h("label", { className: "wide" }, "Note",
        h("textarea", { rows: 2, maxLength: 500, value: e.m || "", placeholder: "What you use it for, what you like…", oninput: upd("m") }))));
}

function editStack() {
  return h("div", {},
    h("section", {},
      h("h1", {}, "Edit your stack"),
      h("div", { className: "edit-fields" },
        h("label", {}, "Name", h("input", { value: stack.n, maxLength: 60, "data-focus": "name", placeholder: "Roman", oninput: (ev) => { stack.n = ev.target.value; save(); } })),
        h("label", { className: "wide" }, "About", h("input", { value: stack.b, maxLength: 200, placeholder: "Data engineer, Prague", oninput: (ev) => { stack.b = ev.target.value; save(); } })))),
    picker(),
    h("section", {},
      h("h2", {}, `2. Rate and comment (${stack.t.length})`),
      h("p", { className: "muted" }, "Set “Stopped” when you drop a tool – it moves to “Used before” and shows in the timeline."),
      h("ul", { className: "edit-list" }, stack.t.map(editRow))));
}

// ---------- shell ----------

function landing() {
  let own = null;
  try { own = localStorage.getItem(OWN_KEY); } catch {}
  return h("div", { className: "landing" },
    h("h1", {}, "Your AI stack, one link."),
    h("p", { className: "lead" }, "Click together the AI tools you use, rate them, add a note. You get a link to share. No sign-up: the link itself holds your stack."),
    h("div", { className: "actions" },
      h("button", { className: "primary", onclick: () => { stack = clean({}); editing = true; render(); app.querySelector("[data-focus=name]").focus(); } }, "Start my stack"),
      own && h("a", { className: "button", href: own }, "Continue my last stack"),
      h("a", { className: "button", href: "#example" }, "See an example")));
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
  if (!stack) return null;
  const status = h("span", { className: "sr-only", role: "status" });
  const copy = h("button", { className: "primary", onclick: async () => {
    await persist(editing);
    try { await navigator.clipboard.writeText(location.href); copy.textContent = status.textContent = "Link copied ✓"; }
    catch { prompt("Copy your link:", location.href); }
    setTimeout(() => { copy.textContent = "Copy share link"; status.textContent = ""; }, 2000);
  } }, "Copy share link");
  return h("div", { className: "toolbar" },
    h("button", { "data-focus": "toggle", onclick: () => { editing = !editing; render(); } }, editing ? "Preview" : "Edit"),
    stack.t.length ? copy : null, status,
    h("a", { className: "button ghost", href: location.pathname, onclick: () => { stack = null; } }, "New"));
}

// Re-rendering replaces every node, so put keyboard focus back where it was.
function render() {
  const focused = document.activeElement?.dataset?.focus;
  app.replaceChildren(
    toolbar() || "",
    !stack ? landing() : editing ? editStack() : viewStack(),
    editing ? h("p", { className: "hint" }, "Everything lives in the link in your address bar. Bookmark it – it is the only copy. Editing someone else's link makes a new link; theirs stays as it was.") : "");
  if (focused) app.querySelector(`[data-focus="${CSS.escape(focused)}"]`)?.focus();
}

async function load() {
  if (location.hash === "#example") {
    stack = clean(EXAMPLE); editing = false;
    history.replaceState(null, "", location.pathname + "#s=" + (await encode(stack)));
  } else if (location.hash.startsWith("#s=")) {
    // Links pasted into prose often pick up a trailing "." or ")".
    const data = location.hash.slice(3).replace(/[.,;:!?)\]>'"]+$/, "");
    try {
      if (!/^[\w-]+$/.test(data)) throw new Error("bad link");
      const raw = await decode(data);
      if (!isStack(raw)) throw new Error("bad link");
      stack = clean(raw); editing = false;
    } catch { stack = null; render(); app.prepend(h("p", { className: "error", role: "alert" }, "This link is broken or incomplete.")); return; }
  } else stack = null;
  render();
}

window.addEventListener("hashchange", load);
load();

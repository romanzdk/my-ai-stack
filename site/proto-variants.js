// PROTOTYPE (branch prototype/design only): alternative stack views, picked with ?variant=A|B|C.
import { CATEGORIES } from "./tools.js";
import { USAGE, info } from "./stack.js";

export const NAMES = { A: "Profile", B: "Category wall", C: "Bento + journey" };
const TIERS = ["d", "r", "b", "t"];

const monthLabel = (m) =>
  m ? new Date(m + "-01T00:00").toLocaleDateString("en", { month: "short", year: "numeric" }) : "";
const when = (e) => (e.f && e.e ? `${monthLabel(e.f)} – ${monthLabel(e.e)}` : e.f ? `since ${monthLabel(e.f)}` : e.e ? `until ${monthLabel(e.e)}` : "");
const byTier = (list) => [...TIERS, ""].map((u) => [u, list.filter((e) => (e.u || "") === u)]).filter(([, l]) => l.length);
const title = (stack) => (stack.n ? `${stack.n}'s AI stack` : "An AI stack");
const thisMonth = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`; };

function name(h, t) {
  return t.domain ? h("a", { href: `https://${t.domain}`, target: "_blank", rel: "noopener noreferrer nofollow" }, t.name) : t.name;
}

// ---------- A: profile page (link-in-bio style, reading first) ----------
function A({ h, stack, logo, heading, stars }) {
  const now = stack.t.filter((e) => !e.e), past = stack.t.filter((e) => e.e);
  const daily = now.filter((e) => e.u === "d"), rest = now.filter((e) => e.u !== "d");
  const initial = [...(stack.n || "?")][0].toUpperCase();
  const feature = (e) => {
    const t = info(e);
    return h("li", { className: "pa-feature" },
      logo(t, 48),
      h("div", {},
        h("div", { className: "pa-name" }, name(h, t), stars(e.r)),
        h("div", { className: "pa-meta" }, [CATEGORIES[t.cat], when(e)].filter(Boolean).join(" · ")),
        e.m && h("p", { className: "pa-note" }, e.m)));
  };
  const row = (e) => {
    const t = info(e);
    return h("li", { className: "pa-row" + (e.e ? " gone" : "") },
      logo(t, 32),
      h("div", { className: "pa-row-body" },
        h("div", { className: "pa-name" }, name(h, t), stars(e.r), h("span", { className: "pa-tag" }, CATEGORIES[t.cat])),
        e.m && h("p", { className: "pa-note" }, e.m)),
      h("span", { className: "pa-when" }, when(e)));
  };
  return h("div", { className: "pa" },
    h("header", { className: "pa-head" },
      h("div", { className: "pa-avatar", "aria-hidden": "true" }, initial),
      heading(title(stack)),
      stack.b && h("p", { className: "pa-bio" }, stack.b),
      h("p", { className: "pa-stats" },
        h("span", {}, h("b", {}, now.length), " in use"),
        h("span", {}, h("b", {}, daily.length), " daily"),
        h("span", {}, h("b", {}, past.length), " dropped"))),
    daily.length ? h("section", {}, h("h2", {}, "Daily drivers"), h("ul", { className: "pa-features" }, daily.map(feature))) : null,
    ...byTier(rest).map(([u, l]) => h("section", {}, h("h2", {}, USAGE[u] || "Other"), h("ul", { className: "pa-list" }, l.map(row)))),
    past.length ? h("section", {}, h("h2", {}, "Dropped"), h("ul", { className: "pa-list" }, past.map(row))) : null,
    stack.s && h("p", { className: "pa-updated" }, `Updated ${new Date(stack.s).toLocaleDateString("en", { day: "numeric", month: "short", year: "numeric" })}`));
}

// ---------- B: logo wall by category (tap for the note) ----------
const catIcon = (c) => {
  const NS = "http://www.w3.org/2000/svg", svg = document.createElementNS(NS, "svg"), use = document.createElementNS(NS, "use");
  svg.setAttribute("class", "pb-icon");
  svg.setAttribute("aria-hidden", "true");
  use.setAttribute("href", `proto-icons.svg#${c}`);
  svg.append(use);
  return svg;
};
const SHORT = { d: "Daily", r: "Real use", b: "A bit", t: "Tried" };
function B({ h, stack, logo, heading, stars }) {
  const now = stack.t.filter((e) => !e.e), past = stack.t.filter((e) => e.e);
  const rank = (e) => (e.e ? 9 : TIERS.includes(e.u) ? TIERS.indexOf(e.u) : 5);
  let n = 0;
  const tile = (e) => {
    const t = info(e), id = `pb-pop-${n++}`;
    const pop = h("div", { className: "pb-pop", id, popover: "auto" },
      h("div", { className: "pb-pop-head" }, logo(t, 48), h("div", {}, h("strong", {}, name(h, t)), h("div", { className: "muted" }, CATEGORIES[t.cat]))),
      stars(e.r),
      h("p", { className: "muted" }, [e.e ? "Dropped" : USAGE[e.u], when(e)].filter(Boolean).join(" · ")),
      e.m ? h("p", {}, e.m) : h("p", { className: "muted" }, "No note."));
    const btn = h("button", { className: "pb-tile" + (e.e ? " gone" : " pb-u-" + (e.u || "x")), "aria-label": `${t.name}: details` },
      logo(t, 48), h("span", { className: "pb-tile-name" }, t.name),
      h("span", { className: "pb-usage" }, e.e ? "Dropped" : SHORT[e.u] || ""),
      e.m && h("span", { className: "pb-dot", "aria-hidden": "true" }));
    btn.popoverTargetElement = pop;
    return [btn, pop];
  };
  const bands = Object.keys(CATEGORIES).map((c) => [c, stack.t.filter((e) => info(e).cat === c).sort((x, y) => rank(x) - rank(y))]).filter(([, l]) => l.length);
  return h("div", { className: "pb" },
    h("header", { className: "pb-head" },
      heading(title(stack)),
      stack.b && h("p", { className: "bio" }, stack.b),
      h("p", { className: "muted" }, `${now.length} tools in use` + (past.length ? ` · ${past.length} dropped` : "") + " · tap a logo for the note")),
    ...bands.map(([c, list]) => h("section", { className: `pb-band pb-c-${c}` },
      h("h2", { className: "pb-label" }, catIcon(c), CATEGORIES[c], h("span", {}, list.filter((e) => !e.e).length)),
      h("div", { className: "pb-tiles" }, list.flatMap(tile)))));
}

// ---------- C: bento dashboard + journey (history first) ----------
function C({ h, stack, logo, heading }) {
  const now = stack.t.filter((e) => !e.e), past = stack.t.filter((e) => e.e);
  const end = thisMonth();
  const months = stack.t.flatMap((e) => [e.f, e.e]).filter(Boolean).sort();
  const add = (m, k) => { const n = +m.slice(0, 4) * 12 + +m.slice(5) - 1 + k; return `${Math.floor(n / 12)}-${String((n % 12) + 1).padStart(2, "0")}`; };
  let start = months[0] || add(end, -5);
  if (start > add(end, -5)) start = add(end, -5);
  const span = (a, b) => (+b.slice(0, 4) - +a.slice(0, 4)) * 12 + (+b.slice(5) - +a.slice(5));
  const total = span(start, end) + 1;
  const pct = (m) => (span(start, m) / total) * 100;
  const recent = stack.t.filter((e) => e.f && span(e.f, end) < 3).length;

  const stat = (num, label, cls = "") => h("div", { className: "pc-tile pc-stat " + cls }, h("b", {}, num), h("span", {}, label));
  const cats = Object.keys(CATEGORIES).map((c) => [c, now.filter((e) => info(e).cat === c)]).filter(([, l]) => l.length);

  const axis = h("div", { className: "pc-axis", "aria-hidden": "true" });
  for (let i = 0; i < total; i++) {
    const m = add(start, i);
    if (total <= 12 || m.endsWith("-01")) {
      const tick = h("span", {}, new Date(m + "-01T00:00").toLocaleDateString("en", { month: "short", ...(m.endsWith("-01") || i === 0 ? { year: "2-digit" } : {}) }));
      tick.style.setProperty("--x", pct(m) + "%");
      axis.append(tick);
    }
  }
  const sorted = [...stack.t].sort((a, b) => (a.f || "0").localeCompare(b.f || "0"));
  const bar = (e) => {
    const t = info(e);
    const a = e.f ? pct(e.f) : 0, b = e.e ? pct(e.e) + 100 / total : 100;
    const el = h("span", { className: "pc-bar pc-u-" + (e.u || "x") + (e.f ? "" : " open-start") + (e.e ? " ended" : "") , title: `${t.name}: ${when(e) || "dates not set"}` });
    el.style.setProperty("--a", a + "%");
    el.style.setProperty("--w", Math.max(b - a, 2) + "%");
    return h("li", {}, h("span", { className: "pc-lane-label" }, logo(t, 18), t.name), h("span", { className: "pc-track" }, el));
  };

  return h("div", { className: "pc" },
    h("div", { className: "pc-bento" },
      h("div", { className: "pc-tile pc-hero" }, heading(title(stack)), stack.b && h("p", {}, stack.b),
        h("div", { className: "pc-logos", "aria-hidden": "true" }, now.filter((e) => e.u === "d").map((e) => logo(info(e), 32)))),
      stat(now.length, "tools in use"),
      stat(now.filter((e) => e.u === "d").length, "daily drivers", "accent"),
      stat(recent, "new in 3 months"),
      stat(past.length, "dropped"),
      ...cats.map(([c, l]) => h("div", { className: "pc-tile pc-cat" },
        h("h3", {}, CATEGORIES[c], h("span", {}, l.length)),
        h("ul", {}, l.map((e) => { const t = info(e); return h("li", { title: e.m || "" }, logo(t, 20), name(h, t), h("span", { className: "pc-u" }, USAGE[e.u] || "")); }))))),
    h("section", { className: "pc-journey" },
      h("h2", {}, "Journey"),
      h("div", { className: "pc-legend" }, TIERS.map((u) => h("span", { className: "pc-key pc-u-" + u }, USAGE[u])), h("span", { className: "pc-key ended" }, "Dropped")),
      h("div", { className: "pc-chart" }, axis, h("ol", {}, sorted.map(bar)))),
    stack.t.some((e) => e.m) ? h("section", {}, h("h2", {}, "Notes"),
      h("div", { className: "pc-notes" }, stack.t.filter((e) => e.m).map((e) => { const t = info(e); return h("figure", { className: "pc-tile" }, h("figcaption", {}, logo(t, 20), t.name), h("blockquote", {}, e.m)); }))) : null);
}

export const VARIANTS = { A, B, C };

export function switcher(h, current) {
  const keys = ["", ...Object.keys(VARIANTS)];
  const go = (d) => {
    const next = keys[(keys.indexOf(current) + d + keys.length) % keys.length];
    const p = new URLSearchParams(location.search);
    next ? p.set("variant", next) : p.delete("variant");
    location.href = location.pathname + (p.size ? "?" + p : "") + location.hash;
  };
  addEventListener("keydown", (ev) => {
    if (ev.target.closest?.("input, textarea, select, [contenteditable]")) return;
    if (ev.key === "ArrowLeft") go(-1);
    if (ev.key === "ArrowRight") go(1);
  });
  return h("div", { className: "proto-bar", role: "navigation", "aria-label": "Prototype variants" },
    h("button", { onclick: () => go(-1), "aria-label": "Previous variant" }, "←"),
    h("span", {}, current ? `${current} · ${NAMES[current]}` : "Current design"),
    h("button", { onclick: () => go(1), "aria-label": "Next variant" }, "→"));
}

import { TOOLS, CATEGORIES } from "./tools.js";

export const USAGE = { d: "Daily driver", r: "Used for real", b: "Used a bit", t: "Tried" };

const has = (obj, k) => typeof k === "string" && Object.hasOwn(obj, k);
export const isDomain = (s) => typeof s === "string" && /^[a-z0-9.-]{1,253}$/i.test(s);
export const isMonth = (s) => typeof s === "string" && /^\d{4}-(0[1-9]|1[0-2])$/.test(s);
// Accepts 2025-03, 2025-3, 2025/03, 03/2025, 3.2025; returns YYYY-MM or null.
export function parseMonth(v) {
  const s = String(v).trim();
  let m = s.match(/^(\d{4})[-/.](\d{1,2})$/);
  const [y, mo] = m ? [m[1], m[2]] : (m = s.match(/^(\d{1,2})[-/.](\d{4})$/)) ? [m[2], m[1]] : [];
  const out = y && `${y}-${mo.padStart(2, "0")}`;
  return out && isMonth(out) ? out : null;
}
// Cut by characters, not UTF-16 units, so emoji are never split.
// Bidi controls go: they can make "evil.example" read like another domain.
const str = (s, max) =>
  typeof s === "string" ? Array.from(s.replace(/[\u061C\u200E\u200F\u202A-\u202E\u2066-\u2069]/g, "")).slice(0, max).join("") : "";

export const isStack = (raw) => !!raw && typeof raw === "object" && !Array.isArray(raw);

// The hash is untrusted input from whoever made the link.
export function clean(raw) {
  const list = Array.isArray(raw?.t) ? raw.t : [];
  const seen = new Set();
  const t = list.slice(0, 300).flatMap((x) => {
    if (!x || typeof x !== "object") return [];
    const e = { r: Math.max(0, Math.min(5, x.r | 0)) };
    if (has(TOOLS, x.i)) e.i = x.i;
    else if (str(x.n, 60).trim()) {
      e.n = str(x.n, 60).trim();
      e.c = has(CATEGORIES, x.c) ? x.c : "other";
      if (isDomain(x.d)) e.d = x.d;
    } else return [];
    if (has(USAGE, x.u)) e.u = x.u;
    if (isMonth(x.f)) e.f = x.f;
    if (isMonth(x.e) && !(e.f > x.e)) e.e = x.e;
    if (str(x.m, 500)) e.m = str(x.m, 500);
    const id = info(e).id;
    if (seen.has(id)) return [];
    seen.add(id);
    return [e];
  });
  return { n: str(raw?.n, 60), b: str(raw?.b, 200), s: /^\d{4}-\d{2}-\d{2}$/.test(raw?.s) ? raw.s : "", t };
}

export const info = (e) =>
  e.i ? TOOLS[e.i] : { id: "custom:" + e.n, name: e.n, domain: e.d, cat: e.c || "other" };

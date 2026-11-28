import { TOOLS, CATEGORIES } from "./tools.js";

export const USAGE = { d: "Daily driver", r: "Used for real", b: "Used a bit", t: "Tried" };

const has = (obj, k) => typeof k === "string" && Object.hasOwn(obj, k);
export const isDomain = (s) => typeof s === "string" && /^[a-z0-9.-]{1,253}$/i.test(s);
export const isMonth = (s) => typeof s === "string" && /^\d{4}-(0[1-9]|1[0-2])$/.test(s);
const str = (s, max) => (typeof s === "string" ? s.slice(0, max) : "");

// The hash is untrusted input from whoever made the link.
export function clean(raw) {
  const list = Array.isArray(raw?.t) ? raw.t : [];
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
    if (isMonth(x.e)) e.e = x.e;
    if (str(x.m, 500)) e.m = str(x.m, 500);
    return [e];
  });
  return { n: str(raw?.n, 60), b: str(raw?.b, 200), s: str(raw?.s, 10), t };
}

export const info = (e) =>
  e.i ? TOOLS[e.i] : { id: "custom:" + e.n, name: e.n, domain: e.d, cat: e.c || "other" };

// A stack lives entirely in the URL hash: JSON -> deflate-raw -> base64url.

const b64url = (bytes) =>
  btoa(Array.from(bytes, (b) => String.fromCharCode(b)).join("")).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");

const unb64url = (s) => {
  const bin = atob(s.replace(/-/g, "+").replace(/_/g, "/"));
  return Uint8Array.from(bin, (c) => c.charCodeAt(0));
};

const pipe = async (bytes, stream) =>
  new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(stream)).arrayBuffer());

export async function encode(stack) {
  const json = new TextEncoder().encode(JSON.stringify(stack));
  return b64url(await pipe(json, new CompressionStream("deflate-raw")));
}

const MAX_LINK = 200_000;
const MAX_JSON = 1_000_000;

// A crafted link could inflate to gigabytes and freeze the tab, so stop early.
export async function decode(s) {
  if (s.length > MAX_LINK) throw new Error("Link too large");
  const reader = new Blob([unb64url(s)]).stream().pipeThrough(new DecompressionStream("deflate-raw")).getReader();
  const chunks = [];
  let size = 0;
  for (let r; !(r = await reader.read()).done; ) {
    size += r.value.length;
    if (size > MAX_JSON) { await reader.cancel(); throw new Error("Link too large"); }
    chunks.push(r.value);
  }
  return JSON.parse(new TextDecoder().decode(await new Blob(chunks).arrayBuffer()));
}

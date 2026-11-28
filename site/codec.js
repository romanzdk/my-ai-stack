// A stack lives entirely in the URL hash: JSON -> deflate-raw -> base64url.

const b64url = (bytes) =>
  btoa(String.fromCharCode(...bytes)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");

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

export async function decode(s) {
  const bytes = await pipe(unb64url(s), new DecompressionStream("deflate-raw"));
  return JSON.parse(new TextDecoder().decode(bytes));
}

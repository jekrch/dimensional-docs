/*
 * A playground document in a link: deflated and base64url'd into the hash,
 * so it never reaches a server. `z.` marks deflate-raw; `b.` plain UTF-8,
 * for browsers without CompressionStream.
 */

function toBase64Url(bytes: Uint8Array): string {
  let bin = "";
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function fromBase64Url(s: string): Uint8Array {
  const bin = atob(s.replace(/-/g, "+").replace(/_/g, "/"));
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

async function pipe(bytes: Uint8Array, stream: CompressionStream | DecompressionStream): Promise<Uint8Array> {
  const out = new Blob([bytes as BlobPart]).stream().pipeThrough(stream);
  return new Uint8Array(await new Response(out).arrayBuffer());
}

export async function encodeDoc(text: string): Promise<string> {
  const bytes = new TextEncoder().encode(text);
  if (typeof CompressionStream === "function") return `z.${toBase64Url(await pipe(bytes, new CompressionStream("deflate-raw")))}`;
  return `b.${toBase64Url(bytes)}`;
}

export async function decodeDoc(code: string): Promise<string> {
  const [kind, data] = [code.slice(0, 2), code.slice(2)];
  const bytes = fromBase64Url(data);
  if (kind === "z.") return new TextDecoder().decode(await pipe(bytes, new DecompressionStream("deflate-raw")));
  if (kind === "b.") return new TextDecoder().decode(bytes);
  throw new Error("This link's document is in a form the playground doesn't know.");
}

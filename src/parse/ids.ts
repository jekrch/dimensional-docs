/** A section's id from its heading: lowercase words joined by hyphens, at most 48 characters. */
export function slug(s: string): string {
  const base = s
    .toLowerCase()
    .replace(/[`*_[\]()]/g, "")
    .replace(/[^\p{L}\p{N}]+/gu, "-")
    .replace(/^-+|-+$/g, "");
  if (base.length <= 48) return base || "section";
  const cut = base.slice(0, 48);
  return cut.slice(0, cut.lastIndexOf("-") > 24 ? cut.lastIndexOf("-") : 48);
}

/** `id`, or `id-2`, `id-3`… if it's taken; claims the result. */
export function uniqueId(id: string, taken: Set<string>): string {
  let out = id;
  for (let n = 2; taken.has(out); n++) out = `${id}-${n}`;
  taken.add(out);
  return out;
}

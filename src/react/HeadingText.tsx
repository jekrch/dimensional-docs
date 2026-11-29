import type { ReactNode } from "react";

const CODE = /`([^`]+)`/g;

/**
 * A heading as text, for names and labels: inline code loses its backticks.
 * Headings are plain strings in the model, so `## Use \`foo\`` reaches the
 * reader's chrome with its backticks still in it.
 */
export function plainHeading(text: string): string {
  return text.replace(CODE, "$1");
}

/** A heading for display: its inline code spans as code, the rest as text. */
export function HeadingText({ text }: { text: string }): ReactNode {
  if (!text.includes("`")) return text;
  const out: ReactNode[] = [];
  let last = 0;
  for (const m of text.matchAll(CODE)) {
    if (m.index > last) out.push(text.slice(last, m.index));
    out.push(
      <code key={m.index} className="dd-mono">
        {m[1]}
      </code>,
    );
    last = m.index + m[0].length;
  }
  if (last < text.length) out.push(text.slice(last));
  return out;
}

import { STARTER_MODELS } from "../model";
import { buildTree, levelsFromLegend, walkTree } from "../parse/tree";

export interface InitOptions {
  /** The starter model the front matter names: `explain` (the default), `procedure`, `decision`… */
  layers?: string;
  /** Write `blocks: plain` into the front matter, so the blocks added later are written unquoted. */
  blocks?: "quoted" | "plain";
  /** The title, when the file has none: `Untitled` by default. */
  title?: string;
}

/**
 * Whether a file reads as a dimensional document at all: its front matter
 * names the format or a layer model, or some block names a layer. Lint
 * coaches one that does; one that doesn't gets one message pointing at
 * `dmdoc init`.
 */
export function isDimensional(src: string): boolean {
  const tree = buildTree(src);
  if (tree.meta.dimensional !== undefined || tree.meta.layers !== undefined) return true;
  return [tree.head, ...tree.sections.map((s) => s.body)].some((body) => {
    for (const { node } of walkTree(body)) if (node.kind === "fold" && node.level !== null && node.level > 1) return true;
    return false;
  });
}

const FRONT = /^---\r?\n[\s\S]*?\n---\r?\n/;
const H1_TAG = /^[ \t]*<h1\b[^>]*>(.*?)<\/h1>[ \t]*$/i;

/**
 * Starts a dimensional document from a Markdown file: front matter naming
 * the model (`dimensional: 0.5`, `layers: explain`) and a legend under the
 * title, which is added when the file has none. A one-line `<h1>` title,
 * as READMEs write them, becomes `# Title`. What's already there is kept,
 * so running it twice changes nothing; lint then says what to write.
 */
export function initDimensional(src: string, opts: InitOptions = {}): string {
  const model = opts.layers ?? "explain";
  const names = STARTER_MODELS[model];
  if (!names) throw new Error(`\`${model}\` isn't a starter model (${Object.keys(STARTER_MODELS).join(", ")}).`);
  const eol = /\r\n/.test(src) ? "\r\n" : "\n";
  let out = src.replace(/\r\n?/g, "\n");

  // Front matter: add it, or add what it's missing.
  const want = ["dimensional: 0.5", `layers: ${model}`, ...(opts.blocks === "plain" ? ["blocks: plain"] : [])];
  const front = FRONT.exec(out);
  if (!front) out = `---\n${want.join("\n")}\n---\n\n${out.replace(/^\s+/, "")}`;
  else {
    const has = (key: string) => new RegExp(`^${key}\\s*:`, "m").test(front[0]);
    const missing = want.filter((l) => !has(l.split(":")[0]));
    if (missing.length) out = out.replace(/^---\n/, `---\n${missing.join("\n")}\n`);
  }

  // The title, then the legend under it: read from the tree, so a `# ` line in a code sample isn't taken for either.
  let tree = buildTree(out);
  let lines = out.split("\n");
  if (!tree.title) {
    const at = (tree.front?.length ?? 0) + lines.slice(tree.front?.length ?? 0).findIndex((l) => H1_TAG.test(l));
    const h1 = at >= (tree.front?.length ?? 0) ? H1_TAG.exec(lines[at]) : null;
    const title = h1 ? h1[1].replace(/<[^>]+>/g, "").trim() : "";
    if (h1 && title) lines[at] = `# ${title}`;
    else lines.splice(tree.front?.length ?? 0, 0, "", `# ${opts.title ?? "Untitled"}`);
    out = lines.join("\n");
    tree = buildTree(out);
    lines = out.split("\n");
  }
  if (tree.title && !(tree.legend && levelsFromLegend(tree.legend.text))) {
    lines.splice(tree.title.line, 0, "", `Guide · Layers: ${names.map((n) => n.toLowerCase()).join(" · ")}`);
    out = lines.join("\n");
  }
  return eol === "\n" ? out : out.replace(/\n/g, eol);
}

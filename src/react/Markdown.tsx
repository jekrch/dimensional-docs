import { createContext, useContext, useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import type { KeyboardEvent, ReactNode } from "react";
import { deferredTerms, joinPath, type Collection } from "../collection";
import { parsedDocRecords } from "../core/search";
import { exportMarkdown } from "../exportMarkdown";
import { mapInlines } from "../tools/fill";
import {
  blockWords,
  innerBlocks,
  inlineText,
  sectionLevel,
  type AlertKind,
  type Block,
  type CodeLine,
  type DocSection,
  type Inline,
  type ParsedDoc,
} from "../model";
import { DocContext, useDoc, useDocState, type TermDef } from "./context";
import { Page, type DimDocProps, type SourceGroupDef } from "./DimDoc";
import { Figure, Wide } from "./Figure";
import { ALERT_ICONS, Check, Copy as CopyIcon } from "./icons";
import { Layer, Section } from "./Section";
import { Cite } from "./Cite";
import { Term } from "./Term";

/**
 * A code block. While its lines run past its width it scrolls sideways, and
 * takes focus then, so the keyboard can scroll it too; one that fits stays
 * out of the tab order.
 */
function CodeBlock({ lang, code, title, marked, children }: { lang: string; code: string; title?: string; marked?: boolean; children: ReactNode }) {
  const ref = useRef<HTMLPreElement>(null);
  const [scrolls, setScrolls] = useState(false);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const read = () => setScrolls(el.scrollWidth > el.clientWidth + 1);
    read();
    if (typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(read);
    ro.observe(el);
    return () => ro.disconnect();
  }, [code]);
  return (
    <div className={`dd-code${title ? " is-titled" : ""}`}>
      {title && <div className="dd-code-title">{title}</div>}
      <pre ref={ref} className={`dd-codeblock${marked ? " has-marks" : ""}`} data-lang={lang || undefined} tabIndex={scrolls ? 0 : undefined}>
        <code>{children}</code>
      </pre>
      <CopyButton text={code} target={ref} />
    </div>
  );
}

/**
 * Copies a code block's text. Where the clipboard is refused (an insecure
 * page, a sandbox), it selects the code instead, so a keystroke copies it.
 */
function CopyButton({ text, target }: { text: string; target: React.RefObject<HTMLElement | null> }) {
  const [said, say] = useState<"" | "Copied" | "Selected">("");
  useEffect(() => {
    if (!said) return;
    const t = window.setTimeout(() => say(""), 1600);
    return () => window.clearTimeout(t);
  }, [said]);
  const select = () => {
    const el = target.current;
    const sel = typeof window !== "undefined" ? window.getSelection() : null;
    if (!el || !sel) return;
    const range = document.createRange();
    range.selectNodeContents(el);
    sel.removeAllRanges();
    sel.addRange(range);
    say("Selected");
  };
  return (
    <button
      type="button"
      className="dd-code-copy"
      data-said={said || undefined}
      aria-label={said ? `${said}` : "Copy code"}
      title="Copy code"
      onClick={() => {
        if (navigator.clipboard?.writeText) navigator.clipboard.writeText(text).then(() => say("Copied"), select);
        else select();
      }}
    >
      {said ? <Check size={13} /> : <CopyIcon size={13} />}
      <span aria-live="polite">{said}</span>
    </button>
  );
}

/** TeX, typeset: at build time (`html`), by the host's `math`, or shown as written. */
function MathView({ v, html, display }: { v: string; html?: string; display: boolean }) {
  const { math } = useContext(MarkdownContext);
  let out = html;
  if (out === undefined && math) {
    try {
      out = math(v, display);
    } catch {
      out = undefined;
    }
  }
  const Tag = display ? "div" : "span";
  if (out !== undefined) return <Tag className={display ? "dd-math-block" : "dd-math"} dangerouslySetInnerHTML={{ __html: out }} />;
  return display ? (
    <pre className="dd-math-block is-source" title="TeX">
      <code>{v}</code>
    </pre>
  ) : (
    <code className="dd-mono dd-math is-source" title="TeX">
      {v}
    </code>
  );
}

/** What `mermaid`'s loader gives: the library, or a module whose default export it is. */
export interface MermaidLike {
  initialize(config: Record<string, unknown>): void;
  render(id: string, text: string): Promise<{ svg: string }>;
}

let mermaidCount = 0;

/**
 * A Mermaid diagram: the source as code until the host's `mermaid` loader
 * has the library, then the drawing, in the theme's colours and fonts and
 * redrawn when the theme changes. Without a loader it stays code.
 */
function MermaidView({ code, title }: { code: string; title?: string }) {
  const { mermaid } = useContext(MarkdownContext);
  const exporting = !!useContext(DocContext)?.exporting;
  const box = useRef<HTMLDivElement>(null);
  const [svg, setSvg] = useState<string | null>(null);
  const [theme, setTheme] = useState(0);
  // Redraw when the document's theme or colour mode changes.
  useEffect(() => {
    const root = box.current?.closest(".dd-root");
    if (!root || typeof MutationObserver === "undefined") return;
    const mo = new MutationObserver(() => setTheme((n) => n + 1));
    mo.observe(root, { attributes: true, attributeFilter: ["data-dd-theme", "style", "class"] });
    return () => mo.disconnect();
  }, []);
  useEffect(() => {
    if (!mermaid || exporting) return;
    let live = true;
    mermaid()
      .then(async (m) => {
        const lib = "default" in m && m.default ? m.default : (m as MermaidLike);
        const el = box.current;
        if (!el || !live) return;
        const css = getComputedStyle(el);
        const v = (name: string) => css.getPropertyValue(name).trim();
        lib.initialize({
          startOnLoad: false,
          securityLevel: "strict",
          theme: "base",
          fontFamily: v("--dd-font-body"),
          themeVariables: {
            fontFamily: v("--dd-font-body"),
            fontSize: "13px",
            background: v("--dd-bg"),
            primaryColor: v("--dd-surface"),
            primaryBorderColor: v("--dd-accent"),
            primaryTextColor: v("--dd-ink"),
            secondaryColor: v("--dd-code-bg"),
            tertiaryColor: v("--dd-bg"),
            lineColor: v("--dd-ink-muted"),
            textColor: v("--dd-ink"),
            noteBkgColor: v("--dd-surface"),
            noteTextColor: v("--dd-ink"),
            noteBorderColor: v("--dd-border"),
          },
        });
        const { svg } = await lib.render(`dd-mermaid-${++mermaidCount}`, code);
        if (live) setSvg(svg);
      })
      .catch((e) => {
        console.error("A Mermaid diagram couldn't be drawn; showing its source.", e);
        if (live) setSvg(null);
      });
    return () => {
      live = false;
    };
  }, [mermaid, exporting, code, theme]);
  return (
    <div ref={box} className="dd-mermaid">
      {svg ? (
        <div className="dd-mermaid-svg" role="img" aria-label={title ?? "Diagram"} dangerouslySetInnerHTML={{ __html: svg }} />
      ) : (
        <CodeBlock lang="mermaid" code={code} title={title}>
          <CodeLines lines={code.split("\n").map((l) => [l])} />
        </CodeBlock>
      )}
    </div>
  );
}

const ALERT_LABELS: Record<AlertKind, string> = { note: "Note", tip: "Tip", important: "Important", warning: "Warning", caution: "Caution" };

/** A GitHub alert: its kind named over it, in its colour. */
function Alert({ kind, items }: { kind: AlertKind; items: Block[] }) {
  const Glyph = ALERT_ICONS[kind];
  return (
    <div className="dd-alert" data-kind={kind} role="note" aria-label={ALERT_LABELS[kind]}>
      <p className="dd-alert-title">
        <Glyph size={15} className="dd-alert-icon" />
        {ALERT_LABELS[kind]}
      </p>
      <Blocks blocks={items} />
    </div>
  );
}

/** Where a link in the prose goes: a page and section in this document, an address, or nowhere. */
export type LinkTarget = { page: string; step?: string | null } | { href: string } | null;

export interface MarkdownOptions {
  /** Turns an image's `src`, as written in the file, into an address the page can load. */
  resolveUrl?: (src: string) => string;
  /**
   * Where a link goes. By default: `#id` stays on the page, an http(s),
   * `mailto:` or `tel:` address opens as itself, and anything else (a path
   * in a repository, another scheme) is shown as text. Whatever this
   * returns, a `javascript:`, `vbscript:`, `data:` or `file:` address never
   * becomes a link.
   */
  resolveLink?: (href: string) => LinkTarget;
  /**
   * Typesets TeX that wasn't typeset at build time, as HTML: KaTeX's
   * `renderToString`, say, with its stylesheet loaded by the host. Without
   * it, such maths shows as written. The Vite plugin and `dmdoc html`
   * typeset at build time when KaTeX is installed, which needs none of this.
   */
  math?: (tex: string, display: boolean) => string;
  /**
   * Loads Mermaid for ```` ```mermaid ```` blocks, when the first one shows:
   * `() => import("mermaid")`. Without it, they show as code.
   */
  mermaid?: () => Promise<MermaidLike | { default: MermaidLike }>;
}

const MarkdownContext = createContext<MarkdownOptions>({});

/** Schemes a document's own links may open: the rest (`javascript:`, `data:`, `file:`…) show as text. */
const SAFE_SCHEME = /^(https?|mailto|tel):/i;
/** Schemes no link opens, even one a host's `resolveLink` returns. */
const UNSAFE_SCHEME = /^\s*(javascript|vbscript|data|file):/i;

function defaultLink(href: string): LinkTarget {
  if (SAFE_SCHEME.test(href.trim())) return { href: href.trim() };
  return null;
}

function ResolvedLink({ href, children }: { href: string; children: ReactNode }) {
  const opts = useContext(MarkdownContext);
  const { page, goTo } = useDoc();
  const target = href.startsWith("#") ? { page, step: href.slice(1) } : (opts.resolveLink ?? defaultLink)(href);
  if (!target || ("href" in target && UNSAFE_SCHEME.test(target.href.replace(/[\u0000-\u001f]/g, "")))) {
    return (
      <span className="dd-path" title={href}>
        {children}
      </span>
    );
  }
  if ("href" in target) {
    return (
      <a href={target.href} className="dd-link" target="_blank" rel="noopener noreferrer">
        {children}
      </a>
    );
  }
  return (
    <a
      // Where it goes, for a saved copy of the page to point it there.
      data-x-page={target.page}
      data-x-step={target.step ?? undefined}
      href={href}
      className="dd-link"
      onClick={(e) => {
        e.preventDefault();
        goTo(target.page, target.step ?? null);
      }}
    >
      {children}
    </a>
  );
}

function Img({ src, alt, width }: { src: string; alt: string; width?: string }) {
  const { resolveUrl } = useContext(MarkdownContext);
  const w = width ? (/^\d+$/.test(width) ? `${width}px` : width) : undefined;
  return (
    <img
      className="dd-img"
      src={resolveUrl ? resolveUrl(src) : src}
      alt={alt}
      loading="lazy"
      decoding="async"
      style={w ? { width: w } : undefined}
    />
  );
}

export function Inlines({ c }: { c: Inline[] }) {
  return (
    <>
      {c.map((n, i) => {
        switch (n.t) {
          case "text":
            return n.v;
          case "em":
            return (
              <em key={i}>
                <Inlines c={n.c} />
              </em>
            );
          case "strong":
            return (
              <strong key={i}>
                <Inlines c={n.c} />
              </strong>
            );
          case "code":
            return (
              <code key={i} className="dd-mono">
                {n.v}
              </code>
            );
          case "link":
            return (
              <ResolvedLink key={i} href={n.href}>
                <Inlines c={n.c} />
              </ResolvedLink>
            );
          case "img":
            return <Img key={i} src={n.src} alt={n.alt} width={n.width} />;
          case "term":
            return (
              <Term key={i} id={n.id} first={n.first}>
                {n.c.length ? <Inlines c={n.c} /> : undefined}
              </Term>
            );
          case "cite":
            return <Cite key={i} id={n.key} locator={n.locator} />;
          case "sup":
            return (
              <sup key={i}>
                <Inlines c={n.c} />
              </sup>
            );
          case "sub":
            return (
              <sub key={i}>
                <Inlines c={n.c} />
              </sub>
            );
          case "math":
            return <MathView key={i} v={n.v} html={n.html} display={false} />;
          case "br":
            return <br key={i} />;
        }
      })}
    </>
  );
}

const TAB_NAMES: Record<string, string> = {
  ts: "TypeScript",
  typescript: "TypeScript",
  tsx: "TypeScript",
  js: "JavaScript",
  javascript: "JavaScript",
  py: "Python",
  python: "Python",
  rb: "Ruby",
  rs: "Rust",
  kt: "Kotlin",
  cs: "C#",
  csharp: "C#",
  cpp: "C++",
  sh: "Shell",
  bash: "Shell",
  sql: "SQL",
  php: "PHP",
};

/** A tab's name for a code block's language: `ts` is TypeScript, `go` is Go. */
export function tabName(lang: string): string {
  const l = lang.toLowerCase();
  return TAB_NAMES[l] ?? l.charAt(0).toUpperCase() + l.slice(1);
}

/** The element that scrolls `el`'s page, so a switch can hold `el` still while groups above it change height. */
function scrollerOf(el: HTMLElement): HTMLElement {
  for (let p = el.parentElement; p; p = p.parentElement) {
    if (/auto|scroll/.test(getComputedStyle(p).overflowY) && p.scrollHeight > p.clientHeight) return p;
  }
  return (document.scrollingElement as HTMLElement) ?? document.documentElement;
}

/**
 * The same code in several languages, one tab each (`dd:tabs`). The chosen
 * language is shared by every group on the page, so picking Go once shows
 * Go everywhere it's offered; a group without it keeps its first. Saved as
 * a web page, every language shows, one after another.
 */
function CodeTabs({ items }: { items: Block[] }) {
  const [chosen, choose] = useDocState<string>("dd.tabs", "");
  const id = useId();
  const list = useRef<HTMLDivElement>(null);
  const hold = useRef<number | null>(null);
  const exporting = !!useContext(DocContext)?.exporting;
  const code = items.filter((b): b is Extract<Block, { t: "code" }> => b.t === "code" && !!b.lang);
  const langs = code.map((c) => c.lang.toLowerCase());
  const at = Math.max(0, langs.indexOf(chosen));
  // Groups above this one may have changed height; keep this one where the reader saw it.
  useLayoutEffect(() => {
    const el = list.current;
    if (hold.current === null || !el) return;
    const moved = el.getBoundingClientRect().top - hold.current;
    hold.current = null;
    if (Math.abs(moved) > 1) scrollerOf(el).scrollTop += moved;
  }, [chosen]);
  if (code.length < 2 || code.length !== items.length) return <Blocks blocks={items} />;
  if (exporting)
    return (
      <div className="dd-tabs">
        {code.map((c, i) => (
          <div key={i}>
            <p className="dd-tabs-name">{tabName(c.lang)}</p>
            <BlockView b={c} />
          </div>
        ))}
      </div>
    );

  const pick = (i: number) => {
    hold.current = list.current?.getBoundingClientRect().top ?? null;
    choose(langs[i]);
  };
  const onKey = (e: KeyboardEvent) => {
    const n = code.length;
    const next = { ArrowRight: at + 1, ArrowLeft: at - 1 + n, Home: 0, End: n - 1 }[e.key];
    if (next === undefined) return;
    e.preventDefault();
    pick(next % n);
    list.current?.querySelectorAll<HTMLElement>("[role=tab]")[next % n]?.focus();
  };
  return (
    <div className="dd-tabs">
      <div ref={list} className="dd-tabs-list" role="tablist" aria-label="Language" onKeyDown={onKey}>
        {code.map((c, i) => (
          <button
            key={i}
            type="button"
            role="tab"
            id={`${id}t${i}`}
            aria-selected={i === at}
            aria-controls={`${id}p`}
            tabIndex={i === at ? 0 : -1}
            onClick={() => pick(i)}
          >
            {tabName(c.lang)}
          </button>
        ))}
      </div>
      <div role="tabpanel" id={`${id}p`} aria-labelledby={`${id}t${at}`}>
        <BlockView b={code[at]} />
      </div>
    </div>
  );
}

export function Blocks({ blocks }: { blocks: Block[] }) {
  return (
    <>
      {blocks.map((b, i) => (
        <BlockView key={i} b={b} />
      ))}
    </>
  );
}

/**
 * A code block's lines, each in a span carrying its indent (`--i`, in
 * characters), so a pane that wraps long lines can hang the rest of a line
 * under its own start. The newline rides at the end of each line but the
 * last, so the block's text is the source's, character for character.
 */
function CodeLines({ lines, hl, diff }: { lines: CodeLine[]; hl?: number[]; diff?: boolean }) {
  const lit = hl?.length ? new Set(hl) : null;
  return (
    <>
      {lines.map((line, i) => {
        const text = line.map((tok) => (typeof tok === "string" ? tok : tok[0])).join("");
        const indent = text.length - text.trimStart().length;
        // A diff's added and removed lines, and lines named in the fence's braces.
        const mark = diff && /^\+(?!\+\+ )/.test(text) ? " is-add" : diff && /^-(?!-- )/.test(text) ? " is-del" : "";
        return (
          <span
            key={i}
            className={`dd-code-line${lit?.has(i + 1) ? " is-hl" : ""}${mark}`}
            style={indent ? ({ "--i": indent } as React.CSSProperties) : undefined}
          >
            {line.map((tok, j) =>
              typeof tok === "string" ? (
                tok
              ) : (
                <span key={j} className={`dd-tok-${tok[1]}`}>
                  {tok[0]}
                </span>
              ),
            )}
            {i < lines.length - 1 && "\n"}
          </span>
        );
      })}
    </>
  );
}

function BlockView({ b }: { b: Block }) {
  switch (b.t) {
    case "p":
      return (
        <p>
          <Inlines c={b.c} />
        </p>
      );
    case "h":
      return (
        <p className="dd-subhead">
          <Inlines c={b.c} />
        </p>
      );
    case "code":
      if (b.lang.toLowerCase() === "mermaid") return <MermaidView code={b.v} title={b.title} />;
      return (
        <CodeBlock lang={b.lang} code={b.v} title={b.title} marked={!!b.hl?.length || b.lang.toLowerCase() === "diff"}>
          <CodeLines lines={b.tokens ?? b.v.split("\n").map((l) => [l])} hl={b.hl} diff={b.lang.toLowerCase() === "diff"} />
        </CodeBlock>
      );
    case "math":
      return <MathView v={b.v} html={b.html} display />;
    case "alert":
      return <Alert kind={b.kind} items={b.items} />;
    case "wide":
      return (
        <Wide>
          <Blocks blocks={b.items} />
        </Wide>
      );
    case "list": {
      const items = b.items.map((it, i) => (
        <li key={i}>
          <Inlines c={it} />
        </li>
      ));
      return b.ordered ? <ol className="dd-list">{items}</ol> : <ul className="dd-list">{items}</ul>;
    }
    case "table":
      return (
        <div className="dd-table-wrap">
          <table className="dd-table">
            <thead>
              <tr>
                {b.head.map((c, i) => (
                  <th key={i} style={b.align[i] ? { textAlign: b.align[i]! } : undefined}>
                    <Inlines c={c} />
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {b.rows.map((r, j) => (
                <tr key={j}>
                  {r.map((c, i) => (
                    <td key={i} style={b.align[i] ? { textAlign: b.align[i]! } : undefined}>
                      <Inlines c={c} />
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      );
    case "hr":
      return <hr className="dd-rule" />;
    case "figure":
      return (
        <Figure id={b.id} wide={b.wide}>
          <Blocks blocks={b.fallback} />
        </Figure>
      );
    case "snippet":
      return (
        <div className="dd-snippet">
          <p className="dd-snippet-ref" title="Quoted from the codebase as of the last refresh">
            {b.ref}
          </p>
          <Blocks blocks={b.fallback} />
        </div>
      );
    case "tabs":
      return <CodeTabs items={b.items} />;
    case "data":
      return (
        <p className="dd-data" title={b.ref}>
          Numbers as of {b.asOf ?? "the last refresh"}, from <code className="dd-mono">{b.ref.split("#")[0].split("/").pop()}</code>
        </p>
      );
  }
}

/** A section's blocks at one layer: the layer, then the section-level figures when that isn't the first. */
function layerBlocks(s: DocSection, depth: number): Block[] {
  if (depth === 0) return s.layers[0];
  return [...s.layers[depth], ...s.layers[0].filter(sectionLevel)];
}

function sectionWords(s: DocSection): number[] {
  return s.layers.map((_, d) => Math.round(blockWords(layerBlocks(s, d))));
}

function facetTitle(blocks: Block[], name: string): string {
  const snip = blocks.find((b) => b.t === "snippet");
  if (snip && snip.t === "snippet") {
    const [file, symbol] = snip.ref.split("#");
    return symbol ?? file.split("/").pop() ?? name;
  }
  return name[0].toUpperCase() + name.slice(1);
}

export function MarkdownSection({ s }: { s: DocSection }) {
  const facets = s.facets.map((f) => ({ name: f.name, title: facetTitle(f.blocks, f.name), body: <Blocks blocks={f.blocks} /> }));
  return (
    <Section id={s.id} title={s.heading} facets={facets} words={sectionWords(s)}>
      {s.layers.map((_, d) => (
        <Layer key={d}>
          <Blocks blocks={layerBlocks(s, d)} />
        </Layer>
      ))}
    </Section>
  );
}

export interface MarkdownPageOptions extends MarkdownOptions {
  id: string;
  /** The rail's label; the title by default. */
  label?: string;
  /** Pages this one assumes, by id: linked under its title. */
  buildsOn?: string[];
  /** Counted in the masthead's run of pips; default true. */
  inSequence?: boolean;
  /** A heading in the rail over this page and its neighbours that share it, or a path of them, outermost first. */
  group?: string | string[];
  /**
   * Terms another page introduces: left out of this page's own, so its uses
   * point back there instead of defining them again.
   */
  introducedElsewhere?: ReadonlySet<string>;
  /** Where to edit this page's source: "Edit this page" at its end. */
  editUrl?: string;
}

/**
 * A parsed dimensional document as a `Page` of a `DimDoc`. Call it as a
 * function, not a component, so the page is a direct child of `DimDoc`:
 *
 * ```tsx
 * <DimDoc …>{markdownPage(parseDimensional(src), { id: "phash" })}</DimDoc>
 * ```
 *
 * The title line's legend (without its layer list) becomes the eyebrow. An
 * intro with one layer becomes the lede; one with more becomes an untitled
 * first section with its own switch.
 */
export function markdownPage(doc: ParsedDoc, opts: MarkdownPageOptions) {
  const { id, label, buildsOn, inSequence, group, introducedElsewhere, editUrl, ...md } = opts;
  const titles = new Map([doc.intro, ...doc.sections].flatMap((s) => (s ? [[s.id, s.heading]] : [])));
  const terms: Record<string, TermDef> = {};
  for (const [tid, body] of Object.entries(doc.terms)) {
    if (introducedElsewhere?.has(tid)) continue;
    const home = doc.termHome[tid];
    terms[tid] = {
      label: doc.termLabel[tid] ?? tid,
      body: <Inlines c={body} />,
      text: inlineText(body),
      page: id,
      section: home ?? doc.sections[0]?.id ?? "",
      sectionTitle: home ? titles.get(home) || undefined : undefined,
      pageLabel: label ?? (doc.title || undefined),
    };
  }
  // Sources are numbered only on a page that cites them.
  const cites = citesAnything(doc);
  const sources: SourceGroupDef[] = doc.sources.map((g) => ({
    id: g.id,
    title: g.title,
    items: g.items.map((it, i) => (
      <p key={i} className="dd-source">
        <Inlines c={it} />
      </p>
    )),
    ...(cites ? { keys: g.keys } : {}),
  }));
  const eyebrow = doc.legend?.replace(/\s*·?\s*(?:Layers|Levels):.*$/i, "").trim() || undefined;
  const introLede = doc.intro && doc.intro.layers.length === 1;
  return (
    <Page
      key={id}
      id={id}
      title={doc.title}
      label={label}
      buildsOn={buildsOn?.length ? buildsOn : undefined}
      editUrl={editUrl}
      updated={doc.updated ?? (typeof doc.meta.updated === "string" ? doc.meta.updated : undefined)}
      inSequence={inSequence}
      group={group}
      eyebrow={eyebrow}
      levels={doc.levels}
      terms={terms}
      sources={sources}
      search={() => parsedDocRecords(doc, id)}
      markdown={({ depth, href }) =>
        exportMarkdown(doc, {
          depth,
          link: (h) => {
            const target = h.startsWith("#") ? { page: id, step: h.slice(1) } : (md.resolveLink ?? defaultLink)(h);
            return !target ? null : "href" in target ? target.href : href(target.page, target.step);
          },
          image: (src) => absolute(md.resolveUrl ? md.resolveUrl(src) : src),
        })
      }
      standalone={(href) =>
        // The document as a saved page reads it: a link into this page is
        // `#step`, one to another page its address on the live site, one
        // that goes nowhere stays as written (its words), and an image is a
        // full address the export can fetch.
        mapInlines(doc, (n) => {
          if (n.t === "img") return { ...n, src: absolute(md.resolveUrl ? md.resolveUrl(n.src) : n.src) };
          if (n.t !== "link" || n.href.startsWith("#")) return n;
          const target = (md.resolveLink ?? defaultLink)(n.href);
          if (!target) return n;
          return { ...n, href: "href" in target ? target.href : target.page === id ? `#${target.step ?? ""}` : href(target.page, target.step) };
        })
      }
      gist={
        introLede ? (
          <MarkdownContext.Provider value={md}>
            <Blocks blocks={doc.intro!.layers[0]} />
          </MarkdownContext.Provider>
        ) : undefined
      }
    >
      <MarkdownContext.Provider value={md}>
        {doc.intro && !introLede && <MarkdownSection s={doc.intro} />}
        {doc.sections.map((s) => (
          <MarkdownSection key={s.id} s={s} />
        ))}
      </MarkdownContext.Provider>
    </Page>
  );
}

export interface MarkdownCollectionOptions extends MarkdownOptions {
  /**
   * Where to edit each page's source: a pattern with `{file}` for the page's
   * file as the manifest names it, or a function of the page. "Edit this
   * page" at each page's end.
   *
   * ```ts
   * editUrl: "https://github.com/you/docs/edit/main/docs/{file}"
   * ```
   */
  editUrl?: string | ((page: { id: string; file: string }) => string | undefined);
}

/**
 * A collection as `DimDoc`'s props: its title, levels and glossary, and a
 * page for each document, in order, with its "builds on" links.
 *
 * ```tsx
 * import docs from "./docs/collection.json?dimensional";
 * <DimDoc {...markdownCollection(docs)} route={hashRoute()} allLayers />
 * ```
 *
 * A link from one document to another by file (`example.md#step`) goes to
 * that page and section; `resolveLink` decides the rest. A term defined
 * word for word the same on two pages is introduced once, on the first,
 * and the glossary lists it once.
 */
export function markdownCollection(
  collection: Collection,
  opts: MarkdownCollectionOptions = {},
): Pick<DimDocProps, "title" | "subtitle" | "levels" | "glossary" | "children"> {
  const deferred = deferredTerms(collection.pages);
  const children = collection.pages.map((p) => {
    const resolveLink = (href: string): LinkTarget => {
      if (!/^[a-z][a-z0-9+.-]*:/i.test(href) && !href.startsWith("/")) {
        const [path, step] = href.split("#");
        const target = joinPath(dirOf(p.file), path);
        const page = collection.pages.find((o) => joinPath("", o.file) === target);
        if (page) return { page: page.id, step: step || null };
      }
      return (opts.resolveLink ?? defaultLink)(href);
    };
    const { editUrl, ...md } = opts;
    return markdownPage(p.doc, {
      ...md,
      editUrl: typeof editUrl === "function" ? editUrl({ id: p.id, file: p.file }) : editUrl?.replace("{file}", p.file.split("/").map(encodeURIComponent).join("/")),
      id: p.id,
      label: p.label,
      buildsOn: p.buildsOn,
      inSequence: p.inSequence,
      group: p.group,
      introducedElsewhere: deferred.get(p.id),
      resolveLink,
    });
  });
  return {
    title: collection.title,
    subtitle: collection.subtitle,
    levels: collection.levels,
    glossary: collection.glossary,
    children,
  };
}

/** An address made whole against the page's, so it works from a saved file. */
function absolute(url: string): string {
  if (typeof document === "undefined") return url;
  try {
    return new URL(url, document.baseURI).href;
  } catch {
    return url;
  }
}

function dirOf(file: string): string {
  const i = file.lastIndexOf("/");
  return i < 0 ? "" : file.slice(0, i);
}


function citesAnything(doc: ParsedDoc): boolean {
  const has = (c: Inline[]): boolean => c.some((n) => n.t === "cite" || ("c" in n && has(n.c)));
  const inBlocks = (blocks: Block[]): boolean =>
    blocks.some((b) =>
      b.t === "p" || b.t === "h"
        ? has(b.c)
        : b.t === "list"
          ? b.items.some(has)
          : b.t === "table"
            ? [b.head, ...b.rows].some((r) => r.some(has))
            : innerBlocks(b)
              ? inBlocks(innerBlocks(b)!)
              : false,
    );
  const sections = [doc.intro, ...doc.sections].filter((s): s is DocSection => !!s);
  return sections.some((s) => [...s.layers, ...s.facets.map((f) => f.blocks)].some(inBlocks)) || Object.values(doc.terms).some(has);
}

/** The plain text of a parsed document's first layer, for search or a model's context. */
export function shortVersion(doc: ParsedDoc): string {
  const para = (blocks: Block[]) =>
    blocks.flatMap((b) => (b.t === "p" ? [inlineText(b.c)] : b.t === "list" ? b.items.map((i) => `- ${inlineText(i)}`) : []));
  const out = [`# ${doc.title}`, ...para(doc.intro?.layers[0] ?? [])];
  for (const s of doc.sections) out.push(`## ${s.heading}`, ...para(s.layers[0]));
  return out.join("\n\n");
}

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { isTopOverlay } from "../core/overlayStack";
import { useOverlay } from "./hooks";
import { ChevronDown, Download, Eye, Globe, Layers, MarkdownMark } from "./icons";

export interface ExportMenuProps {
  /** The page's layer names. */
  levels: string[];
  /** The page switch's pressed level, or -1 when sections are mixed. */
  pressed: number;
  /** The page as Markdown: every layer, or as the reader has it now. Without it, no Markdown. */
  markdown?: (depth: "all" | "shown") => string;
  /** Saves the page as a web page. Without it, no web page. */
  html?: () => void;
  /** The file's name, without its extension. */
  file: string;
}

interface Item {
  name: string;
  meta: string;
  icon: (p: { size?: number; className?: string }) => React.JSX.Element;
  /** The heading it sits under in the menu, when there is more than one kind of file. */
  group?: string;
  run: () => void;
}

/**
 * The page header's export: a quiet control in the meta line that saves the
 * page as a web page (every layer, still switchable, with its figures) or
 * as Markdown (as shown, or every layer). With one choice it saves straight
 * away; with more it opens a small menu.
 */
export function ExportMenu({ levels, pressed, markdown, html, file }: ExportMenuProps) {
  const [open, setOpen] = useState(false);
  const wrap = useRef<HTMLSpanElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const overlay = useOverlay(open, "export");
  const layered = levels.length > 1;

  const saveMd = (depth: "all" | "shown") => {
    const name =
      depth === "all" || !layered ? file : pressed >= 0 ? `${file}.${slugOf(levels[pressed])}` : `${file}.as-shown`;
    saveFile(`${name}.md`, markdown!(depth), "text/markdown");
  };
  const items: Item[] = [];
  if (html)
    items.push({
      name: "Web page",
      meta: layered ? "Every layer, switchable, with its figures" : "With its figures, as one file",
      icon: Globe,
      run: html,
    });
  const group = html ? "Markdown" : undefined;
  if (markdown && layered) {
    items.push(
      {
        name: "As shown",
        meta: pressed >= 0 ? `Every section at ${levels[pressed]}` : "Each section at the layer it's open to",
        icon: Eye,
        group,
        run: () => saveMd("shown"),
      },
      { name: "Every layer", meta: levels.join(" · "), icon: Layers, group, run: () => saveMd("all") },
    );
  } else if (markdown) items.push({ name: "Markdown", meta: "The page as a .md file", icon: MarkdownMark, run: () => saveMd("all") });
  const menu = items.length > 1;
  const label = html && markdown ? "Save" : html ? "Web page" : "Markdown";

  // Kept inside the window: a trigger near the right edge (a phone's meta
  // line) would otherwise send the menu off it.
  useLayoutEffect(() => {
    const pop = wrap.current?.querySelector<HTMLElement>(".dd-export-pop");
    if (!open || !pop) return;
    pop.style.removeProperty("--dd-export-shift");
    const r = pop.getBoundingClientRect();
    const over = r.right - (document.documentElement.clientWidth - 12);
    const shift = over > 0 ? -Math.min(over, r.left - 12) : 0;
    if (shift) pop.style.setProperty("--dd-export-shift", `${shift}px`);
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const items = () => [...(wrap.current?.querySelectorAll<HTMLButtonElement>(".dd-export-item") ?? [])];
    items()[0]?.focus({ preventScroll: true });
    const onDown = (e: PointerEvent) => {
      if (!wrap.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (!isTopOverlay(overlay)) return;
      if (e.key === "Escape") {
        e.preventDefault();
        setOpen(false);
        trigger.current?.focus({ preventScroll: true });
      } else if (e.key === "ArrowDown" || e.key === "ArrowUp") {
        e.preventDefault();
        const list = items();
        const i = list.indexOf(document.activeElement as HTMLButtonElement);
        list[(i + (e.key === "ArrowDown" ? 1 : list.length - 1)) % list.length]?.focus({ preventScroll: true });
      } else if (e.key === "Tab") {
        setOpen(false);
      }
    };
    document.addEventListener("pointerdown", onDown, true);
    window.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onDown, true);
      window.removeEventListener("keydown", onKey);
    };
  }, [open, overlay]);

  return (
    <span ref={wrap} className="dd-export">
      <button
        ref={trigger}
        type="button"
        className="dd-export-btn"
        aria-haspopup={menu ? "menu" : undefined}
        aria-expanded={menu ? open : undefined}
        title={menu ? "Save this page" : `Save this page as ${html ? "a web page" : "a Markdown file"}`}
        onClick={() => (menu ? setOpen((o) => !o) : items[0]?.run())}
      >
        <Download size={12} className="dd-export-icon" />
        {label}
        {menu && <ChevronDown size={11} className="dd-export-caret" />}
      </button>
      {open && (
        <span className="dd-pop dd-export-pop" role="menu" aria-label="Save this page">
          {groupsOf(items).map(({ group, items }) =>
            group ? (
              <span key={group} className="dd-export-set" role="group" aria-labelledby={`dd-export-${group}`}>
                <span id={`dd-export-${group}`} className="dd-export-group">
                  {group}
                </span>
                {items.map((it) => (
                  <ExportItem key={it.name} item={it} close={() => setOpen(false)} />
                ))}
              </span>
            ) : (
              items.map((it) => <ExportItem key={it.name} item={it} close={() => setOpen(false)} />)
            ),
          )}
        </span>
      )}
    </span>
  );
}

function ExportItem({ item, close }: { item: Item; close: () => void }) {
  return (
    <button
      type="button"
      role="menuitem"
      className="dd-export-item"
      onClick={() => {
        close();
        item.run();
      }}
    >
      <span className="dd-export-glyph" aria-hidden="true">
        <item.icon size={15} />
      </span>
      <span className="dd-export-text">
        <span className="dd-export-name">{item.name}</span>
        <span className="dd-export-meta">{item.meta}</span>
      </span>
      <Download size={13} className="dd-export-go" />
    </button>
  );
}

/** Runs of items under the same heading, in order. */
function groupsOf(items: Item[]): { group?: string; items: Item[] }[] {
  const out: { group?: string; items: Item[] }[] = [];
  for (const it of items) {
    const last = out[out.length - 1];
    if (last && last.group === it.group) last.items.push(it);
    else out.push({ group: it.group, items: [it] });
  }
  return out;
}

function slugOf(s: string): string {
  return s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "") || "layer";
}

/** Hands the reader a file to save. */
export function saveFile(name: string, text: string, type: string) {
  const url = URL.createObjectURL(new Blob([text], { type: `${type};charset=utf-8` }));
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.style.display = "none";
  document.body.appendChild(a);
  a.click();
  a.remove();
  // Some browsers read the blob after the click returns.
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

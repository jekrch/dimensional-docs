import type { CSSProperties, ReactNode } from "react";
import type { ColorMode } from "../../core/theme";
import { ColorModeSwitch } from "../ColorModeSwitch";
import { ArrowLeft, Menu } from "../icons";
import { SearchButton } from "../Search";
import type { PageProps } from "./types";

/**
 * The bar over the document, in page and overlay mode. Wide: the way back,
 * the document's name, search, the colour switch and the run of pips. On a
 * phone: the page's name, a section counter that opens the contents, and
 * icons for the rest. The colour switch goes in the contents sheet there
 * (`colorModeInContents`), to keep the bar short.
 */
export function Masthead(p: {
  desktop: boolean;
  style?: CSSProperties;
  backButton?: { label: string; onClick: () => void };
  title: string;
  subtitle?: string;
  pages: PageProps[];
  page: PageProps;
  pageId: string;
  hrefFor: (page: string) => string;
  goTo: (page: string) => void;
  searchOn: boolean;
  openSearch: () => void;
  colorModeSwitch: boolean;
  /** On a phone, the colour switch is in the contents sheet, not the bar. */
  colorModeInContents: boolean;
  colorMode: ColorMode;
  prefersDark: boolean;
  changeColorMode: (next: ColorMode, origin: HTMLElement) => void;
  sequence: PageProps[];
  seqIndex: number;
  sectionCount: number;
  stepIndex: number;
  sectionNoun?: string;
  openContents: () => void;
  progress: ReactNode;
  /** The host's `slots.masthead`, on wide screens. */
  slot?: ReactNode;
}) {
  const { desktop, style, title, subtitle, sectionNoun, openContents, backButton, pages, page, pageId, hrefFor, goTo, searchOn, openSearch, colorModeSwitch, colorModeInContents, colorMode, prefersDark, changeColorMode, sequence, seqIndex, sectionCount, stepIndex, progress, slot } = p;
  return desktop ? (
  <header className="dd-masthead" style={style}>
    {backButton && (
      <button type="button" className="dd-back" onClick={backButton.onClick}>
        <ArrowLeft size={14} />
        <span>{backButton.label}</span>
      </button>
    )}
    <p className="dd-crumb">
      <a
        href={hrefFor(pages[0]?.id ?? "")}
        className="dd-crumb-home"
        onClick={(e) => {
          e.preventDefault();
          goTo(pages[0]?.id ?? "");
        }}
      >
        {title}
      </a>
      {subtitle && (
        <>
          <span aria-hidden="true"> / </span>
          <span>{subtitle}</span>
        </>
      )}
    </p>
    {searchOn && <SearchButton onClick={openSearch} />}
    {colorModeSwitch && <ColorModeSwitch dark={colorMode === "auto" ? prefersDark : colorMode === "dark"} onChange={changeColorMode} />}
    {slot}
    {sequence.length > 1 && seqIndex >= 0 && (
      <p className="dd-pips" aria-label={`${seqIndex + 1} of ${sequence.length}`}>
        {sequence.map((p, i) => (
          <span key={p.id} className={`dd-pip${i <= seqIndex ? " is-on" : ""}`} />
        ))}
        <span className="dd-pip-count">
          {seqIndex + 1}/{sequence.length}
        </span>
      </p>
    )}
    {progress}
  </header>
  ) : (
  <header className="dd-masthead is-phone" style={style}>
    {backButton && (
      <button type="button" className="dd-icon-btn" onClick={backButton.onClick} aria-label={backButton.label}>
        <ArrowLeft size={18} />
      </button>
    )}
    <p className="dd-phone-title" key={pageId}>
      {page.label ?? page.title}
    </p>
    {sectionCount > 0 && (
      <button
        type="button"
        className="dd-counter"
        onClick={openContents}
        // The name starts from what it shows, so a voice command can say it.
        aria-label={`${sectionNoun ?? "Section"} ${stepIndex}/${sectionCount}. Contents`}
      >
        {stepIndex}/{sectionCount}
      </button>
    )}
    {searchOn && <SearchButton compact onClick={openSearch} />}
    {colorModeSwitch && !colorModeInContents && (
      <ColorModeSwitch dark={colorMode === "auto" ? prefersDark : colorMode === "dark"} onChange={changeColorMode} size={18} />
    )}
    <button type="button" className="dd-icon-btn" onClick={openContents} aria-label="Contents">
      <Menu size={18} />
    </button>
    {progress}
  </header>
  );
}

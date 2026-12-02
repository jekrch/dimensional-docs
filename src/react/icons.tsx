/**
 * The few icons the shell uses, inline so the framework carries no icon
 * library. Stroked at 1.5 on a 24 grid, sized by `size`.
 */
type IconProps = { size?: number; className?: string };

function Icon({ size = 16, className, d }: IconProps & { d: string }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.5}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
    >
      <path d={d} />
    </svg>
  );
}

export const ArrowLeft = (p: IconProps) => <Icon {...p} d="M19 12H5M12 19l-7-7 7-7" />;
export const ArrowRight = (p: IconProps) => <Icon {...p} d="M5 12h14M12 5l7 7-7 7" />;
export const Menu = (p: IconProps) => <Icon {...p} d="M4 6h16M4 12h16M4 18h16" />;
export const Close = (p: IconProps) => <Icon {...p} d="M18 6 6 18M6 6l12 12" />;
export const Check = (p: IconProps) => <Icon {...p} d="M20 6 9 17l-5-5" />;
export const ChevronDown = (p: IconProps) => <Icon {...p} d="m6 9 6 6 6-6" />;
export const ChevronUp = (p: IconProps) => <Icon {...p} d="m18 15-6-6-6 6" />;
export const Expand = (p: IconProps) => <Icon {...p} d="M15 3h6v6M9 21H3v-6M21 3l-7 7M3 21l7-7" />;
export const Collapse = (p: IconProps) => <Icon {...p} d="M4 14h6v6M20 10h-6V4M14 10l7-7M3 21l7-7" />;
export const Search = (p: IconProps) => <Icon {...p} d="M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14zM20 20l-4-4" />;
export const Download = (p: IconProps) => <Icon {...p} d="M12 4v11M7 10l5 5 5-5M5 20h14" />;
export const Globe = (p: IconProps) => (
  <Icon {...p} d="M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM3.5 9h17M3.5 15h17M12 3c-2.5 2.6-3.6 5.6-3.6 9s1.1 6.4 3.6 9M12 3c2.5 2.6 3.6 5.6 3.6 9s-1.1 6.4-3.6 9" />
);
/** The page as the reader has it: an eye. */
export const Eye = (p: IconProps) => <Icon {...p} d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12zM12 14.75a2.75 2.75 0 1 0 0-5.5 2.75 2.75 0 0 0 0 5.5z" />;
/** Every layer: a stack. */
export const Layers = (p: IconProps) => <Icon {...p} d="M12 3.5 2.5 8.25 12 13l9.5-4.75L12 3.5zM2.5 12.25 12 17l9.5-4.75M2.5 16.25 12 21l9.5-4.75" />;
/** A Markdown file: the mark, an M and a down arrow in a box. */
export const MarkdownMark = (p: IconProps) => <Icon {...p} d="M4.5 5.5h15a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2h-15a2 2 0 0 1-2-2v-9a2 2 0 0 1 2-2zM6.5 15V9l2.75 3.25L12 9v6M16.5 9v5.5M14.25 12.75l2.25 2.25 2.25-2.25" />;
export const CornerDownLeft = (p: IconProps) => <Icon {...p} d="M9 10l-5 5 5 5M20 4v7a4 4 0 0 1-4 4H4" />;
export const Sun = (p: IconProps) => (
  <Icon {...p} d="M12 16a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41" />
);
export const Moon = (p: IconProps) => <Icon {...p} d="M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z" />;
/** A circle half filled: light and dark, by the system. */
export const HalfCircle = ({ size = 16, className }: IconProps) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.5} className={className} aria-hidden="true">
    <circle cx="12" cy="12" r="8.25" />
    <path d="M12 3.75a8.25 8.25 0 0 1 0 16.5z" fill="currentColor" stroke="none" />
  </svg>
);
export const Copy = (p: IconProps) => <Icon {...p} d="M9 9h11v11H9zM5 15H4V4h11v1" />;

/** One glyph for each kind of GitHub alert, after GitHub's own. */
export const ALERT_ICONS = {
  note: (p: IconProps) => <Icon {...p} d="M12 3a9 9 0 1 0 0 18a9 9 0 1 0 0-18zM12 11v5M12 8h.01" />,
  tip: (p: IconProps) => <Icon {...p} d="M9 18h6M10 21h4M12 3a6 6 0 0 0-4 10.5c.6.6 1 1.4 1 2.5h6c0-1.1.4-1.9 1-2.5A6 6 0 0 0 12 3z" />,
  important: (p: IconProps) => <Icon {...p} d="M4 5h16v11H9l-5 4zM12 8v4M12 14h.01" />,
  warning: (p: IconProps) => <Icon {...p} d="M12 3 2 20h20zM12 10v4M12 17h.01" />,
  caution: (p: IconProps) => <Icon {...p} d="M8 3h8l5 5v8l-5 5H8l-5-5V8zM12 8v5M12 16h.01" />,
};

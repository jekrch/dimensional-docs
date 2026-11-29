import { Children, Fragment, isValidElement } from "react";
import type { ReactElement, ReactNode } from "react";
import type { PageProps } from "./types";

/** One page of a document. `DimDoc` reads its props; it renders nothing itself. */
export function Page(_: PageProps): null {
  return null;
}

export function collectPages(children: ReactNode): PageProps[] {
  const out: PageProps[] = [];
  Children.forEach(children, (c) => {
    if (!isValidElement(c)) return;
    if (c.type === Fragment) out.push(...collectPages((c as ReactElement<{ children?: ReactNode }>).props.children));
    else if (c.type === Page) out.push((c as ReactElement<PageProps>).props);
  });
  return out;
}

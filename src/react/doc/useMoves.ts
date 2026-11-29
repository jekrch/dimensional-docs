import { useCallback, useEffect, useRef, useState } from "react";
import type { Route, RouteAdapter } from "../../core/adapters";
import type { SpyState } from "../../core/scroll";

/** Going to a page or section, and copying a section's address (with a toast saying so). */
export function useMoves(opts: {
  navigate: (next: Route, how: "push" | "replace") => void;
  pageId: string;
  route: RouteAdapter;
  spy: SpyState;
}) {
  const { navigate, pageId, route, spy } = opts;
  const goTo = useCallback(
    (to: string, step?: string | null) => navigate({ page: to, step: step ?? null }, to === pageId ? "replace" : "push"),
    [navigate, pageId],
  );

  const [toast, setToast] = useState<string | null>(null);
  useEffect(() => {
    if (!toast) return;
    const t = window.setTimeout(() => setToast(null), 1600);
    return () => window.clearTimeout(t);
  }, [toast]);
  const copyLink = useCallback(
    (step: string) => {
      const href = new URL(route.href({ page: pageId, step }), location.href).toString();
      goTo(pageId, step);
      const done = () => setToast("Link copied");
      const fail = () => setToast("The address bar has the link");
      if (navigator.clipboard?.writeText) navigator.clipboard.writeText(href).then(done, fail);
      else fail();
    },
    [route, pageId, goTo],
  );

  const spyStep = useRef(spy.step);
  spyStep.current = spy.step;
  return { goTo, toast, copyLink, spyStep };
}

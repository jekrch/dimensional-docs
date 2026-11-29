import { useCallback, useEffect, useRef, useState } from "react";
import type { Route, RouteAdapter } from "../../core/adapters";

/**
 * Where the reader is, from the route adapter, and the two ways of changing
 * it: `record` writes the place without moving the reader (the address
 * following the section being read), `navigate` writes it and makes the
 * jump. `r.nonce` counts the jumps, so the same place asked for twice is
 * still two jumps.
 */
export function useDocRoute(route: RouteAdapter) {
  const [r, setR] = useState(() => ({ ...route.read(), nonce: 0 }));
  /**
   * True while this document writes the route itself, so the adapter's
   * notice of that write (adapters notify as they write) isn't taken for a
   * jump from outside. An adapter that doesn't notify its own writes leaves
   * nothing behind to swallow a later, real one.
   */
  const writing = useRef(false);
  const writeRoute = useCallback(
    (next: Route, how: "push" | "replace") => {
      writing.current = true;
      try {
        route.write(next, how);
      } finally {
        writing.current = false;
      }
    },
    [route],
  );
  useEffect(
    () =>
      route.subscribe(() => {
        if (writing.current) return;
        const next = route.read();
        setR((cur) => ({ ...next, nonce: cur.nonce + 1 }));
      }),
    [route],
  );
  /** Record the reader's place without moving them. */
  const record = useCallback(
    (next: Route) => {
      const cur = route.read();
      if (cur.page === next.page && cur.step === next.step) return;
      if (route.record) return route.record(next);
      writeRoute(next, "replace");
    },
    [route, writeRoute],
  );
  /** Go somewhere: write the route and make the jump. */
  const navigate = useCallback(
    (next: Route, how: "push" | "replace") => {
      writeRoute(next, how);
      setR((cur) => ({ ...next, nonce: cur.nonce + 1 }));
    },
    [writeRoute],
  );
  return { r, record, navigate };
}

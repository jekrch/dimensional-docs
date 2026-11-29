/**
 * `@jekrch/dimensional-docs/core`: the mechanisms under the components,
 * for hosts that build their own pieces beside a `DimDoc` (an app's own
 * overlays on the same stack, its own glides and reveals).
 *
 * Unstable: these change with the components that use them, in any 0.x
 * release, without notice in the API report. The root entry is the stable
 * surface.
 */
export { glide, glideDuration } from "./glide";
export { freezeLayers, placePopover } from "./layers";
export type { AppBehind } from "./layers";
export { MOTION, motionToken, prefersReducedMotion } from "./motion";
export { STOP_EVENTS, hasOverlays, isTopOverlay, popOverlay, pushOverlay, resetOverlays } from "./overlayStack";
export { observeReveal } from "./reveal";
export { createScrollSpy, holdPlace, offsetIn, readingProgress, scrollParent } from "./scroll";
export type { SpyState } from "./scroll";

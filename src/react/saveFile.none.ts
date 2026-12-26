/**
 * `saveFile` for the page runtime built for hosts that never let a page
 * save a file (`runtime-artifact.js`, which `dmdoc html --artifact`
 * writes in). Those pages show no save control, so nothing calls this; it
 * stands in so the runtime carries no download code for a host to flag.
 */
export function saveFile(_name: string, _text: string, _type: string): void {}

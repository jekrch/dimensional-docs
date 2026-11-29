/// <reference types="vite/client" />

// What the dimensional plugin's imports give (the package's client.d.ts,
// against the source here rather than the published types).
declare module "*.md?dimensional" {
  const doc: import("../src/index").ParsedDoc;
  export default doc;
}

declare module "*.json?dimensional" {
  const collection: import("../src/index").Collection;
  export default collection;
}

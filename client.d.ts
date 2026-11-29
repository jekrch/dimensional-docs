// What `?dimensional` imports give, for the Vite plugin
// (`@jekrch/dimensional-docs/vite`). Reference it once in a project:
//
//   /// <reference types="@jekrch/dimensional-docs/client" />

declare module "*.md?dimensional" {
  const doc: import("@jekrch/dimensional-docs").ParsedDoc;
  export default doc;
}

declare module "*.json?dimensional" {
  const collection: import("@jekrch/dimensional-docs").Collection;
  export default collection;
}

/**
 * Hands the reader a file to save. Its own module so the page runtime
 * built for hosts that never let a page save a file (`dmdoc html
 * --artifact`) can swap it for `saveFile.none.ts` and carry no download
 * code at all.
 */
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

/**
 * Script text made safe to write between `<script>` and `</script>` in an
 * HTML page. Closing the tag isn't the only trap: after a `<!--` in a script,
 * a `<script` starts a nested state in which the real `</script>` no longer
 * ends it, and the rest of the page is swallowed as script. The parser's
 * patterns hold `<!--` and React DOM holds `"<script><\/script>"`, so an
 * inlined runtime hits exactly that.
 *
 * Each sequence has its `<` written as `\x3C`, which means the same inside a
 * string, a template or a regular expression (with or without the `u`
 * flag), where all three appear in compiled code.
 */
export function scriptText(code: string): string {
  return code.replace(/<(?=!--|\/?script)/gi, "\\x3C");
}

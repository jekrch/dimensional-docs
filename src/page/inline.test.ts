import { describe, expect, it } from "vitest";
import { scriptText } from "./inline";

describe("scriptText", () => {
  // What the parser's patterns and React DOM put in compiled code.
  const code = String.raw`var re=/^<!--\s*dd:(figure|code)\s+(\S+)\s*-->$/,ru=/<!--x/u,s="<script><\/script>",t=` + "`^<!--\\s*/dd:${'tabs'}`" + `;out=[re.test("<!-- dd:figure a -->"),ru.test("<!--x"),s,t];`;

  it("leaves no sequence that changes where an inline script ends", () => {
    const safe = scriptText(code + 'var u="</SCRIPT>";');
    expect(safe).not.toMatch(/<!--|<\/?script/i);
  });

  it("means the same in strings, templates and regular expressions", () => {
    const run = (src: string) => new Function(`let out; ${src} return out;`)();
    expect(run(scriptText(code))).toEqual(run(code));
    expect(run(code)).toEqual([true, true, "<script></script>", "^<!--s*/dd:tabs"]);
  });
});

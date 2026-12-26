import { afterEach, describe, expect, it, vi } from "vitest";
import { hashRoute, queryRoute } from "./adapters";

const at = (search: string, hash: string) => vi.stubGlobal("location", { pathname: "/", search, hash });

afterEach(() => vi.unstubAllGlobals());

describe("reading a route from the address", () => {
  it("decodes the page and step", () => {
    at("?doc=intro", "#a%20b");
    expect(queryRoute().read()).toEqual({ page: "intro", step: "a b" });
    at("", "#/my%20page/a%20b");
    expect(hashRoute().read()).toEqual({ page: "my page", step: "a b" });
  });

  it("takes a badly encoded address as written", () => {
    at("?doc=intro", "#100%");
    expect(queryRoute().read()).toEqual({ page: "intro", step: "100%" });
    at("", "#/intro/100%");
    expect(hashRoute().read()).toEqual({ page: "intro", step: "100%" });
  });
});

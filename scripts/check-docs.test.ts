import { describe, expect, test } from "bun:test";
import { relativeLinks } from "./check-docs";

describe("relativeLinks", () => {
  test("regex in inline code is not a link", () => {
    // Regression: identity.md's component-ID pattern was read as a link.
    expect(relativeLinks("each matching `[a-z0-9](?:[a-z0-9-]*[a-z0-9])?`. Max 253.")).toEqual([]);
  });

  test("double-backtick code span", () => {
    expect(relativeLinks("``a `[x](y)` b``")).toEqual([]);
  });

  test("fenced blocks are ignored", () => {
    for (const fence of ["```", "~~~"]) {
      expect(relativeLinks(`${fence}json\n[x](missing.md)\n${fence}\n`)).toEqual([]);
    }
  });

  test("real links are reported", () => {
    const text = "See [core](core.md#data-model) and `code` then [s](../../schemas/a.json).";
    expect(relativeLinks(text)).toEqual(["core.md", "../../schemas/a.json"]);
  });

  test("link after code span on the same line", () => {
    expect(relativeLinks("`[a-z](b)` see [x](broken.md)")).toEqual(["broken.md"]);
  });

  test("external and anchor links are skipped", () => {
    expect(relativeLinks("[a](https://x.y) [b](#top) [c](mailto:a@b.c)")).toEqual([]);
  });
});

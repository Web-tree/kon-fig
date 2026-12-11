// Every complete JSON document shown in the docs must be valid against the schema of its kind,
// and the walkthrough must show the same documents as its conformance fixture.
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join, relative } from "node:path";
import Ajv2020 from "ajv/dist/2020";
import { Glob } from "bun";

const root = join(import.meta.dir, "..");
const schema = (name: string) => JSON.parse(readFileSync(join(root, "schemas", `${name}.schema.json`), "utf8"));
const ajv = new Ajv2020({ allErrors: true, strict: false });
const validators = {
  declaration: ajv.compile(schema("declaration")),
  layer: ajv.compile(schema("layer")),
  context: ajv.compile(schema("context")),
  "context-personal": ajv.compile(schema("context-personal")),
  edit: ajv.compile(schema("edit")),
};

type Kind = keyof typeof validators;
function kindOf(document: Record<string, unknown>): Kind | null {
  if ("operations" in document) return "edit";
  if (document.formatVersion === undefined || "status" in document) return null; // a result or a fragment, not an envelope
  if ("schema" in document) return "declaration";
  if ("componentId" in document) return "layer";
  if ("match" in document || "parent" in document) return "id" in document ? "context" : "context-personal";
  return null;
}

function jsonBlocks(markdown: string): string[] {
  return [...markdown.matchAll(/^```json\n([^]*?)^```/gm)].map((match) => match[1]!);
}

const pages = [...new Glob("docs/**/*.md").scanSync({ cwd: root })].sort();

describe("JSON examples in the docs", () => {
  for (const page of pages) {
    const blocks = jsonBlocks(readFileSync(join(root, page), "utf8"));
    blocks.forEach((block, index) => {
      // A block that does not open an object is a fragment of one, shown to explain a member.
      if (!block.trimStart().startsWith("{")) return;
      test(`${relative("docs", page)} example ${index + 1}`, () => {
        const document = JSON.parse(block) as Record<string, unknown>;
        const kind = kindOf(document);
        if (!kind) return;
        const valid = validators[kind](document);
        expect(valid ? [] : validators[kind].errors).toEqual([]);
      });
    });
  }
});

describe("walkthrough", () => {
  const fixture = JSON.parse(readFileSync(join(root, "conformance/resolution.json"), "utf8"));
  const shown = jsonBlocks(readFileSync(join(root, "docs/guides/walkthrough.md"), "utf8")).map((block) => JSON.parse(block));
  const main = fixture.cases.find((c: { id: string }) => c.id === "walkthrough");

  test("shows the fixture's declaration", () => {
    expect(shown).toContainEqual(fixture.declarations.reportgen);
  });
  test("shows the fixture's layers", () => {
    for (const layer of main.layers) expect(shown).toContainEqual(layer.document);
  });
  test("every result shown is a fixture's expected result", () => {
    const cases: { expected: { values?: unknown; missing?: unknown; diagnostics?: { code: string }[] } }[] = fixture.cases;
    // A result has a status or provenance; a layer document has values but neither.
    const results = shown.filter((document) => document.values !== undefined && (document.status !== undefined || document.provenance !== undefined));
    expect(results.length).toBeGreaterThanOrEqual(3);
    for (const document of results) {
      expect(cases.some((c) => Bun.deepEquals(c.expected.values, document.values))).toBe(true);
    }
    const missing = shown.filter((document) => document.missing !== undefined);
    expect(missing.length).toBe(1);
    expect(cases.some((c) => Bun.deepEquals(c.expected.missing, missing[0].missing))).toBe(true);
  });
  test("shows the fixture's result", () => {
    expect(shown.some((document) => Bun.deepEquals(document.values, main.expected.values) && Bun.deepEquals(document.provenance, main.expected.provenance))).toBe(true);
  });
});

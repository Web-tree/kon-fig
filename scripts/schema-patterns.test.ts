// Checks the path-safety patterns in schemas/ against conformance/project-id.json and known cases.
// This tests the ID grammar only; storage containment needs a real implementation.
import { describe, expect, test } from "bun:test";
import { join } from "node:path";

const root = join(import.meta.dir, "..");
const load = async (path: string) => Bun.file(join(root, path)).json();
const pattern = (schema: { properties: Record<string, { pattern: string; maxLength?: number }> }, key: string) => {
  const { pattern, maxLength = Infinity } = schema.properties[key]!;
  const regex = new RegExp(pattern, "u");
  return (value: string) => value.length <= maxLength && regex.test(value);
};

describe("project IDs", async () => {
  const valid = pattern(await load("schemas/project.schema.json"), "id");
  const cases: { id: string; projectId: string; expectedPath?: string; error?: string }[] =
    await load("conformance/project-id.json");

  for (const c of cases) {
    test(c.id, () => {
      expect(valid(c.projectId)).toBe(c.error === undefined);
      if (c.expectedPath) expect(`projects/${c.projectId}/config.json`).toBe(c.expectedPath);
    });
  }

  test("253-character limit", () => {
    const seg = "a".repeat(63);
    const id = [seg, seg, seg, seg].join("/"); // 255 characters
    expect(valid(id)).toBe(false);
    expect(valid(id.slice(2))).toBe(true);
  });
});

describe("component IDs", async () => {
  const declaration = pattern(await load("schemas/declaration.schema.json"), "id");
  const layer = pattern(await load("schemas/layer.schema.json"), "componentId");
  const cases: [string, boolean][] = [
    ["org.example.build", true],
    ["console.example", true],
    ["con.example", false],
    ["com1.example", false],
    ["example", false],
    ["Org.example", false],
  ];
  for (const [id, ok] of cases) {
    test(id, () => {
      expect(declaration(id)).toBe(ok);
      expect(layer(id)).toBe(ok);
    });
  }
});

describe("context IDs", async () => {
  const schema = await load("schemas/context.schema.json");
  const id = pattern(schema, "id");
  const parent = pattern(schema, "parent");
  const cases: [string, boolean][] = [["acme-web", true], ["nul", false], ["nullable", true], ["Acme", false]];
  for (const [value, ok] of cases) {
    test(value, () => {
      expect(id(value)).toBe(ok);
      expect(parent(value)).toBe(ok);
    });
  }
});

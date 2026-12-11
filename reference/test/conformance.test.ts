// Runs every fixture in conformance/ against the reference resolver.

import { describe, expect, test } from "bun:test";
import { join } from "node:path";
import { compose } from "../src/compose";
import { compileRule, normalizeRemote, PatternError, resolveChain, type ContextDefinition, type Facts, type Rule, type Selection } from "../src/contexts";
import { resolvePathValue } from "../src/paths";
import { acceptDeclaration, inspect, load, loadSecrets, type LayerInput, type Request, type Resolution } from "../src/resolve";
import { compileValidator } from "../src/schema";
import { ResolutionError, type Diagnostic, type JsonObject, type Layer, type Operations, type SettingMetadata } from "../src/types";

const read = async <T>(file: string): Promise<T> => Bun.file(join(import.meta.dir, "../../conformance", file)).json();

const DIALECT = "https://json-schema.org/draft/2020-12/schema";
const ID = "org.example.test";

/** A declaration around a fragment: fixtures give only the parts they exercise. */
const declare = (parts: Record<string, unknown>, schemaVersion = 1) => {
  const { schema, ...rest } = parts;
  const defined = Object.fromEntries(Object.entries(rest).filter(([, value]) => value !== undefined));
  return { formatVersion: 1, id: ID, schemaVersion, schema: { $schema: DIALECT, type: "object", ...((schema as object) ?? {}) }, ...defined };
};
const envelope = (operations: Operations & { schemaVersion?: number }, schemaVersion = 1) => {
  const { schemaVersion: own, ...rest } = operations;
  return { formatVersion: 1, componentId: ID, schemaVersion: own ?? schemaVersion, values: {}, ...rest };
};

type Expected = { code: string; pointer?: string; secret?: string; context?: string; contexts?: string[]; scope?: string; severity?: string };
/** A diagnostic as fixtures can state it: the code, what it is about, and which layer it concerns. */
const shape = (d: Diagnostic): Required<Pick<Expected, "code">> & Expected => ({
  code: d.code,
  severity: d.severity,
  ...(d.pointer !== undefined ? { pointer: d.pointer } : {}),
  ...(d.secret !== undefined ? { secret: d.secret } : {}),
  ...(d.context !== undefined ? { context: d.context } : d.layer?.context !== undefined ? { context: d.layer.context } : {}),
  ...(d.contexts !== undefined ? { contexts: d.contexts } : {}),
  ...(d.layer !== undefined ? { scope: d.layer.scope } : {}),
});
/**
 * The warnings and errors must be exactly the stated ones, in any order. A fixture states the code
 * and what it is about; `pointer`, `secret` and `contexts` must then match exactly, while
 * `scope`, `context` and `severity` are compared only where the fixture states them.
 */
function expectDiagnostics(actual: Diagnostic[], expected: Expected[] | undefined): void {
  const remaining = actual.filter((d) => d.severity !== "info").map(shape);
  const unmatched: Expected[] = [];
  for (const want of expected ?? []) {
    const at = remaining.findIndex(
      (got) =>
        got.code === want.code &&
        got.pointer === want.pointer &&
        got.secret === want.secret &&
        JSON.stringify(got.contexts) === JSON.stringify(want.contexts) &&
        (want.scope === undefined || got.scope === want.scope) &&
        (want.context === undefined || got.context === want.context) &&
        (want.severity === undefined || got.severity === want.severity),
    );
    if (at === -1) unmatched.push(want);
    else remaining.splice(at, 1);
  }
  expect({ missing: unmatched, unexpected: remaining }).toStrictEqual({ missing: [], unexpected: [] });
}
const errorCodes = (resolution: Resolution): string[] => resolution.diagnostics.filter((d) => d.severity === "error").map((d) => d.code);

describe("composition.json", async () => {
  const cases = await read<{ id: string; defaults: JsonObject; atomic?: string[]; layers: Operations[]; expected?: JsonObject; error?: string }[]>("composition.json");
  for (const c of cases) {
    test(c.id, () => {
      const settings: Record<string, SettingMetadata> = Object.fromEntries((c.atomic ?? []).map((pointer) => [pointer, { atomic: true }]));
      const run = () => compose({ defaults: c.defaults, settings, layers: c.layers.map((layer): Layer => ({ scope: "global", authority: "privileged", ...layer })) });
      if (c.error) {
        try {
          run();
        } catch (error) {
          expect((error as ResolutionError).diagnostics.map((d) => d.code)).toStrictEqual([c.error]);
          return;
        }
        throw new Error("expected composition to fail");
      }
      expect(run().values).toStrictEqual(c.expected!);
    });
  }
});

describe("environment.json", async () => {
  const cases = await read<{ id: string; defaults: JsonObject; environment: object; variables: Record<string, string>; layers?: Operations[]; expected?: JsonObject; error?: string }[]>("environment.json");
  for (const c of cases) {
    test(c.id, () => {
      const result = load({
        declaration: declare({ defaults: c.defaults, environment: c.environment }),
        layers: (c.layers ?? []).map((layer) => ({ scope: "global", document: envelope(layer) })),
        variables: c.variables,
      });
      if (c.error) expect(errorCodes(result)).toStrictEqual([c.error]);
      else expect(result.values).toStrictEqual(c.expected!);
    });
  }
});

describe("schema-version.json", async () => {
  const cases = await read<{ id: string; declarationSchemaVersion: number; defaults: JsonObject; layers: (Operations & { schemaVersion: number })[]; options?: Request["options"]; expected?: JsonObject; diagnostics?: Expected[]; error?: string }[]>("schema-version.json");
  for (const c of cases) {
    test(c.id, () => {
      const result = load({
        declaration: declare({ defaults: c.defaults }, c.declarationSchemaVersion),
        layers: c.layers.map((layer) => ({ scope: "global", document: envelope(layer) })),
        options: c.options,
      });
      if (c.error) {
        expect(errorCodes(result)).toStrictEqual([c.error]);
        expect(result.values).toBeUndefined();
      } else {
        expect(result.values).toStrictEqual(c.expected!);
        expectDiagnostics(result.diagnostics, c.diagnostics);
      }
    });
  }
});

describe("remote-normalization.json", async () => {
  const cases = await read<{ id: string; url: string; expected: string | null }[]>("remote-normalization.json");
  for (const c of cases) test(c.id, () => expect(normalizeRemote(c.url)).toBe(c.expected));
});

describe("context-match.json", async () => {
  const cases = await read<{ id: string; rule: Rule; subject?: string; home?: string; expected?: boolean; error?: string }[]>("context-match.json");
  for (const c of cases) {
    test(c.id, () => {
      if (c.error) {
        expect(c.error).toBe("invalid-context");
        expect(() => compileRule(c.rule, c.home)).toThrow(PatternError);
      }
      else expect(compileRule(c.rule, c.home)(c.subject!)).toBe(c.expected!);
    });
  }
});

describe("context-order.json", async () => {
  const cases = await read<{ id: string; contexts: ContextDefinition[]; order?: string[]; facts?: Facts; home?: string; selection?: Selection; remoteGrants?: string[]; expected?: { rule?: object }[]; diagnostics?: Expected[]; error?: string }[]>("context-order.json");
  for (const c of cases) {
    test(c.id, () => {
      const run = () => resolveChain(c.contexts, { order: c.order, facts: c.facts, home: c.home, selection: c.selection, remoteGrants: c.remoteGrants });
      if (c.error) {
        try {
          run();
        } catch (error) {
          expect((error as ResolutionError).diagnostics.map((d) => d.code)).toStrictEqual([c.error]);
          return;
        }
        throw new Error("expected the chain to fail");
      }
      const { chain, diagnostics } = run();
      // A case states the matched rule only where that is what it is about.
      const shown = chain.map((entry, i) => (c.expected![i]?.rule ? entry : { id: entry.id, via: entry.via, personal: entry.personal }));
      expect(shown).toStrictEqual(c.expected as never);
      expectDiagnostics(diagnostics, c.diagnostics);
    });
  }
});

describe("profiles.json", async () => {
  const cases = await read<{ id: string; declaredProfiles?: string[]; registeredProfiles?: string[]; profile?: string; defaults: JsonObject; contexts?: Request["contexts"]; layers: (Operations & { scope: LayerInput["scope"]; profile?: string; context?: string })[]; expected?: JsonObject; error?: string }[]>("profiles.json");
  for (const c of cases) {
    test(c.id, () => {
      const result = load({
        declaration: declare({ defaults: c.defaults, profiles: c.declaredProfiles }),
        registeredProfiles: c.registeredProfiles,
        profile: c.profile,
        contexts: c.contexts,
        layers: c.layers.map(({ scope, profile, context, ...operations }) => ({ scope, profile, context, document: envelope(operations) })),
      });
      if (c.error) expect(errorCodes(result)).toStrictEqual([c.error]);
      else expect(result.values).toStrictEqual(c.expected!);
    });
  }
});

describe("authority.json", async () => {
  type Case = {
    id: string;
    defaults: JsonObject;
    settings?: object;
    secrets?: object;
    environment?: object;
    variables?: Record<string, string>;
    facts?: Facts;
    options?: Request["options"];
    layers: (Operations & { scope: LayerInput["scope"]; own?: boolean; authority?: "shared" })[];
    expected?: JsonObject;
    expectedBindings?: object;
    diagnostics?: Expected[];
    error?: string;
  };
  for (const c of await read<Case[]>("authority.json")) {
    test(c.id, () => {
      const result = load({
        declaration: declare({ defaults: c.defaults, settings: c.settings, secrets: c.secrets, environment: c.environment }),
        facts: c.facts,
        options: c.options,
        variables: c.variables,
        layers: c.layers.map(({ scope, own, authority, ...operations }) => ({ scope, own, authority, document: envelope(operations) })),
      });
      if (c.error) {
        expect(errorCodes(result)).toStrictEqual([c.error]);
        expect(result.values).toBeUndefined();
        return;
      }
      expect(result.status).toBe("ok");
      expect(result.values).toStrictEqual(c.expected!);
      expectDiagnostics(result.diagnostics, c.diagnostics);
      if (c.expectedBindings) {
        expect(Object.fromEntries(Object.entries(result.bindings!).map(([name, bound]) => [name, bound.binding]))).toStrictEqual(c.expectedBindings as never);
      }
    });
  }
});

describe("declaration.json", async () => {
  const cases = await read<{ id: string; declaration: Record<string, unknown>; supportedExtensions?: string[]; error?: string }[]>("declaration.json");
  for (const c of cases) {
    test(c.id, () => {
      const { schema, ...rest } = c.declaration;
      const declaration = { ...declare({}), ...(schema !== undefined ? { schema } : {}), ...rest };
      let codes: string[] = [];
      try {
        acceptDeclaration(declaration, c.supportedExtensions);
      } catch (error) {
        if (!(error instanceof ResolutionError)) throw error;
        codes = error.diagnostics.map((d) => d.code);
      }
      expect(codes).toStrictEqual(c.error ? [c.error] : []);
    });
  }
});

describe("context-conflict.json", async () => {
  type Case = {
    id: string;
    contexts: ContextDefinition[];
    facts?: Facts;
    selection?: Selection;
    defaults?: JsonObject;
    settings?: object;
    layers: (Operations & { scope: LayerInput["scope"]; context: string })[];
    expected: JsonObject;
    diagnostics?: Expected[];
  };
  for (const c of await read<Case[]>("context-conflict.json")) {
    test(c.id, () => {
      const result = load({
        declaration: declare({ defaults: c.defaults, settings: c.settings }),
        contexts: { definitions: c.contexts, selection: c.selection },
        facts: c.facts,
        layers: c.layers.map(({ scope, context, ...operations }) => ({ scope, context, document: envelope(operations) })),
      });
      expect(result.values).toStrictEqual(c.expected);
      expectDiagnostics(result.diagnostics, c.diagnostics);
    });
  }
});

describe("relaxed-validation.json", async () => {
  const cases = await read<{ id: string; schema: JsonObject; candidate: JsonObject; valid: boolean }[]>("relaxed-validation.json");
  for (const c of cases) {
    test(c.id, () => expect(compileValidator({ $schema: DIALECT, ...c.schema }).relaxed(c.candidate).length === 0).toBe(c.valid));
  }
});

describe("validation.json", async () => {
  const cases = await read<{ id: string; schema: JsonObject; value: JsonObject; diagnostics: Expected[] }[]>("validation.json");
  for (const c of cases) {
    test(c.id, () => expectDiagnostics(compileValidator({ $schema: DIALECT, ...c.schema }).full(c.value), c.diagnostics));
  }
});

describe("secrets.json", async () => {
  type Case = {
    id: string;
    secrets: object;
    defaults?: JsonObject;
    layers: (Operations & { scope: LayerInput["scope"] })[];
    variables?: Record<string, string>;
    request?: string[];
    expected: { ready: boolean; required?: Record<string, boolean>; released?: Record<string, string>; bindingKeys?: Record<string, string | null>; diagnostics?: Expected[] };
  };
  for (const c of await read<Case[]>("secrets.json")) {
    test(c.id, () => {
      const request: Request = {
        declaration: declare({ defaults: c.defaults, secrets: c.secrets }),
        layers: c.layers.map(({ scope, ...operations }) => ({ scope, document: envelope(operations) })),
        variables: c.variables,
      };
      const result = c.request ? loadSecrets(request, c.request) : inspect(request);
      expect(result.ready).toBe(c.expected.ready);
      // A secret request either releases everything asked for, or fails.
      if (c.request) expect(result.status).toBe(c.expected.released ? "ok" : "error");
      expectDiagnostics(result.diagnostics, c.expected.diagnostics);
      expect((result as { released?: object }).released).toStrictEqual(c.expected.released as never);
      if (c.expected.bindingKeys) expect((result as { bindingKeys?: object }).bindingKeys).toStrictEqual(c.expected.bindingKeys);
      if (c.expected.required) {
        expect(Object.fromEntries(Object.entries(result.secrets!).map(([name, state]) => [name, state.required]))).toStrictEqual(c.expected.required);
      }
    });
  }
});

describe("paths.json", async () => {
  type Case = { id: string; metadata: SettingMetadata; value: unknown; source: { authority: "privileged" | "shared"; directory?: string }; home?: string; checkout?: string; directory?: string; expected?: string; error?: string };
  for (const c of await read<Case[]>("paths.json")) {
    test(c.id, () => {
      const run = () => resolvePathValue(c.value, c.metadata, c.source, { home: c.home, checkout: c.checkout, directory: c.directory }, "/setting");
      if (c.error) {
        try {
          run();
        } catch (error) {
          expect((error as ResolutionError).diagnostics.map((d) => d.code)).toStrictEqual([c.error]);
          return;
        }
        throw new Error("expected the path to be refused");
      }
      expect(run()).toBe(c.expected!);
    });
  }
});

describe("resolution.json", async () => {
  type Case = Omit<Request, "declaration"> & {
    id: string;
    declaration: string;
    secrets?: string[];
    expected: { status: string; values?: JsonObject; provenance?: object; contexts?: object[]; released?: object; diagnostics?: Expected[]; missing?: object[] };
  };
  const file = await read<{ declarations: Record<string, unknown>; cases: Case[] }>("resolution.json");
  for (const c of file.cases) {
    test(c.id, () => {
      const { id, declaration, secrets, expected, ...rest } = c;
      void id;
      const request: Request = { ...rest, declaration: file.declarations[declaration] };
      const result = secrets ? loadSecrets(request, secrets) : load(request);
      expectDiagnostics(result.diagnostics, expected.diagnostics);
      expect(result.status).toBe(expected.status as never);
      if (expected.status === "error") expect(result.values).toBeUndefined();
      if (expected.values) expect(result.values).toStrictEqual(expected.values);
      if (expected.provenance) expect(result.provenance).toStrictEqual(expected.provenance as never);
      if (expected.contexts) expect(result.contexts).toStrictEqual(expected.contexts as never);
      if (expected.released) expect((result as { released?: object }).released).toStrictEqual(expected.released);
      if (expected.missing) expect(inspect(request).missing).toStrictEqual(expected.missing as never);
    });
  }
});

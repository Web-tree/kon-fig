// The resolution pipeline over supplied inputs: no filesystem, no process environment, no
// providers other than `env`. Discovery and storage belong to a Filesystem-profile implementation.

import Ajv2020 from "ajv/dist/2020";
import declarationSchema from "../../schemas/declaration.schema.json";
import layerSchema from "../../schemas/layer.schema.json";
import { compose } from "./compose";
import { resolveChain, type ChainEntry, type ContextDefinition, type Facts, type Selection } from "./contexts";
import { checkEnvironmentBindings, environmentValues } from "./environment";
import { comparePointers, formatPointer, isObject, isPrefix, parsePointer, put, valueAt, type Json, type JsonObject } from "./json";
import { resolvePathValue } from "./paths";
import { compileSchema, compileValidator, type Validator } from "./schema";
import { requiredSecrets, resolveSecrets as fetchSecrets, secretReadiness, validBinding, type EffectiveBindings } from "./secrets";
import {
  fail,
  ResolutionError,
  type Authority,
  type Binding,
  type Declaration,
  type Diagnostic,
  type Layer,
  type LayerDocument,
  type Operations,
  type Scope,
  type Source,
} from "./types";

const ajv = new Ajv2020({ allErrors: true, strict: false, ownProperties: true });
const validDeclaration = ajv.compile(declarationSchema);
const validLayer = ajv.compile(layerSchema);
/** Invocation overrides: the operation members of a layer, without its envelope. */
const validOverrides = ajv.compile({
  type: "object",
  additionalProperties: false,
  properties: Object.fromEntries(["values", "unset", "useDefault", "bindings"].map((member) => [member, (layerSchema.properties as Record<string, unknown>)[member]])),
});
/** An unknown format version or schema dialect is unsupported, whatever else is wrong with the document. */
const unsupported = (errors: { instancePath: string }[]) => errors.some((error) => error.instancePath === "/formatVersion" || error.instancePath === "/schema/$schema");
const own = <T>(map: Record<string, T> | undefined, key: string): T | undefined => (map !== undefined && Object.hasOwn(map, key) ? map[key] : undefined);

export interface LayerInput {
  scope: Exclude<Scope, "declaration" | "environment" | "invocation">;
  context?: string;
  profile?: string;
  document: unknown;
  /** For a checkout layer: established as the user's own file. */
  own?: boolean;
  /** Lowers a store that failed its ownership check to shared authority. */
  authority?: Authority;
  /** The directory of the document, which its relative path values resolve against. */
  directory?: string;
}

export interface Request {
  declaration: unknown;
  /** Every layer document found; the resolver decides which apply and in what order. */
  layers?: LayerInput[];
  contexts?: { definitions: ContextDefinition[]; order?: string[]; selection?: Selection; remoteGrants?: string[] };
  /** Workspace facts. Without them the caller vouches that the project layers it passes apply. */
  facts?: Facts;
  profile?: string;
  registeredProfiles?: string[];
  variables?: Record<string, string>;
  overrides?: Operations;
  options?: { strict?: boolean; allowFutureSchema?: boolean };
  supportedExtensions?: string[];
  home?: string;
  checkout?: string;
  /** The directory the request is resolved for; workspace-relative paths use it when there is no checkout. */
  directory?: string;
  declarationDirectory?: string;
  /** The trusted base for relative path values from the environment and the invocation. */
  overrideDirectory?: string;
}

export interface Resolution {
  formatVersion: 1;
  status: "ok" | "error";
  ready: boolean;
  componentId?: string;
  schemaVersion?: number;
  profile: string | null;
  values?: JsonObject;
  provenance?: Record<string, Source>;
  contexts: ChainEntry[];
  bindings?: EffectiveBindings;
  secrets?: Record<string, { required: boolean; bound: boolean }>;
  /** What a person still has to answer, with what an onboarding tool needs to ask and store it. */
  missing: { code: string; pointer?: string; secret?: string; description?: string; recommendedScope?: Scope; personal?: boolean; target?: string | null }[];
  diagnostics: Diagnostic[];
}

const SHARED_SCOPES: Scope[] = ["context-shared", "project-shared"];
const RANK: Record<LayerInput["scope"], number> = {
  system: 1,
  global: 2,
  "context-shared": 3,
  "context-personal": 3,
  "project-shared": 4,
  "project-personal": 5,
  checkout: 6,
};

export function acceptDeclaration(input: unknown, supportedExtensions: string[] = []): { declaration: Declaration; validator: Validator } {
  if (!validDeclaration(input)) {
    const first = validDeclaration.errors![0]!;
    fail(unsupported(validDeclaration.errors!) ? "unsupported-format" : "invalid-document", `declaration${first.instancePath} ${first.message}`);
  }
  const declaration = input as unknown as Declaration;
  for (const extension of declaration.requiredExtensions ?? []) {
    if (!supportedExtensions.includes(extension)) fail("unsupported-format", `required extension ${extension} is not supported`);
  }
  checkEnvironmentBindings(declaration.environment ?? {});
  const validator = compileValidator(declaration.schema);
  const wrong = validator.relaxed(declaration.defaults ?? {});
  if (wrong.length > 0) fail("invalid-schema", `the declaration defaults are invalid: ${wrong[0]!.message}`, { pointer: wrong[0]!.pointer });

  const settings = Object.entries(declaration.settings ?? {}).map(([pointer, entry]) => ({ tokens: parsePointer(pointer), entry }));
  for (const { tokens, entry } of settings) {
    if (entry.recommendedScope === undefined) continue;
    const above = settings.filter((other) => isPrefix(other.tokens, tokens)).map((other) => other.entry);
    const excluded =
      above.some((other) => other.allowedScopes && !other.allowedScopes.includes(entry.recommendedScope!)) ||
      (SHARED_SCOPES.includes(entry.recommendedScope) && above.some((other) => other.personal || other.securitySensitive));
    if (excluded) fail("invalid-schema", `${formatPointer(tokens)} recommends a scope its restrictions exclude`, { pointer: formatPointer(tokens) });
  }
  for (const [name, secret] of Object.entries(declaration.secrets ?? {})) {
    if (secret.default !== undefined && !validBinding(secret.default)) {
      fail("invalid-schema", `the default binding of secret ${name} is refused by provider ${secret.default.provider}`, { secret: name });
    }
    if (secret.requiredWhen !== undefined) {
      try {
        compileSchema(secret.requiredWhen);
      } catch (error) {
        if (error instanceof ResolutionError) fail("invalid-schema", `requiredWhen of secret ${name} is not a valid schema`, { secret: name });
        throw error;
      }
    }
  }
  return { declaration, validator };
}

function authorityOf(input: LayerInput, facts: Facts | undefined): Authority {
  if (input.authority === "shared" || SHARED_SCOPES.includes(input.scope)) return "shared";
  if (input.scope === "checkout") return input.own === true && (facts === undefined || facts.approvedCheckout === true) ? "privileged" : "shared";
  return "privileged";
}

function resolve(request: Request, requireReady: boolean): Resolution & { authored: Binding[]; declaration?: Declaration } {
  const diagnostics: Diagnostic[] = [];
  const result = (extra: Partial<Resolution>): Resolution & { authored: Binding[] } => ({
    formatVersion: 1,
    status: "error",
    ready: false,
    profile: request.profile ?? null,
    contexts: [],
    missing: [],
    diagnostics,
    authored: [],
    ...extra,
  });

  try {
    const { declaration, validator } = acceptDeclaration(request.declaration, request.supportedExtensions);
    const identity = { componentId: declaration.id, schemaVersion: declaration.schemaVersion };

    if (request.profile !== undefined && ![...(declaration.profiles ?? []), ...(request.registeredProfiles ?? [])].includes(request.profile)) {
      fail("unknown-profile", `profile ${request.profile} is not registered for ${declaration.id}`);
    }

    const { chain, isAncestor, diagnostics: found } = resolveChain(request.contexts?.definitions ?? [], {
      order: request.contexts?.order,
      selection: request.contexts?.selection,
      remoteGrants: request.contexts?.remoteGrants,
      facts: request.facts,
      home: request.home,
    });
    diagnostics.push(...found);

    // Which layers apply, and in what order.
    const applicable: { input: LayerInput; at: number }[] = [];
    for (const input of request.layers ?? []) {
      if (input.profile !== undefined && input.profile !== request.profile) continue;
      let at = 0;
      if (input.scope === "context-shared" || input.scope === "context-personal") {
        at = chain.findIndex((entry) => entry.id === input.context);
        if (at === -1) continue;
        if (input.scope === "context-personal" && !chain[at]!.personal) {
          // Once per context, however many of its documents (base and overlay) are skipped.
          if (!diagnostics.some((d) => d.code === "association-required" && d.context === input.context)) {
            diagnostics.push({
              code: "association-required",
              severity: "warning",
              message: `the personal layer of context ${input.context} was not applied: this workspace is not associated with it`,
              context: input.context,
            });
          }
          continue;
        }
      }
      if (input.scope === "project-personal" && request.facts !== undefined && request.facts.approvedCheckout !== true) {
        if (!diagnostics.some((d) => d.code === "association-required" && d.context === undefined)) {
          diagnostics.push({
            code: "association-required",
            severity: "warning",
            message: "the project-personal layer was not applied: this checkout is not approved for the project",
          });
        }
        continue;
      }
      applicable.push({ input, at });
    }
    const order = (entry: { input: LayerInput; at: number }) => [
      RANK[entry.input.scope],
      entry.at,
      entry.input.scope === "context-personal" ? 1 : 0,
      entry.input.profile === undefined ? 0 : 1,
    ];
    applicable.sort((a, b) => {
      const x = order(a);
      const y = order(b);
      for (let i = 0; i < x.length; i++) if (x[i] !== y[i]) return x[i]! - y[i]!;
      return 0;
    });

    const layers: (Layer & { directory?: string })[] = [];
    for (const { input } of applicable) {
      const where = { layer: { scope: input.scope, ...(input.context ? { context: input.context } : {}) } as Source };
      if (!validLayer(input.document)) {
        const first = validLayer.errors![0]!;
        fail(unsupported(validLayer.errors!) ? "unsupported-format" : "invalid-document", `the ${input.scope} layer${first.instancePath} ${first.message}`, where);
      }
      const document = input.document as unknown as LayerDocument;
      if (document.componentId !== declaration.id) fail("invalid-document", `the ${input.scope} layer is for component ${document.componentId}`, where);
      if (document.schemaVersion < declaration.schemaVersion) {
        fail("stale-schema", `the ${input.scope} layer was written for schema version ${document.schemaVersion}, older than ${declaration.schemaVersion}`, where);
      }
      if (document.schemaVersion > declaration.schemaVersion) {
        const message = `the ${input.scope} layer was written for schema version ${document.schemaVersion}, newer than ${declaration.schemaVersion}`;
        if (!request.options?.allowFutureSchema) fail("future-schema", message, where);
        diagnostics.push({ code: "future-schema", severity: "warning", message, ...where });
      }
      layers.push({
        scope: input.scope,
        ...(input.context !== undefined ? { context: input.context } : {}),
        ...(input.profile !== undefined ? { profile: input.profile } : {}),
        authority: authorityOf(input, request.facts),
        values: document.values,
        unset: document.unset,
        useDefault: document.useDefault,
        bindings: document.bindings,
        directory: input.directory,
      });
    }
    const environment = environmentValues(declaration.environment ?? {}, request.variables ?? {});
    if (Object.keys(environment).length > 0) {
      layers.push({ scope: "environment", authority: "privileged", values: environment, directory: request.overrideDirectory });
    }
    if (request.overrides) {
      if (!validOverrides(request.overrides)) {
        const first = validOverrides.errors![0]!;
        fail("invalid-document", `the invocation overrides${first.instancePath} ${first.message}`, { layer: { scope: "invocation" } });
      }
      layers.push({ scope: "invocation", authority: "privileged", ...request.overrides, directory: request.overrideDirectory });
    }

    const composed = compose({
      defaults: declaration.defaults ?? {},
      settings: declaration.settings,
      secrets: Object.keys(declaration.secrets ?? {}),
      defaultBindings: Object.fromEntries(Object.entries(declaration.secrets ?? {}).flatMap(([name, secret]) => (secret.default ? [[name, secret.default]] : []))),
      layers,
      isAncestor,
    });
    diagnostics.push(...composed.diagnostics);
    if (request.options?.strict) {
      for (const diagnostic of diagnostics) {
        if (["untrusted-source", "policy-denied", "unknown-secret"].includes(diagnostic.code)) diagnostic.severity = "error";
      }
    }

    // Path settings become absolute paths, resolved against whoever supplied the winning value.
    for (const [pointer, entry] of Object.entries(declaration.settings ?? {})) {
      if (entry.pathKind === undefined) continue;
      if (!isObject(valueAt(composed.values, parsePointer(pointer).slice(0, -1)))) continue;
      const tokens = parsePointer(pointer);
      const value = valueAt(composed.values, tokens);
      if (value === undefined) continue;
      // The value is tracked at its own location, or at the nearest ancestor that was set as a whole
      // (an atomic object, or a value that turned out to hold this location).
      let origin: number | undefined;
      for (let depth = tokens.length; depth >= 0 && origin === undefined; depth--) {
        const at = formatPointer(tokens.slice(0, depth));
        if (Object.hasOwn(composed.origins, at)) origin = composed.origins[at];
      }
      // Whoever supplied it: the declaration, or that exact layer. With no record, assume the least.
      const supplied =
        origin === -1
          ? { authority: "privileged" as const, directory: request.declarationDirectory }
          : origin === undefined
            ? { authority: "shared" as const, directory: undefined }
            : { authority: layers[origin]!.authority, directory: layers[origin]!.directory };
      try {
        const resolved = resolvePathValue(value, entry, supplied, { home: request.home, checkout: request.checkout, directory: request.directory }, pointer);
        put(valueAt(composed.values, tokens.slice(0, -1)) as JsonObject, tokens[tokens.length - 1]!, resolved);
      } catch (error) {
        if (!(error instanceof ResolutionError)) throw error;
        diagnostics.push(...error.diagnostics);
      }
    }

    diagnostics.push(...validator.full(composed.values as Json));
    diagnostics.push(...secretReadiness(declaration, composed.values, composed.bindings));

    const required = requiredSecrets(declaration, composed.values);
    const ready = !diagnostics.some((diagnostic) => diagnostic.severity === "error");
    // Bindings that were considered: from privileged layers, for declared secrets. Discarded ones do not count.
    const authored = layers
      .flatMap((layer) => (layer.authority === "privileged" ? Object.entries(layer.bindings ?? {}) : []))
      .filter((entry): entry is [string, Binding] => entry[1] !== null && Object.hasOwn(declaration.secrets ?? {}, entry[0]))
      .map(([, binding]) => binding)
      // A declared default is a binding like any other: it can have seeded a cache variable.
      .concat(Object.values(declaration.secrets ?? {}).flatMap((secret) => (secret.default ? [secret.default] : [])));
    const full = result({
      ...identity,
      status: ready ? "ok" : "error",
      ready,
      values: composed.values,
      provenance: composed.provenance,
      contexts: chain,
      bindings: composed.bindings,
      secrets: Object.fromEntries(Object.keys(required).map((name) => [name, { required: required[name]!, bound: Object.hasOwn(composed.bindings, name) }])),
      missing: diagnostics
        .filter((diagnostic) => diagnostic.severity === "error")
        .flatMap((diagnostic): Resolution["missing"] => {
          // A context scope is written to the innermost context; a personal one only where its layer applies.
          const targetOf = (scope: Scope | undefined): string | null | undefined => {
            if (scope === "context-shared") return chain.length > 0 ? `${scope}:${chain[chain.length - 1]!.id}` : null;
            if (scope === "context-personal") {
              const applied = chain.findLast((entry) => entry.personal);
              return applied ? `${scope}:${applied.id}` : null;
            }
            // A project or checkout scope is no answer where its layer would not apply.
            const noWorkspace = request.checkout === undefined && request.facts?.projectId === undefined;
            if (scope === "project-shared" || scope === "project-personal" || scope === "checkout") {
              if (noWorkspace || (scope === "project-personal" && request.facts?.approvedCheckout === false)) return null;
            }
            return scope;
          };
          if (diagnostic.secret !== undefined) {
            if (!["missing-binding", "invalid-binding", "provider-unavailable", "policy-denied"].includes(diagnostic.code)) return [];
            const secret = own(declaration.secrets, diagnostic.secret);
            return [
              {
                code: diagnostic.code,
                secret: diagnostic.secret,
                ...(secret?.description !== undefined ? { description: secret.description } : {}),
                ...(secret?.recommendedScope !== undefined ? { recommendedScope: secret.recommendedScope, target: targetOf(secret.recommendedScope) } : {}),
              },
            ];
          }
          const pointer = diagnostic.pointer;
          const entry = pointer === undefined ? undefined : own(declaration.settings, pointer);
          const answerable = diagnostic.code === "missing-value" || (entry?.pathKind !== undefined && ["path-denied", "invalid-value"].includes(diagnostic.code));
          if (pointer === undefined || !answerable) return [];
          const tokens = parsePointer(pointer);
          const personal = Object.entries(declaration.settings ?? {}).some(([at, above]) => above.personal && isPrefix(parsePointer(at), tokens));
          return [
            {
              code: diagnostic.code,
              pointer,
              ...(entry?.description !== undefined ? { description: entry.description } : {}),
              ...(entry?.recommendedScope !== undefined ? { recommendedScope: entry.recommendedScope, target: targetOf(entry.recommendedScope) } : {}),
              ...(personal ? { personal: true } : {}),
            },
          ];
        })
        .sort((a, b) => {
          // Values first, in pointer order; then secrets by name.
          if (a.pointer !== undefined && b.pointer !== undefined) return comparePointers(a.pointer, b.pointer);
          if (a.pointer !== undefined || b.pointer !== undefined) return a.pointer !== undefined ? -1 : 1;
          return a.secret! < b.secret! ? -1 : a.secret! > b.secret! ? 1 : 0;
        }),
    });
    if (requireReady && !ready) {
      // A failed load returns diagnostics and no consumable configuration.
      delete full.values;
      delete full.provenance;
      delete full.bindings;
    }
    return { ...full, authored, declaration };
  } catch (error) {
    // A document nested deeper than the implementation can walk is refused, not crashed on.
    if (error instanceof RangeError) {
      diagnostics.push({ code: "invalid-document", severity: "error", message: "a document is nested too deeply" });
      return result({});
    }
    if (!(error instanceof ResolutionError)) throw error;
    diagnostics.push(...error.diagnostics);
    return result({});
  }
}

const published = (resolution: Resolution & { authored?: Binding[]; declaration?: Declaration }): Resolution => {
  const { authored, declaration, ...rest } = resolution;
  void authored;
  void declaration;
  return rest;
};

/** What an application calls: validated values, or diagnostics and nothing to consume. */
export const load = (request: Request): Resolution => published(resolve(request, true));

/** What an editor calls: everything known, ready or not, without touching a provider. */
export const inspect = (request: Request): Resolution => published(resolve(request, false));

/** A load followed by one secret request: every named secret, or an error and none. */
export function loadSecrets(request: Request, names: string[]): Resolution & { released?: Record<string, string>; bindingKeys?: Record<string, string | null> } {
  const resolution = resolve(request, true);
  if (resolution.status !== "ok") return published(resolution);
  try {
    const { secrets, bindingKeys, diagnostics } = fetchSecrets(resolution.declaration!, names, resolution.bindings!, resolution.authored, request.variables ?? {});
    return { ...published(resolution), diagnostics: [...resolution.diagnostics, ...diagnostics], released: secrets, bindingKeys };
  } catch (error) {
    if (!(error instanceof ResolutionError)) throw error;
    return { ...published(resolution), status: "error", ready: resolution.ready, diagnostics: [...resolution.diagnostics, ...error.diagnostics] };
  }
}

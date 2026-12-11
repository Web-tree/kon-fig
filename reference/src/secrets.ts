// Secret readiness, decided without a provider, and resolution with the `env` provider.

import Ajv2020 from "ajv/dist/2020";
import { createHash } from "node:crypto";
import bindingSchema from "../../schemas/bindings.schema.json";
import { equal, isObject, type Json, type JsonObject } from "./json";
import { compileSchema } from "./schema";
import { ResolutionError, type Binding, type Declaration, type Diagnostic, type Source } from "./types";

/** The providers this reference offers. `file` is specified but needs a filesystem. */
export const PROVIDERS = ["env"];
/** The variable a session host fills with secrets it already obtained, keyed by binding key. */
export const SESSION_VARIABLE = "KONFIG_SECRETS";

export const validBinding = new Ajv2020({ allErrors: true, strict: false, ownProperties: true }).compile(bindingSchema);

export type EffectiveBindings = Record<string, { binding: Binding; source: Source }>;

/** A member of a plain map, read without reaching the prototype. */
const own = <T>(map: Record<string, T> | undefined, key: string): T | undefined => (map !== undefined && Object.hasOwn(map, key) ? map[key] : undefined);

/** RFC 8785 canonical JSON, for the values a binding can hold. */
function canonical(value: Json): string {
  if (Array.isArray(value)) return `[${value.map(canonical).join(",")}]`;
  if (isObject(value)) {
    const keys = Object.keys(value).sort((a, b) => (a < b ? -1 : a > b ? 1 : 0)); // UTF-16 code unit order
    return `{${keys.map((key) => `${JSON.stringify(key)}:${canonical(value[key] as Json)}`).join(",")}}`;
  }
  return JSON.stringify(value);
}

/** What identifies a binding for caching: its provider and parameters, nothing else. */
export function bindingKey(binding: Binding): string {
  return createHash("sha256").update(canonical({ parameters: binding.parameters, provider: binding.provider })).digest("hex");
}

/** The usable entries of the session variable: a JSON object of non-blank strings. */
function sessionSecrets(raw: string | undefined): Record<string, string> {
  if (!raw) return {};
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!isObject(parsed)) return {};
    return Object.fromEntries(Object.entries(parsed).filter((entry): entry is [string, string] => typeof entry[1] === "string" && entry[1].trim() !== ""));
  } catch {
    return {};
  }
}

/** Which declared secrets are required for these effective values. */
export function requiredSecrets(declaration: Declaration, values: JsonObject): Record<string, boolean> {
  const out: Record<string, boolean> = {};
  for (const [name, secret] of Object.entries(declaration.secrets ?? {})) {
    out[name] = secret.required && (secret.requiredWhen === undefined || compileSchema(secret.requiredWhen)(values) === true);
  }
  return out;
}

/** What stops one bound secret from being fetched: the first check that applies, or null. */
function bindingProblem(declaration: Declaration, name: string, binding: Binding): { code: string; message: string } | null {
  if (!PROVIDERS.includes(binding.provider)) return { code: "provider-unavailable", message: `provider ${binding.provider} is not available here` };
  if (!validBinding(binding)) return { code: "invalid-binding", message: `the binding for ${name} is refused by provider ${binding.provider}` };
  const audience = own(declaration.secrets, name)?.audience;
  if (binding.audience !== undefined && binding.audience !== audience) {
    return { code: "policy-denied", message: `the binding for ${name} is restricted to another audience` };
  }
  return null;
}

export function secretReadiness(declaration: Declaration, values: JsonObject, bindings: EffectiveBindings): Diagnostic[] {
  const diagnostics: Diagnostic[] = [];
  const required = requiredSecrets(declaration, values);
  for (const name of Object.keys(required)) {
    const bound = own(bindings, name);
    if (!bound) {
      if (required[name]) diagnostics.push({ code: "missing-binding", severity: "error", message: `secret ${name} is required and has no binding`, secret: name });
      continue;
    }
    const problem = bindingProblem(declaration, name, bound.binding);
    if (problem) diagnostics.push({ ...problem, severity: required[name] ? "error" : "warning", secret: name });
  }
  return diagnostics;
}

const sameReference = (a: Binding, b: Binding) => a.provider === b.provider && equal(a.parameters as Json, b.parameters as Json);

/**
 * Every requested secret, or a ResolutionError and nothing. `authored` is every binding of the
 * snapshot's privileged layers, which decides whether a `cacheEnv` variable could hold another secret.
 */
export function resolveSecrets(
  declaration: Declaration,
  names: string[],
  bindings: EffectiveBindings,
  authored: Binding[],
  variables: Record<string, string | undefined>,
): { secrets: Record<string, string>; bindingKeys: Record<string, string | null>; diagnostics: Diagnostic[] } {
  const errors: Diagnostic[] = [];
  const warnings: Diagnostic[] = [];
  const secrets: Record<string, string> = {};
  const bindingKeys: Record<string, string | null> = {};
  const error = (code: string, name: string, message: string) => errors.push({ code, severity: "error", message, secret: name });

  // Everything is checked before any provider is touched.
  for (const name of names) {
    if (!own(declaration.secrets, name)) error("unknown-secret", name, `secret ${name} is not declared`);
    else if (!own(bindings, name)) error("missing-binding", name, `secret ${name} has no binding`);
    else {
      const problem = bindingProblem(declaration, name, bindings[name]!.binding);
      if (problem) error(problem.code, name, problem.message);
    }
  }
  if (errors.length > 0) throw new ResolutionError(errors);

  const session = sessionSecrets(own(variables, SESSION_VARIABLE));
  for (const name of names) {
    const { binding } = bindings[name]!;
    const key = bindingKey(binding);
    let value: string | undefined;
    bindingKeys[name] = key;
    // The binding's own cache variable first, then the session variable, then the provider.
    if (binding.cacheEnv !== undefined) {
      const shared = authored.some((other) => other.cacheEnv === binding.cacheEnv && !sameReference(other, binding));
      if (shared) {
        warnings.push({ code: "cache-conflict", severity: "warning", message: `${binding.cacheEnv} is named by different bindings and was ignored`, secret: name });
      } else {
        const cached = own(variables, binding.cacheEnv);
        if (cached !== undefined && cached.trim() !== "") {
          value = cached;
          bindingKeys[name] = null;
        }
      }
    }
    value ??= own(session, key);
    if (value === undefined) {
      value = own(variables, (binding.parameters as { name: string }).name);
      if (value === undefined) {
        error("secret-not-found", name, `the environment variable bound to ${name} is not set`);
        continue;
      }
    }
    if (value === "" && !declaration.secrets![name]!.allowEmpty) {
      error("provider-failed", name, `secret ${name} resolved to an empty value`);
      continue;
    }
    secrets[name] = value;
  }
  // A failed request releases nothing, and still says what it noticed on the way.
  if (errors.length > 0) throw new ResolutionError([...warnings, ...errors]);
  return { secrets, bindingKeys, diagnostics: warnings };
}

// Secret readiness, decided without a provider, and resolution with the `env` provider.

import Ajv2020 from "ajv/dist/2020";
import bindingSchema from "../../schemas/bindings.schema.json";
import { equal, type Json, type JsonObject } from "./json";
import { compileSchema } from "./schema";
import { ResolutionError, type Binding, type Declaration, type Diagnostic, type Source } from "./types";

/** The providers this reference offers. `file` is specified but needs a filesystem. */
export const PROVIDERS = ["env"];

const validBinding = new Ajv2020({ allErrors: true, strict: false }).compile(bindingSchema);

export type EffectiveBindings = Record<string, { binding: Binding; source: Source }>;

/** Which declared secrets are required for these effective values. */
export function requiredSecrets(declaration: Declaration, values: JsonObject): Record<string, boolean> {
  const out: Record<string, boolean> = {};
  for (const [name, secret] of Object.entries(declaration.secrets ?? {})) {
    out[name] = secret.required && (secret.requiredWhen === undefined || compileSchema(secret.requiredWhen)(values) === true);
  }
  return out;
}

/** What stops one bound secret from being fetched, as a code, or null. */
function bindingProblem(declaration: Declaration, name: string, binding: Binding): { code: string; message: string } | null {
  if (!validBinding(binding)) {
    const reservedButUnknown = !binding.provider.includes(".") && !(bindingSchema.$defs as Record<string, unknown>)[binding.provider];
    if (reservedButUnknown) return { code: "provider-unavailable", message: `provider ${binding.provider} is not known` };
    return { code: "invalid-binding", message: `the binding for ${name} is refused by provider ${binding.provider}` };
  }
  if (!PROVIDERS.includes(binding.provider)) return { code: "provider-unavailable", message: `provider ${binding.provider} is not available here` };
  const audience = declaration.secrets?.[name]?.audience;
  if (binding.audience !== undefined && binding.audience !== audience) {
    return { code: "policy-denied", message: `the binding for ${name} is restricted to another audience` };
  }
  return null;
}

export function secretReadiness(declaration: Declaration, values: JsonObject, bindings: EffectiveBindings): Diagnostic[] {
  const diagnostics: Diagnostic[] = [];
  const required = requiredSecrets(declaration, values);
  for (const name of Object.keys(required)) {
    const bound = bindings[name];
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
 * snapshot's layers, which decides whether a `cacheEnv` variable could hold another secret.
 */
export function resolveSecrets(
  declaration: Declaration,
  names: string[],
  bindings: EffectiveBindings,
  authored: Binding[],
  variables: Record<string, string | undefined>,
): { secrets: Record<string, string>; diagnostics: Diagnostic[] } {
  const errors: Diagnostic[] = [];
  const warnings: Diagnostic[] = [];
  const secrets: Record<string, string> = {};
  const error = (code: string, name: string, message: string) => errors.push({ code, severity: "error", message, secret: name });

  // Everything is checked before any provider is touched.
  for (const name of names) {
    if (!declaration.secrets?.[name]) error("unknown-secret", name, `secret ${name} is not declared`);
    else if (!bindings[name]) error("missing-binding", name, `secret ${name} has no binding`);
    else {
      const problem = bindingProblem(declaration, name, bindings[name]!.binding);
      if (problem) error(problem.code, name, problem.message);
    }
  }
  if (errors.length > 0) throw new ResolutionError(errors);

  for (const name of names) {
    const { binding } = bindings[name]!;
    let value: string | undefined;
    if (binding.cacheEnv !== undefined) {
      const shared = authored.some((other) => other.cacheEnv === binding.cacheEnv && !sameReference(other, binding));
      if (shared) {
        warnings.push({ code: "cache-conflict", severity: "warning", message: `${binding.cacheEnv} is named by different bindings and was ignored`, secret: name });
      } else {
        const cached = variables[binding.cacheEnv];
        if (cached !== undefined && cached.trim() !== "") value = cached;
      }
    }
    if (value === undefined) {
      value = variables[(binding.parameters as { name: string }).name];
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
  if (errors.length > 0) throw new ResolutionError(errors);
  return { secrets, diagnostics: warnings };
}

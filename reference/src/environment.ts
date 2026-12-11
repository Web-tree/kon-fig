// Environment bindings: the declaration maps variables to pointers; present variables form one layer.

import { get, isObject, overlaps, parsePointer, put, type Json, type JsonObject } from "./json";
import { fail, type EnvironmentBinding } from "./types";

/** Targets must be disjoint, so the result cannot depend on the order variables are read in. */
export function checkEnvironmentBindings(bindings: Record<string, EnvironmentBinding>): void {
  const entries = Object.entries(bindings).map(([name, binding]) => ({ name, tokens: parsePointer(binding.pointer) }));
  for (let i = 0; i < entries.length; i++) {
    for (let j = i + 1; j < entries.length; j++) {
      if (overlaps(entries[i]!.tokens, entries[j]!.tokens)) {
        fail("invalid-document", `environment bindings ${entries[i]!.name} and ${entries[j]!.name} target overlapping locations`);
      }
    }
  }
}

export function environmentValues(
  bindings: Record<string, EnvironmentBinding>,
  variables: Record<string, string | undefined>,
): JsonObject {
  const values: JsonObject = {};
  for (const [name, binding] of Object.entries(bindings)) {
    const raw = Object.hasOwn(variables, name) ? variables[name] : undefined;
    if (raw === undefined) continue;
    let value: Json = raw;
    if (binding.encoding === "json") {
      try {
        value = JSON.parse(raw) as Json;
      } catch {
        fail("invalid-value", `environment variable ${name} does not hold JSON`, { pointer: binding.pointer });
      }
    }
    const tokens = parsePointer(binding.pointer);
    let parent = values;
    for (const token of tokens.slice(0, -1)) {
      let next = get(parent, token);
      if (!isObject(next)) {
        next = {};
        put(parent, token, next);
      }
      parent = next as JsonObject;
    }
    put(parent, tokens[tokens.length - 1]!, value);
  }
  return values;
}

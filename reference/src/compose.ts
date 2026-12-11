// Composition: defaults, then each layer's values, pointer operations and bindings, in the order
// given. Operations a layer has no authority for are discarded and reported, never applied.

import {
  comparePointers,
  copy,
  formatPointer,
  get,
  has,
  isObject,
  isPrefix,
  overlaps,
  parsePointer,
  PointerError,
  put,
  valueAt,
  type Json,
  type JsonObject,
} from "./json";
import { fail, type Binding, type Diagnostic, type Layer, type SettingMetadata, type Source } from "./types";

export interface ComposeInput {
  defaults: JsonObject;
  settings?: Record<string, SettingMetadata>;
  /** Declared secret names; a binding for any other name is discarded. Omit to accept every name. */
  secrets?: string[];
  /** Bindings the declaration supplies, which every layer's binding replaces. */
  defaultBindings?: Record<string, Binding>;
  layers: Layer[];
  /** Whether context `a` is `b` or an ancestor of it. Needed only to report context conflicts. */
  isAncestor?: (a: string, b: string) => boolean;
}

export interface Composed {
  values: JsonObject;
  provenance: Record<string, Source>;
  bindings: Record<string, { binding: Binding; source: Source }>;
  diagnostics: Diagnostic[];
}

const sourceOf = (layer: Layer): Source => ({
  scope: layer.scope,
  ...(layer.context !== undefined ? { context: layer.context } : {}),
  ...(layer.profile !== undefined ? { profile: layer.profile } : {}),
});

export function compose(input: ComposeInput): Composed {
  const values = copy(input.defaults);
  const provenance = new Map<string, Source>();
  const bindings: Composed["bindings"] = {};
  const diagnostics: Diagnostic[] = [];
  const meta = Object.entries(input.settings ?? {}).map(([pointer, entry]) => ({ tokens: parsePointer(pointer), entry }));
  const writes: { context: string; tokens: string[] }[] = [];

  const isAtomic = (tokens: string[]) =>
    meta.some((m) => m.entry.atomic && m.tokens.length === tokens.length && isPrefix(m.tokens, tokens));
  const insideAtomic = (tokens: string[]) =>
    meta.some((m) => m.entry.atomic && m.tokens.length < tokens.length && isPrefix(m.tokens, tokens));

  /** Record `source` for every tracked location of `value`: leaves, empty objects and atomic roots. */
  const seed = (value: Json, tokens: string[], source: Source): void => {
    if (isObject(value) && !isAtomic(tokens)) {
      const keys = Object.keys(value);
      if (keys.length === 0 && tokens.length > 0) provenance.set(formatPointer(tokens), source);
      for (const key of keys) seed(value[key] as Json, [...tokens, key], source);
    } else {
      provenance.set(formatPointer(tokens), source);
    }
  };
  const clear = (tokens: string[]): void => {
    const pointer = formatPointer(tokens);
    for (const key of [...provenance.keys()]) if (key === pointer || key.startsWith(`${pointer}/`)) provenance.delete(key);
  };
  /** A non-empty ordinary object is not tracked itself, so drop the entry it had while empty. */
  const untrackAncestors = (tokens: string[]): void => {
    for (let depth = 1; depth < tokens.length; depth++) provenance.delete(formatPointer(tokens.slice(0, depth)));
  };

  /**
   * Why `layer` may not write `tokens`, or null when it may. A write that replaces or removes the
   * location also writes every restricted location beneath it.
   */
  const denied = (layer: Layer, tokens: string[]): "untrusted-source" | "policy-denied" | null => {
    return restricted(layer, meta.filter((m) => overlaps(m.tokens, tokens)).map((m) => m.entry));
  };
  /** Lack of authority is reported before a scope restriction. */
  const restricted = (layer: Layer, applicable: SettingMetadata[]): "untrusted-source" | "policy-denied" | null => {
    if (layer.authority === "shared" && applicable.some((entry) => entry.securitySensitive || entry.personal)) return "untrusted-source";
    if (applicable.some((entry) => entry.allowedScopes && !entry.allowedScopes.includes(layer.scope))) return "policy-denied";
    return null;
  };
  /** As `denied`, for a value merged into an existing object: only restrictions on it and its ancestors count. */
  const deniedMerge = (layer: Layer, tokens: string[]) => restricted(layer, meta.filter((m) => isPrefix(m.tokens, tokens)).map((m) => m.entry));
  const discard = (layer: Layer, code: string, where: { pointer?: string; secret?: string }): void => {
    const what = where.pointer !== undefined ? `the operation at ${where.pointer || "the root"}` : `the binding for ${where.secret}`;
    diagnostics.push({
      code,
      severity: "warning",
      message: `${what} from the ${layer.scope} layer was discarded`,
      ...where,
      layer: sourceOf(layer),
    });
  };
  const wrote = (layer: Layer, tokens: string[]): void => {
    if (layer.context !== undefined) writes.push({ context: layer.context, tokens });
  };

  const setLeaf = (target: JsonObject, key: string, value: Json, tokens: string[], layer: Layer): void => {
    const code = denied(layer, tokens);
    if (code) return discard(layer, code, { pointer: formatPointer(tokens) });
    put(target, key, copy(value));
    clear(tokens);
    untrackAncestors(tokens);
    provenance.set(formatPointer(tokens), sourceOf(layer));
    wrote(layer, tokens);
  };

  const merge = (target: JsonObject, source: JsonObject, tokens: string[], layer: Layer): void => {
    for (const key of Object.keys(source)) {
      const value = source[key] as Json;
      const location = [...tokens, key];
      const lower = get(target, key);
      if (!isObject(value) || isAtomic(location) || Object.keys(value).length === 0) {
        // An empty object merged into an object changes nothing; anywhere else it is a value.
        if (isObject(value) && Object.keys(value).length === 0 && isObject(lower) && !isAtomic(location)) continue;
        setLeaf(target, key, value, location, layer);
      } else if (isObject(lower)) {
        const code = deniedMerge(layer, location);
        if (code) discard(layer, code, { pointer: formatPointer(location) });
        else merge(lower, value, location, layer);
      } else {
        // An object above a non-object, or above nothing: start from an empty object. It only
        // takes effect when at least one of its members is applied.
        const code = lower === undefined ? deniedMerge(layer, location) : denied(layer, location);
        if (code) {
          discard(layer, code, { pointer: formatPointer(location) });
          continue;
        }
        const saved = provenance.get(formatPointer(location));
        provenance.delete(formatPointer(location));
        const fresh: JsonObject = {};
        merge(fresh, value, location, layer);
        if (Object.keys(fresh).length > 0) put(target, key, fresh);
        else if (saved) provenance.set(formatPointer(location), saved);
      }
    }
  };

  const remove = (tokens: string[], layer: Layer): void => {
    let parent: Json = values;
    for (const token of tokens.slice(0, -1)) {
      const next: Json | undefined = get(parent as JsonObject, token);
      if (next === undefined) return;
      if (!isObject(next)) fail("invalid-value", `${formatPointer(tokens)} passes through a value that is not an object`, { pointer: formatPointer(tokens) });
      parent = next as JsonObject;
    }
    const last = tokens[tokens.length - 1]!;
    if (!has(parent as JsonObject, last)) return;
    delete (parent as JsonObject)[last];
    clear(tokens);
    if (tokens.length > 1 && Object.keys(parent as JsonObject).length === 0) {
      provenance.set(formatPointer(tokens.slice(0, -1)), sourceOf(layer));
    }
  };

  const restore = (tokens: string[], layer: Layer): void => {
    const fallback = valueAt(input.defaults, tokens);
    if (fallback === undefined) return remove(tokens, layer);
    let parent: JsonObject = values;
    for (const token of tokens.slice(0, -1)) {
      let next = get(parent, token);
      if (next === undefined) {
        next = {};
        put(parent, token, next);
      } else if (!isObject(next)) {
        fail("invalid-value", `${formatPointer(tokens)} passes through a value that is not an object`, { pointer: formatPointer(tokens) });
      }
      parent = next as JsonObject;
    }
    put(parent, tokens[tokens.length - 1]!, copy(fallback));
    clear(tokens);
    untrackAncestors(tokens);
    seed(fallback, tokens, { scope: "declaration", restoredBy: sourceOf(layer) });
  };

  seed(values, [], { scope: "declaration" });
  for (const name of Object.keys(input.defaultBindings ?? {})) {
    bindings[name] = { binding: copy(input.defaultBindings![name] as unknown as Json) as unknown as Binding, source: { scope: "declaration" } };
  }

  for (const layer of input.layers) {
    merge(values, layer.values ?? {}, [], layer);

    const unset = layer.unset ?? [];
    const useDefault = layer.useDefault ?? [];
    for (const pointer of unset) {
      if (useDefault.includes(pointer)) fail("invalid-document", `${pointer} is in both unset and useDefault`, { pointer });
    }
    const operations = [
      ...unset.map((pointer) => ({ pointer, restore: false })),
      ...useDefault.map((pointer) => ({ pointer, restore: true })),
    ].sort((a, b) => comparePointers(a.pointer, b.pointer));
    for (const operation of operations) {
      let tokens: string[];
      try {
        tokens = parsePointer(operation.pointer);
      } catch (error) {
        if (error instanceof PointerError) fail("invalid-document", error.message, { pointer: operation.pointer });
        throw error;
      }
      if (tokens.length === 0) fail("invalid-document", "a pointer operation cannot target the root", { pointer: "" });
      if (insideAtomic(tokens)) {
        fail("invalid-value", `${operation.pointer} is inside an atomic object, which changes only as a whole`, { pointer: operation.pointer });
      }
      const code = denied(layer, tokens);
      if (code) {
        discard(layer, code, { pointer: operation.pointer });
        continue;
      }
      if (operation.restore) restore(tokens, layer);
      else remove(tokens, layer);
      wrote(layer, tokens);
    }

    for (const name of Object.keys(layer.bindings ?? {})) {
      const binding = layer.bindings![name]!;
      if (layer.authority === "shared") discard(layer, "untrusted-source", { secret: name });
      else if (input.secrets && !input.secrets.includes(name)) discard(layer, "unknown-secret", { secret: name });
      else if (binding === null) delete bindings[name];
      else bindings[name] = { binding: copy(binding as unknown as Json) as unknown as Binding, source: sourceOf(layer) };
    }
  }

  // Unrelated contexts writing the same place: reported once per pair and outermost location.
  const related = input.isAncestor ?? (() => false);
  const seen = new Set<string>();
  for (let i = 0; i < writes.length; i++) {
    for (let j = i + 1; j < writes.length; j++) {
      const a = writes[i]!;
      const b = writes[j]!;
      if (a.context === b.context || related(a.context, b.context) || related(b.context, a.context)) continue;
      if (!overlaps(a.tokens, b.tokens)) continue;
      const pointer = formatPointer(a.tokens.length <= b.tokens.length ? a.tokens : b.tokens);
      const key = `${a.context}\n${b.context}\n${pointer}`;
      if (seen.has(key)) continue;
      seen.add(key);
      diagnostics.push({
        code: "context-conflict",
        severity: "warning",
        message: `contexts ${a.context} and ${b.context} both write ${pointer}; ${b.context} is later in the chain and wins`,
        pointer,
        contexts: [a.context, b.context],
      });
    }
  }

  return {
    values,
    provenance: Object.fromEntries([...provenance].sort(([a], [b]) => comparePointers(a, b))),
    bindings,
    diagnostics,
  };
}

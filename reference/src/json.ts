// JSON values and RFC 6901 pointers, handled without prototype semantics: every object is read
// through own properties and written with defineProperty, so a key such as "__proto__" is data.

export type Json = null | boolean | number | string | Json[] | JsonObject;
export interface JsonObject {
  [key: string]: Json;
}

export const isObject = (value: unknown): value is JsonObject =>
  typeof value === "object" && value !== null && !Array.isArray(value);

export const has = (object: JsonObject, key: string): boolean => Object.hasOwn(object, key);

export const get = (object: JsonObject, key: string): Json | undefined =>
  Object.hasOwn(object, key) ? object[key] : undefined;

export function put(object: JsonObject, key: string, value: Json): void {
  Object.defineProperty(object, key, { value, enumerable: true, writable: true, configurable: true });
}

export function copy<T extends Json>(value: T): T {
  if (Array.isArray(value)) return value.map(copy) as T;
  if (isObject(value)) {
    const out: JsonObject = {};
    for (const key of Object.keys(value)) put(out, key, copy(value[key] as Json));
    return out as T;
  }
  return value;
}

export function equal(a: Json | undefined, b: Json | undefined): boolean {
  if (a === undefined || b === undefined) return a === b;
  if (Array.isArray(a)) return Array.isArray(b) && a.length === b.length && a.every((item, i) => equal(item, b[i]));
  if (isObject(a)) {
    if (!isObject(b)) return false;
    const keys = Object.keys(a);
    return keys.length === Object.keys(b).length && keys.every((key) => has(b, key) && equal(a[key], b[key]));
  }
  return a === b;
}

export class PointerError extends Error {}

/** Reference tokens of a pointer. The root pointer "" has none. */
export function parsePointer(pointer: string): string[] {
  if (pointer === "") return [];
  if (!pointer.startsWith("/") || /~(?![01])/.test(pointer)) throw new PointerError(`invalid JSON Pointer ${JSON.stringify(pointer)}`);
  return pointer
    .slice(1)
    .split("/")
    .map((token) => token.replace(/~1/g, "/").replace(/~0/g, "~"));
}

export const formatPointer = (tokens: string[]): string =>
  tokens.map((token) => `/${token.replace(/~/g, "~0").replace(/\//g, "~1")}`).join("");

/** Whether `a` is `b` or an ancestor of it, by reference tokens. */
export const isPrefix = (a: string[], b: string[]): boolean => a.length <= b.length && a.every((token, i) => token === b[i]);

export const overlaps = (a: string[], b: string[]): boolean => isPrefix(a, b) || isPrefix(b, a);

/** The value at `tokens`, or undefined when a step is absent or passes through a non-object. */
export function valueAt(root: Json, tokens: string[]): Json | undefined {
  let current: Json | undefined = root;
  for (const token of tokens) {
    if (!isObject(current)) return undefined;
    current = get(current, token);
  }
  return current;
}

/** Pointer order for a layer's operations: fewest tokens first, then code-point order of the text. */
export function comparePointers(a: string, b: string): number {
  const depth = parsePointer(a).length - parsePointer(b).length;
  if (depth !== 0) return depth;
  const x = [...a];
  const y = [...b];
  for (let i = 0; i < Math.min(x.length, y.length); i++) {
    const d = x[i]!.codePointAt(0)! - y[i]!.codePointAt(0)!;
    if (d !== 0) return d;
  }
  return x.length - y.length;
}

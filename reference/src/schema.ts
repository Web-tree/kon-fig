// Structural validation with JSON Schema 2020-12, and the relaxed form used for defaults and for
// one layer's values: `required`, `dependentRequired` and `minProperties` are dropped wherever the
// schema describes the object's own structure, and kept under conditions and alternatives.

import Ajv2020, { type ErrorObject, type ValidateFunction } from "ajv/dist/2020";
import { copy, formatPointer, isObject, parsePointer, PointerError, put, type Json, type JsonObject } from "./json";
import { fail, ResolutionError, type Diagnostic } from "./types";

// Where subschemas sit. Anything else under a schema object is data or an annotation, not a schema.
const MAPS = ["properties", "patternProperties", "$defs", "definitions", "dependentSchemas"];
const LISTS = ["allOf", "anyOf", "oneOf", "prefixItems"];
const SINGLES = ["additionalProperties", "items", "contains", "propertyNames", "if", "then", "else", "not", "unevaluatedItems", "unevaluatedProperties", "contentSchema"];
// Of those, the positions that describe the object's own structure and so stay relaxed.
const RELAXED_MAPS = ["properties", "patternProperties"];
const RELAXED_LISTS = ["allOf"];
const RELAXED_SINGLES = ["additionalProperties", "then", "else"];
const UNSUPPORTED = ["$id", "$anchor", "$dynamicRef", "$dynamicAnchor", "$recursiveRef", "$recursiveAnchor"];

// Keywords whose object or array value is data to validate against. Any other keyword with such a
// value is an annotation (`examples`, an `x-` keyword): it cannot affect validation, and is left
// out of what the validator compiles so that nothing inside it is mistaken for a schema.
const DATA = ["enum", "const", "default", "required", "dependentRequired", "type"];
const isAnnotation = (key: string, value: Json) => (isObject(value) || Array.isArray(value)) && !DATA.includes(key);

/** The requirement keywords of a relaxed position, renamed so that a failure is recognised by its keyword. */
const REQUIRED = "konfigRequired";
const DEPENDENT_REQUIRED = "konfigDependentRequired";

/** Applies `visit` to every subschema directly under `node`. */
function eachSubschema(node: JsonObject, visit: (child: Json, keyword: string) => void): void {
  for (const key of Object.keys(node)) {
    const value = node[key] as Json;
    if (MAPS.includes(key) && isObject(value)) for (const name of Object.keys(value)) visit(value[name] as Json, key);
    else if (LISTS.includes(key) && Array.isArray(value)) for (const item of value) visit(item, key);
    else if (SINGLES.includes(key)) visit(value, key);
  }
}

function refPointer(ref: Json): string {
  if (typeof ref !== "string" || !/^#(\/.*)?$/.test(ref)) return fail("invalid-schema", `only local JSON Pointer references are supported, not ${JSON.stringify(ref)}`);
  try {
    const pointer = decodeURIComponent(ref.slice(1));
    parsePointer(pointer);
    return pointer;
  } catch (error) {
    if (error instanceof URIError || error instanceof PointerError) return fail("invalid-schema", `${JSON.stringify(ref)} is not a valid reference`);
    throw error;
  }
}

/** Whether a pointer into a schema reaches a schema: every step goes through a keyword that holds one. */
function isSchemaLocation(pointer: string): boolean {
  const tokens = parsePointer(pointer);
  for (let i = 0; i < tokens.length; i++) {
    const key = tokens[i]!;
    if (MAPS.includes(key) || LISTS.includes(key)) {
      if (++i >= tokens.length) return false;
    } else if (!SINGLES.includes(key)) return false;
  }
  return true;
}

function checkSupported(schema: Json, root: boolean): void {
  if (!isObject(schema)) return;
  for (const key of Object.keys(schema)) {
    if (UNSUPPORTED.includes(key) && !(root && key === "$id")) fail("invalid-schema", `${key} is not supported in format 1`);
    if (key === "$ref" && !isSchemaLocation(refPointer(schema[key] as Json))) {
      fail("invalid-schema", `${JSON.stringify(schema[key])} does not point at a schema`);
    }
  }
  eachSubschema(schema, (child) => checkSupported(child, false));
}

/** The schema at a pointer into a schema document, walking arrays by index as well as objects. */
function schemaAt(root: Json, pointer: string): Json | undefined {
  let current: Json | undefined = root;
  for (const token of parsePointer(pointer)) {
    if (Array.isArray(current)) current = /^(0|[1-9][0-9]*)$/.test(token) ? current[Number(token)] : undefined;
    else if (isObject(current)) current = Object.hasOwn(current, token) ? current[token] : undefined;
    else return undefined;
  }
  return current;
}

const escapeToken = (token: string) => token.replace(/~/g, "~0").replace(/\//g, "~1");

/**
 * A schema equivalent to `schema`, rebuilt so that positions are explicit:
 * - the untouched original sits under one generated `$defs` entry, and every reference from a
 *   strict position points into it;
 * - every subschema in a relaxed position is inline or in its own generated `$defs` entry, where
 *   `required` and `dependentRequired` are renamed (or, with `strip`, dropped along with
 *   `minProperties`).
 */
export function positioned(schema: JsonObject, strip: boolean): JsonObject {
  const taken = new Set(isObject(schema.$defs) ? Object.keys(schema.$defs) : []);
  let counter = 0;
  const fresh = (): string => {
    let name: string;
    do name = `konfig-position-${counter++}`;
    while (taken.has(name));
    return name;
  };
  const original = fresh();
  const strictRef = (ref: Json) => (refPointer(ref), `#/$defs/${escapeToken(original)}${(ref as string).slice(1)}`);

  /** A strict-position schema: unchanged except that its references point into the original copy. */
  const strict = (node: Json): Json => {
    if (!isObject(node)) return node;
    const out: JsonObject = {};
    for (const key of Object.keys(node)) {
      const value = node[key] as Json;
      if (key === "$ref") out[key] = strictRef(value);
      else if (MAPS.includes(key) && isObject(value)) {
        const mapped: JsonObject = {};
        for (const name of Object.keys(value)) put(mapped, name, strict(value[name] as Json));
        out[key] = mapped;
      } else if (LISTS.includes(key) && Array.isArray(value)) out[key] = value.map(strict);
      else if (SINGLES.includes(key)) out[key] = strict(value);
      else if (!isAnnotation(key, value)) out[key] = copy(value);
    }
    return out;
  };

  const defs: JsonObject = {};
  const names = new Map<string, string>();
  const nameFor = (pointer: string): string => {
    let name = names.get(pointer);
    if (name === undefined) {
      name = fresh();
      names.set(pointer, name);
      const target = schemaAt(schema, pointer);
      if (target === undefined) fail("invalid-schema", `$ref #${pointer} names nothing`);
      defs[name] = {}; // reserved before the walk, so a recursive schema terminates
      defs[name] = relaxed(target as Json, pointer === "");
    }
    return name;
  };
  const relaxed = (node: Json, root: boolean): Json => {
    if (!isObject(node)) return node; // boolean schemas
    const out: JsonObject = {};
    for (const key of Object.keys(node)) {
      const value = node[key] as Json;
      if (root && key === "$defs") continue;
      if (key === "required" || key === "dependentRequired") {
        if (!strip) out[key === "required" ? REQUIRED : DEPENDENT_REQUIRED] = copy(value);
      } else if (key === "minProperties") {
        if (!strip) out[key] = value;
      } else if (key === "$ref") out[key] = `#/$defs/${escapeToken(nameFor(refPointer(value)))}`;
      else if (RELAXED_MAPS.includes(key) && isObject(value)) {
        const mapped: JsonObject = {};
        for (const name of Object.keys(value)) put(mapped, name, relaxed(value[name] as Json, false));
        out[key] = mapped;
      } else if (RELAXED_LISTS.includes(key) && Array.isArray(value)) out[key] = value.map((item) => relaxed(item, false));
      else if (RELAXED_SINGLES.includes(key)) out[key] = relaxed(value, false);
      else if (MAPS.includes(key) && isObject(value)) {
        const mapped: JsonObject = {};
        for (const name of Object.keys(value)) put(mapped, name, strict(value[name] as Json));
        out[key] = mapped;
      } else if (LISTS.includes(key) && Array.isArray(value)) out[key] = value.map(strict);
      else if (SINGLES.includes(key)) out[key] = strict(value);
      else if (!isAnnotation(key, value)) out[key] = copy(value);
    }
    return out;
  };

  const result = relaxed(schema, true) as JsonObject;
  // The original keeps its own `$defs`, so references inside it still resolve once retargeted.
  const whole = strict(schema) as JsonObject;
  delete whole.$schema;
  delete whole.$id;
  const all: JsonObject = {};
  put(all, original, whole);
  for (const name of Object.keys(defs)) put(all, name, defs[name] as Json);
  result.$defs = all;
  return result;
}

export interface Validator {
  /** Full validation: `missing-value` for absent required properties, `invalid-value` for the rest. */
  full(value: Json): Diagnostic[];
  /** Relaxed validation, for defaults and for one layer's values. */
  relaxed(value: Json): Diagnostic[];
}

type KeywordFunction = ((schema: unknown, data: unknown) => boolean) & { errors?: Partial<ErrorObject>[] };

function newAjv(): Ajv2020 {
  // `ownProperties` keeps names such as "constructor" and "toString" from being found on the prototype.
  const ajv = new Ajv2020({ allErrors: true, strict: false, validateFormats: false, ownProperties: true });
  const required: KeywordFunction = (names, data) => {
    const missing = (names as string[]).filter((name) => !Object.hasOwn(data as object, name));
    required.errors = missing.map((name) => ({ keyword: REQUIRED, message: `must have required property '${name}'`, params: { missingProperty: name } }));
    return missing.length === 0;
  };
  const dependent: KeywordFunction = (map, data) => {
    const missing: string[] = [];
    for (const [name, needed] of Object.entries(map as Record<string, string[]>)) {
      if (Object.hasOwn(data as object, name)) missing.push(...needed.filter((one) => !Object.hasOwn(data as object, one)));
    }
    dependent.errors = missing.map((name) => ({ keyword: DEPENDENT_REQUIRED, message: `must have property '${name}'`, params: { missingProperty: name } }));
    return missing.length === 0;
  };
  ajv.addKeyword({ keyword: REQUIRED, type: "object", schemaType: "array", validate: required, errors: true });
  ajv.addKeyword({ keyword: DEPENDENT_REQUIRED, type: "object", schemaType: "object", validate: dependent, errors: true });
  return ajv;
}

export function compileSchema(schema: JsonObject): ValidateFunction {
  try {
    return newAjv().compile(schema);
  } catch (error) {
    if (error instanceof ResolutionError) throw error;
    return fail("invalid-schema", (error as Error).message);
  }
}

export function compileValidator(schema: JsonObject): Validator {
  if (schema.$schema !== "https://json-schema.org/draft/2020-12/schema") {
    fail("unsupported-format", "the structural schema must declare JSON Schema Draft 2020-12");
  }
  checkSupported(schema, true);
  const exact = compileSchema(positioned(schema, false));
  const relaxed = compileSchema(positioned(schema, true));

  const report = (errors: ErrorObject[] | null | undefined): Diagnostic[] => {
    const out: Diagnostic[] = [];
    const seen = new Set<string>();
    const add = (code: string, pointer: string, message: string) => {
      if (seen.has(`${code} ${pointer}`)) return;
      seen.add(`${code} ${pointer}`);
      out.push({ code, severity: "error", message, pointer });
    };
    for (const error of errors ?? []) {
      // The validator adds a summary error for a failed `then` or `else`; the failures inside it are already listed.
      if (error.keyword === "if") continue;
      if (error.keyword === REQUIRED || error.keyword === DEPENDENT_REQUIRED) {
        const pointer = formatPointer([...parsePointer(error.instancePath), (error.params as { missingProperty: string }).missingProperty]);
        add("missing-value", pointer, `${pointer} is required and has no value`);
      } else {
        add("invalid-value", error.instancePath, `${error.instancePath || "the configuration"} ${error.message ?? "is invalid"}`);
      }
    }
    return out;
  };

  const run = (validate: ValidateFunction, value: Json): Diagnostic[] => {
    try {
      return validate(value) ? [] : report(validate.errors);
    } catch (error) {
      // A value or schema nested deeper than the validator can walk.
      if (error instanceof RangeError) return [{ code: "invalid-value", severity: "error", message: "the configuration is nested too deeply to validate", pointer: "" }];
      throw error;
    }
  };
  return { full: (value) => run(exact, value), relaxed: (value) => run(relaxed, value) };
}

// Structural validation with JSON Schema 2020-12, and the relaxed form used for defaults and for
// one layer's values: `required`, `dependentRequired` and `minProperties` are dropped wherever the
// schema describes the object's own structure, and kept under conditions and alternatives.

import Ajv2020, { type ErrorObject, type ValidateFunction } from "ajv/dist/2020";
import { copy, formatPointer, isObject, parsePointer, valueAt, type Json, type JsonObject } from "./json";
import { fail, type Diagnostic } from "./types";

const RELAXED_KEYWORDS = ["required", "dependentRequired", "minProperties"];
/** Keywords whose subschemas keep the relaxed position: each maps to how its children are reached. */
const MAP_KEYWORDS = ["properties", "patternProperties"];
const LIST_KEYWORDS = ["allOf"];
const SINGLE_KEYWORDS = ["additionalProperties", "then", "else"];
const UNSUPPORTED = ["$id", "$anchor", "$dynamicRef", "$dynamicAnchor", "$recursiveRef", "$recursiveAnchor"];

function checkSupported(schema: Json, root: boolean): void {
  if (Array.isArray(schema)) return schema.forEach((item) => checkSupported(item, false));
  if (!isObject(schema)) return;
  for (const key of Object.keys(schema)) {
    if (UNSUPPORTED.includes(key) && !(root && key === "$id")) fail("invalid-schema", `${key} is not supported in format 1`);
    if (key === "$ref" && (typeof schema[key] !== "string" || !/^#(\/.*)?$/.test(schema[key] as string))) {
      fail("invalid-schema", `only local JSON Pointer references are supported, not ${JSON.stringify(schema[key])}`);
    }
    // A property named like a keyword is data, not a keyword: `properties` holds names, not schemas.
    if (key === "properties" || key === "patternProperties" || key === "$defs" || key === "dependentSchemas") {
      if (isObject(schema[key])) for (const child of Object.values(schema[key] as JsonObject)) checkSupported(child as Json, false);
    } else if (!["enum", "const", "default", "examples", "required", "dependentRequired"].includes(key)) {
      checkSupported(schema[key] as Json, false);
    }
  }
}

const PREFIX = "konfig-position-";

/**
 * A schema equivalent to `schema` in which every subschema in a relaxed position lives either
 * inline or in a generated `$defs` entry, and, when `strip` is set, has lost the relaxed keywords.
 * With `strip` unset the result validates exactly as the original, which lets a failure of one of
 * those keywords be recognised by where it sits.
 */
export function positioned(schema: JsonObject, strip: boolean): JsonObject {
  const defs: JsonObject = {};
  const names = new Map<string, string>();
  const existing = isObject(schema.$defs) ? Object.keys(schema.$defs) : [];
  const nameFor = (pointer: string): string => {
    let name = names.get(pointer);
    if (name === undefined) {
      let n = names.size;
      do name = `${PREFIX}${n++}`;
      while (existing.includes(name));
      names.set(pointer, name);
      const target = pointer === "" ? schema : valueAt(schema, parsePointer(pointer));
      if (target === undefined) fail("invalid-schema", `$ref #${pointer} names nothing`);
      defs[name] = {}; // reserved before the walk, so a recursive schema terminates
      defs[name] = walk(target as Json, pointer === "");
    }
    return name;
  };
  const walk = (node: Json, root: boolean): Json => {
    if (!isObject(node)) return node; // boolean schemas
    const out: JsonObject = {};
    for (const key of Object.keys(node)) {
      const value = node[key] as Json;
      if (strip && RELAXED_KEYWORDS.includes(key)) continue;
      if (root && key === "$defs") continue;
      if (key === "$ref") out[key] = `#/$defs/${nameFor(decodeURIComponent((value as string).slice(1)))}`;
      else if (MAP_KEYWORDS.includes(key) && isObject(value)) {
        const mapped: JsonObject = {};
        for (const name of Object.keys(value)) Object.defineProperty(mapped, name, { value: walk(value[name] as Json, false), enumerable: true, writable: true, configurable: true });
        out[key] = mapped;
      } else if (LIST_KEYWORDS.includes(key) && Array.isArray(value)) out[key] = value.map((item) => walk(item, false));
      else if (SINGLE_KEYWORDS.includes(key)) out[key] = walk(value, false);
      else out[key] = copy(value);
    }
    return out;
  };
  const result = walk(schema, true) as JsonObject;
  // Strict positions still refer to the original definitions, which are kept as they were.
  result.$defs = { ...(isObject(schema.$defs) ? copy(schema.$defs) : {}), ...defs };
  return result;
}

/** Whether a failing keyword at `schemaPath` sits in a relaxed position. */
function inRelaxedPosition(schemaPath: string): boolean {
  const tokens = parsePointer(decodeURIComponent(schemaPath.replace(/^#/, "")));
  let i = 0;
  if (tokens[0] === "$defs") {
    if (!tokens[1]?.startsWith(PREFIX)) return false;
    i = 2;
  }
  for (; i < tokens.length - 1; i++) {
    const key = tokens[i]!;
    if (MAP_KEYWORDS.includes(key) || LIST_KEYWORDS.includes(key)) i++;
    else if (!SINGLE_KEYWORDS.includes(key)) return false;
  }
  return i === tokens.length - 1;
}

export interface Validator {
  /** Full validation: `missing-value` for absent required properties, `invalid-value` for the rest. */
  full(value: Json): Diagnostic[];
  /** Relaxed validation, for defaults and for one layer's values. */
  relaxed(value: Json): Diagnostic[];
}

const newAjv = () => new Ajv2020({ allErrors: true, strict: false, validateFormats: false });

export function compileSchema(schema: JsonObject): ValidateFunction {
  try {
    return newAjv().compile(schema);
  } catch (error) {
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

  const report = (errors: ErrorObject[] | null | undefined, classify: boolean): Diagnostic[] => {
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
      const missing = (error.params as { missingProperty?: string }).missingProperty;
      if (classify && (error.keyword === "required" || error.keyword === "dependentRequired") && missing !== undefined && inRelaxedPosition(error.schemaPath)) {
        const pointer = formatPointer([...parsePointer(error.instancePath), missing]);
        add("missing-value", pointer, `${pointer} is required and has no value`);
      } else {
        add("invalid-value", error.instancePath, `${error.instancePath || "the configuration"} ${error.message ?? "is invalid"}`);
      }
    }
    return out;
  };

  return {
    full: (value) => (exact(value) ? [] : report(exact.errors, true)),
    relaxed: (value) => (relaxed(value) ? [] : report(relaxed.errors, false)),
  };
}

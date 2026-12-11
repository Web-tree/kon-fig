---
title: "Documents and schemas"
description: "Envelope and structural validation"
---

# Documents and schemas

## Layer document

A layer document contains the formatVersion, componentId, schemaVersion, values, and optionally unset pointers, default restorations and secret bindings. Metadata never merges into application values.

```json
{
  "formatVersion": 1,
  "componentId": "org.example.cli",
  "schemaVersion": 2,
  "values": {"server": {"port": 8080, "proxy": null}},
  "unset": ["/server/legacyEndpoint"],
  "useDefault": ["/server/timeout"]
}
```

| Member | Meaning |
| --- | --- |
| `values` | Values this layer sets; literal null is a value |
| `unset` | Pointers to remove, so that nothing is inherited there, not even the declaration default |
| `useDefault` | Pointers to put back to the declaration default, ignoring every lower layer |
| `bindings` | Provider references for logical secrets; see [secrets](secrets.md) |

See [layer schema](../../schemas/layer.schema.json). Empty values are allowed. Unknown top-level properties MUST fail in format 1. The same pointer MUST NOT appear in both `unset` and `useDefault`. A shared document MUST NOT contain literal secrets or personal-only fields. A schema cannot detect arbitrary secrets hidden in ordinary strings; publishers and operators must classify sensitive fields correctly.

## Declaration

The trusted declaration defines component ID, schema version, structural schema, defaults, per-path metadata, logical secret requirements, environment bindings and selectable profiles.

```json
{
  "formatVersion": 1,
  "id": "org.example.cli",
  "schemaVersion": 2,
  "schema": {
    "$schema": "https://json-schema.org/draft/2020-12/schema",
    "type": "object",
    "properties": {"port": {"type": "integer", "minimum": 1}},
    "required": ["port"],
    "additionalProperties": false
  },
  "defaults": {"port": 8080},
  "profiles": ["development", "production"]
}
```

See [declaration schema](../../schemas/declaration.schema.json). The structural schema uses JSON Schema Draft 2020-12: it MUST declare that dialect in `$schema` and MUST have `type: object` at its root. Full validation is required for the core profile; format is annotation-only unless a supported assertion vocabulary is declared. Format 1 supports `$ref` only as a JSON Pointer fragment into the same schema (`#` or `#/…`) that points at a schema, that is, a location reached through schema-holding keywords (`$defs` and its older spelling `definitions` included); `$anchor`, `$dynamicRef`, `$dynamicAnchor` and `$id` in a subschema are unsupported. Unsupported vocabularies, unsupported keywords of this kind and unresolved references MUST fail. A keyword the dialect does not define is an annotation: its value is never read as a schema, whatever it contains. Schema annotations never materialize defaults; the separate defaults object does.

Conditional requirements use the schema's own keywords (`if`/`then`/`else`, `dependentRequired`, `dependentSchemas`); format 1 adds no condition language of its own.

Secrets are declared separately and never embedded in values or defaults.

### Defaults and relaxed validation

A declaration default may be partial: the effective result must satisfy the full schema, the defaults alone need not. The same holds for one layer's values. Both are checked by **relaxed validation**: validation against the schema with the keywords `required`, `dependentRequired` and `minProperties` removed from

- the root schema, and
- every subschema reached from an already relaxed schema through `properties`, `patternProperties`, `additionalProperties`, `allOf`, `then`, `else`, or a `$ref` in one of those positions.

Subschemas in any other position — under `if`, `not`, `anyOf`, `oneOf`, `items`, `prefixItems`, `contains`, `dependentSchemas`, `propertyNames` and the `unevaluated` keywords — are left unchanged. Conditions are therefore still evaluated honestly, and arrays are checked whole because an array replaces the one beneath it.

A declaration whose defaults fail relaxed validation is invalid (`invalid-schema`). A management implementation MUST refuse to persist a layer whose values fail it (`invalid-value`). Resolution does not apply it to individual layers; it validates the effective document in full.

Relaxed validation cannot accept every partial document of every schema: a schema that tells branches apart by `required` inside `oneOf` stays strict there. Authors who need partial layers in such a place should put the discriminating condition under `if`.

### Setting metadata

`settings` maps RFC 6901 JSON Pointers to metadata. A pointer identifies an object property in the configuration, not an array element and not a location in the schema. Pointers are not checked against the schema; metadata whose pointer passes through an array or scalar in a given document does not apply there.

| Property | Meaning |
| --- | --- |
| `description` | Text for people and editors |
| `allowedScopes` | The only scopes that may write this location |
| `recommendedScope` | Where an editor should offer to store it; advisory |
| `personal` | The person's own answer: only a privileged layer may write it, and exports omit it |
| `securitySensitive` | A location whose value decides where data or secrets go; only privileged sources may write it |
| `atomic` | An object here replaces the lower object whole instead of merging |
| `pathKind`, `pathBase`, `pathMustExist` | The value is a [file or folder path](files.md#file-and-folder-values) |

Rules:

- A restriction (`allowedScopes`, `personal`, `securitySensitive`) on a location applies to all its descendants. Metadata on a descendant can narrow it and cannot widen it: the scopes allowed at a location are the intersection of every `allowedScopes` on it and its ancestors.
- A layer operation writes a location when it sets, removes or restores a value there, or replaces, removes or restores an ancestor of it. Replacing or removing an object therefore counts as writing every restricted location beneath it. Declaration defaults are not layer operations and are not restricted.
- An operation a scope is not allowed to make is discarded and reported, never applied; see [authority](security.md#baseline-policy). When a restriction on a location excludes the scope, an object merged into that location is discarded there as a whole.
- `atomic` applies at its exact location. Unset and default-restoration pointers MUST NOT target a strict descendant of an atomic location: an atomic object changes only as a whole.
- `recommendedScope` never overrides policy. A declaration is invalid if a `recommendedScope` is excluded by the `allowedScopes` that apply to it, or is `context-shared` or `project-shared` for a location that is `personal` or `securitySensitive`.
- Unknown properties in metadata MUST fail.

### Extensions

`extensions` maps a reverse-domain identifier to data for one integration, such as an agent adapter's onboarding actions. A resolver ignores extensions it does not know and MUST NOT let them change resolution. A declaration lists in `requiredExtensions` those a resolver must understand; an unknown required extension MUST fail with `unsupported-format`. Extension data is not executable merely by being present: running anything it names needs the same approval as any other executable content.

### Accepting a declaration

Before accepting a declaration an implementation MUST validate its envelope, its structural schema (dialect, references, vocabularies), its metadata rules, its environment bindings, the relaxed validity of its defaults, and each `requiredWhen` schema.

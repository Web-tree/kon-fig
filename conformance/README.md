# Initial conformance vectors

Each file is a JSON array of cases. Every case has an id and either expected effective values or a stable error code from [resolution diagnostics](../docs/specification/resolution.md). Compare JSON structures independent of object member order. scripts/schema-patterns.test.ts checks project-id.json against the schema patterns. Do not execute providers in these fixtures.

| File | Covers | Case fields |
| --- | --- | --- |
| composition.json | Merge, unset, null, atomic objects and pointer escaping | defaults, optional atomic pointers, layers |
| environment.json | Environment bindings: encodings, missing and empty variables, overlapping targets | defaults, environment (the declaration's environment map), variables (the process environment), optional layers |
| schema-version.json | Exact layer/declaration schema-version matching | declarationSchemaVersion, defaults, layers with schemaVersion |
| project-id.json | Project-ID grammar and its storage location | projectId; expectedPath relative to components/<component-id>/ |

Layers are operation fragments ordered lowest to highest, not full envelopes; the runner supplies a valid declaration/envelope and an authorized test context. Where a case omits schemaVersion, the runner uses the declaration's. Environment bindings form one layer above all authored layers.

These vectors are an initial subset, not a complete conformance suite. See [conformance requirements](../docs/specification/conformance.md).

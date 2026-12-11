# Schemas

JSON Schema Draft 2020-12 for the document envelopes.

| File | Document |
| --- | --- |
| declaration.schema.json | Component declaration |
| layer.schema.json | Layer: values, unset, default restorations, bindings |
| bindings.schema.json | One secret binding, with the parameters of the standard providers |
| context.schema.json | Context, shared definition |
| context-personal.schema.json | Context, personal definition |
| context-order.schema.json | Order list of contexts |
| project.schema.json | Project manifest |
| edit.schema.json | Input of an edit in the CLI binding |
| schema-snapshot.schema.json | Schema snapshot kept beside a layer |

The normative prose additionally constrains what a schema cannot express: duplicate keys, safe numbers, pointer traversal, a pointer listed under both `unset` and `useDefault`, non-overlapping environment binding targets, layer/declaration schema-version equality, storage-path containment, glob pattern validity, metadata consistency, relaxed validity of defaults, trust, identity registration and effective schema validation. The registry and operator policy have no serialization in this draft. Schemas are not yet published at a permanent domain.

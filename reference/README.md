# Reference resolver

A small TypeScript implementation of the pure parts of the specification, written to run the [conformance fixtures](../conformance/README.md). It keeps the fixtures honest: a fixture that the prose does not actually imply tends to show up as a case that cannot be implemented cleanly.

It is not a product and not a certified implementation. There is no CLI, no package and no storage: everything it resolves is handed to it as data.

## What it covers

| Area | Module |
| --- | --- |
| Composition: values, unset, default restoration, atomic objects, provenance, context conflicts | `src/compose.ts` |
| Authority and scope restrictions, discarded operations | `src/compose.ts` |
| Environment bindings | `src/environment.ts` |
| Context rules, glob patterns, remote normalization, chain order, association | `src/contexts.ts` |
| Structural validation, relaxed validation, missing values | `src/schema.ts` |
| Secret readiness, the `env` provider, `cacheEnv`, the session variable and binding keys | `src/secrets.ts` |
| Path settings, lexically | `src/paths.ts` |
| The pipeline: declaration acceptance, layer order, profiles, schema versions, load and inspect | `src/resolve.ts` |

## What it leaves out

- The Filesystem profile: discovery, storage layout, ownership checks, symlinks and whether a path exists. Layers and workspace facts are inputs.
- Every provider except `env`.
- The Management profile: editing, journal, migration, import and export.
- The CLI binding.
- Duplicate-key and number-range checks on raw JSON text; it receives parsed values.
- Windows paths.

Structural validation uses [Ajv](https://ajv.js.org) for JSON Schema 2020-12, with `format` as annotation only.

## Running

```sh
bun install
bun test          # fixtures and repository checks
bun run typecheck
```

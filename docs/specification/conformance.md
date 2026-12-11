---
title: "Conformance"
description: "Implementation profiles and release gates"
---

# Conformance

## Claims

A conformance claim MUST name the exact specification version and profiles implemented. The draft defines the following profiles:

- Core: data model, identity inputs, deterministic scope and context ordering, composition, authority, schema validation, readiness, provenance and diagnostics.
- Filesystem: Core plus discovery, paths and storage conventions.
- Secrets: Core plus policy enforcement, atomic bindings, authorized resolution, the session cache rules and the `env` and `file` providers.
- Management: Filesystem plus edits, journal, context and project management, migration, conflict detection and import/export.
- CLI: the [command-line binding](cli.md) of the profiles an implementation claims.

A profile does not imply support for every optional provider or integration. No implementation has been certified. Implementations must document resource limits and platform deviations.

## Test vectors

The [fixture collection](../../conformance/README.md) is implementation-independent. The fixtures exercise composition, environment bindings, schema-version matching, project-ID storage mapping, context matching and order, remote normalization, profiles, authority, relaxed validation and secret readiness. Before a stable release, fixtures MUST also cover malformed JSON, numeric boundaries, schema dialects, identity spoofing, path containment, provider timeout and output leakage, concurrent writes and migration.

The repository's [reference resolver](../../reference/README.md) runs every fixture. It exists to keep the fixtures honest; it is not a certified implementation, and passing the same fixtures with an independent implementation is the evidence that counts.

## Release gate

A stable standard requires schemas and normative prose to agree, complete positive and negative vectors for each required feature, two independently developed resolvers that pass the same fixture revision, at least one real non-agent consumer, and an adversarial security review. A release records the specification, fixture and implementation revisions the evidence was gathered with. Cross-platform claims require relevant OS testing. Passing only the initial fixtures is insufficient for a full conformance claim.

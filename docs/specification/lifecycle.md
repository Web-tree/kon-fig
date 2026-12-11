---
title: "Lifecycle and migration"
description: "Safe updates, compatibility and portability"
---

# Lifecycle and migration

## Editing

An edit names its scope explicitly and, where relevant, its context and profile. It consists of operations on locations:

| Operation | Result in the layer document |
| --- | --- |
| Set | The value, including literal null, in `values` |
| Unset | The pointer in `unset`; nothing is inherited there |
| Restore default | The pointer in `useDefault`; the declaration default applies there |
| Reset | Whatever the layer authored at the location is removed; lower layers show through |
| Bind, unbind, suppress | A binding, its removal, or a null binding in `bindings` |

Before persisting, a management implementation MUST:

- check the proposed document against the [layer schema](../../schemas/layer.schema.json) and apply [relaxed validation](documents.md#defaults-and-relaxed-validation) to its values;
- refuse any operation that resolution would discard for the target scope: a binding or a personal or security-sensitive location in a shared scope, or a location whose `allowedScopes` exclude the scope;
- refuse a path setting whose value would fail [path resolution](files.md#file-and-folder-values) from the target layer: one that escapes, or that must exist and does not;
- refuse a value that looks like a literal secret where a binding belongs, on a best-effort basis;
- compare the document with the revision or digest the edit expected and fail with `write-conflict` if it changed.

It then stamps the declaration's schema version, writes the schema snapshot beside the document, and writes with atomic replacement, restricted permissions for personal files, and locking or equivalent concurrency control. When it creates a checkout layer inside a version-controlled working tree it MUST make sure the file and its snapshot are ignored there, adding the ignore rule if needed.

An edit can also replace a layer document whole. The result of an edit names the scope, the location of the document written, its new revision, the schema version stamped, the schema snapshot's location, the journal depth and whether an ignore rule was added, so that a tool can tell the person exactly which file changed. Never silently edit a different scope. Multi-file transactions MUST be recoverable; a partial update cannot appear as a successful transaction.

### Journal

Each successful edit of a user-side document SHOULD record the previous contents in a journal kept in the state location, newest first, with bounded retention, so that a mistaken edit can be put back. Restoring a journal entry is itself an edit, with the same checks and conflict detection. Journals hold configuration and provider references, never resolved secrets, and are access-controlled like the documents they describe. A document kept under version control MAY rely on that history instead.

## Schema evolution

Each layer declares the schema version it targets. In format 1, a present layer's schemaVersion MUST equal the trusted declaration's schemaVersion. A lower version MUST fail with stale-schema and a higher version with future-schema; the failure blocks the load rather than skipping the layer. Declarations cannot declare compatibility ranges in format 1; a later format may add an explicit compatibility model. Environment bindings and invocation overrides are defined against the current declaration and carry no separate schema version.

A higher version usually means the application was rolled back to an older release, which has no migration that could repair the file. A request MAY therefore set `allowFutureSchema`: layers with a higher version are then applied, each reported as `future-schema` with severity warning, and the effective values are validated against the current schema as always. A lower version is never tolerated; it is migrated.

Migration is a separate authorized operation; load must not mutate files. Migration must preserve component identity, scope, profile, secret classification and authored intent. A dry run describes changes without secrets; deterministic migrations are preferred. Executable migration code is a privileged operation. Rollback must check current revisions and must not overwrite concurrent edits.

The [schema snapshot](../../schemas/schema-snapshot.schema.json) is `{"formatVersion": 1, "componentId": …, "schemaVersion": …, "schema": …, "settings": …}`: the structural schema and setting metadata of the declaration the layer was written against. A management implementation MUST write it with every edit. A migration compares the schema a layer was written against with the current one, and where a setting kept its name but changed its meaning, the stored value is reinterpreted or the person is asked. A setting that was added needs no migration and surfaces as a missing value; one that was removed fails validation and is dropped by migration. State records and backups MUST exclude resolved secrets and be access-controlled. Version changes to the standard do not imply component migrations.

## Import/export

Export shared, non-sensitive configuration and portable context definitions by default. Personal settings, provider references, machine-specific paths, personal context definitions and trust grants are excluded unless explicitly selected and authorized; resolved secrets are never exported. Imports validate identity, schema and paths, preview changes, preserve ownership boundaries, and never grant trust automatically. Synchronization transport is out of scope; Git or other mechanisms may distribute shared documents.

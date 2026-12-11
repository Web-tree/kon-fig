---
title: "Files and paths"
description: "Portable storage and path semantics"
---

# Files and paths

## Storage layout

Use a platform-appropriate user config root K (Linux: $XDG_CONFIG_HOME/konfig, fallback ~/.config/konfig; macOS: ~/Library/Application Support/Kon-Fig; Windows: %APPDATA%/Kon-Fig). An explicit operator override MAY select a different root. State such as journals and locks uses a separate platform state location; the root is never selected by project input.

Recommended layout (implementations claiming the filesystem profile MUST use these relative names):

```text
K/
  registry.json
  declarations/<component-id>/declaration.json            registered declaration
  components/<component-id>/config.json                   global
  components/<component-id>/projects/<project-id>/config.json   project-personal
  contexts/order.json                                     order of contexts, a JSON array of IDs
  contexts/<context-id>/context.json                      shared definition
  contexts/<context-id>/context.me.json                   personal definition
  contexts/<context-id>/components/<component-id>/config.json      context-shared
  contexts/<context-id>/components/<component-id>/config.me.json   context-personal
<checkout>/.konfig/
  project.json                                            project manifest
  components/<component-id>/config.json                   project-shared
  components/<component-id>/config.local.json             checkout
```

For every base document named X.json, profile P uses sibling X.profile.P.json (including config.me.profile.P.json and config.local.profile.P.json). System storage uses the platform administrator-controlled root with the same `declarations` and `components` layout; a system `components/<component-id>/config.json` is the system layer. Files a declaration's defaults refer to sit beside `declaration.json`. Checkout-local files SHOULD be ignored by version control, and a management implementation that creates one SHOULD add the ignore rule; they MUST NOT be trusted merely because ignored (see [baseline policy](security.md#baseline-policy)). A hidden entry in a storage directory, such as `.git` when a store is itself a clone, is skipped silently. Shared and personal stores MUST be kept distinct. Registry serialization is implementation-specific in this draft; exchanging registry authorization is not supported.

## Safe path segments

Component IDs, context IDs and project IDs become directory names without encoding. Each `/`-separated segment of a project ID becomes one directory, so `example.org/team/app` is stored under `projects/example.org/team/app/`. Their grammars ([identity](identity.md), [context schema](../../schemas/context.schema.json)) exclude separators, `.` and `..`, empty segments, uppercase, non-ASCII characters and trailing dots, which avoids traversal, case-insensitive and Unicode-normalization collisions. In addition, no segment's part before its first `.` may be a reserved device name: `con`, `prn`, `aux`, `nul`, `com1`–`com9` or `lpt1`–`lpt9`. Project-ID segments must not end in `.json`, so a nested project directory never collides with a sibling configuration file.

Grammar validation is necessary but not sufficient. Before reading or writing, an implementation MUST validate the ID against its grammar and MUST confirm that the canonical resulting path stays inside the intended root, failing with path-denied otherwise. A symlink inside the storage root MUST NOT redirect a layer outside it.

## File and folder values

Some settings are a whole file or folder rather than a value: a template, a workflow graph, an output directory. Configuration holds the path and never the contents. A trusted declaration classifies such a setting in its [metadata](documents.md#setting-metadata):

| Metadata | Values | Meaning |
| --- | --- | --- |
| `pathKind` | `file`, `folder` | The setting's value is a path string of that kind |
| `pathBase` | `document` (default), `checkout` | What a relative value resolves against |
| `pathMustExist` | `true` (default), `false` | Whether the path must already exist with the declared kind; `false` suits an output location |

Resolution of the winning value:

- With `pathBase: document`, a relative path resolves against the directory of the document that supplied it; a declaration default resolves against the declaration's directory. A layer therefore replaces a shipped file by naming another one kept beside its own configuration.
- With `pathBase: checkout`, a relative path resolves against the checkout root, whichever layer supplied it. Without a workspace such a value fails with path-denied.
- A value beginning with `~/` resolves against the principal's home directory. It and an absolute path are allowed only from a privileged source.
- Environment and invocation values with `pathBase: document` require an explicitly supplied trusted base.
- Relative path semantics MUST NOT depend on the process working directory.

A value from a shared source MUST stay, after canonicalization, inside the directory it resolves against. A value that is not allowed, escapes, or does not exist with the declared kind when it must, fails the load with path-denied (or invalid-value for a wrong kind): a path setting that does not resolve is not configured, and there is no silent fallback to a lower value. Where the path need not exist, containment is checked on its nearest existing ancestor.

The resolver returns the absolute normalized path and its provenance. It does not read or merge file contents, and the contents are only as trusted as the layer that named the file. Consumers must enforce containment when actually opening a file, including nested accesses within folders. Output destinations and executable files require separate policy; an input file grant is not an execution grant.

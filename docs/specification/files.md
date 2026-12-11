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
  contexts/<context-id>/context.json                      shared definition
  contexts/<context-id>/components/<component-id>/config.json      context-shared
  personal/contexts/order.json                            order of contexts
  personal/contexts/<context-id>/context.me.json          personal definition
  personal/contexts/<context-id>/components/<component-id>/config.me.json   context-personal
<checkout>/.konfig/
  project.json                                            project manifest
  components/<component-id>/config.json                   project-shared
  components/<component-id>/config.local.json             checkout
```

For every base document named X.json, profile P uses sibling X.profile.P.json (including config.me.profile.P.json and config.local.profile.P.json). Beside each layer document `X.json` a management implementation keeps `X.schema-snapshot.json`, the [schema snapshot](lifecycle.md#schema-evolution) the layer was last written against; it is shared or ignored together with its layer. System storage uses the platform administrator-controlled root with the same `declarations` and `components` layout; a system `components/<component-id>/config.json` is the system layer. Files a declaration's defaults refer to sit beside `declaration.json`. Checkout-local files SHOULD be ignored by version control, and a management implementation that creates one MUST make sure it is ignored, adding the ignore rule if needed; they MUST NOT be trusted merely because ignored (see [baseline policy](security.md#baseline-policy)). A hidden entry in a storage directory, such as `.git` when a store is itself a clone, is skipped silently. Shared and personal stores MUST be kept distinct. A directory under `contexts/` is meant to be passed to colleagues, for example as a repository of its own, so it holds only the shared definition and shared layers of one context. Everything personal about a context lives under `personal/contexts/`, which is never shared. A personal document (`*.me.json`) found under `contexts/` MUST NOT be read and is reported as `untrusted-source`. The order list is `{"formatVersion": 1, "order": ["<context-id>", …]}`. Registry serialization is implementation-specific in this draft; exchanging registry authorization is not supported.

## Safe path segments

Component IDs, context IDs and project IDs become directory names without encoding. Each `/`-separated segment of a project ID becomes one directory, so `example.org/team/app` is stored under `projects/example.org/team/app/`. Their grammars ([identity](identity.md), [context schema](../../schemas/context.schema.json)) exclude separators, `.` and `..`, empty segments, uppercase, non-ASCII characters and trailing dots, which avoids traversal, case-insensitive and Unicode-normalization collisions. In addition, no segment's part before its first `.` may be a reserved device name: `con`, `prn`, `aux`, `nul`, `com1`–`com9` or `lpt1`–`lpt9`. Project-ID segments must not end in `.json`, so a nested project directory never collides with a sibling configuration file.

Grammar validation is necessary but not sufficient. Before reading or writing, an implementation MUST validate the ID against its grammar and MUST confirm that the canonical resulting path stays inside the intended root, failing with path-denied otherwise. A symlink inside the storage root MUST NOT redirect a layer outside it. For a document of a shared context the intended root is that context's own directory under `contexts/`, not the whole storage root, so that a shared directory cannot point into the personal tree or into another context. A schema snapshot is as untrusted as the layer it sits beside: it is read for migration and is never the basis of an authority decision.

## File and folder values

Some settings are a whole file or folder rather than a value: a template, a workflow graph, an output directory. Configuration holds the path and never the contents. A trusted declaration classifies such a setting in its [metadata](documents.md#setting-metadata):

| Metadata | Values | Meaning |
| --- | --- | --- |
| `pathKind` | `file`, `folder` | The setting's value is a path string of that kind |
| `pathBase` | `document` (default), `workspace` | What a relative value resolves against |
| `pathMustExist` | `true` (default), `false` | Whether the path must already exist with the declared kind; `false` suits an output location |

Resolution of the winning value:

- With `pathBase: document`, a relative path resolves against the directory of the document that supplied it; a declaration default resolves against the declaration's directory. A layer therefore replaces a shipped file by naming another one kept beside its own configuration.
- With `pathBase: workspace`, a relative path resolves against the checkout root, whichever layer supplied it. Where there is no checkout it resolves against the directory the request is resolved for, so that an application with a relative output folder still works in a scratch directory.
- A value beginning with `~/` resolves against the principal's home directory, and fails with path-denied when there is none. It and an absolute path are allowed only from a privileged source.
- Environment and invocation values with `pathBase: document` require a trusted base directory supplied with the request; without one a relative value fails with path-denied.
- Relative path semantics MUST NOT depend on the resolver's own working directory. The directory a request is resolved for is an explicit input of the request.

A value from a shared source MUST stay, after canonicalization, inside the directory it resolves against. A value that is not allowed or escapes fails the load with path-denied. A value that must exist and does not, or exists with the wrong kind, fails it with invalid-value. Either way a path setting that does not resolve is not configured, and there is no silent fallback to a lower value. Where the path need not exist, containment is checked on its nearest existing ancestor.

The resolver returns the absolute normalized path and its provenance. It does not read or merge file contents, and the contents are only as trusted as the layer that named the file. Consumers must enforce containment when actually opening a file, including nested accesses within folders. Output destinations and executable files require separate policy; an input file grant is not an execution grant.

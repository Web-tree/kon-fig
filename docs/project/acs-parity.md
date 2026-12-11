---
title: "ACS parity"
description: "Everything the Agent Config Standard does, and where Kon-Fig does it"
---

# ACS parity

Kon-Fig grew out of the [Agent Config Standard](https://github.com/Max-Levitskiy/skills/blob/main/standards/agent-config.md) (ACS 2.2). This page lists every capability of ACS and its implementation, the `agent-config` CLI, and says where each one lives in Kon-Fig. It was checked against the upstream repository at commit `7e27a37` (10 December 2026).

Each row has one of three outcomes:

- **Native**: the standard itself provides it, for any application.
- **Adapter**: it is specific to agents and their harnesses, so it stays in the ACS adapter, which builds it on standard operations and carries its data in a declaration [extension](../specification/documents.md#extensions).
- **Changed**: the standard provides it differently on purpose. The reason is given.

Nothing in ACS is dropped without a replacement.

## Layers and merging

| ACS | Kon-Fig | Outcome |
| --- | --- | --- |
| Layers global, context, context me, repo, user-repo, local | Scopes `global`, `context-shared`, `context-personal`, `project-shared`, `project-personal`, `checkout`; see [scope order](../specification/scopes.md#scope-order) | Native |
| Must work with only the global layer, outside a repository | Same rule; the project and checkout scopes are simply absent | Native |
| One name per tool, shared by a skill and its subagent | One component, several interfaces | Native |
| Objects merge, arrays and scalars replace | Same | Native |
| `null` deletes an inherited key, and the declared default applies again | `useDefault` restores the declaration default at a pointer, which is exactly that meaning. Literal null is now an ordinary value, and `unset` removes a value without bringing the default back | Changed: three meanings that ACS folds into `null` are written separately |
| Provenance per key | Provenance per location, naming scope, context and profile | Native |
| A file that cannot be read is treated as absent | An unreadable or invalid present layer fails the load | Changed: silent loss of a layer hid real problems |

Kon-Fig adds scopes ACS does not have: `system`, declaration-defined environment bindings, invocation overrides, and profile overlays in every scope.

## Contexts

| ACS | Kon-Fig | Outcome |
| --- | --- | --- |
| Named contexts with an optional parent | Same; see [contexts](../specification/contexts.md) | Native |
| Team file with remote filters, me file with path filters | Shared definition with `remote` and `project` rules, personal definition with `path` rules | Native |
| A stray filter in the wrong file is ignored and reported | The definition document is invalid; the context is unavailable and reported | Changed: one rule for every malformed definition |
| Remote filters tested against every remote of the checkout and its superprojects | Same, as workspace facts | Native |
| Path filters tested against checkout root, main worktree root and working directory, symlinked and real | Same, as workspace facts | Native |
| Git-style globs: `*`, `**`, `?`, `[…]`, `[!…]`, `/i` | The `glob` operator with the same wildcards and `ignoreCase`; plus `exact` and `prefix` | Native |
| A path pattern without a leading `/` or `~/` matches at any depth; a trailing `/` means everything beneath; `**` may sit inside a segment; an unclosed `[` is literal | A path rule is absolute or starts with `~/`; "this folder and everything in it" is the `prefix` operator; `**` is a whole segment; an unclosed `[` is invalid. Migration rewrites the patterns and shows each rewrite | Changed: implicit rewriting made patterns hard to predict across implementations |
| Port stripped from a remote | A non-default port is kept | Changed: two servers on one host are different remotes |
| `order.json` ranks root contexts; a parent precedes its children; siblings alphabetical | Same, and the order list also ranks siblings | Native |
| The innermost context is where onboarding writes | Same; inspect names it as the `target` | Native |
| `sibling-contexts` reported when unrelated contexts set the same key | `context-conflict` | Native |
| Abstract contexts | Same | Native |
| `--cwd`, `--context`, `--no-context`, with the rule that an explicit context becomes innermost unless it is an ancestor | Same request inputs and the same rule | Native |
| `context list`, `explain`, `add`, `set`, `remove`, with their refusals | [Context management](../specification/contexts.md#managing-contexts) operations | Native |
| Unknown parent, cycle, unknown name in `order.json`: error. Unparsable definition: left out and reported | Same | Native |
| A context's me layer applies whenever the context matches, by remote or by path | The personal layer applies on a path match, an explicit selection, an approved checkout or an operator grant; a remote match alone brings the shared layer only, and reports `association-required` | Changed: a remote is a claim a downloaded directory can forge, and the me layer holds credentials. One grant per context restores the ACS behaviour |

## Credentials

| ACS | Kon-Fig | Outcome |
| --- | --- | --- |
| A config file holds references, never secrets | Same | Native |
| `credentials.<name>` inside the config | A separate `bindings` map, composed as whole units so a change of source never keeps fields of the old one | Native |
| Sources `1password`, `env`, `dotenv`, `keychain`, `command` | Providers of the same names; see [providers](../specification/providers.md). Kon-Fig adds `file` for mounted secrets | Native |
| `command` runs a string through `sh -c` | `command` takes an executable and arguments and runs no shell; a pipeline names `sh` explicitly | Changed: the shell is visible in the reference instead of implied |
| The dotenv file must be gitignored | Same check | Native |
| `cacheVar`, blank means unseeded, and `cachevar-shared` | `cacheEnv` with the same rules; `cache-conflict` | Native |
| A reference is honoured only from global, user-repo, a context's me file, and an untracked local file | Bindings are honoured only from privileged layers; see [baseline policy](../specification/security.md#baseline-policy) | Native |
| The local layer is trusted when git does not track it | Additionally the checkout must be approved | Changed: an extracted archive can contain an untracked file and its own `.git` |
| `untrusted-layer-key`: references from other layers are dropped and reported | Discarded and reported as `untrusted-source` | Native |
| `write` refuses a reference in an untrusted layer and an inline secret | [Editing](../specification/lifecycle.md#editing) refuses both | Native |
| Resolve lazily; never print, log, pass in arguments or write to disk | Same | Native |
| A failure names the reference and the fix | Same, as part of the provider contract | Native |
| An empty resolved value is an error | Same unless the declaration sets `allowEmpty` | Native |
| No time limit on a provider | Bounded time and output are required | Changed: a hung provider must not hang the consumer |
| Session cache in `AGENT_CONFIG_SECRETS`, set by the Claude Code hooks module | An implementation cache under the standard's cache rules | Adapter |
| `agent-config 1password accounts, vaults, items, fields` | Provider-specific browsing for an editor | Adapter |

Conditionally required credentials, which ACS expresses by putting a `credentials.*` key in a group, are `requiredWhen` on the secret.

## Declaring configuration

| ACS | Kon-Fig | Outcome |
| --- | --- | --- |
| Keys with a description, a recommended layer and a default | `settings` metadata (`description`, `recommendedScope`) and `defaults` | Native |
| A key with no default is required | The schema's `required` | Native |
| A subset of JSON Schema per key, with `$defs` | Full JSON Schema 2020-12 for the whole configuration | Native |
| `groups` with `when`: keys that apply only in some setups | The schema's `if`/`then`/`else` and `dependentRequired` | Native |
| A default that applies only while its group is active | Defaults are unconditional; a default for an inactive branch is simply unused | Changed: one bottom layer is simpler to reason about |
| `personal: true` | `personal` metadata | Native |
| `layer: context`, written to the innermost context, to its me file when personal | `recommendedScope` of `context-shared` or `context-personal`, with the innermost context as `target` | Native |
| `file: true` and `folder: true` keys: relative to the file that set them, confined for layers others wrote, answered absolute, unresolved means not configured | `pathKind`, with the same four rules; see [file and folder values](../specification/files.md#file-and-folder-values) | Native |
| Storage paths relative to the repository root, `~` for home | `pathBase: checkout`, `pathMustExist: false`, and `~/` | Native |
| A layer is checked as a part of the whole: it may omit a required field | [Relaxed validation](../specification/documents.md#defaults-and-relaxed-validation) | Native |
| A value its schema refuses is reported and the load continues | Invalid effective values fail the load | Changed: a successful load returns only validated data. The adapter may stay lenient while a component migrates |
| A key may not hold null, because null deletes | Null is a value | Native |
| `choices`: a script listing the values a key can take | Extension data; running the script needs approval like any executable content | Adapter |
| `dependencies`: skills or agents to install | Extension data | Adapter |
| `registry.dirtyCheckout` | A version-control concern of the adapter | Adapter |
| `config.example.json` beside the component | A documentation convention; the declaration already describes every setting | Adapter |

Kon-Fig adds metadata ACS does not have: `allowedScopes`, `securitySensitive`, `atomic`, and an `audience` on secrets.

## Reading and writing

| ACS | Kon-Fig | Outcome |
| --- | --- | --- |
| The CLI is the only interface | The same operations are defined for a library and for a [CLI](../specification/cli.md) | Native |
| `load`: config and provenance on standard output, never an action list | Load | Native |
| `load --secrets` writes one JSON object to file descriptor 3 | Same | Native |
| Exit 0, 1 internal, 2 missing or invalid, 3 credential, 4 schema behind | Same numbers, with 5, 6 and 64 added | Native |
| `start`: `ready`, config, provenance, contexts, problems | Inspect: `ready`, values, provenance, contexts, diagnostics, and `missing` | Native |
| `start`'s action list: `onboard.md`, `verify.md`, the dependency graph, `code`, `prompt` and `manual` actions | Built by the adapter from inspect's `missing` list and its own extension data | Adapter |
| `describe`: every key with its answer, the layer it came from, what each layer sets, each layer's path and journal, and the place | Inspect (`settings`, `layers`, `workspace`) and the [journal](../specification/lifecycle.md#journal) | Native |
| `write`: replaces a layer, validates it, stamps the version, journals, gitignores the local layer | Edit | Native |
| `path`: where each layer is | Inspect's `layers` | Native |
| `list`: installed components | Component list | Native |
| `repos register`, alias, minted identity, fan-out over registered repositories | [Project registration](../specification/identity.md#registration-and-association), alias, generated ID, project list | Native |
| Repository identity from the origin URL | A registered project ID; the remote is a discovery hint | Changed: an identity taken from a URL can be forged and cannot be a safe directory name |
| Schema version stamp and schema snapshot beside the file | Same | Native |
| `schema-behind`: load exits 4, `start` plans a migration | `stale-schema`, exit 4, and the migration operation | Native |
| `schema-rolled-back`: reported, and the load proceeds | `future-schema` fails unless the request sets `allowFutureSchema`, which the adapter does | Native |
| The `agent-config:migrate` action, worked by an agent | The adapter's way of carrying out a migration | Adapter |
| `adopt` and `legacy-config-path` for the v1 directory | Adapter | Adapter |
| Finding the binary, harness detection, plugin installation, `/reload-plugins`, the `/agent-config` pane | Adapter | Adapter |
| A subagent never onboards, and treats a credential failure as data | The [unattended consumer](../specification/interfaces.md#interactive-behavior) rules | Native |

## Problem codes

| ACS problem | Kon-Fig diagnostic |
| --- | --- |
| `invalid-value` | `invalid-value`, `missing-value` |
| `credential-malformed` | `invalid-binding`, `provider-unavailable` |
| `untrusted-layer-key` | `untrusted-source` |
| `sibling-contexts` | `context-conflict` |
| `context-unparsable`, `context-stray-path` | `invalid-context` |
| `context-stray-dir` | `invalid-context`, as information |
| `cachevar-shared` | `cache-conflict` |
| `schema-behind`, `schema-rolled-back` | `stale-schema`, `future-schema` |
| `legacy-config-path`, `dependency-ambiguous`, `dirty-checkout` | Adapter diagnostics |

## What the adapter owns

The ACS adapter keeps what is about agents rather than about configuration: `.agents` discovery and the `agent-config.json` format, the action protocol and its files, dependencies and installation, harness integration, value pickers, the 1Password browser, the session secret cache, v1 adoption, and ACS's merge and trust behaviour for stores that have not been migrated. It never merges an ACS store and a native store silently.

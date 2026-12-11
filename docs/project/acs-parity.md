---
title: "ACS parity"
description: "Everything the Agent Config Standard does, and where Kon-Fig does it"
---

# ACS parity

Kon-Fig grew out of the [Agent Config Standard](https://github.com/Max-Levitskiy/skills/blob/main/standards/agent-config.md) (ACS 2.2). This page lists every capability of ACS and its implementation, the `agent-config` CLI, and says where each one lives in Kon-Fig. It was checked against the upstream repository at commit `7e27a37` (10 December 2026), against the code as well as the documents, and re-checked once by a second automated review.

Each row has one of three outcomes:

- **Native**: the standard itself provides it, for any application.
- **Adapter**: it is specific to agents and their harnesses, so it stays in the ACS adapter, which builds it on standard operations and carries its data in a declaration [extension](../specification/documents.md#extensions).
- **Changed**: the standard provides it differently on purpose. The reason is given, and the [migration guide](../guides/acs-migration.md) says what to do about it.

Nothing in ACS is dropped without a replacement. No adapter or migration tool exists yet; this page says where things belong, not that they are built.

## Layers and merging

| ACS | Kon-Fig | Outcome |
| --- | --- | --- |
| Layers global, context, context me, repo, user-repo, local | Scopes `global`, `context-shared`, `context-personal`, `project-shared`, `project-personal`, `checkout`; see [scope order](../specification/scopes.md#scope-order) | Native |
| Must work with only the global layer, outside a repository | Same rule; the project and checkout scopes are simply absent | Native |
| The repo and local layers exist in any Git working tree | A Git working tree without a manifest is discovered as a checkout | Native |
| One name per tool, shared by a skill and its subagent | One component, several interfaces | Native |
| Objects merge, arrays and scalars replace | Same | Native |
| `null` on a declared key deletes what lower layers set, and the declared default applies again | `useDefault` restores the declaration default at a pointer | Changed: the meanings ACS folds into `null` are written separately |
| `null` on a member beneath a declared key removes that member | `unset` | Changed, as above |
| A default applies only while its key is wholly unset | Defaults are the bottom layer and merge member by member like any other | Changed: one rule for every layer. It differs only for an object-valued key with a non-empty default |
| Undeclared keys are kept and returned | The schema decides: `additionalProperties` allows or refuses them | Native |
| Provenance per key | Provenance per location, naming scope, context and profile | Native |
| An unreadable file is treated as absent; invalid JSON is an error | An unreadable or invalid present layer fails the load | Changed: silent loss of a layer hid real problems |
| A layer without a version stamp is accepted | The stamp is mandatory | Changed; migration stamps what it writes |

Kon-Fig adds scopes ACS does not have: `system`, declaration-defined environment bindings, invocation overrides, and profile overlays in every scope.

## Contexts

| ACS | Kon-Fig | Outcome |
| --- | --- | --- |
| Named contexts with an optional parent | Same; see [contexts](../specification/contexts.md) | Native |
| A context has a directory name and a separate minted `id` | The directory name is the ID, with a stricter grammar | Changed: one identity instead of two; the minted `id` had no reader |
| Team file with remote filters, me file with path filters, side by side | Shared definition with `remote` and `project` rules, personal definition with `path` and `project` rules, in separate directory trees | Changed: a shared directory that can be a repository of its own must not be able to deliver a personal file |
| A stray filter in the wrong file is ignored and reported; the context stays | The definition document is invalid; the context is unavailable and reported | Changed: one rule for every malformed definition |
| Remote filters tested against every remote of the checkout and its superprojects | Same, as workspace facts | Native |
| A local-path remote is a remote | A local path yields no fact | Changed: it is not the same on any two machines |
| Port stripped from a remote | A non-default port is kept | Changed: two servers on one host are different remotes |
| Path filters tested against checkout root, main worktree root and working directory, symlinked and real, each with a trailing `/` | The same directories, without a trailing separator; the main worktree root only when the main repository confirms the worktree | Changed: patterns are written against plain paths; a directory cannot claim a worktree relationship |
| Globs: `*`, `**`, `?`, `[…]`, `[!…]`; a set can match `/`; `\` is literal; `x/**` does not match `x`; `/i` folds case as JavaScript does | The `glob` operator with the same wildcards, except that a set never matches `/`, `\` escapes, `**` matches zero segments, and `ignoreCase` folds ASCII only; plus `exact` and `prefix` | Changed: each difference removes a case two implementations would decide differently |
| A path pattern without a leading `/` or `~/` matches at any depth; a trailing `/` means everything beneath; `**` may sit inside a segment; an unclosed `[` is literal | A path rule is absolute or starts with `~/`; "this folder and everything in it" is the `prefix` operator; `**` is a whole segment; an unclosed `[` is invalid | Changed: implicit rewriting made patterns hard to predict |
| `order.json` ranks root contexts; siblings are alphabetical | The order list ranks roots and siblings | Changed: one list orders everything it names |
| A parent precedes its children; the innermost context is where onboarding writes | Same; inspect names the write `target` | Native |
| `sibling-contexts` reported when unrelated contexts set the same key | `context-conflict` | Native |
| Abstract contexts | Same | Native |
| `--cwd`, `--context`, with the rule that an explicit context becomes innermost unless it is an ancestor | Same request inputs and the same rule | Native |
| `--no-context` cannot be combined with `--context` | They can be combined: only the selected context and its ancestors apply | Native, and wider |
| Each chain entry reports why it is there and the filter that matched; a remote match is reported before a path match | `via` and `rule`; a path match is reported first, because it is the one that associates | Native |
| `context list`, `explain`, `add`, `set`, `remove`, with their refusals | [Context management](../specification/contexts.md#managing-contexts) operations with the same refusals | Native |
| Unknown parent, cycle, unknown name in `order.json`: error. Unparsable definition: left out and reported | Same | Native |
| A context's me layer applies whenever the context is in the chain | The personal layer applies when the workspace is associated with that context itself: its own personal rule matched, it was selected explicitly, or the operator granted remote association | Changed: a remote is a claim a downloaded directory can forge, a parent link is editable by colleagues, and the me layer holds credentials. One grant per context restores the ACS behaviour |

## Credentials

| ACS | Kon-Fig | Outcome |
| --- | --- | --- |
| A config file holds references, never secrets | Same | Native |
| `credentials.<name>` inside the config, merged field by field across layers | A separate `bindings` map, where a higher layer's binding replaces the lower one whole | Changed: a change of source must not keep fields of the old one |
| A credential key has a recommended layer | `recommendedScope` on the secret | Native |
| A credential key may have a default reference | `default` on the secret | Native |
| A credential that is not declared still resolves | A binding for an undeclared secret is discarded and reported | Changed: the declaration is the list of secrets a component may ask for |
| Sources `1password`, `env`, `dotenv`, `keychain`, `command` | Providers of the same names; see [providers](../specification/providers.md). Kon-Fig adds `file` for mounted secrets | Native |
| A program a source runs inherits the whole environment | It receives a base environment, plus `OP_*` for `1password` and the names a `command` binding lists | Changed: unrelated credentials must not reach a provider program |
| All trailing newlines are stripped | Exactly one line terminator is removed | Changed: a precise rule |
| dotenv: first match wins, one quote character stripped, no escapes | dotenv: last definition wins, quoted values with escapes, `export` accepted | Changed: the behaviour of common dotenv libraries |
| A dotenv path resolves against the repository root | `base: checkout` on the binding | Native |
| The dotenv file must be gitignored | Same check | Native |
| `command` runs a string through `sh -c` | `command` takes an executable and arguments and runs no shell; a pipeline names `sh` explicitly | Changed: the shell is visible in the reference instead of implied |
| `cacheVar`, blank means unseeded, and `cachevar-shared` | `cacheEnv` with the same rules; `cache-conflict` | Native |
| Session cache in `AGENT_CONFIG_SECRETS`, read by the resolver, filled by the Claude Code hooks module from `load --with-references` | The `KONFIG_SECRETS` session variable, keyed by binding key, and `--with-binding-keys` | Native; filling it is the adapter's part |
| A reference is honoured only from global, user-repo, a context's me file, and an untracked local file | Bindings are honoured only from privileged layers; see [baseline policy](../specification/security.md#baseline-policy) | Native |
| The local layer is trusted when git does not track it | Additionally the checkout must be approved | Changed: an extracted archive can contain an untracked file and its own `.git` |
| The user-repo layer applies in any clone with that origin | The project-personal layer applies in approved checkouts | Changed: an origin URL can be forged, and the layer holds credentials |
| `untrusted-layer-key`: references from other layers are dropped and reported | Discarded and reported as `untrusted-source` | Native |
| `write` refuses a reference in an untrusted layer and an inline secret | [Editing](../specification/lifecycle.md#editing) refuses both | Native |
| Resolve lazily; never print, log, pass in arguments or write to disk | Same | Native |
| A failure names the reference and relays the tool's own error text | A failure names the secret, the provider and a fix; provider output is not relayed | Changed: provider output can contain secret material |
| An empty resolved value is an error | Same unless the declaration sets `allowEmpty` | Native |
| No time limit on a provider | Bounded time and output are required | Changed: a hung provider must not hang the consumer |
| `agent-config 1password accounts, vaults, items, fields` | Provider-specific browsing for an editor | Adapter |

Conditionally required credentials, which ACS expresses by putting a `credentials.*` key in a group, are `requiredWhen` on the secret.

## Declaring configuration

| ACS | Kon-Fig | Outcome |
| --- | --- | --- |
| Keys with a description, a recommended layer and a default | `settings` metadata (`description`, `recommendedScope`) and `defaults` | Native |
| A key with no default is required | The schema's `required` | Native |
| A subset of JSON Schema per key, with `$defs` | Full JSON Schema 2020-12 for the whole configuration | Native |
| `groups` with `when`: a truthy key, one value, a list of values, several keys at once | The schema's `if`/`then`/`else` and `dependentRequired` | Native |
| A default that applies only while its group is active | Defaults are unconditional; a default for an inactive branch is present and unused | Changed: one bottom layer is simpler to reason about |
| `personal: true`: `write` refuses it in a context's team file | `personal` metadata: no shared layer may write it, and one that tries is discarded at load | Changed: enforced where it is read, and for the project layer too |
| `layer: context`, written to the innermost context, to its me file when personal | `recommendedScope` of `context-shared` or `context-personal`, with a `target` that names a context whose layer actually applies | Native |
| `file: true` and `folder: true` keys: relative to the file that set them, confined for layers others wrote, answered absolute, unresolved means not configured; `write` refuses a path that does not resolve | `pathKind`, with the same rules; see [file and folder values](../specification/files.md#file-and-folder-values) | Native |
| Storage paths: plain strings the component resolves against the repository root, or the working directory outside one; `~` for home from any layer | `pathBase: workspace` and `pathMustExist: false`; `~/` and absolute paths from privileged layers only | Native, except that a shared layer cannot point outside the workspace |
| A layer is checked as a part of the whole: it may omit a required field | [Relaxed validation](../specification/documents.md#defaults-and-relaxed-validation) | Native |
| A value its schema refuses is reported and the load continues | Invalid effective values fail the load | Changed: a successful load returns only validated data. The adapter may stay lenient while a component migrates |
| A key may not hold null, because null deletes | Null is a value | Native |
| `choices`: a script listing the values a key can take | Extension data; running the script needs approval like any executable content | Adapter |
| `dependencies`: skills or agents to install | Extension data | Adapter |
| `registry`: its presence asks to register the repository; `registry.register: false` in the user-repo layer opts out | The adapter's own setting | Adapter |
| `config.example.json` beside the component | A documentation convention; the declaration already describes every setting | Adapter |

Kon-Fig adds metadata ACS does not have: `allowedScopes`, `securitySensitive`, `atomic`, and an `audience` on secrets. None is applied to a migrated declaration unless its author chooses to.

## Reading and writing

| ACS | Kon-Fig | Outcome |
| --- | --- | --- |
| The CLI is the only interface | The same operations are defined for a library and for a [CLI](../specification/cli.md) | Native |
| Every output carries `acs: 2` | Every result carries `formatVersion` | Native |
| `load`: config and provenance on standard output, never an action list | Load | Native |
| `load --secrets` writes one JSON object to file descriptor 3; a closed descriptor is noticed after the providers ran | Same object; a closed descriptor fails before any provider is contacted | Native |
| Exit 0, 1 internal, 2 missing or invalid (and a bad command line), 3 credential, 4 schema behind | Same numbers; denied operations are 5, a lost edit race 6, a bad command line 64 | Native, with three statuses added |
| `start`: `ready`, config, provenance, contexts, problems; `--require-ready` | Inspect: `ready`, values, provenance, contexts, diagnostics, and `missing` | Native |
| A gap is a required key that is absent, a malformed reference, or a file key that does not resolve | `missing` lists the same three | Native |
| `start`'s action list: `onboard.md`, `verify.md`, the dependency graph, `code`, `prompt` and `manual` actions, the built-in `context-add` and `register-repo` actions | Built by the adapter from inspect's `missing` list, its `workspace` facts and its own extension data | Adapter |
| `describe`: every key with its answer, the layer it came from, what each layer sets, whether its group applies, each layer's path, snapshot and journal, and the place | Inspect: `settings`, `secrets`, `layers`, `workspace`; the [journal](../specification/lifecycle.md#journal) | Native. Whether a conditional setting applies is read from the schema by the editor |
| `write`: replaces a layer, validates it, stamps the version, saves the schema snapshot, journals, gitignores the local layer, and reports the path written | Edit and replace, with the same steps and an edit result | Native |
| `path`: where each layer is; where the CLI itself is | Inspect's `layers`; the CLI's own location is the adapter's concern | Native and Adapter |
| `list`: installed components | Component list | Native |
| `--from <dir>`: find the declaration from a skill's own folder | `--declaration <file>`; finding it is the adapter's part | Native and Adapter |
| `repos register`, alias, minted identity; one location per repository, replaced with notice | [Project registration](../specification/identity.md#registration-and-association), alias, generated ID; several approved checkouts per project, and a list of them | Native, and wider: ACS has no listing yet |
| Repository identity from the origin URL, or a minted `mint/…` ID | A registered project ID; the remote is a discovery hint | Changed: an identity taken from a URL can be forged and cannot be a safe directory name |
| Schema version stamp, and the schema snapshot saved beside the file | Same | Native |
| A stale stamp: load exits 4, `start` plans a migration | `stale-schema`, exit 4, and the migration operation | Native |
| `schema-rolled-back`: reported, and the load proceeds | `future-schema` fails unless the request sets `allowFutureSchema`, which the adapter does | Native |
| The `agent-config:migrate` action, worked by an agent | The adapter's way of carrying out a migration | Adapter |
| `adopt` and `legacy-config-path` for the v1 directory | Adapter | Adapter |
| Finding the binary, harness detection, plugin installation, `/reload-plugins`, the `/agent-config` pane, `/agent-config unlock` and `forget` | Adapter | Adapter |
| A subagent never onboards, and treats a credential failure as data | The [unattended consumer](../specification/interfaces.md#interactive-behavior) rules | Native |

## Problem codes

| ACS problem | Kon-Fig diagnostic |
| --- | --- |
| `invalid-value` for a value its schema refuses | `invalid-value`, `missing-value` |
| `invalid-value` for a file key that does not resolve | `invalid-value` when the file is absent, `path-denied` when the path is not allowed |
| `credential-malformed` | `invalid-binding`, `provider-unavailable` |
| `untrusted-layer-key` | `untrusted-source` |
| `sibling-contexts` | `context-conflict` |
| `context-unparsable`, `context-stray-path` | `invalid-context` |
| `context-stray-dir` | `invalid-context`, as information |
| `cachevar-shared` | `cache-conflict` |
| `schema-rolled-back`, and exit 4 for a stale stamp | `future-schema`, `stale-schema` |
| `legacy-config-path`, `dependency-ambiguous` | Adapter diagnostics |
| `schema-behind`, `dirty-checkout` | Declared in ACS but never emitted; nothing to map |

## What the adapter owns

The ACS adapter keeps what is about agents rather than about configuration: `.agents` discovery and the `agent-config.json` format, the action protocol and its files, dependencies and installation, harness integration, value pickers, the 1Password browser, filling the session variable, v1 adoption, and ACS's merge and trust behaviour for stores that have not been migrated. It never merges an ACS store and a native store silently.

---
title: "CLI binding"
description: "How a command-line resolver exposes the operations"
---

# CLI binding

Many consumers are scripts, and for them the resolver is a program they run. This page fixes how a command-line resolver exposes the [semantic operations](interfaces.md), so that a consumer script works with any conforming one. It is an optional conformance profile. No implementation exists yet; the command name `konfig` below is a placeholder for whatever a tool is called.

## Conventions

- Ordinary results are one JSON document on standard output, in the shape the operation defines. Nothing else is written there.
- Diagnostics for a person go to standard error, sanitized. The JSON result carries the same diagnostics in machine-readable form.
- A secret never appears on standard output, standard error or in arguments.
- The tool never prompts unless `--interactive` is given.

## Commands

| Command | Operation |
| --- | --- |
| `konfig load <component>` | [Load](interfaces.md#load) |
| `konfig inspect <component>` | [Inspect](interfaces.md#inspect) |
| `konfig validate <component> --scope <scope>` | Validate the layer document on standard input |
| `konfig explain <component> <pointer>` | Explain one location |
| `konfig edit <component> --scope <scope>` | Apply the edit operations on standard input; with `--replace`, replace the layer with the layer document on standard input |
| `konfig layer <component> --scope <scope>` | Print one layer as authored |
| `konfig journal <component> --scope <scope>`, `journal restore` | List a layer's earlier contents; put one back |
| `konfig context list`, `explain`, `add`, `set`, `remove` | Context management |
| `konfig project register`, `approve`, `list`, `alias` | Project registration |
| `konfig component list`, `alias` | Registered declarations; a local alias for one |
| `konfig migrate <component>` | Migration: a dry run unless `--apply` is given; `--rollback` undoes the last one |
| `konfig trust list`, `grant`, `revoke` | Operator grants |

Options common to every command that resolves:

| Option | Meaning |
| --- | --- |
| `--declaration <file>` | Use this declaration, supplied by the consumer from its own installation. It is the caller's statement about itself; see [declarations](identity.md#declarations) |
| `--cwd <dir>` | Discover the workspace from this directory instead of the current one; a path that is not a directory is refused |
| `--profile <name>` | Select a profile |
| `--context <id>` | Explicitly select a context |
| `--no-context` | Apply no matched context |
| `--set <pointer>=<json>`, `--unset <pointer>`, `--use-default <pointer>`, `--bind <secret>=<json>` | Invocation overrides; `--bind` takes a binding, or `null` to suppress one |
| `--path-base <dir>` | The trusted base directory for relative paths in environment and invocation values |
| `--strict`, `--allow-future-schema`, `--interactive` | [Request options](resolution.md#request-options) |

A context scope is written `context-shared:<id>` or `context-personal:<id>`; a profile overlay is selected with `--profile`. The arguments of the context, project, journal, migration and trust commands are not fixed in this draft; a consumer script should rely only on load, inspect, validate, explain, edit and layer.

Three environment variables are read from the tool's own environment, which the operator controls: `KONFIG_HOME` replaces the user configuration root, `KONFIG_PROFILE` selects a profile when `--profile` is absent, and `KONFIG_SECRETS` is the [session variable](secrets.md#session-cache). None may be set from project content.

## Edit input

`konfig edit` reads one JSON object from standard input ([schema](../../schemas/edit.schema.json)):

```json
{
  "expectedRevision": "opaque-revision-from-konfig-layer",
  "operations": [
    {"op": "set", "pointer": "/server/timeout", "value": 60},
    {"op": "unset", "pointer": "/proxy"},
    {"op": "use-default", "pointer": "/output/format"},
    {"op": "reset", "pointer": "/tags"},
    {"op": "bind", "secret": "apiToken", "binding": {"provider": "env", "parameters": {"name": "EXAMPLE_API_TOKEN"}}},
    {"op": "suppress", "secret": "legacyToken"},
    {"op": "unbind", "secret": "oldToken"}
  ]
}
```

Operations apply in order, as one edit, with the checks [editing](lifecycle.md#editing) requires. `suppress` writes a null binding; `unbind` removes what the layer itself binds. `expectedRevision` is the revision `konfig layer` reported; when given and stale the edit fails with `write-conflict`. `konfig validate` and `konfig edit --replace` take a whole layer document instead; with `--replace` the expected revision is given as `--expected-revision`.

The result of an edit is the [edit result](lifecycle.md#editing): `formatVersion`, `scope`, `location`, `revision`, `schemaVersion`, `schemaSnapshot` (the location of the schema snapshot file), `journalDepth` and `ignoreRule` (`added`, `present` or `not-applicable`). `konfig layer` prints `formatVersion`, `scope`, `location`, `exists`, `revision` and, when the layer exists, its `document`.

## Secrets

`konfig load <component> --secret <name>...` performs the load and one secret request for the named secrets. The configuration goes to standard output as usual. The secrets go, as one JSON object mapping names to values and nothing else, to file descriptor 3, which the caller must have opened:

```sh
konfig load org.example.cli --secret apiToken 3>&1 1>/dev/null
```

Opening the descriptor is a deliberate act by the caller; when it is not open the command fails without contacting a provider. If any requested secret fails, nothing is written to the descriptor. A transport for platforms without inherited descriptors is not specified in this draft.

With `--with-binding-keys` the object on the descriptor is instead `{"secrets": {…}, "bindingKeys": {…}}`, where `bindingKeys` maps each name to the [binding key](secrets.md#session-cache) it was resolved from, or to null when `cacheEnv` answered. A session host uses the keys to fill `KONFIG_SECRETS`.

`konfig run <component> --secret <name>=<VARIABLE>... -- <program> [args]` is the alternative for a program that cannot be changed: it starts the program with each secret in the named environment variable of that child process only. The child's environment MUST NOT contain `KONFIG_SECRETS`.

## Exit status

| Status | Meaning | Diagnostic codes |
| --- | --- | --- |
| 0 | Success. For inspect this includes "not ready" | |
| 1 | Internal failure | `internal-error` |
| 2 | Configuration is missing or invalid | `invalid-document`, `unsupported-format`, `unknown-component`, `ambiguous-component`, `invalid-schema`, `invalid-value`, `missing-value`, `missing-binding`, `invalid-binding`, `unknown-secret`, `unknown-profile`, `unknown-context`, `invalid-context` |
| 3 | A secret could not be resolved | `provider-unavailable`, `provider-timeout`, `provider-failed`, `secret-not-found`, `interaction-required` |
| 4 | A layer's schema version does not match | `stale-schema`, `future-schema` |
| 5 | Denied | `policy-denied`, `path-denied`, and `untrusted-source` in strict mode |
| 6 | An edit lost a race | `write-conflict` |
| 64 | The command line itself is wrong | |

A path setting that must exist and does not is `invalid-value`, status 2: it is not configured, not denied. When several apply, the lowest nonzero status listed wins. Needing onboarding is not a failure of inspect: it exits 0 and says `"ready": false`.

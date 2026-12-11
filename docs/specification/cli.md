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
| `konfig edit <component> --scope <scope>` | Apply the edit operations on standard input |
| `konfig layer <component> --scope <scope>` | Print one layer as authored |
| `konfig context list`, `explain`, `add`, `set`, `remove` | Context management |
| `konfig project register`, `approve`, `list` | Project registration |
| `konfig component list` | Registered declarations |

Options common to every command that resolves:

| Option | Meaning |
| --- | --- |
| `--declaration <file>` | Use this declaration, supplied by the consumer from its own installation |
| `--cwd <dir>` | Discover the workspace from this directory instead of the current one; a path that is not a directory is refused |
| `--profile <name>` | Select a profile; otherwise the `KONFIG_PROFILE` environment variable, if set |
| `--context <id>` | Explicitly select a context |
| `--no-context` | Apply no matched context |
| `--set <pointer>=<json>`, `--unset <pointer>`, `--use-default <pointer>` | Invocation overrides |
| `--strict`, `--allow-future-schema`, `--interactive` | [Request options](resolution.md#request-options) |

A context scope is written `context-shared:<id>` or `context-personal:<id>`; a profile overlay is selected with `--profile`.

## Secrets

`konfig load <component> --secret <name>...` performs the load and one secret request for the named secrets. The configuration goes to standard output as usual. The secrets go, as one JSON object mapping names to values, to file descriptor 3, which the caller must have opened:

```sh
konfig load org.example.cli --secret apiToken 3>&1 1>/dev/null
```

Opening the descriptor is a deliberate act by the caller; when it is not open the command fails without contacting a provider. If any requested secret fails, nothing is written to the descriptor. A transport for platforms without inherited descriptors is not specified in this draft.

`konfig run <component> --secret <name>=<VARIABLE>... -- <program> [args]` is the alternative for a program that cannot be changed: it starts the program with each secret in the named environment variable of that child process only.

## Exit status

| Status | Meaning | Diagnostic codes |
| --- | --- | --- |
| 0 | Success. For inspect this includes "not ready" | |
| 1 | Internal failure | `internal-error` |
| 2 | Configuration is missing or invalid | `invalid-document`, `unsupported-format`, `unknown-component`, `ambiguous-component`, `invalid-schema`, `invalid-value`, `missing-value`, `missing-binding`, `invalid-binding`, `unknown-secret`, `unknown-profile`, `unknown-context`, `invalid-context` |
| 3 | A secret could not be resolved | `provider-unavailable`, `provider-timeout`, `provider-failed`, `secret-not-found`, `interaction-required` |
| 4 | A layer's schema version does not match | `stale-schema`, `future-schema` |
| 5 | Denied | `policy-denied`, `untrusted-source` in strict mode, `path-denied` |
| 6 | An edit lost a race | `write-conflict` |
| 64 | The command line itself is wrong | |

When several apply, the lowest nonzero status listed wins. Needing onboarding is not a failure of inspect: it exits 0 and says `"ready": false`.

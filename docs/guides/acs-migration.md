---
title: "Migrating from Agent Config Standard"
description: "How ACS configuration maps to Kon-Fig"
---

# Migrating from Agent Config Standard

Kon-Fig builds on ACS 2.2, maintained in [Max-Levitskiy/skills](https://github.com/Max-Levitskiy/skills/blob/main/standards/agent-config.md). Everything ACS does has a place in Kon-Fig; the [parity page](../project/acs-parity.md) lists it row by row. This guide shows how existing files translate.

No migration tool exists in this repository yet. Until a store is migrated, the planned ACS adapter keeps reading `.agents` paths with ACS behaviour. The two stores are never merged silently.

## Where files go

`K` is the user configuration root and `<id>` the component ID; see [storage layout](../specification/files.md#storage-layout).

| ACS | Kon-Fig |
| --- | --- |
| `~/.agents/config/<name>/config.json` | `K/components/<id>/config.json` |
| `~/.agents/config/<name>/user-repo/<identity>/config.json` | `K/components/<id>/projects/<project-id>/config.json` |
| `~/.agents/contexts/order.json` | `K/contexts/order.json` |
| `~/.agents/contexts/<context>/context.json` | `K/contexts/<context>/context.json` |
| `~/.agents/contexts/<context>/context.me.json` | `K/contexts/<context>/context.me.json` |
| `~/.agents/contexts/<context>/<name>/config.json` | `K/contexts/<context>/components/<id>/config.json` |
| `~/.agents/contexts/<context>/<name>/config.me.json` | `K/contexts/<context>/components/<id>/config.me.json` |
| `<repo>/.agents/config/<name>/config.json` | `<checkout>/.konfig/components/<id>/config.json` |
| `<repo>/.agents/config/<name>/config.local.json` | `<checkout>/.konfig/components/<id>/config.local.json` |

Three identities change:

- **Component.** An ACS name such as `fellow` becomes a reverse-domain component ID such as `io.github.max-levitskiy.fellow`. The short name can remain a local alias.
- **Project.** ACS keys user-repo settings on the normalized origin (for example `github.com/Owner/Name`), which keeps path case and so is often not a valid native project ID. Migration proposes a native ID, such as the lowercased form, shows it in the preview, checks it against existing registrations and registers it explicitly; it never normalizes an identity silently. The remote stays a discovery hint.
- **Context.** The directory name is the context ID. A name outside the ID grammar is renamed in the preview.

## A layer

An ACS global layer:

```json
{
  "schemaVersion": 3,
  "site": "acme.atlassian.net",
  "defaults": {"pageSize": null},
  "credentials": {
    "apiKey": {"source": "1password", "ref": "op://Work/Jira/token", "cacheVar": "JIRA_TOKEN"}
  }
}
```

The same layer in Kon-Fig:

```json
{
  "formatVersion": 1,
  "componentId": "io.github.max-levitskiy.atlassian",
  "schemaVersion": 3,
  "values": {"site": "acme.atlassian.net"},
  "useDefault": ["/defaults/pageSize"],
  "bindings": {
    "apiKey": {"provider": "1password", "parameters": {"ref": "op://Work/Jira/token"}, "cacheEnv": "JIRA_TOKEN"}
  }
}
```

- Values move under `values`.
- **`null` becomes `useDefault`.** In ACS a null removes what lower layers set and lets the declared default apply again, and that is what a default restoration does. The translation is mechanical and keeps the effective values. Use `unset` instead only where the intent was "no value at all, not even the default", which ACS could not express.
- `credentials` becomes `bindings`, `source` becomes `provider`, the source's own fields move into `parameters`, and `cacheVar` becomes `cacheEnv`.

| ACS reference | Kon-Fig binding |
| --- | --- |
| `{"source": "env", "var": "X"}` | `{"provider": "env", "parameters": {"name": "X"}}` |
| `{"source": "dotenv", "path": ".env.local", "var": "X"}` | `{"provider": "dotenv", "parameters": {"path": ".env.local", "name": "X"}}` |
| `{"source": "1password", "ref": "op://…", "account": "A"}` | `{"provider": "1password", "parameters": {"ref": "op://…", "account": "A"}}` |
| `{"source": "keychain", "service": "s", "account": "a"}` | `{"provider": "keychain", "parameters": {"service": "s", "account": "a"}}` |
| `{"source": "command", "command": "vault kv get -field=token secret/app"}` | `{"provider": "command", "parameters": {"executable": "sh", "args": ["-c", "vault kv get -field=token secret/app"]}}` |

A dotenv path that ACS resolved against the repository root is rewritten relative to the document that now holds the binding. A command is first translated with an explicit `sh -c`, which behaves the same; where the command is a single program with plain arguments, the preview offers the direct form without a shell.

## A declaration

An ACS declaration with a conditional group, a file key and a credential:

| ACS `agent-config.json` | Kon-Fig declaration |
| --- | --- |
| `name` | `id`, as a component ID |
| `schema.version` | `schemaVersion` |
| `schema.keys.<dot.path>` type keywords | `schema.properties…`, one JSON Schema for the whole configuration |
| A key without `default` | The property is listed in `required` |
| `default` | The value at that location in `defaults` |
| `description`, `layer`, `personal` | `settings` metadata: `description`, `recommendedScope`, `personal` |
| `layer: context` | `recommendedScope: context-shared`, or `context-personal` when the key is personal |
| `file: true`, `folder: true` | `pathKind: file`, `pathKind: folder` |
| A storage path relative to the repository root | `pathKind: folder`, `pathBase: checkout`, `pathMustExist: false` |
| `groups[].when` with ordinary keys | `if`/`then` in the schema |
| `groups[].when` with a `credentials.*` key | `requiredWhen` on the secret |
| `credentials.<name>` keys | `secrets.<name>` |
| `choices`, `dependencies`, `registry`, a group's `action` | An entry under `extensions`, read by the adapter |

A group such as `"when": {"tracker.kind": "jira"}` with keys `jira.site` and `credentials.jiraToken` becomes:

```json
{
  "formatVersion": 1,
  "id": "io.github.max-levitskiy.orchestrate",
  "schemaVersion": 1,
  "schema": {
    "$schema": "https://json-schema.org/draft/2020-12/schema",
    "type": "object",
    "properties": {
      "tracker": {"type": "object", "properties": {"kind": {"enum": ["file", "jira"]}}, "required": ["kind"]},
      "jira": {"type": "object", "properties": {"site": {"type": "string"}}}
    },
    "required": ["tracker"],
    "if": {"properties": {"tracker": {"properties": {"kind": {"const": "jira"}}, "required": ["kind"]}}, "required": ["tracker"]},
    "then": {"properties": {"jira": {"required": ["site"]}}, "required": ["jira"]}
  },
  "defaults": {"tracker": {"kind": "file"}},
  "settings": {
    "/jira/site": {"description": "The Jira site, such as acme.atlassian.net", "recommendedScope": "context-personal", "securitySensitive": true}
  },
  "secrets": {
    "jiraToken": {
      "description": "API token for the Jira site",
      "required": true,
      "requiredWhen": {"properties": {"tracker": {"properties": {"kind": {"const": "jira"}}, "required": ["kind"]}}, "required": ["tracker"]}
    }
  },
  "extensions": {
    "io.github.max-levitskiy.acs": {"actions": {"onboard": "actions/onboard.md", "verify": "actions/verify.md"}}
  }
}
```

The site is marked `securitySensitive` because it decides where the token is sent. In ACS it could sit in a context's team file; in Kon-Fig a shared layer may not set a security-sensitive location, so it moves to the personal layer unless the operator grants that context's shared layer the right to set it.

## Contexts

| ACS filter | Kon-Fig rule |
| --- | --- |
| `{"remote": "github.com/acme/**"}` | `{"kind": "remote", "operator": "glob", "value": "github.com/acme/**"}` |
| `{"remote/i": "github.com/Acme/*"}` | The same with `"ignoreCase": true` |
| `{"path": "~/git/acme/"}` | `{"kind": "path", "operator": "prefix", "value": "~/git/acme"}` |
| `{"path": "acme/"}`, at any depth | Two rules: glob `/**/acme` and glob `/**/acme/**` |
| A pattern with `**` inside a segment | No equivalent; shown in the preview for a decision |

Two behaviours differ and are shown in the preview:

- A remote with a non-default port keeps the port, so a filter written against the stripped form no longer matches.
- A context that matches only by remote brings its shared layer, not its personal one. Where the personal layer of such a context holds values, the preview offers three ways to keep them applying: add a path rule for where that work lives, approve the checkouts, or grant the context remote-match association.

## What changes in behaviour

- **Invalid values stop the load.** ACS reports a value its schema refuses and continues. Run the comparison below before switching a component over.
- **A stale schema version still stops the load**, as in ACS. A newer one does too, unless the request allows it; the adapter does, which keeps ACS's behaviour after a downgrade.
- **The untracked local layer is trusted only in an approved checkout.**
- **Providers are bounded in time.**

## Procedure

1. Inventory declarations, contexts, layers, project identities and references at a recorded ACS revision.
2. Compute the ACS effective values, without secrets, for representative workspaces and contexts.
3. Translate to candidate documents, keeping each value in the scope it came from.
4. Resolve the candidates and compare effective values and binding references with step 2. Explain every difference.
5. Preview identity proposals, rewritten patterns and paths, trust that needs approving, and anything excluded. Invoke no provider.
6. Apply the approved layers with revision checks and recoverable backups.
7. Point the component at its native store explicitly, and keep the ACS files until the comparison has held in use.

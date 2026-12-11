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
| `~/.agents/contexts/order.json` | `K/personal/contexts/order.json` |
| `~/.agents/contexts/<context>/context.json` | `K/contexts/<context>/context.json` |
| `~/.agents/contexts/<context>/context.me.json` | `K/personal/contexts/<context>/context.me.json` |
| `~/.agents/contexts/<context>/<name>/config.json` | `K/contexts/<context>/components/<id>/config.json` |
| `~/.agents/contexts/<context>/<name>/config.me.json` | `K/personal/contexts/<context>/components/<id>/config.me.json` |
| `<repo>/.agents/config/<name>/config.json` | `<checkout>/.konfig/components/<id>/config.json` |
| `<repo>/.agents/config/<name>/config.local.json` | `<checkout>/.konfig/components/<id>/config.local.json` |
| `config.schema-snapshot.json` beside a layer | `<layer>.schema-snapshot.json` beside it, rewritten in the new shape |
| `~/.agents/journal/<name>/…` | The journal in the state location; earlier entries are carried over as written |
| `~/.agents/repos.json` | The registry: each entry becomes a registered project with that path as an approved checkout |
| The minted `repo.id` in `<repo>/.agents/config/agent-config/config.json` | `<checkout>/.konfig/project.json` |
| The `.gitignore` line for `config.local.json` | A line for the new local path and its snapshot |

Three identities change:

- **Component.** An ACS name such as `fellow` becomes a reverse-domain component ID such as `io.github.max-levitskiy.fellow`. The short name can remain a local alias.
- **Project.** ACS keys user-repo settings on the normalized origin (for example `github.com/Owner/Name`), which keeps path case and so is often not a valid native project ID. Migration proposes a native ID, such as the lowercased form, shows it in the preview, checks it against existing registrations and registers it explicitly; it never normalizes an identity silently. The remote stays a discovery hint.
- **Context.** The directory name is the context ID. A name outside the ID grammar is renamed in the preview, and the separate minted `id` is dropped. The personal files move to their own tree, so that the shared directory holds nothing personal.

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
- **`null` becomes a pointer operation, and which one depends on where it sits.** ACS applies a default to a declared key as a whole, and only while the key has no value at all.
  - A null **on a declared key, or above one**, removes what lower layers set and lets the declared default apply again. That is `useDefault`.
  - A null **on a member beneath a declared key**, such as one entry of a map, only removes that member; the key still has a value, so no default returns. That is `unset`.
  - A null on `credentials.<name>` becomes a null binding.
- `credentials` becomes `bindings`, `source` becomes `provider`, the source's own fields move into `parameters`, and `cacheVar` becomes `cacheEnv`.
- **A binding is written whole.** ACS merges a reference field by field across layers, so a layer may hold only `{"account": "…"}` and rely on a lower layer for the rest. Migration writes, in each layer that touches a reference, the complete reference that layer produced together with the layers beneath it. Where that result depends on which contexts apply, the preview shows each case.

| ACS reference | Kon-Fig binding |
| --- | --- |
| `{"source": "env", "var": "X"}` | `{"provider": "env", "parameters": {"name": "X"}}` |
| `{"source": "dotenv", "path": ".env.local", "var": "X"}` | `{"provider": "dotenv", "parameters": {"path": ".env.local", "base": "checkout", "name": "X"}}` |
| `{"source": "1password", "ref": "op://…", "account": "A"}` | `{"provider": "1password", "parameters": {"ref": "op://…", "account": "A"}}` |
| `{"source": "keychain", "service": "s", "account": "a"}` | `{"provider": "keychain", "parameters": {"service": "s", "account": "a"}}` |
| `{"source": "command", "command": "vault kv get -field=token secret/app"}` | `{"provider": "command", "parameters": {"executable": "sh", "args": ["-c", "vault kv get -field=token secret/app"], "env": ["VAULT_ADDR", "VAULT_TOKEN"]}}` |

Provider behaviour differs in ways a translation cannot hide, and the preview lists each reference they touch:

- **Environment.** An ACS command inherits everything; a Kon-Fig one receives a base environment and the variables its binding names. The preview asks which variables the command needs; the `env` list in the table is an example, not something migration can work out.
- **Limits.** A provider that takes longer than its time limit, 30 seconds unless documented otherwise, or prints more than its output limit now fails.
- **Newlines.** One trailing line terminator is removed, not all of them.
- **dotenv.** The last definition of a name wins, not the first, and quoted values are unescaped.
- **Errors.** The tool's own error text is no longer relayed.

Where a command is a single program with plain arguments, the preview offers the direct form without a shell.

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
| A storage path relative to the repository root | `pathKind: folder`, `pathBase: workspace`, `pathMustExist: false` |
| `groups[].when` naming one key and value | `if` with that `const`, and `then` |
| `when` with a list of values | `if` with an `enum` |
| `when` with several keys | `if` requiring all of them |
| `when` as a bare key ("truthy") | `if` with `const: true` for a boolean key; for any other type the preview asks, because truthiness has no schema equivalent |
| `groups[].when` with a `credentials.*` key | `requiredWhen` on the secret |
| `credentials.<name>` keys | `secrets.<name>`, with the key's `layer` as `recommendedScope` and its `default` reference as `default` |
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
    "/jira/site": {"description": "The Jira site, such as acme.atlassian.net", "recommendedScope": "context-shared"}
  },
  "secrets": {
    "jiraToken": {
      "description": "API token for the Jira site",
      "required": true,
      "recommendedScope": "global",
      "requiredWhen": {"properties": {"tracker": {"properties": {"kind": {"const": "jira"}}, "required": ["kind"]}}, "required": ["tracker"]}
    }
  },
  "extensions": {
    "io.github.max-levitskiy.acs": {"actions": {"onboard": "actions/onboard.md", "verify": "actions/verify.md"}}
  }
}
```

Migration adds none of Kon-Fig's new restrictions. The site stays where ACS keeps it, in a context's shared layer, and behaves as before.

It is worth a decision afterwards, though. The site decides where the token is sent, and a shared layer, including the project's own, can set it. Marking `/jira/site` as `securitySensitive` closes that: only a privileged layer may then set it, so it moves to each person's personal layer, or stays shared under a grant for that one context. That is a trade between convenience and exposure, and it is the component author's to make.

Two more differences come from defaults:

- An ACS default applies only while its key has no value at all; a Kon-Fig default is the bottom layer and merges member by member. They differ for an object-valued key with a non-empty default, where a layer that sets one member now keeps the default's other members.
- A default inside a group applied only while the group was active; it is now always present.

## Contexts

| ACS filter | Kon-Fig rule |
| --- | --- |
| `{"remote": "github.com/acme/**"}` | `{"kind": "remote", "operator": "glob", "value": "github.com/acme/**"}` |
| `{"remote/i": "github.com/Acme/*"}` | The same with `"ignoreCase": true` |
| `{"path": "~/git/acme/"}` | `{"kind": "path", "operator": "prefix", "value": "~/git/acme"}` |
| `{"path": "~/git/acme/*/"}` | `{"kind": "path", "operator": "glob", "value": "~/git/acme/*/**"}` |
| `{"path": "acme/"}`, at any depth | `{"kind": "path", "operator": "glob", "value": "/**/acme/**"}` |
| A path filter without a trailing `/` | It never matched in ACS, which tests directories with a trailing `/`; the preview shows it as dead rather than translating it |
| A pattern with `**` inside a segment, a set meant to match `/`, or a literal backslash | No equivalent; shown in the preview for a decision |

ACS tests path filters against directory names that end in `/`, and Kon-Fig against plain paths, so a path pattern is never copied as written: each is translated by what it matched.

These behaviours differ and are shown in the preview:

- A remote with a non-default port keeps the port, so a filter written against the stripped form no longer matches. A remote that is a local path no longer counts as a remote. `https://host/a/b.git/` now normalizes to `host/a/b`.
- `github.com/acme/**` now also matches `github.com/acme` itself.
- An order list that names child contexts now orders them; ACS ignored those names.
- A context's personal layer applies only when the workspace is associated with that context itself. A context that matches only by remote, or only because a child matched, brings its shared layer and not its personal one. Where such a personal layer holds values, the preview offers three ways to keep them applying: add a path rule to that context for where the work lives, select the context explicitly, or grant it remote association.

## What changes in behaviour

- **Invalid values stop the load.** ACS reports a value its schema refuses and continues. Run the comparison below before switching a component over.
- **A stale schema version still stops the load**, as in ACS. A newer one does too, unless the request allows it; the adapter does, which keeps ACS's behaviour after a downgrade. A layer with no version stamp is stamped by migration after its values pass validation.
- **Personal project settings need an approved checkout.** ACS applies the user-repo layer in any clone with the same origin. Migration registers each repository it finds in the ACS registry and approves the checkout it runs in; any other clone is approved once, the first time it is used.
- **The untracked local layer is trusted only in an approved checkout.**
- **Things ACS tolerated are now refused:** a filter in the wrong context file (ACS ignored it; the definition is now invalid, so migration drops the filter), a `personal` key in a repository layer (discarded at load; migration moves it to the project-personal layer), and a credential the declaration does not list (migration lists it or drops it, with the preview asking which).
- **A relative storage path from a shared layer may not leave the workspace**, and `~/` or an absolute path is accepted only from a layer that is yours.

## Procedure

1. Inventory declarations, contexts, layers, project identities and references at a recorded ACS revision.
2. Compute the ACS effective values, without secrets, for representative workspaces and contexts.
3. Translate to candidate documents, keeping each value in the scope it came from.
4. Resolve the candidates and compare effective values and binding references with step 2. Explain every difference.
5. Preview identity proposals, rewritten patterns and paths, trust that needs approving, and anything excluded. Invoke no provider.
6. Apply the approved layers with revision checks and recoverable backups.
7. Point the component at its native store explicitly, and keep the ACS files until the comparison has held in use.

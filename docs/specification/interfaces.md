---
title: "Consumer interfaces"
description: "Semantic operations and their results"
---

# Consumer interfaces

The standard does not require a CLI, SDK, server or daemon. It defines semantic operations; a library exposes them as functions, and a command-line tool as described in the [CLI binding](cli.md). A conforming resolver exposes inspect, validate, load and secret resolution. A management implementation additionally supports editing, explain, context and project management, migration and trust management.

## Requests

A request identifies the component ID, a trusted declaration (supplied, registered or pinned; see [declarations](identity.md#declarations)), the workspace or the directory to discover it from, a profile, a context selection (none, automatic, or one explicit context), optional invocation overrides and the [request options](resolution.md#request-options). Principal and grants MUST come from trusted runtime context, not untrusted request data.

A consumer that starts another process in a different directory resolves for that directory, not its own, so that both see the same contexts.

## Load

Load is what an application calls to get its configuration. It succeeds only when configuration is [ready](secrets.md#readiness).

```json
{
  "status": "ok",
  "componentId": "org.example.cli",
  "schemaVersion": 2,
  "snapshot": "opaque-handle",
  "profile": null,
  "values": {"port": 8080},
  "provenance": {"/port": {"scope": "project-shared"}},
  "contexts": [{"id": "acme", "via": "remote"}],
  "diagnostics": []
}
```

- `values` are the validated effective values, with path settings as absolute paths. They never contain a resolved secret.
- `provenance` maps the pointer of each tracked location to its [source](composition.md#provenance).
- `contexts` is the chain, outermost first, each with why it is there. `via` is the strongest reason that applies: `path`, then `project`, `remote`, `explicit`, and `parent` for a context present only as an ancestor.
- `snapshot` identifies the validated snapshot for a following secret request.
- `diagnostics` holds warnings and information only.

An unsuccessful load has status `error`, diagnostics, and no `values`. Load never prompts and never returns a plan of things to do: a process whose whole interface is load cannot start an interview, which is what unattended consumers need.

## Inspect

Inspect reports the state of a component's configuration without requiring it to be ready and without invoking a provider. It is what editors, onboarding tools and diagnostics use. It fails only when the declaration itself cannot be used. Its result contains:

| Member | Content |
| --- | --- |
| `ready` | Whether load would succeed |
| `values`, `provenance`, `contexts`, `profile` | As for load, but possibly incomplete or invalid |
| `missing` | Each absent required value (`pointer`) and unbound required secret (`secret`), with its `description`, and for a value its `recommendedScope`, `personal` flag and `target` |
| `settings` | Each location that has metadata: the metadata, the effective value and source, and what each layer itself authors there |
| `secrets` | Each declared secret: whether it is currently required, its audience, and the effective binding and the layer it came from. Bindings are references and are shown as written |
| `layers` | Every applicable layer in order: scope, context, profile, location, whether it exists, its schema version and its authority |
| `workspace` | The facts the context chain was resolved for: project ID, checkout, approved or not, paths and remotes |
| `diagnostics` | Everything found, including discarded operations and skipped personal layers |

`target` is the scope to write the answer to. For a setting recommended for a context scope it names the innermost context, as `context-shared:<id>` or `context-personal:<id>`. When no context applies it is null, and a tool offers to create a context or to use the global scope instead.

Inspect returns provider references verbatim. A reference is not a secret, and hiding it makes configuration impossible to debug.

## Validate and explain

Validate checks a proposed layer document for a target scope, as an [edit](lifecycle.md#editing) would, without writing it. Explain returns, for one location, the ordered operations of every layer that touched it and which one won.

## Secrets

A secret request carries the `snapshot` of a successful load and the logical names wanted. The result is either every requested secret or an error; see [resolution and delivery](secrets.md#resolution-and-delivery). Secrets travel on a channel separate from ordinary output: a native return value, a dedicated descriptor or pipe, or a narrowly scoped child-process environment.

A consumer needing several secrets asks for them in one request, so that a provider which needs approval asks once.

## Management operations

| Area | Operations |
| --- | --- |
| Layers | Edit, undo from the [journal](lifecycle.md#journal), read one layer as authored |
| Contexts | List (with rules, parent, whether each applies here, and which components keep layers in it), explain the chain for a place, create, change, remove; see [contexts](contexts.md#managing-contexts) |
| Projects | Register, approve a checkout, list projects and approved checkouts, set an alias; see [registration](identity.md#registration-and-association) |
| Components | List registered declarations |
| Migration | Dry run, apply, roll back; see [lifecycle](lifecycle.md#schema-evolution) |
| Trust | List, grant and revoke operator grants |

## Interactive behavior

Interactive tools MAY render schema-driven forms or ask questions. Background services and CI use noninteractive mode. Onboarding prompts, agent actions, installation hooks, value pickers and application-specific verification are integration concerns built on inspect and edit; a declaration may carry their data as an [extension](documents.md#extensions). A resolver MUST NOT execute instructions embedded in a schema or configuration merely because it is processing them.

Unattended consumers follow two rules. They never onboard interactively: on missing configuration they report what is missing and where it belongs, and stop. And they treat a secret failure as data: on failure or timeout they return the logical name, the provider and the fix, and exit, rather than wait for a prompt nobody will answer.

---
title: "Consumer interfaces"
description: "Semantic operations and their results"
---

# Consumer interfaces

The standard does not require a CLI, SDK, server or daemon. It defines semantic operations; a library exposes them as functions, and a command-line tool as described in the [CLI binding](cli.md). A conforming resolver exposes inspect, validate, load and secret resolution. A management implementation additionally supports editing, explain, context and project management, migration and trust management.

Every result document carries `"formatVersion": 1`, so that a consumer can tell which shape it is reading. The object that carries secrets is the one exception: its members are secret names.

## Requests

A request identifies the component ID, a trusted declaration (supplied, registered or pinned; see [declarations](identity.md#declarations)), the workspace or the directory to discover it from, a profile, the two [context inputs](contexts.md#order) (whether matched contexts apply, and at most one explicitly selected context), optional invocation overrides with an optional trusted base directory for their relative paths, and the [request options](resolution.md#request-options). Principal and grants MUST come from trusted runtime context, not untrusted request data.

A consumer that starts another process in a different directory resolves for that directory, not its own, so that both see the same contexts.

## Load

Load is what an application calls to get its configuration. It succeeds only when configuration is [ready](secrets.md#readiness).

```json
{
  "formatVersion": 1,
  "status": "ok",
  "componentId": "org.example.cli",
  "schemaVersion": 2,
  "snapshot": "opaque-handle",
  "profile": null,
  "values": {"port": 8080},
  "provenance": {"/port": {"scope": "project-shared"}},
  "contexts": [
    {"id": "acme", "via": "remote", "rule": {"kind": "remote", "operator": "glob", "value": "github.com/acme/**"}, "personal": false}
  ],
  "diagnostics": []
}
```

- `values` are the validated effective values, with path settings as absolute paths. They never contain a resolved secret.
- `provenance` maps the pointer of each tracked location to its [source](composition.md#provenance).
- `contexts` is the chain, outermost first, each with why it is there. `via` is the strongest reason that applies: `path`, then `project`, `remote`, `explicit`, and `parent` for a context present only as an ancestor. `rule` is the first rule of that kind that matched, personal definition before shared, and is absent for `explicit` and `parent`. `personal` says whether the workspace is associated with the context, so that its personal layer applies.
- `snapshot` identifies the validated snapshot for a following secret request.
- `diagnostics` holds warnings and information only.

A snapshot never changes. A long-running consumer that wants to pick up edits loads again and gets a new snapshot; notifying a consumer of changes is outside this draft.

An unsuccessful load has status `error`, diagnostics, and no `values`. Load never prompts and never returns a plan of things to do: a process whose whole interface is load cannot start an interview, which is what unattended consumers need.

## Inspect

Inspect reports the state of a component's configuration without requiring it to be ready and without invoking a provider. It is what editors, onboarding tools and diagnostics use. When resolution ends early (the declaration cannot be used, or a [terminal stage](resolution.md#resolution-stages) fails) inspect returns `ready: false` and the diagnostics, without values. Otherwise its result contains:

| Member | Content |
| --- | --- |
| `ready` | Whether load would succeed |
| `values`, `provenance`, `contexts`, `profile` | As for load, but possibly incomplete or invalid |
| `missing` | What a person still has to answer; see below |
| `settings` | Each location that has metadata, a declaration default or an authored value: its metadata, the effective value and source, and what each layer itself authors there, including unsets and default restorations |
| `secrets` | Each declared secret: whether it is currently required, its audience and recommended scope, the effective binding and the layer it came from, and what each layer itself binds. Bindings are references and are shown as written |
| `layers` | Every applicable layer in order: scope, context, profile, location, whether it exists, its schema version, its authority, the location of its schema snapshot (`schemaSnapshot`) and its journal depth. A personal layer that exists but is not applied is listed as such |
| `workspace` | The facts the context chain was resolved for: claimed project ID, checkout, approved or not, paths and remotes |
| `diagnostics` | Everything found, including discarded operations and skipped personal layers |

Inspect returns provider references verbatim. A reference is not a secret, and hiding it makes configuration impossible to debug.

### What is missing

`missing` lists everything that stops the configuration from being ready and that an answer from a person would fix. Each entry has the diagnostic `code` that put it there:

| Entry | Codes |
| --- | --- |
| A required value that is absent (`pointer`) | `missing-value` |
| A path setting that does not resolve (`pointer`) | `path-denied`, `invalid-value` |
| A required secret that is unbound, or whose binding cannot be used (`secret`) | `missing-binding`, `invalid-binding`, `provider-unavailable`, `policy-denied` |

Entries for values come first, ordered as [pointer operations](composition.md#pointer-operations) are; entries for secrets follow, ordered by name.

An entry also carries the `description`, the `recommendedScope`, the `personal` flag for a value, and a `target`: the scope to write the answer to.

- For a recommended scope of `context-shared`, the target names the innermost context, as `context-shared:<id>`.
- For `context-personal`, it names the innermost context whose personal layer applies here, as `context-personal:<id>`: an answer written to a personal layer that is not applied would still be missing.
- When no such context exists the target is null. A tool then offers to create a context for this place, to associate an existing one, or to use the global scope instead.
- For a project or checkout scope the target is that scope, or null where an answer there would not apply: no workspace, or `project-personal` in a checkout that is not approved.
- Otherwise the target is the recommended scope. An entry with no recommended scope has no `target` member.

## Validate and explain

Validate checks a proposed layer document for a target scope, as an [edit](lifecycle.md#editing) would, without writing it. Explain returns, for one location, the ordered operations of every layer that touched it and which one won.

## Secrets

A secret request carries the `snapshot` of a successful load and the logical names wanted. The result is either every requested secret or an error; see [resolution and delivery](secrets.md#resolution-and-delivery). Secrets travel on a channel separate from ordinary output: a native return value, a dedicated descriptor or pipe, or a narrowly scoped child-process environment.

A consumer needing several secrets asks for them in one request, so that a provider which needs approval asks once.

## Management operations

| Area | Operations |
| --- | --- |
| Layers | Edit, replace, list the [journal](lifecycle.md#journal) and restore from it, read one layer as authored |
| Contexts | List (with rules, parent, whether each applies here, and which components keep layers in it), explain the chain for a place, create, change, remove; see [contexts](contexts.md#managing-contexts) |
| Projects | Register, approve a checkout, list projects and approved checkouts, set an alias; see [registration](identity.md#registration-and-association) |
| Components | List registered declarations, set a local alias |
| Migration | Dry run, apply, roll back; see [lifecycle](lifecycle.md#schema-evolution) |
| Trust | List, grant and revoke the [grants](security.md#capabilities) this draft defines |

## Interactive behavior

Interactive tools MAY render schema-driven forms or ask questions. Background services and CI use noninteractive mode. Onboarding prompts, agent actions, installation hooks, value pickers and application-specific verification are integration concerns built on inspect and edit; a declaration may carry their data as an [extension](documents.md#extensions). A resolver MUST NOT execute instructions embedded in a schema or configuration merely because it is processing them.

Unattended consumers follow two rules. They never onboard interactively: on missing configuration they report what is missing and where it belongs, and stop. And they treat a secret failure as data: on failure or timeout they return the logical name, the provider and the fix, and exit, rather than wait for a prompt nobody will answer.

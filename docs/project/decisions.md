---
title: "Design decisions"
description: "Draft decisions requiring maintainer review"
---

# Design decisions

The following are proposed design decisions, not historical claims. The second table lists those taken while closing the handoff's gap register and the [ACS parity](acs-parity.md) review; each still needs maintainer review.

## Foundations

| Decision | Draft choice | Reason |
| --- | --- | --- |
| Data model | JSON, RFC 6901 pointers | Portable, deterministic |
| Identity | Reverse-domain component ID; registered project identity | Prevent collisions and spoofing |
| Precedence | Scope-first, profile overlay within scope | Ownership independent of environment |
| Trust | Independent capability policy | Prevent project-controlled secret release |
| Validation | JSON Schema 2020-12 | Existing interoperable vocabulary |
| Discovery | Explicit registry, project manifest, optional Git | Support non-agent and non-Git consumers |
| Paths | Origin-relative, policy-constrained | Portable and safer |
| License | MIT for the whole repository | Adopted; consistent with upstream ACS |
| Site | Plain Markdown plus YAML metadata/navigation | No framework lock-in |

## Gap register and ACS parity

| Topic | Draft choice | Reason |
| --- | --- | --- |
| Environment targets (G03) | Overlapping binding pointers rejected in format 1 | Portable result without relying on map iteration order |
| Schema versions (G04) | A layer's schemaVersion must equal the declaration's; a request may opt in to tolerate a newer one | No compatibility model to specify yet; a rolled-back application must not be bricked |
| Project storage (G05) | Path-safe project-ID grammar; segments become directories unencoded | Readable like ACS user-repo paths, collision-free, no traversal |
| Context definitions (G06) | Shared part: ID, parent, remote and project rules. Personal part: path and project rules, never the ID, parent or order. The two are stored in separate directory trees | A remote means the same everywhere and a path does not; a shared directory that can be its own repository must not be able to deliver a personal file |
| Context matching | `exact`, `prefix` and a fully specified `glob` (`*`, `**` as a whole segment, `?`, sets, optional ASCII case folding) | ACS needs patterns such as `web-*`; a small exact grammar with fixtures avoids cross-runtime ambiguity. Replaces the earlier exact/prefix-only choice |
| Context order | ACS's rules: order list, parent before child, explicit selection becomes innermost unless it is an ancestor | Already proven in use |
| Personal context layers | Applied only when the workspace is associated with that context itself: its own personal rule matched, it was selected explicitly, or the operator granted remote association. Not inherited from a parent or child | A remote is a claim a downloaded directory can forge, a parent link is editable by colleagues, and the personal layer holds credentials |
| Profiles (G07) | Selectable profiles are the declaration's `profiles` plus operator registrations; a profile with no overlay is valid | The accepted set has one defined source |
| Deletion | Three explicit operations: literal null, `unset`, and `useDefault` to restore the declaration default | ACS's `null` means "use the default again"; without `useDefault` it could not be translated, and a higher layer could not ask for the built-in default |
| Baseline authority | Privileged: declaration, system, user stores, environment, invocation. Shared: context-shared, project-shared, and the checkout layer unless established as the user's own in an approved checkout | A usable default without a policy file, matching ACS's trusted layers, with the archive-with-`.git` case closed |
| Denied operations | Discarded and reported; the load continues unless the request is strict | A hostile or mistaken shared file must neither take effect nor break everyone's load |
| Path settings | `pathKind`, `pathBase` (document or workspace), `pathMustExist`, `~/` for home; a violation fails the load | Covers ACS file and folder keys and its repository-relative storage paths |
| Secret readiness (G08) | Decided without a provider: a required secret must be bound to an available provider with valid parameters and a matching audience | An application can know it is configured without prompting anyone |
| Conditional secrets | `requiredWhen`, a JSON Schema over the effective values | ACS puts credentials in conditional groups |
| Empty secrets | An error unless the declaration sets `allowEmpty` | An empty secret is almost always `export X=`; this is ACS's behaviour and reverses the earlier draft |
| Audience | An exact string on the secret; a binding may restrict itself to one | Small and checkable; the consumer enforces the rest |
| Session cache | `cacheEnv` on a binding, with ACS's blank and shared-name rules; and a `KONFIG_SECRETS` session variable keyed by a hash of provider and parameters | One approval per session for command-line consumers, with or without a session host |
| Secret declarations | A secret may carry a recommended scope and a default binding | ACS credential keys have both; "the token defaults to this environment variable" is common everywhere |
| Restricted settings | `personal` and `securitySensitive` are authority rules (`untrusted-source`); `allowedScopes` is a scope rule (`policy-denied`) | One rule per kind, the same for a shared checkout file as for a project file |
| Schema snapshot | A sibling file written with every edit | Migration needs the schema a layer was written against, not a digest of it |
| Worktrees | Approved with the main checkout only when the main repository lists them | A directory must not be able to claim a relationship |
| Providers | `env` and `file` required; `dotenv`, `1password`, `keychain` and `command` specified; `command` takes an executable and arguments, no shell | ACS's sources, hardened; `file` serves containers |
| Partial documents (G09) | Relaxed validation by position: `required`, `dependentRequired` and `minProperties` are dropped along `properties`, `patternProperties`, `additionalProperties`, `allOf`, `then`, `else` and references in those positions | Deterministic for every implementation; conditions stay honest; arrays are checked whole |
| Metadata (G09) | Restrictions cover descendants and only narrow; replacing or removing a location writes the restricted locations beneath it; atomic objects change only as a whole | Predictable enforcement |
| Missing values | `missing-value` for a failed `required` in a relaxed position, `invalid-value` otherwise | Onboarding needs an exact list of what to ask |
| Declarations | Supplied by the consumer from its own installation, registered, or pinned; never taken from workspace content | Makes adoption by an ordinary application a single call |
| Extensions | A namespaced `extensions` object the resolver ignores, with `requiredExtensions` | Gives agent adapters a place for actions and dependencies without widening the core |
| Interfaces | Load and inspect have defined result members; an optional CLI binding fixes commands, the secret descriptor and exit statuses | ACS's whole interface is its CLI; consumers need one contract |
| Evidence (G10) | Stable release needs two independently developed resolvers on the same fixtures and one real non-agent consumer | Reconciles the two earlier formulations |
| Reference resolver | A small TypeScript implementation in `reference/` that runs every fixture | Fixtures that nothing executes drift from the prose |

Open design work: registry and operator-policy serialization, including how the three defined grants are recorded; keychain mappings beyond macOS; a secret transport for platforms without inherited descriptors; a declarative migration format; duplicate-key and number-range fixtures for raw JSON; filesystem fixtures for ownership and symlinks; formal threat-model fixtures; naming and package availability. These are not prerequisites to reviewing this draft, but unresolved normative requirements must be settled before stable release.
